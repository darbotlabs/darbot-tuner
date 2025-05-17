param(
    [string[]]$Tools = @('awesome-canbus','freediag','CarHackingTools','AndrOBD')
)

foreach ($tool in $Tools) {
    $script = Join-Path $PSScriptRoot "$tool/darbot/setup.ps1"
    if (Test-Path $script) {
        Write-Host "Running $script"
        & $script
    } else {
        Write-Host "Script not found: $script"
    }
}
