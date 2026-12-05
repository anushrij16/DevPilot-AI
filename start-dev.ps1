$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendRoot = Join-Path $projectRoot 'backend'
$frontendRoot = Join-Path $projectRoot 'frontend'
$stateRoot = Join-Path $env:LOCALAPPDATA 'DevPilot-AI'
$stateFile = Join-Path $stateRoot 'dev-servers.json'
$apiOutLog = Join-Path $stateRoot 'backend.out.log'
$apiErrorLog = Join-Path $stateRoot 'backend.err.log'
$frontendOutLog = Join-Path $stateRoot 'frontend.out.log'
$frontendErrorLog = Join-Path $stateRoot 'frontend.err.log'

foreach ($port in @(8000, 5173)) {
    $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($listener) {
        throw "Port $port is already in use. Stop that process before starting DevPilot AI."
    }
}

$localPython = Join-Path $backendRoot '.venv\Scripts\python.exe'
if (Test-Path $localPython) {
    $python = $localPython
} else {
    $python = (Get-Command python.exe -ErrorAction Stop).Source
}
$node = (Get-Command node.exe -ErrorAction Stop).Source
$viteCli = Join-Path $frontendRoot 'node_modules\vite\bin\vite.js'
if (-not (Test-Path $viteCli)) {
    throw 'Frontend dependencies are missing. Run npm ci in the frontend directory first.'
}

New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
$backend = Start-Process -FilePath $python `
    -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000') `
    -WorkingDirectory $backendRoot -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $apiOutLog -RedirectStandardError $apiErrorLog
$frontend = Start-Process -FilePath $node `
    -ArgumentList "`"$viteCli`" --host 127.0.0.1 --port 5173 --strictPort" `
    -WorkingDirectory $frontendRoot -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $frontendOutLog -RedirectStandardError $frontendErrorLog

ConvertTo-Json -InputObject @(
    @{ pid = $backend.Id; match = 'uvicorn app.main:app' },
    @{ pid = $frontend.Id; match = 'node_modules\vite\bin\vite.js' }
) | Set-Content -Path $stateFile -Encoding ascii

$apiReady = $false
$frontendReady = $false
for ($attempt = 0; $attempt -lt 40; $attempt++) {
    if (-not $apiReady) {
        try {
            $null = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/v1/health' -TimeoutSec 2
            $apiReady = $true
        } catch {
            if (-not (Get-Process -Id $backend.Id -ErrorAction SilentlyContinue)) {
                throw "Backend exited during startup. Review $apiOutLog and $apiErrorLog"
            }
        }
    }
    if (-not $frontendReady) {
        try {
            $null = Invoke-WebRequest -Uri 'http://127.0.0.1:5173/' -TimeoutSec 2
            $frontendReady = $true
        } catch {
            if (-not (Get-Process -Id $frontend.Id -ErrorAction SilentlyContinue)) {
                throw "Frontend exited during startup. Review $frontendOutLog and $frontendErrorLog"
            }
        }
    }
    if ($apiReady -and $frontendReady) { break }
    Start-Sleep -Seconds 1
}

if (-not $apiReady -or -not $frontendReady) {
    throw "DevPilot AI did not become ready. Review logs in $stateRoot"
}

Write-Output 'DevPilot AI is running locally:'
Write-Output '  Frontend: http://127.0.0.1:5173/'
Write-Output '  Backend:  http://127.0.0.1:8000/'
Write-Output '  Stop:     .\stop-dev.ps1'
