param(
    [string[]]$Tools = @('awesome-canbus','freediag','CarHackingTools','AndrOBD'),
    [switch]$Force = $false
)

# This script installs all the required tools and dependencies for darbot-tuner
# It clones the required repositories, installs dependencies, and sets up the package

# Repository URLs
$repoUrls = @{
    'awesome-canbus'  = 'https://github.com/iDoka/awesome-canbus'
    'freediag'        = 'https://github.com/fenugrec/freediag'
    'CarHackingTools' = 'https://github.com/jgamblin/CarHackingTools'
    'AndrOBD'         = 'https://github.com/fr3ts0n/AndrOBD'
}

# Validate prerequisites for each tool
function Test-ToolPrerequisites {
    param(
        [string]$Tool
    )

    switch ($Tool) {
        'AndrOBD' {
            try {
                java -version > $null 2>&1
                return $true
            } catch {
                Write-Error 'Java is required for AndrOBD. Please install a JDK or JRE.'
                return $false
            }
        }
        'CarHackingTools' {
            if (-not (Get-Command bash -ErrorAction SilentlyContinue)) {
                Write-Error 'CarHackingTools requires Bash. Please install Bash to continue.'
                return $false
            }
        }
        'freediag' {
            if (-not (Get-Command cmake -ErrorAction SilentlyContinue)) {
                Write-Error 'freediag requires CMake. Install CMake and a C/C++ compiler.'
                return $false
            }
        }
    }

    return $true
}

# Ensure git exists
try {
    git --version | Out-Null
} catch {
    Write-Error 'Git is required but not found in PATH.'
    exit 1
}

# Helper functions to check prerequisites
function Test-Java {
    try {
        java -version > $null 2>&1
        return $true
    } catch {
        return $false
    }
}

function Test-CMake {
    try {
        cmake --version > $null 2>&1
        return $true
    } catch {
        return $false
    }
}

foreach ($tool in $Tools) {
    $toolPath = Join-Path $PSScriptRoot $tool
    $readmePath = Join-Path $toolPath 'README.md'
    $needsClone = $Force -or -not (Test-Path $readmePath)

    # Backup existing darbot folder
    $darbotPath = Join-Path $toolPath 'darbot'
    $darbotBackup = Join-Path $toolPath 'darbot.bak'
    if ($needsClone -and (Test-Path $darbotPath)) {
        if (Test-Path $darbotBackup) { Remove-Item $darbotBackup -Recurse -Force }
        Write-Host "Backing up existing darbot folder for $tool"
        Move-Item $darbotPath $darbotBackup -Force
    }

    if ($needsClone) {
        if (Test-Path $toolPath) { Remove-Item $toolPath -Recurse -Force }
        Write-Host "Cloning $tool from $($repoUrls[$tool])..."
        try {
            git clone $repoUrls[$tool] $toolPath
        } catch {
            Write-Error "Failed to clone $tool : $_"
            continue
        }
        if (Test-Path $darbotBackup) {
            Write-Host "Restoring darbot folder for $tool"
            New-Item -ItemType Directory -Path $darbotPath -Force | Out-Null
            Copy-Item "$darbotBackup/*" $darbotPath -Recurse -Force
        }
    } else {
        Write-Host "$tool repository already present."
    }    # Install tool specific dependencies
    $reqFiles = @(
        (Join-Path $toolPath 'requirements.txt'),
        (Join-Path $toolPath 'DEPENDENCIES.txt'),
        (Join-Path $toolPath 'darbot/requirements.txt'),
        (Join-Path $toolPath 'darbot/DEPENDENCIES.txt')
    )
    foreach ($req in $reqFiles) {
        if (Test-Path $req) {
            Write-Host "Installing dependencies from $req"
            try {
                python -m pip install -r $req
                if ($LASTEXITCODE -ne 0) { Write-Warning "pip install returned $LASTEXITCODE" }
            } catch {
                Write-Warning "Failed to install dependencies from $req : $_"
            }
        }
    }

    # Run setup script if available
    $setupScript = Join-Path $toolPath 'darbot/setup.ps1'
    if (Test-Path $setupScript) {
        Write-Host "Running $setupScript"
        try {
            & $setupScript
            if ($LASTEXITCODE -ne 0) {
                Write-Warning "$tool setup script exited with code $LASTEXITCODE"
            }
        } catch {
            Write-Warning "Error running setup for $tool : $_"
        }
    } else {
        Write-Host "Setup script not found for $tool"
    }
}

# Install root Python dependencies
$rootReq = Join-Path $PSScriptRoot 'requirements.txt'
if (Test-Path $rootReq) {
    Write-Host 'Installing root Python requirements...'
    try {
        python -m pip install -r $rootReq
    } catch {
        Write-Warning 'Failed to install root Python dependencies.'
    }
}

# Install the package via setup.py
$setup = Join-Path $PSScriptRoot 'setup.py'
if (Test-Path $setup) {
    Write-Host 'Running setup.py install'
    try {
        python $setup install
    } catch {
        Write-Warning 'setup.py install failed.'
    }
}
