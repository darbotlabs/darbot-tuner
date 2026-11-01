[CmdletBinding()]
param(
    [switch]$SkipInstall,
    [switch]$SkipLaunch,
    [switch]$SkipValidation
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$projectRoot = Join-Path $repoRoot 'DarbotTuner.WinUI'
$projectFile = Join-Path $projectRoot 'DarbotTuner.WinUI.csproj'
$artifactRoot = Join-Path $projectRoot 'artifacts'
$msixRoot = Join-Path $artifactRoot 'msix'
$certificateRoot = Join-Path $artifactRoot 'certificate'
$packageIdentityName = 'DarbotTuner.WinUI'
$certificateSubject = 'CN=DarbotTuner'
$certificateFriendlyName = 'Darbot Tuner local MSIX signing'
$codeSigningOid = '1.3.6.1.5.5.7.3.3'

function Assert-PathInsideRepository {
    param([Parameter(Mandatory)][string]$Path)

    $candidate = [System.IO.Path]::GetFullPath($Path)
    $prefix = $repoRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
    if (-not $candidate.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to modify a path outside the repository: $candidate"
    }
    return $candidate
}

function Remove-RepositoryBuildDirectory {
    [CmdletBinding(SupportsShouldProcess)]
    param([Parameter(Mandatory)][string]$Path)

    $verifiedPath = Assert-PathInsideRepository -Path $Path
    if ((Test-Path -LiteralPath $verifiedPath) -and $PSCmdlet.ShouldProcess($verifiedPath, 'Remove build directory')) {
        for ($attempt = 1; $attempt -le 5; $attempt++) {
            try {
                Remove-Item -LiteralPath $verifiedPath -Recurse -Force
                break
            } catch [System.IO.IOException] {
                if ($attempt -eq 5) { throw }
                Start-Sleep -Milliseconds 400
            }
        }
    }
}

function Invoke-CheckedCommand {
    param(
        [Parameter(Mandatory)][string]$FilePath,
        [Parameter(Mandatory)][string[]]$Arguments
    )

    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$FilePath failed with exit code $LASTEXITCODE"
    }
}

function Test-DarbotSigningCertificate {
    param(
        [Parameter(Mandatory)]
        [System.Security.Cryptography.X509Certificates.X509Certificate2]$Certificate
    )

    if ($Certificate.Subject -ne $certificateSubject -or
        $Certificate.FriendlyName -ne $certificateFriendlyName -or
        -not $Certificate.HasPrivateKey -or
        $Certificate.NotAfter -le (Get-Date).AddDays(30) -or
        -not ($Certificate.EnhancedKeyUsageList.ObjectId.Value -contains $codeSigningOid)) {
        return $false
    }

    $privateKey = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey(
        $Certificate
    )
    try {
        return $privateKey -is [System.Security.Cryptography.RSACng] -and
            $privateKey.Key.ExportPolicy -eq [System.Security.Cryptography.CngExportPolicies]::None
    } finally {
        $privateKey?.Dispose()
    }
}

$repositoryDotnet = Join-Path $repoRoot '.dotnet-sdk\dotnet.exe'
$dotnet = if (Test-Path -LiteralPath $repositoryDotnet) {
    $repositoryDotnet
} else {
    (Get-Command dotnet -ErrorAction Stop).Source
}
$installedSdks = & $dotnet --list-sdks
if (-not ($installedSdks -match '^10\.')) {
    throw '.NET SDK 10 is required to build Darbot Tuner.'
}
$python = (Get-Command python -ErrorAction Stop).Source
Invoke-CheckedCommand -FilePath $python -Arguments @('-c', 'import darbot_tuner, flask, obd')

if (-not $SkipValidation) {
    & (Join-Path $PSScriptRoot 'validate-production.ps1') -RepoRoot $repoRoot
    if ($LASTEXITCODE -ne 0) {
        throw "Production validation failed with exit code $LASTEXITCODE"
    }
}

