$ErrorActionPreference = 'Stop'

$projectRoot = [IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
$stateRoot = Join-Path $env:LOCALAPPDATA 'DevPilot-AI'
$apiPort = if ([string]::IsNullOrWhiteSpace($env:DEVPILOT_API_PORT)) { 8001 } else { [int]$env:DEVPILOT_API_PORT }
$frontendPort = if ([string]::IsNullOrWhiteSpace($env:DEVPILOT_FRONTEND_PORT)) { 5173 } else { [int]$env:DEVPILOT_FRONTEND_PORT }
if ($apiPort -lt 1 -or $apiPort -gt 65535 -or $frontendPort -lt 1 -or $frontendPort -gt 65535 -or $apiPort -eq $frontendPort) {
    throw 'DEVPILOT_API_PORT and DEVPILOT_FRONTEND_PORT must be distinct valid TCP ports.'
}

$stateFile = Join-Path $stateRoot "dev-servers-$apiPort-$frontendPort.json"
$viteCli = Join-Path (Join-Path $projectRoot 'frontend') 'node_modules\vite\bin\vite.js'
if (-not (Test-Path -LiteralPath $stateFile)) {
    Write-Output 'No DevPilot AI process record was found for these ports; no processes were stopped.'
    return
}

try {
    $entries = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
    if ($null -eq $entries) {
        $entries = @()
    }
} catch {
    throw "The DevPilot process state file is invalid and was left untouched: $stateFile"
}

foreach ($entry in $entries) {
    $role = [string]$entry.role
    $port = [int]$entry.port
    $pidToCheck = [int]$entry.pid
    if (
        -not $entry.projectRoot -or
        [IO.Path]::GetFullPath([string]$entry.projectRoot) -ne $projectRoot
    ) {
        Write-Warning "Leaving PID $pidToCheck running because its recorded project root does not match."
        continue
    }
    if ($entry.owned -ne $true) {
        Write-Output "Leaving reused or legacy $role service (PID $pidToCheck) running; this script did not start it."
        continue
    }
    if (
        ($role -eq 'backend' -and $port -ne $apiPort) -or
        ($role -eq 'frontend' -and $port -ne $frontendPort) -or
        $role -notin @('backend', 'frontend')
    ) {
        Write-Warning "Leaving PID $pidToCheck running because its role or port does not match this script configuration."
        continue
    }

    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $pidToCheck" -ErrorAction SilentlyContinue
    if (-not $process) {
        Write-Output "Recorded $role process $pidToCheck is no longer running."
        continue
    }

    $isExpectedProcess = if ($role -eq 'backend') {
        $process.Name -in @('python.exe', 'pythonw.exe') -and
            $process.CommandLine -match '(?i)\s-m\s+uvicorn\s+app\.main:app(?:\s|$)'
    } else {
        $process.Name -eq 'node.exe' -and
            $process.CommandLine.IndexOf($viteCli, [StringComparison]::OrdinalIgnoreCase) -ge 0
    }
    if (-not $isExpectedProcess) {
        Write-Warning "Leaving PID $pidToCheck running because its process identity no longer matches DevPilot AI."
        continue
    }

    $listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
    $listenerPids = @($listeners | Select-Object -ExpandProperty OwningProcess -Unique)
    if (
        @($listeners | Where-Object { $_.LocalAddress -notin @('127.0.0.1', '::1') }).Count -gt 0 -or
        ($listenerPids.Count -gt 0 -and ($listenerPids.Count -ne 1 -or [int]$listenerPids[0] -ne $pidToCheck))
    ) {
        Write-Warning "Leaving PID $pidToCheck running because port $port is now owned by a different process."
        continue
    }

    Stop-Process -Id $pidToCheck -ErrorAction Stop
    Write-Output "Stopped script-owned DevPilot $role process $pidToCheck."
}

Remove-Item -LiteralPath $stateFile -Force
