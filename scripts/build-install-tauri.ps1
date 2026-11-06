#Requires -Version 7.0
[CmdletBinding()]
param(
    [string]$PackageVersion,
    [string]$CertificateThumbprint,
    [switch]$TrustSigningCertificate,
    [switch]$CleanBuild,
    [switch]$RestartRunningApp,
    [switch]$SkipInstall,
    [switch]$SkipLaunch
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$packageName = 'DarbotTuner.OBDBot'
$publisher = 'CN=DarbotTuner'
$msixSource = Join-Path $repoRoot 'apps\obd-bot\msix'
$configuration = Get-Content -LiteralPath (Join-Path $repoRoot 'apps\obd-bot\src-tauri\tauri.conf.json') -Raw | ConvertFrom-Json
$installed = @(Get-AppxPackage -Name $packageName)

if (-not $PackageVersion) {
    $version = [version]($configuration.version + '.0')
    foreach ($package in $installed) {
        $existingVersion = [version]$package.Version
        if ($existingVersion -ge $version) {
            $version = [version]::new($existingVersion.Major, $existingVersion.Minor, $existingVersion.Build, $existingVersion.Revision + 1)
        }
    }
    $PackageVersion = $version.ToString()
}
$version = [version]$PackageVersion
if ($version.Revision -lt 0 -or @($version.Major, $version.Minor, $version.Build, $version.Revision | Where-Object { $_ -gt 65535 }).Count) {
    throw 'PackageVersion must contain four integers between 0 and 65535.'
}

function Invoke-NativeCommand {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Executable failed with exit code $LASTEXITCODE" }
}

$sdkRoot = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$sdk = Get-ChildItem -LiteralPath $sdkRoot -Directory |
    Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'x64\makeappx.exe') } |
    Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (-not $sdk) { throw 'Install the Windows SDK MSIX packaging tools first.' }
$makeappx = Join-Path $sdk.FullName 'x64\makeappx.exe'
$signtool = Join-Path $sdk.FullName 'x64\signtool.exe'
$cargo = Join-Path $env:USERPROFILE '.cargo\bin\cargo.exe'
if (-not (Test-Path -LiteralPath $cargo)) { $cargo = (Get-Command cargo -ErrorAction Stop).Source }

$certificate = Get-ChildItem Cert:\CurrentUser\My | Where-Object {
    $_.Subject -eq $publisher -and $_.HasPrivateKey -and
    $_.NotAfter -gt (Get-Date).AddDays(1) -and $_.NotBefore -le (Get-Date) -and
    (@($_.EnhancedKeyUsageList | ForEach-Object { $_.ObjectId }) -contains '1.3.6.1.5.5.7.3.3') -and
    (-not $CertificateThumbprint -or $_.Thumbprint -eq $CertificateThumbprint)
} | Sort-Object NotAfter -Descending | Select-Object -First 1
if (-not $certificate) {
    throw 'No usable CN=DarbotTuner code-signing certificate in CurrentUser\My. Supply the existing signing identity; this script never silently creates a new publisher.'
}

