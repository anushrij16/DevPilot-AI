$ErrorActionPreference = 'Stop'

$stateRoot = Join-Path $env:LOCALAPPDATA 'DevPilot-AI'
$stateFile = Join-Path $stateRoot 'dev-servers.json'
if (-not (Test-Path $stateFile)) {
    Write-Output 'No DevPilot AI server process record was found.'
    return
}

$entries = @(Get-Content -Path $stateFile -Raw | ConvertFrom-Json)
foreach ($entry in $entries) {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($entry.pid)" -ErrorAction SilentlyContinue
    if ($process -and $process.CommandLine -like "*$($entry.match)*") {
        Stop-Process -Id ([int]$entry.pid) -ErrorAction Stop
        Write-Output "Stopped DevPilot AI process $($entry.pid)."
    }
}
Remove-Item -LiteralPath $stateFile -Force
