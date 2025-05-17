# Darbot Tuner – CarHackingTools bootstrap
param(
    [switch]$UpdatePip,
    [switch]$Force
)

Write-Host "`n=== CarHackingTools setup ==="
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$src  = Join-Path $root ".."
$success = $true

# Read package list from requirements.txt if present
$reqFile = Join-Path $root 'requirements.txt'
if (Test-Path $reqFile) {
    $pkgs = Get-Content $reqFile | Where-Object { $_ -and ($_ -notmatch '^#') }
} else {
    # ── Minimal set of Python helpers used by MiscScripts ──
    $pkgs = @('requests','pyserial','python-can','cantools','prettytable')
}

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Warning "Python is required.  Install Python3 and ensure it is on PATH."
    return
}

if ($UpdatePip) {
    Write-Host "Updating pip, setuptools, and wheel..."
    pip install --upgrade pip setuptools wheel
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "Failed to update pip. Continuing with installation."
    }
}

$failedPackages = @()

foreach ($p in $pkgs) { 
    Write-Host "Installing $p..."
    pip install $p
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "Failed to install $p"
        $failedPackages += $p
        $success = $false
    }
}

if ($failedPackages.Count -gt 0) {
    Write-Host "The following packages failed to install: $($failedPackages -join ', ')" -ForegroundColor Yellow
    Write-Host "Try running with -UpdatePip or installing them manually: pip install $($failedPackages -join ' ')" -ForegroundColor Cyan
}

# Add repository root to user's PYTHONPATH for ad-hoc scripts
$envFile = "$env:USERPROFILE\carhackingtools.env"
"set PYTHONPATH=`"$src`"" | Out-File -Encoding ascii $envFile
Write-Host "Wrote $envFile – call 'cmd /k $envFile' to start a shell with PYTHONPATH."

if ($success) {
    Write-Host "CarHackingTools ready.`n" -ForegroundColor Green
} else {
    Write-Host "CarHackingTools setup incomplete. See warnings above.`n" -ForegroundColor Yellow
}
