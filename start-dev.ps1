$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendRoot = Join-Path $projectRoot 'backend'
$frontendRoot = Join-Path $projectRoot 'frontend'
$stateRoot = Join-Path $env:LOCALAPPDATA 'DevPilot-AI'
$apiPort = if ([string]::IsNullOrWhiteSpace($env:DEVPILOT_API_PORT)) { 8000 } else { [int]$env:DEVPILOT_API_PORT }
$frontendPort = if ([string]::IsNullOrWhiteSpace($env:DEVPILOT_FRONTEND_PORT)) { 5173 } else { [int]$env:DEVPILOT_FRONTEND_PORT }
if ($apiPort -lt 1 -or $apiPort -gt 65535 -or $frontendPort -lt 1 -or $frontendPort -gt 65535 -or $apiPort -eq $frontendPort) {
    throw 'DEVPILOT_API_PORT and DEVPILOT_FRONTEND_PORT must be distinct valid TCP ports.'
}

$apiBaseUrl = $env:VITE_API_BASE_URL
if ([string]::IsNullOrWhiteSpace($apiBaseUrl)) {
    $apiBaseUrl = "http://127.0.0.1:$apiPort/api/v1"
}
try {
    $apiUri = [Uri]$apiBaseUrl
} catch {
    throw 'VITE_API_BASE_URL must be a valid loopback API URL.'
}
if (
    ($apiUri.Host -ne '127.0.0.1' -and $apiUri.Host -ne 'localhost') -or
    $apiUri.AbsolutePath.TrimEnd('/') -ne '/api/v1' -or
    $apiUri.UserInfo -or $apiUri.Query -or $apiUri.Fragment
) {
    throw 'VITE_API_BASE_URL must target the loopback /api/v1 endpoint.'
}

$isDefaultPorts = $apiPort -eq 8000 -and $frontendPort -eq 5173
if ($isDefaultPorts) {
    $stateFile = Join-Path $stateRoot 'dev-servers.json'
    $apiOutLog = Join-Path $stateRoot 'backend.out.log'
    $apiErrorLog = Join-Path $stateRoot 'backend.err.log'
    $frontendOutLog = Join-Path $stateRoot 'frontend.out.log'
    $frontendErrorLog = Join-Path $stateRoot 'frontend.err.log'
} else {
    $stateFile = Join-Path $stateRoot "dev-servers-$apiPort-$frontendPort.json"
    $apiOutLog = Join-Path $stateRoot "backend-$apiPort.out.log"
    $apiErrorLog = Join-Path $stateRoot "backend-$apiPort.err.log"
    $frontendOutLog = Join-Path $stateRoot "frontend-$frontendPort.out.log"
    $frontendErrorLog = Join-Path $stateRoot "frontend-$frontendPort.err.log"
}