# Verify the actual vendor runtime, including per-user installations.
$webViewRoots = @(
    (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\EdgeWebView\Application'),
    (Join-Path $env:LOCALAPPDATA 'Microsoft\EdgeWebView\Application')
)
$webViewAvailable = $false
foreach ($runtimeRoot in $webViewRoots) {
    if (Test-Path -LiteralPath $runtimeRoot) {
        foreach ($runtimeVersion in (Get-ChildItem -LiteralPath $runtimeRoot -Directory)) {
            if (Test-Path -LiteralPath (Join-Path $runtimeVersion.FullName 'msedgewebview2.exe')) { $webViewAvailable = $true }
        }
    }
}
if (-not $webViewAvailable) { throw 'Microsoft Edge WebView2 Runtime is required. Install the official runtime before installing Darbot Tuner.' }

$buildId = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
$output = Join-Path $repoRoot "artifacts\tauri-msix\$PackageVersion-$buildId"
$buildTarget = if ($CleanBuild) { Join-Path $output 'cargo-target' } else { Join-Path $repoRoot 'target' }
if ($CleanBuild -and (Test-Path -LiteralPath $buildTarget)) { throw 'Fresh build target unexpectedly exists; no cached target will be reused.' }
$previousBuildEnvironment = @{}
Push-Location $repoRoot
try {
    if ($CleanBuild) {
        foreach ($buildVariable in @('RUSTC_WRAPPER', 'RUSTC_WORKSPACE_WRAPPER', 'CARGO_INCREMENTAL')) {
            $previousBuildEnvironment[$buildVariable] = [Environment]::GetEnvironmentVariable($buildVariable, 'Process')
            [Environment]::SetEnvironmentVariable($buildVariable, $(if ($buildVariable -eq 'CARGO_INCREMENTAL') { '0' } else { $null }), 'Process')
        }
    }
    $cargoArguments = @('build', '--release', '--locked', '--offline', '--target-dir', $buildTarget, '-p', 'obd-bot')
    if ($CleanBuild) { $cargoArguments += @('--config', 'build.rustc-wrapper=""', '--config', 'build.rustc-workspace-wrapper=""') }
    Invoke-NativeCommand $cargo $cargoArguments
} finally {
    foreach ($buildVariable in $previousBuildEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($buildVariable, $previousBuildEnvironment[$buildVariable], 'Process')
    }
    Pop-Location
}

# Unique staging preserves previous installers, recordings and user source changes.
$stage = Join-Path $output 'payload'
New-Item -ItemType Directory -Path (Join-Path $stage 'Assets') -Force | Out-Null
$releaseExecutable = Join-Path $buildTarget 'release\obd-bot.exe'
Copy-Item -LiteralPath $releaseExecutable -Destination (Join-Path $stage 'obd-bot.exe')
Copy-Item -LiteralPath (Join-Path $repoRoot 'LICENSE') -Destination $stage
Copy-Item -LiteralPath (Join-Path $repoRoot 'docs\fobd\OBDB_ATTRIBUTION.md') -Destination (Join-Path $stage 'FOBD-ATTRIBUTION.md')
foreach ($asset in 'Square44x44Logo.png', 'Square150x150Logo.png', 'StoreLogo.png') {
    Copy-Item -LiteralPath (Join-Path $msixSource "Assets\$asset") -Destination (Join-Path $stage 'Assets')
}
$manifest = (Get-Content -LiteralPath (Join-Path $msixSource 'AppxManifest.xml') -Raw).Replace('__VERSION__', $PackageVersion)
[IO.File]::WriteAllText((Join-Path $stage 'AppxManifest.xml'), $manifest, [Text.UTF8Encoding]::new($false))
$packagePath = Join-Path $output "DarbotTuner_${PackageVersion}_x64.msix"
Invoke-NativeCommand $makeappx @('pack', '/d', $stage, '/p', $packagePath, '/h', 'SHA256')
Invoke-NativeCommand $signtool @('sign', '/fd', 'SHA256', '/s', 'My', '/sha1', $certificate.Thumbprint, $packagePath)
$certificatePath = Join-Path $output 'DarbotTuner.cer'
Export-Certificate -Cert $certificate -FilePath $certificatePath | Out-Null
$launchVerified = $false
$launchedProcessId = $null

if (-not $SkipInstall) {
    $trusted = Test-Path -LiteralPath "Cert:\LocalMachine\TrustedPeople\$($certificate.Thumbprint)"
    if (-not $trusted) {
        if (-not $TrustSigningCertificate) {
            throw "Package signed. Installation requires trusting this publisher certificate: $($certificate.Thumbprint). Rerun with -TrustSigningCertificate to request Windows elevation. No root certificate or security policy is changed. Package: $packagePath"
        }
        $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
        $principal = [Security.Principal.WindowsPrincipal]::new($identity)
        if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
            Import-Certificate -FilePath $certificatePath -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
        } else {
            Write-Information 'Windows elevation is required to trust only the Darbot package-signing certificate.' -InformationAction Continue
            $certificateInstaller = Start-Process -FilePath "$env:SystemRoot\System32\certutil.exe" -ArgumentList @('-addstore', 'TrustedPeople', ('"' + $certificatePath + '"')) -Verb RunAs -WindowStyle Hidden -PassThru -Wait
            if ($certificateInstaller.ExitCode -ne 0) { throw "Certificate trust installation failed: $($certificateInstaller.ExitCode)" }
        }
        if (-not (Test-Path -LiteralPath "Cert:\LocalMachine\TrustedPeople\$($certificate.Thumbprint)")) { throw 'Windows did not register the expected publisher certificate.' }
    }
    Invoke-NativeCommand $signtool @('verify', '/pa', '/v', $packagePath)
    if ($RestartRunningApp -and $installed.Count -gt 0) {
        $runningInstalledApp = @(Get-Process -Name 'obd-bot' -ErrorAction SilentlyContinue | Where-Object {
            $_.Path -ieq (Join-Path $installed[0].InstallLocation 'obd-bot.exe')
        })
        if ($runningInstalledApp.Count -gt 0) {
            $recording = Invoke-RestMethod -Uri 'http://127.0.0.1:8766/api/v1/recordings/status' -TimeoutSec 5
            if ($recording.recording) { throw 'Stop the active recording before updating the installed app.' }
        }
    }
    Add-AppxPackage -Path $packagePath -ForceApplicationShutdown:$RestartRunningApp -ErrorAction Stop
    $registered = Get-AppxPackage -Name $packageName
    if (-not $registered -or [version]$registered.Version -ne $version -or $registered.Status -ne 'Ok') { throw 'Installed package registration did not match the new MSIX.' }
    $aumid = $registered.PackageFamilyName + '!App'
    if (-not $SkipLaunch) {
        # Activate the registered Start menu identity, never target/release/obd-bot.exe.
        Start-Process -FilePath "$env:SystemRoot\explorer.exe" -ArgumentList "shell:AppsFolder\$aumid"
        $installedExecutable = Join-Path $registered.InstallLocation 'obd-bot.exe'
        for ($attempt = 0; $attempt -lt 30; $attempt++) {
            try {
                $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8766/health' -TimeoutSec 2
                $nativeProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $($health.process_id)"
                $startEntry = @(Get-StartApps | Where-Object AppID -eq $aumid)
                if ($health.runtime -eq 'rust' -and $health.desktop -eq 'tauri' -and
                    $health.mode -eq 'desktop' -and $health.status -eq 'healthy' -and
                    $nativeProcess.ExecutablePath -ieq $installedExecutable -and $startEntry.Count -eq 1) {
                    $launchVerified = $true
                    $launchedProcessId = $health.process_id
                    break
                }
            } catch {
                Write-Verbose "Waiting for registered native app: $($_.Exception.Message)"
            }
            Start-Sleep -Milliseconds 500
        }
        if (-not $launchVerified) { throw 'MSIX installed, but the registered Start menu app did not pass process-path and native-health verification. Check for a data-store or port conflict; no existing process was stopped.' }
    }
} else {
    $registered = $null
    $aumid = $null
}
$receipt = [ordered]@{
    package = $packagePath
    packageVersion = $PackageVersion
    cleanBuild = [bool]$CleanBuild
    buildTarget = $buildTarget
    dependencyResolution = 'Cargo.lock / offline source packages; no dependency updates'
    packageSha256 = (Get-FileHash -LiteralPath $packagePath -Algorithm SHA256).Hash
    executableSha256 = (Get-FileHash -LiteralPath $releaseExecutable -Algorithm SHA256).Hash
    certificateThumbprint = $certificate.Thumbprint
    installed = [bool]$registered
    installLocation = if ($registered) { $registered.InstallLocation } else { $null }
    startMenuAppId = $aumid
    launchVerified = $launchVerified
    processId = $launchedProcessId
}
$receipt | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $output 'install-receipt.json') -Encoding utf8
$receipt | ConvertTo-Json
