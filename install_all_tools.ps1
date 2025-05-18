param(
    [string[]]$Tools = @('awesome-canbus','freediag','CarHackingTools','AndrOBD'),
    [switch]$Force = $false
)

# Define repository URLs for each tool
$repoUrls = @{
    'awesome-canbus' = 'https://github.com/iDoka/awesome-canbus'
    'freediag' = 'https://github.com/fenugrec/freediag'
    'CarHackingTools' = 'https://github.com/jgamblin/CarHackingTools'
    'AndrOBD' = 'https://github.com/fr3ts0n/AndrOBD'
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

# Check if git is installed
try {
    $null = git --version
    Write-Host "Git is installed and will be used to clone repositories."
} catch {
    Write-Error "Git is not installed or not in PATH. Please install Git to continue."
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
    $readmePath = Join-Path $toolPath "README.md"

    if (-not (Test-ToolPrerequisites -Tool $tool)) {
        Write-Host "Skipping $tool due to missing prerequisites."
        continue
    }
    $needsCloning = $Force -or -not (Test-Path $readmePath)

    # Validate tool specific prerequisites
    switch ($tool) {
        'AndrOBD' {
            if (-not (Test-Java)) {
                Write-Error 'Java is required for AndrOBD but was not found. Please install Java and retry.'
                continue
            }
        }
        'freediag' {
            if (-not (Test-CMake)) {
                Write-Error 'CMake is required for freediag but was not found. Please install CMake and retry.'
                continue
            }
        }
    }
    
    # Backup any existing darbot folder
    $darbotPath = Join-Path $toolPath "darbot"
    $darbotBackupPath = Join-Path $toolPath "darbot.bak"
    if ((Test-Path $darbotPath) -and $needsCloning) {
        if (Test-Path $darbotBackupPath) {
            Remove-Item -Path $darbotBackupPath -Recurse -Force
        }
        Write-Host "Backing up existing darbot folder for $tool"
        Move-Item -Path $darbotPath -Destination $darbotBackupPath -Force
    }
    
    # Clone or re-clone the repository
    if ($needsCloning) {
        if (Test-Path $toolPath) {
            Write-Host "Repository directory for $tool exists but is incomplete. Removing and re-cloning..."
            Remove-Item -Path $toolPath -Recurse -Force
        }
        
        Write-Host "Cloning $tool repository from $($repoUrls[$tool])..."
        try {
            git clone $repoUrls[$tool] $toolPath
            if (-not $?) {
                Write-Error "Failed to clone $tool repository."
                continue
            }
        } catch {
            Write-Error "Error cloning $tool repository: $_"
            continue
        }
        
        # Restore darbot folder if it was backed up
        if (Test-Path $darbotBackupPath) {
            Write-Host "Restoring darbot folder for $tool"
            if (-not (Test-Path $darbotPath)) {
                New-Item -ItemType Directory -Path $darbotPath -Force | Out-Null
            }
            Copy-Item -Path "$darbotBackupPath\*" -Destination $darbotPath -Recurse -Force
        }
    } else {
        Write-Host "Repository for $tool already exists and appears to be properly cloned."
    }
    
    # Run the setup script if it exists, or create it if it doesn't
    $script = Join-Path $PSScriptRoot "$tool/darbot/setup.ps1"
    if (Test-Path $script) {
        Write-Host "Running $script"
        try {
            & $script
            if ($LASTEXITCODE -ne 0) {
                throw "Setup script exited with code $LASTEXITCODE"
            }
        } catch {
            Write-Warning "Failed to run setup script for $tool: $_"
        }
    } else {
        Write-Host "Setup script not found: $script"
        
        # Create darbot directory and setup.ps1 if they don't exist
        $darbotDir = Join-Path $toolPath "darbot"
        if (-not (Test-Path $darbotDir)) {
            New-Item -ItemType Directory -Path $darbotDir -Force | Out-Null
        }
        
        $setupScript = Join-Path $darbotDir "setup.ps1"
        if (-not (Test-Path $setupScript)) {
            @"
# Auto-generated setup script for $tool
Write-Host "Configuring $tool for Darbot Tuner..."
# Add any tool-specific configuration steps here
"@ | Out-File -FilePath $setupScript -Encoding utf8
            Write-Host "Created default setup script at $setupScript"
        }
    }
    
    # Install dependencies from requirements.txt or DEPENDENCIES.txt if present
    foreach ($depName in 'requirements.txt','DEPENDENCIES.txt') {
        $depFiles = @(
            Join-Path $toolPath $depName,
            Join-Path $toolPath "darbot" $depName
        )
        foreach ($depFile in $depFiles) {
            if (Test-Path $depFile) {
                Write-Host "Installing dependencies for $tool from $depFile"
                try {
                    python -m pip install -r $depFile
                } catch {
                    Write-Warning "Failed to install dependencies from $depFile"
                }
            }
        }
    }
}

# Install Python dependencies if requirements.txt exists
$requirements = Join-Path $PSScriptRoot 'requirements.txt'
if (Test-Path $requirements) {
    Write-Host "Installing Python dependencies from requirements.txt"
    try {
        python -m pip install -r $requirements
    } catch {
        Write-Host "Failed to install Python dependencies. Please ensure Python and pip are installed."
    }
} else {
    Write-Host "requirements.txt not found. Skipping Python dependencies installation."
}

# Run setup.py install if setup.py exists
$setup = Join-Path $PSScriptRoot 'setup.py'
if (Test-Path $setup) {
    Write-Host "Running python setup.py install"
    try {
        python $setup install
    } catch {
        Write-Host "Failed to run setup.py install."
    }
} else {
    Write-Host "setup.py not found. Skipping setup.py install."
}
