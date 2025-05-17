<#
.SYNOPSIS
Tests if Darbot Tuner components are installed correctly.

.DESCRIPTION
This script checks if all dependencies and repositories required by Darbot Tuner
are installed and configured correctly.
#>

# Set strict mode to catch errors
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoBaseDir = $PSScriptRoot

# Create a test results object
$testResults = @{
    "Python Dependencies" = @{
        "Status" = "Not checked"
        "Details" = ""
    }
    "Darbot Tuner Package" = @{
        "Status" = "Not checked"
        "Details" = ""
    }
    "AndrOBD Repository" = @{
        "Status" = "Not checked"
        "Details" = ""
    }
    "Freediag Repository" = @{
        "Status" = "Not checked"
        "Details" = ""
    }
    "CarHackingTools Repository" = @{
        "Status" = "Not checked"
        "Details" = ""
    }
    "Awesome-CANBUS Repository" = @{
        "Status" = "Not checked"
        "Details" = ""
    }
    "Freediag Binary" = @{
        "Status" = "Not checked"
        "Details" = ""
    }
    "AndrOBD JAR" = @{
        "Status" = "Not checked"
        "Details" = ""
    }
    "CarHackingTools Scripts" = @{
        "Status" = "Not checked"
        "Details" = ""
    }
}

# ANSI color codes for rich output
$Green = [char]27 + "[32m"
$Red = [char]27 + "[31m"
$Yellow = [char]27 + "[33m"
$Reset = [char]27 + "[0m"

# Function to check if Python package is installed
function Test-PythonPackage {
    param (
        [string]$PackageName
    )
    
    try {
        $output = python -c "import $PackageName; print('Package found')" 2>&1
        if ($output -like "*Package found*") {
            return $true
        }
        return $false
    } catch {
        return $false
    }
}

# Check Python dependencies
Write-Host "Testing Python dependencies..." -NoNewline
try {
    # Check if requests package is installed
    if (Test-PythonPackage -PackageName "requests") {
        $testResults["Python Dependencies"]["Status"] = "PASS"
        $testResults["Python Dependencies"]["Details"] = "Required packages are installed"
        Write-Host " ${Green}PASS${Reset}"
    } else {
        $testResults["Python Dependencies"]["Status"] = "FAIL"
        $testResults["Python Dependencies"]["Details"] = "requests package is not installed"
        Write-Host " ${Red}FAIL${Reset}"
    }
} catch {
    $testResults["Python Dependencies"]["Status"] = "ERROR"
    $testResults["Python Dependencies"]["Details"] = $_.Exception.Message
    Write-Host " ${Red}ERROR${Reset}"
}

# Check if Darbot Tuner package is installed
Write-Host "Testing Darbot Tuner package installation..." -NoNewline
try {
    # Check if darbot_tuner package is installed
    if (Test-PythonPackage -PackageName "darbot_tuner") {
        $testResults["Darbot Tuner Package"]["Status"] = "PASS"
        $testResults["Darbot Tuner Package"]["Details"] = "Package is installed"
        Write-Host " ${Green}PASS${Reset}"
    } else {
        $testResults["Darbot Tuner Package"]["Status"] = "FAIL"
        $testResults["Darbot Tuner Package"]["Details"] = "darbot_tuner package is not installed"
        Write-Host " ${Red}FAIL${Reset}"
    }
} catch {
    $testResults["Darbot Tuner Package"]["Status"] = "ERROR"
    $testResults["Darbot Tuner Package"]["Details"] = $_.Exception.Message
    Write-Host " ${Red}ERROR${Reset}"
}

# Test for each external repo
$repos = @(
    @{
        Name = "AndrOBD Repository"
        Path = Join-Path $repoBaseDir "AndrOBD"
        RepoUrl = "https://github.com/fr3ts0n/AndrOBD"
        KeyFile = "README.md"  # Most repositories have a README
    },
    @{
        Name = "Freediag Repository"
        Path = Join-Path $repoBaseDir "freediag"
        RepoUrl = "https://github.com/fenugrec/freediag"
        KeyFile = "README.md"
    },
    @{
        Name = "CarHackingTools Repository"
        Path = Join-Path $repoBaseDir "CarHackingTools"
        RepoUrl = "https://github.com/jgamblin/CarHackingTools"
        KeyFile = "README.md"
    },
    @{
        Name = "Awesome-CANBUS Repository"
        Path = Join-Path $repoBaseDir "awesome-canbus"
        RepoUrl = "https://github.com/iDoka/awesome-canbus"
        KeyFile = "README.md"
    }
)

foreach ($repo in $repos) {
    Write-Host "Testing $($repo.Name)..." -NoNewline
    
    # Check if repo directory exists
    if (Test-Path $repo.Path) {
        # Check if a key file exists to confirm proper cloning
        $keyFilePath = Join-Path $repo.Path $repo.KeyFile
        if (Test-Path $keyFilePath) {
            $testResults[$repo.Name]["Status"] = "PASS"
            $testResults[$repo.Name]["Details"] = "Repository is properly cloned"
            Write-Host " ${Green}PASS${Reset}"
        } else {
            $testResults[$repo.Name]["Status"] = "WARNING"
            $testResults[$repo.Name]["Details"] = "Repository directory exists but key file not found. Consider re-cloning from $($repo.RepoUrl)"
            Write-Host " ${Yellow}WARNING${Reset}"
        }
    } else {
        $testResults[$repo.Name]["Status"] = "FAIL"
        $testResults[$repo.Name]["Details"] = "Repository is not found. Clone from $($repo.RepoUrl)"
        Write-Host " ${Red}FAIL${Reset}"
    }
}

