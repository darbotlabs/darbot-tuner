# Darbot Tuner – AndrOBD headless build (desktop JAR + Android APK)
param(
    [switch]$SkipAndroid,
    [switch]$Clean
)

Write-Host "`n=== AndrOBD setup ==="
$root   = Split-Path -Parent $MyInvocation.MyCommand.Path
$src    = Join-Path $root ".."
$gradle = Join-Path $src "gradlew.bat"
$success = $true

# Check for Java
$javaInstalled = Get-Command java -ErrorAction SilentlyContinue
if (-not $javaInstalled) {
    Write-Warning "Java JDK is required but not found. Install JDK 11 or newer."
    Write-Host "Download JDK from: https://adoptium.net/" -ForegroundColor Cyan
    $success = $false
}

if (-not (Test-Path $gradle)) {
    Write-Warning "gradlew.bat not found – ensure repo is complete."
    $success = $false
    Write-Host "AndrOBD setup incomplete. See warnings above.`n" -ForegroundColor Yellow
    return
}

if ($Clean -and $success) { 
    Write-Host "Cleaning previous builds..."
    & $gradle clean
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "Failed to clean previous builds."
    }
}

if ($success) {
    Write-Host "`nBuilding desktop (Swing) JAR..."
    & $gradle :library:jar
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Failed to build desktop JAR."
        $success = $false
    }

    if ($success) {
        Write-Host "Preparing headless JAR..."
        $desktopJar = Join-Path $src "library\build\libs\library.jar"
        $headlessJar = Join-Path $src "library\build\libs\androbd-headless.jar"
        if (Test-Path $desktopJar) {
            Copy-Item $desktopJar $headlessJar -Force
            Write-Host "Headless JAR created at $headlessJar"
        } else {
            Write-Warning "Desktop JAR not found; cannot create headless JAR"
            $success = $false
        }
    }

    if (-not $SkipAndroid) {
        Write-Host "`nChecking Android SDK environment..."
        $androidHome = $env:ANDROID_HOME -or $env:ANDROID_SDK_ROOT
        if (-not $androidHome) {
            Write-Warning "Android SDK not found. Set ANDROID_HOME or ANDROID_SDK_ROOT environment variable."
            Write-Host "Download Android SDK from: https://developer.android.com/studio" -ForegroundColor Cyan
            Write-Host "Skipping Android build." -ForegroundColor Yellow
        } else {
            Write-Host "`nBuilding Android APK..."
            & $gradle :androbd:assembleDebug
            if ($LASTEXITCODE -ne 0) {
                Write-Error "Failed to build Android APK."
                $success = $false
            }
        }
    }

    if ($success) {
        Write-Host "`nArtifacts:"
        $artifacts = Get-ChildItem -Recurse -Include *.jar,*.apk $src\library\build,$src\androbd\build -ErrorAction SilentlyContinue
        if ($artifacts) {
            $artifacts | Select-Object -Expand FullName
        } else {
            Write-Warning "No build artifacts found."
            $success = $false
        }
    }
}

if ($success) {
    Write-Host "AndrOBD ready.`n" -ForegroundColor Green
} else {
    Write-Host "AndrOBD setup incomplete. See warnings and errors above.`n" -ForegroundColor Yellow
}
# Auto-generated setup script for AndrOBD
Write-Host "Configuring AndrOBD for Darbot Tuner..."
# Add any tool-specific configuration steps here