foreach ($asset in 'Square44x44Logo.png', 'Square150x150Logo.png', 'StoreLogo.png') {
    $assetPath = Join-Path (Join-Path $projectRoot 'Assets') $asset
    if (-not (Test-Path -LiteralPath $assetPath)) {
        throw "Required MSIX asset is missing: $assetPath"
    }
}

$projectProcessPrefix = $projectRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
$projectProcesses = @(Get-CimInstance Win32_Process | Where-Object {
    ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($projectProcessPrefix, [System.StringComparison]::OrdinalIgnoreCase)) -or
    ($_.Name -eq 'msedgewebview2.exe' -and $_.CommandLine -and $_.CommandLine.IndexOf($projectProcessPrefix, [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
})
foreach ($projectProcess in $projectProcesses) {
    Stop-Process -Id $projectProcess.ProcessId -Force -ErrorAction SilentlyContinue
}
if ($projectProcesses.Count -gt 0) {
    Start-Sleep -Milliseconds 800
}

Remove-RepositoryBuildDirectory -Path (Join-Path $projectRoot 'bin')
Remove-RepositoryBuildDirectory -Path (Join-Path $projectRoot 'obj')
Remove-RepositoryBuildDirectory -Path $artifactRoot
New-Item -ItemType Directory -Path $msixRoot -Force | Out-Null
New-Item -ItemType Directory -Path $certificateRoot -Force | Out-Null

$certificate = Get-ChildItem -Path Cert:\CurrentUser\My |
    Where-Object { Test-DarbotSigningCertificate -Certificate $_ } |
    Sort-Object NotAfter -Descending |
    Select-Object -First 1

if (-not $certificate) {
    $certificate = New-SelfSignedCertificate `
        -Type CodeSigningCert `
        -Subject $certificateSubject `
        -FriendlyName $certificateFriendlyName `
        -CertStoreLocation 'Cert:\CurrentUser\My' `
        -HashAlgorithm SHA256 `
        -KeyAlgorithm RSA `
        -KeyLength 2048 `
        -KeyExportPolicy NonExportable `
        -NotAfter (Get-Date).AddYears(3)

    if (-not (Test-DarbotSigningCertificate -Certificate $certificate)) {
        throw 'The generated Darbot Tuner certificate failed signing-certificate policy validation.'
    }
}

$certificateFile = Join-Path $certificateRoot 'DarbotTuner.cer'
Export-Certificate -Cert $certificate -FilePath $certificateFile -Force | Out-Null

$trustedCertificate = Get-ChildItem -Path Cert:\CurrentUser\TrustedPeople |
    Where-Object Thumbprint -eq $certificate.Thumbprint |
    Select-Object -First 1
if (-not $trustedCertificate) {
    Import-Certificate -FilePath $certificateFile -CertStoreLocation 'Cert:\CurrentUser\TrustedPeople' | Out-Null
}

$machineTrustedCertificate = $null
if (-not $SkipInstall) {
    $machineTrustedCertificate = Get-ChildItem -Path Cert:\LocalMachine\TrustedPeople |
        Where-Object Thumbprint -eq $certificate.Thumbprint |
        Select-Object -First 1
    if (-not $machineTrustedCertificate) {
        $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
        $principal = [Security.Principal.WindowsPrincipal]::new($identity)
        $isAdministrator = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

        if ($isAdministrator) {
            Import-Certificate `
                -FilePath $certificateFile `
                -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
        } else {
            $certutil = Join-Path $env:SystemRoot 'System32\certutil.exe'
            $trustProcess = Start-Process `
                -FilePath $certutil `
                -ArgumentList @('-addstore', '-f', 'TrustedPeople', $certificateFile) `
                -Verb RunAs `
                -Wait `
                -PassThru
            if ($trustProcess.ExitCode -ne 0) {
                throw "Machine certificate trust was not granted (exit code $($trustProcess.ExitCode))."
            }
        }

        $machineTrustedCertificate = Get-ChildItem -Path Cert:\LocalMachine\TrustedPeople |
            Where-Object Thumbprint -eq $certificate.Thumbprint |
            Select-Object -First 1
        if (-not $machineTrustedCertificate) {
            throw 'The Darbot Tuner signing certificate was not added to Local Machine Trusted People.'
        }
    }
}