# Additional checks for built artifacts
Write-Host "Testing freediag binary..." -NoNewline
$freediagDir = Join-Path $repoBaseDir 'freediag'
if (Test-Path $freediagDir) {
    $freediagBin = Get-ChildItem -Path $freediagDir -Recurse -Filter 'freediag*' -ErrorAction SilentlyContinue |
        Where-Object { -not $_.PSIsContainer -and ($_.Name -match '^freediag(\.exe)?$') } |
        Select-Object -First 1
    if ($freediagBin) {
        $testResults['Freediag Binary']['Status'] = 'PASS'
        $testResults['Freediag Binary']['Details'] = "Found $($freediagBin.FullName)"
        Write-Host " ${Green}PASS${Reset}"
    } else {
        $testResults['Freediag Binary']['Status'] = 'FAIL'
        $testResults['Freediag Binary']['Details'] = 'Binary not found. Run freediag/darbot/setup.ps1.'
        Write-Host " ${Red}FAIL${Reset}"
    }
} else {
    $testResults['Freediag Binary']['Status'] = 'FAIL'
    $testResults['Freediag Binary']['Details'] = 'freediag repository missing.'
    Write-Host " ${Red}FAIL${Reset}"
}

Write-Host "Testing AndrOBD JAR..." -NoNewline
$andDir = Join-Path $repoBaseDir 'AndrOBD'
if (Test-Path $andDir) {
    $jar = Get-ChildItem -Path $andDir -Recurse -Include *.jar -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match 'build' -and $_.FullName -notmatch 'wrapper' } |
        Select-Object -First 1
    if ($jar) {
        $testResults['AndrOBD JAR']['Status'] = 'PASS'
        $testResults['AndrOBD JAR']['Details'] = "Found $($jar.FullName)"
        Write-Host " ${Green}PASS${Reset}"
    } else {
        $testResults['AndrOBD JAR']['Status'] = 'FAIL'
        $testResults['AndrOBD JAR']['Details'] = 'JAR not found. Run AndrOBD/darbot/setup.ps1.'
        Write-Host " ${Red}FAIL${Reset}"
    }
} else {
    $testResults['AndrOBD JAR']['Status'] = 'FAIL'
    $testResults['AndrOBD JAR']['Details'] = 'AndrOBD repository missing.'
    Write-Host " ${Red}FAIL${Reset}"
}

Write-Host "Testing CarHackingTools scripts..." -NoNewline
$chtDir = Join-Path $repoBaseDir 'CarHackingTools'
if (Test-Path $chtDir) {
    $scriptFile = Get-ChildItem -Path $chtDir -Recurse -Include *.py -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if ($scriptFile) {
        $testResults['CarHackingTools Scripts']['Status'] = 'PASS'
        $testResults['CarHackingTools Scripts']['Details'] = "Found $($scriptFile.FullName)"
        Write-Host " ${Green}PASS${Reset}"
    } else {
        $testResults['CarHackingTools Scripts']['Status'] = 'FAIL'
        $testResults['CarHackingTools Scripts']['Details'] = 'No Python scripts found.'
        Write-Host " ${Red}FAIL${Reset}"
    }
} else {
    $testResults['CarHackingTools Scripts']['Status'] = 'FAIL'
    $testResults['CarHackingTools Scripts']['Details'] = 'CarHackingTools repository missing.'
    Write-Host " ${Red}FAIL${Reset}"
}

# Try to execute a simple darbot_tuner operation
Write-Host "Testing Darbot Tuner functionality..." -NoNewline
try {
    $script = @"
import logging
import darbot_tuner
tuner = darbot_tuner.DarbotTuner()
print('Initialized DarbotTuner successfully')
"@
    $output = python -c $script 2>&1
    if ($output -like "*Initialized DarbotTuner successfully*") {
        Write-Host " ${Green}PASS${Reset}"
    } else {
        Write-Host " ${Red}FAIL${Reset}"
        Write-Host "Output: $output"
    }
} catch {
    Write-Host " ${Red}ERROR${Reset}"
    Write-Host "Error: $_"
}

# Display test summary
Write-Host "`nTest Results Summary:"
Write-Host "======================"

foreach ($key in $testResults.Keys) {
    $status = $testResults[$key]["Status"]
    $details = $testResults[$key]["Details"]
    
    switch ($status) {
        "PASS" { $color = $Green }
        "FAIL" { $color = $Red }
        "WARNING" { $color = $Yellow }
        "ERROR" { $color = $Red }
        default { $color = $Reset }
    }
    
    Write-Host "$key : ${color}${status}${Reset}"
    Write-Host "  $details"
}

# Provide a final summary
$passCount = @($testResults.Values | Where-Object { $_["Status"] -eq "PASS" }).Count
$warnCount = @($testResults.Values | Where-Object { $_["Status"] -eq "WARNING" }).Count
$failCount = @($testResults.Values | Where-Object { $_["Status"] -eq "FAIL" -or $_["Status"] -eq "ERROR" }).Count
$totalCount = $testResults.Count

Write-Host "`nOverall status: " -NoNewline
if ($failCount -gt 0) {
    Write-Host "${Red}$passCount/$totalCount tests passed. $failCount failed, $warnCount warnings.${Reset}"
    Write-Host "Please fix the issues reported above before using Darbot Tuner."
} elseif ($warnCount -gt 0) {
    Write-Host "${Yellow}$passCount/$totalCount tests passed with $warnCount warnings.${Reset}"
    Write-Host "Darbot Tuner may work, but some components might have issues."
} else {
    Write-Host "${Green}$passCount/$totalCount tests passed successfully!${Reset}"
    Write-Host "Darbot Tuner is installed and configured correctly."
}
