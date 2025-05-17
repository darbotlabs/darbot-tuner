# Darbot Tuner – freediag build & install
param(
    [string]$BuildDir = "build",
    [switch]$Rebuild,
    [switch]$SkipBuild
)

Write-Host "`n=== freediag setup ==="
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$src  = Join-Path $root ".."
$build = Join-Path $src $BuildDir
$success = $true

function Need($cmd, $choco) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Warning "$cmd not found.  Install via 'choco install $choco' or equivalent and re-run."
        return $false
    }
    return $true
}

if ($SkipBuild) {
    Write-Host "SkipBuild requested – skipping native compilation."
    return
}

$allPrereqs = (Need "cmake" "cmake") -and (Need "make" "make") -and (Need "gcc" "mingw")
if (-not $allPrereqs) { 
    Write-Host "freediag build prerequisites missing - install CMake, Make, and MinGW (GCC) to build." -ForegroundColor Yellow
    Write-Host "You can install these with: choco install cmake make mingw" -ForegroundColor Cyan
    $success = $false 
}

# Only proceed with build if we have all prerequisites
if ($allPrereqs) {
    if ($Rebuild -and (Test-Path $build)) { Remove-Item $build -Recurse -Force }
    
    if (-not (Test-Path $build)) { New-Item $build -ItemType Directory | Out-Null }
    
    pushd $build
    try {
        Write-Host "Configuring freediag with CMake..."
        $configResult = cmake -G "MinGW Makefiles" -DCMAKE_BUILD_TYPE=Release $src 2>&1
        if ($LASTEXITCODE -ne 0) {
            Write-Error "CMake configuration failed: $configResult"
            $success = $false
        } else {
            Write-Host "Building freediag with Make..."
            $buildResult = cmake --build . --config Release 2>&1
            if ($LASTEXITCODE -ne 0) {
                Write-Error "Build failed: $buildResult"
                $success = $false
            } else {
                Write-Host "freediag built successfully (Release)." -ForegroundColor Green
            }
        }
    } catch {
        Write-Error "freediag build failed: $_"
        $success = $false
    } finally { 
        popd 
    }
}

if ($success) {
    # Try to locate the built scantool binary and output its path
    $exe = Get-ChildItem -Path $build -Recurse -Filter freediag.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $exe) {
        $exe = Get-ChildItem -Path $build -Recurse -Filter freediag -ErrorAction SilentlyContinue | Where-Object { -not $_.PSIsContainer } | Select-Object -First 1
    }
    if ($exe) {
        Write-Host "scantool path: $($exe.FullName)" -ForegroundColor Cyan
    }
    Write-Host "freediag ready.`n" -ForegroundColor Green
} else {
    Write-Host "freediag setup incomplete. See warnings and errors above.`n" -ForegroundColor Yellow
}
# Auto-generated setup script for freediag
Write-Host "Configuring freediag for Darbot Tuner..."
# Add any tool-specific configuration steps here
