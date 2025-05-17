# Darbot Tuner – awesome-canbus bootstrap
param([switch]$Force)

Write-Host "`n=== awesome-canbus setup ==="
$success = $true

# Nothing to build – the repo is a curated CAN-bus reference list.
# Just ensure README.md is readily accessible from VS Code.
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $root ".."
$readme = Join-Path $src "README.md"

# Check if README.md exists
if (-not (Test-Path $readme)) {
    Write-Warning "README.md not found. Repository may not be correctly cloned."
    $success = $false
}

$readmeUrl = Join-Path $root "..\README.url"
if ((-not (Test-Path $readmeUrl)) -or $Force) {
    "https://github.com/iDoka/awesome-canbus/blob/master/README.md" |
        Out-File -Encoding utf8 $readmeUrl
    Write-Host "Created README.url → GitHub README"
}

if ($success) {
    Write-Host "awesome-canbus ready.`n" -ForegroundColor Green
} else {
    Write-Host "awesome-canbus setup incomplete. See warnings above.`n" -ForegroundColor Yellow
}
# Auto-generated setup script for awesome-canbus
Write-Host "Configuring awesome-canbus for Darbot Tuner..."
# Add any tool-specific configuration steps here