foreach ($port in @($apiPort, $frontendPort)) {
    $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($listener) {
        throw "Port $port is already in use. Stop that process before starting DevPilot AI."
    }
}
$runningVite = @(
    Get-CimInstance Win32_Process |
        Where-Object {
            $_.Name -eq 'node.exe' -and
            $_.CommandLine -like '*vite*' -and
            $_.CommandLine.IndexOf($frontendRoot, [StringComparison]::OrdinalIgnoreCase) -ge 0
        }
)
if ($runningVite.Count -gt 0) {
    throw "A Vite development process for this project is already running (PID $($runningVite[0].ProcessId)). Stop it before starting another instance."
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
$corsOrigins = $env:CORS_ORIGINS
if ([string]::IsNullOrWhiteSpace($corsOrigins)) {
    $envFile = Join-Path $projectRoot '.env'
    if (Test-Path -LiteralPath $envFile) {
        $corsLine = Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^\s*CORS_ORIGINS\s*=' } | Select-Object -First 1
        if ($corsLine) {
            $corsOrigins = ($corsLine -split '=', 2)[1].Trim()
        }
    }
}
if ([string]::IsNullOrWhiteSpace($corsOrigins)) {
    $corsOrigins = 'http://localhost:5173,http://localhost:8080,http://127.0.0.1:5173,http://127.0.0.1:8080'
}
$originList = @($corsOrigins -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
foreach ($origin in @("http://localhost:$frontendPort", "http://127.0.0.1:$frontendPort")) {
    if ($originList -notcontains $origin) {
        $originList += $origin
    }
}
$effectiveCorsOrigins = $originList -join ','
$previousCorsOrigins = $env:CORS_ORIGINS
$env:CORS_ORIGINS = $effectiveCorsOrigins
try {
    $backend = Start-Process -FilePath $python `
        -ArgumentList @('-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', "$apiPort") `
        -WorkingDirectory $backendRoot -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput $apiOutLog -RedirectStandardError $apiErrorLog
} finally {
    if ($null -eq $previousCorsOrigins) {
        Remove-Item Env:CORS_ORIGINS -ErrorAction SilentlyContinue
    } else {
        $env:CORS_ORIGINS = $previousCorsOrigins
    }
}
$previousApiBaseUrl = $env:VITE_API_BASE_URL
$env:VITE_API_BASE_URL = $apiBaseUrl
try {
    $frontend = Start-Process -FilePath $node `
        -ArgumentList "`"$viteCli`" --host 127.0.0.1 --port $frontendPort --strictPort" `
        -WorkingDirectory $frontendRoot -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput $frontendOutLog -RedirectStandardError $frontendErrorLog
} finally {
    if ($null -eq $previousApiBaseUrl) {
        Remove-Item Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue
    } else {
        $env:VITE_API_BASE_URL = $previousApiBaseUrl
    }
}

ConvertTo-Json -InputObject @(
    @{ pid = $backend.Id; match = 'uvicorn app.main:app' },
    @{ pid = $frontend.Id; match = 'node_modules\vite\bin\vite.js' }
) | Set-Content -Path $stateFile -Encoding ascii

$apiReady = $false
$frontendReady = $false
for ($attempt = 0; $attempt -lt 40; $attempt++) {
    if (-not $apiReady) {
        try {
            $null = Invoke-RestMethod -Uri "http://127.0.0.1:$apiPort/api/v1/health" -TimeoutSec 2
            $apiReady = $true
        } catch {
            if (-not (Get-Process -Id $backend.Id -ErrorAction SilentlyContinue)) {
                if (Get-Process -Id $frontend.Id -ErrorAction SilentlyContinue) {
                    Stop-Process -Id $frontend.Id -ErrorAction SilentlyContinue
                }
                Remove-Item -LiteralPath $stateFile -Force -ErrorAction SilentlyContinue
                throw "Backend exited during startup. Review $apiOutLog and $apiErrorLog"
            }
        }
    }
    if (-not $frontendReady) {
        try {
            $null = Invoke-WebRequest -Uri "http://127.0.0.1:$frontendPort/" -TimeoutSec 2
            $frontendReady = $true
        } catch {
            if (-not (Get-Process -Id $frontend.Id -ErrorAction SilentlyContinue)) {
                if (Get-Process -Id $backend.Id -ErrorAction SilentlyContinue) {
                    Stop-Process -Id $backend.Id -ErrorAction SilentlyContinue
                }
                Remove-Item -LiteralPath $stateFile -Force -ErrorAction SilentlyContinue
                throw "Frontend exited during startup. Review $frontendOutLog and $frontendErrorLog"
            }
        }
    }
    if ($apiReady -and $frontendReady) { break }
    Start-Sleep -Seconds 1
}

if (-not $apiReady -or -not $frontendReady) {
    if (Get-Process -Id $backend.Id -ErrorAction SilentlyContinue) {
        Stop-Process -Id $backend.Id -ErrorAction SilentlyContinue
    }
    if (Get-Process -Id $frontend.Id -ErrorAction SilentlyContinue) {
        Stop-Process -Id $frontend.Id -ErrorAction SilentlyContinue
    }
    Remove-Item -LiteralPath $stateFile -Force -ErrorAction SilentlyContinue
    throw "DevPilot AI did not become ready. Review logs in $stateRoot"
}

Write-Output 'DevPilot AI is running locally:'
Write-Output "  Frontend: http://127.0.0.1:$frontendPort/"
Write-Output "  Backend:  http://127.0.0.1:$apiPort/"
Write-Output "  API base: $apiBaseUrl"
Write-Output '  Stop:     .\stop-dev.ps1'