Invoke-CheckedCommand -FilePath $dotnet -Arguments @(
    'restore',
    $projectFile,
    '--configfile', (Join-Path $repoRoot 'NuGet.Config'),
    '-p:Platform=x64',
    '-p:RuntimeIdentifier=win-x64'
)

$packageDirectory = $msixRoot.TrimEnd('\') + '\'
Invoke-CheckedCommand -FilePath $dotnet -Arguments @(
    'publish',
    $projectFile,
    '-c', 'Release',
    '-r', 'win-x64',
    '--self-contained', 'true',
    '--no-restore',
    '-warnaserror',
    '-p:Platform=x64',
    '-p:WindowsPackageType=MSIX',
    '-p:EnableMsixTooling=true',
    '-p:GenerateAppxPackageOnBuild=true',
    '-p:AppxPackageSigningEnabled=true',
    "-p:PackageCertificateThumbprint=$($certificate.Thumbprint)",
    '-p:AppxBundle=Never',
    '-p:UapAppxPackageBuildMode=SideloadOnly',
    '-p:AppxSymbolPackageEnabled=false',
    '-p:DebugSymbols=false',
    '-p:DebugType=None',
    '-p:CopyOutputSymbolsToPublishDirectory=false',
    '-p:IncludeDebugSymbolsProjectOutputGroup=false',
    "-p:AppxPackageDir=$packageDirectory"
)

$package = Get-ChildItem -LiteralPath $msixRoot -Recurse -File |
    Where-Object Extension -in '.msix', '.msixbundle' |
    Sort-Object LastWriteTimeUtc -Descending |
    Select-Object -First 1
if (-not $package) {
    throw "The build completed without producing an MSIX package under $msixRoot"
}

$signature = Get-AuthenticodeSignature -LiteralPath $package.FullName
if ($signature.SignerCertificate.Thumbprint -ne $certificate.Thumbprint) {
    throw 'MSIX signer does not match the selected Darbot Tuner certificate.'
}
if (-not $SkipInstall -and $signature.Status -ne 'Valid') {
    throw "MSIX signature validation failed: $($signature.Status) $($signature.StatusMessage)"
}

$installedPackage = $null
if (-not $SkipInstall) {
    [Environment]::SetEnvironmentVariable('DARBOT_REPOSITORY_ROOT', $repoRoot, [EnvironmentVariableTarget]::User)
    [Environment]::SetEnvironmentVariable('DARBOT_PYTHON', $python, [EnvironmentVariableTarget]::User)

    $existingPackages = @(Get-AppxPackage -Name $packageIdentityName -ErrorAction SilentlyContinue)
    foreach ($existingPackage in $existingPackages) {
        Remove-AppxPackage -Package $existingPackage.PackageFullName -ErrorAction Stop
    }

    Add-AppxPackage -Path $package.FullName -ForceApplicationShutdown -ErrorAction Stop
    $installedPackage = Get-AppxPackage -Name $packageIdentityName -ErrorAction Stop |
        Sort-Object Version -Descending |
        Select-Object -First 1

    if (-not $SkipLaunch) {
        $applicationId = "$($installedPackage.PackageFamilyName)!App"
        Start-Process -FilePath 'explorer.exe' -ArgumentList "shell:AppsFolder\$applicationId"
    }
}

[PSCustomObject]@{
    Package = $package.FullName
    PackageSha256 = (Get-FileHash -LiteralPath $package.FullName -Algorithm SHA256).Hash
    Signature = $signature.Status.ToString()
    CertificateThumbprint = $certificate.Thumbprint
    Installed = [bool]$installedPackage
    InstalledVersion = if ($installedPackage) { $installedPackage.Version.ToString() } else { $null }
    PackageFamilyName = if ($installedPackage) { $installedPackage.PackageFamilyName } else { $null }
} | Format-List
