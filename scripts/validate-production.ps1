[CmdletBinding()]
param(
    [string]$RepoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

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

foreach ($module in @(
    @{ Name = 'PSScriptAnalyzer'; MinimumVersion = '1.25.0' },
    @{ Name = 'Pester'; MinimumVersion = '6.2.0' }
)) {
    if (-not (Get-Module -ListAvailable -Name $module.Name |
        Where-Object Version -ge ([version]$module.MinimumVersion))) {
        throw "$($module.Name) $($module.MinimumVersion) or newer is required."
    }
}

$python = (Get-Command python -ErrorAction Stop).Source
$node = (Get-Command node -ErrorAction Stop).Source
$npm = (Get-Command npm -ErrorAction Stop).Source
$git = (Get-Command git -ErrorAction Stop).Source

Push-Location $RepoRoot
try {
    Invoke-CheckedCommand $python @('-m', 'black', '--check', 'darbot_tuner', 'setup.py')
    Invoke-CheckedCommand $python @('-m', 'ruff', 'check', 'darbot_tuner', 'setup.py')
    Invoke-CheckedCommand $python @('-m', 'flake8', 'darbot_tuner', 'setup.py')
    Invoke-CheckedCommand $python @('-m', 'compileall', '-q', 'darbot_tuner', 'setup.py')

    Invoke-CheckedCommand $npm @('ci', '--ignore-scripts', '--no-audit', '--no-fund')
    Invoke-CheckedCommand $npm @('run', 'lint:js')
    Invoke-CheckedCommand $node @('--check', 'darbot_tuner/web_app/static/script.js')
    Invoke-CheckedCommand $node @('--check', 'darbot_tuner/web_app/static/telemetry-bindings.js')

    Import-Module PSScriptAnalyzer -MinimumVersion 1.25.0
    $scriptFindings = @(Invoke-ScriptAnalyzer `
        -Path (Join-Path $RepoRoot 'scripts') `
        -Recurse `
        -Severity Warning, Error)
    if ($scriptFindings.Count -gt 0) {
        $scriptFindings |
            Select-Object ScriptName, RuleName, Severity, Line, Column, Message |
            Format-Table -Wrap -AutoSize
        throw "PSScriptAnalyzer reported $($scriptFindings.Count) finding(s)."
    }

    foreach ($jsonPath in @(
        'mcp.json',
        'darbot_tuner/mcp.json',
        'darbot_tuner/web_app/reference/canbus.json',
        'package.json',
        'package-lock.json'
    )) {
        Get-Content -LiteralPath (Join-Path $RepoRoot $jsonPath) -Raw |
            ConvertFrom-Json -AsHashtable | Out-Null
    }
    Invoke-CheckedCommand $python @(
        '-c',
        'from pathlib import Path; import yaml; [yaml.safe_load(path.read_text(encoding="utf-8")) for path in Path(".github/workflows").glob("*.yml")]'
    )
    [xml](Get-Content -LiteralPath (Join-Path $RepoRoot 'DarbotTuner.WinUI/Package.appxmanifest') -Raw) | Out-Null
    [xml](Get-Content -LiteralPath (Join-Path $RepoRoot 'DarbotTuner.WinUI/DarbotTuner.WinUI.csproj') -Raw) | Out-Null

    Import-Module Pester -MinimumVersion 6.2.0
    $container = New-PesterContainer -ScriptBlock {
        param($Root)
        $null = $Root

        Describe 'Darbot Tuner production contracts' {
            It 'parses the build install launch script' {
                $installerPath = Join-Path $Root 'scripts/build-install-winui.ps1'
                $tokens = $null
                $parseErrors = $null
                [System.Management.Automation.Language.Parser]::ParseFile(
                    $installerPath,
                    [ref]$tokens,
                    [ref]$parseErrors
                ) | Out-Null
                $parseErrors.Count | Should -Be 0
            }
            It 'guards cleanup paths and supports ShouldProcess' {
                $installerSource = Get-Content -LiteralPath (Join-Path $Root 'scripts/build-install-winui.ps1') -Raw
                $installerSource | Should -Match 'Assert-PathInsideRepository'
                $installerSource | Should -Match 'SupportsShouldProcess'
            }
            It 'enforces warning-free symbol-free publishing' {
                $installerSource = Get-Content -LiteralPath (Join-Path $Root 'scripts/build-install-winui.ps1') -Raw
                [xml]$project = Get-Content -LiteralPath (Join-Path $Root 'DarbotTuner.WinUI/DarbotTuner.WinUI.csproj') -Raw
                $installerSource | Should -Match "'-warnaserror'"
                $installerSource | Should -Match 'IncludeDebugSymbolsProjectOutputGroup=false'
                $project.Project.PropertyGroup.TreatWarningsAsErrors | Should -Be 'true'
                $project.Project.PropertyGroup.DebugType | Should -Be 'None'
            }
            It 'uses explicit MSIX signing and install-only machine trust' {
                $installerSource = Get-Content -LiteralPath (Join-Path $Root 'scripts/build-install-winui.ps1') -Raw
                $installerSource | Should -Match 'PackageCertificateThumbprint'
                $installerSource | Should -Match 'Cert:\\LocalMachine\\TrustedPeople'
                $installerSource | Should -Match 'if \(-not \$SkipInstall\)'
            }
            It 'keeps all active versions at 0.4.0' {
                [xml]$project = Get-Content -LiteralPath (Join-Path $Root 'DarbotTuner.WinUI/DarbotTuner.WinUI.csproj') -Raw
                [xml]$manifest = Get-Content -LiteralPath (Join-Path $Root 'DarbotTuner.WinUI/Package.appxmanifest') -Raw
                $rootMcp = Get-Content -LiteralPath (Join-Path $Root 'mcp.json') -Raw | ConvertFrom-Json
                $packageMcp = Get-Content -LiteralPath (Join-Path $Root 'darbot_tuner/mcp.json') -Raw | ConvertFrom-Json
                $project.Project.PropertyGroup.Version | Should -Be '0.4.0'
                $manifest.Package.Identity.Version | Should -Be '0.4.0.0'
                $rootMcp.version | Should -Be '0.4.0'
                $packageMcp.version | Should -Be '0.4.0'
            }
            It 'ships nonempty required Windows assets' {
                foreach ($name in 'Square44x44Logo.png', 'Square150x150Logo.png', 'StoreLogo.png') {
                    $assetPath = Join-Path $Root ('DarbotTuner.WinUI/Assets/' + $name)
                    (Get-Item -LiteralPath $assetPath).Length | Should -BeGreaterThan 0
                }
            }
            It 'contains every requested real dashboard profile' {
                $dashboard = Get-Content -LiteralPath (Join-Path $Root 'darbot_tuner/web_app/index.html') -Raw
                foreach ($dashboardProfile in 'daily', 'dyno', 'data-logging', 'racing', 'towing', 'baja') {
                    $needle = 'value="' + $dashboardProfile + '"'
                    $dashboard | Should -Match ([regex]::Escape($needle))
                }
            }
            It 'contains reproducible lint and Docker configuration' {
                Test-Path -LiteralPath (Join-Path $Root 'setup.cfg') | Should -BeTrue
                Test-Path -LiteralPath (Join-Path $Root 'eslint.config.mjs') | Should -BeTrue
                Test-Path -LiteralPath (Join-Path $Root 'package-lock.json') | Should -BeTrue
            }
        }
    } -Data @{ Root = $RepoRoot }

    $pesterConfig = New-PesterConfiguration
    $pesterConfig.Run.Container = $container
    $pesterConfig.Run.PassThru = $true
    $pesterConfig.Output.Verbosity = 'Detailed'
    $pesterResult = Invoke-Pester -Configuration $pesterConfig
    if ($pesterResult.FailedCount -gt 0) {
        throw "Pester reported $($pesterResult.FailedCount) failed production contract(s)."
    }

    Invoke-CheckedCommand $git @('diff', '--check')
} finally {
    Pop-Location
}

Write-Output 'Production validation completed successfully.'
