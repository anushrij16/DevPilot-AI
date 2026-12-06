$ErrorActionPreference = 'Stop'

$projectRoot = [IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
$backendRoot = Join-Path $projectRoot 'backend'
$frontendRoot = Join-Path $projectRoot 'frontend'
$stateRoot = Join-Path $env:LOCALAPPDATA 'DevPilot-AI'
$apiPort = if ([string]::IsNullOrWhiteSpace($env:DEVPILOT_API_PORT)) { 8001 } else { [int]$env:DEVPILOT_API_PORT }
$frontendPort = if ([string]::IsNullOrWhiteSpace($env:DEVPILOT_FRONTEND_PORT)) { 5173 } else { [int]$env:DEVPILOT_FRONTEND_PORT }
if ($apiPort -lt 1 -or $apiPort -gt 65535 -or $frontendPort -lt 1 -or $frontendPort -gt 65535 -or $apiPort -eq $frontendPort) {
    throw 'DEVPILOT_API_PORT and DEVPILOT_FRONTEND_PORT must be distinct valid TCP ports.'
}

$apiBaseUrl = if ([string]::IsNullOrWhiteSpace($env:VITE_API_BASE_URL)) {
    "http://127.0.0.1:$apiPort/api/v1"
} else {
    $env:VITE_API_BASE_URL
}
try {
    $apiUri = [Uri]$apiBaseUrl
} catch {
    throw 'VITE_API_BASE_URL must be a valid loopback API URL.'
}
if (
    $apiUri.Scheme -ne 'http' -or
    ($apiUri.Host -ne '127.0.0.1' -and $apiUri.Host -ne 'localhost') -or
    $apiUri.Port -ne $apiPort -or
    $apiUri.AbsolutePath.TrimEnd('/') -ne '/api/v1' -or
    $apiUri.UserInfo -or $apiUri.Query -or $apiUri.Fragment
) {
    throw "VITE_API_BASE_URL must target http://127.0.0.1:$apiPort/api/v1 or the equivalent localhost URL."
}

$stateFile = Join-Path $stateRoot "dev-servers-$apiPort-$frontendPort.json"
$apiOutLog = Join-Path $stateRoot "backend-$apiPort.out.log"
$apiErrorLog = Join-Path $stateRoot "backend-$apiPort.err.log"
$frontendOutLog = Join-Path $stateRoot "frontend-$frontendPort.out.log"
$frontendErrorLog = Join-Path $stateRoot "frontend-$frontendPort.err.log"
$localPython = Join-Path $backendRoot '.venv\Scripts\python.exe'
$viteCli = Join-Path $frontendRoot 'node_modules\vite\bin\vite.js'

function Get-PortListeners {
    param([int]$Port)

    $connections = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
    foreach ($connection in $connections) {
        $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($connection.OwningProcess)" -ErrorAction SilentlyContinue
        [pscustomobject]@{
            LocalAddress = $connection.LocalAddress
            ProcessId = [int]$connection.OwningProcess
            Name = if ($process) { $process.Name } else { '' }
            CommandLine = if ($process) { $process.CommandLine } else { '' }
        }
    }
}

function Test-DevPilotBackend {
    param(
        [int]$Port,
        [int]$ExpectedProcessId = 0
    )

    $listeners = @(Get-PortListeners -Port $Port)
    if ($listeners.Count -eq 0 -or @($listeners | Where-Object { $_.LocalAddress -notin @('127.0.0.1', '::1') }).Count -gt 0) {
        return $null
    }

    $processIds = @($listeners.ProcessId | Sort-Object -Unique)
    if ($processIds.Count -ne 1 -or ($ExpectedProcessId -gt 0 -and $processIds[0] -ne $ExpectedProcessId)) {
        return $null
    }

    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($processIds[0])" -ErrorAction SilentlyContinue
    if (
        -not $process -or
        $process.Name -notin @('python.exe', 'pythonw.exe') -or
        $process.CommandLine -notmatch '(?i)\s-m\s+uvicorn\s+app\.main:app(?:\s|$)'
    ) {
        return $null
    }

    try {
        $health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/v1/health" -TimeoutSec 2
        $agents = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/v1/agents" -TimeoutSec 2
    } catch {
        return $null
    }
    if ($health.status -ne 'ok' -or $health.service -ne 'DevPilot AI API') {
        return $null
    }

    $expectedAgentIds = @(
        'repository_understanding',
        'bug_detection',
        'code_fixing',
        'security_analysis',
        'test_generation',
        'code_optimization',
        'documentation',
        'repository_chat'
    ) | Sort-Object
    $actualAgentIds = @($agents | ForEach-Object { [string]$_.id } | Sort-Object)
    if ($actualAgentIds.Count -ne $expectedAgentIds.Count -or (Compare-Object $expectedAgentIds $actualAgentIds)) {
        return $null
    }

    [pscustomobject]@{ ProcessId = [int]$process.ProcessId }
}

function Test-DevPilotFrontend {
    param(
        [int]$Port,
        [int]$ExpectedProcessId = 0
    )

    $listeners = @(Get-PortListeners -Port $Port)
    if ($listeners.Count -eq 0 -or @($listeners | Where-Object { $_.LocalAddress -notin @('127.0.0.1', '::1') }).Count -gt 0) {
        return $null
    }

    $processIds = @($listeners.ProcessId | Sort-Object -Unique)
    if ($processIds.Count -ne 1 -or ($ExpectedProcessId -gt 0 -and $processIds[0] -ne $ExpectedProcessId)) {
        return $null
    }

    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($processIds[0])" -ErrorAction SilentlyContinue
    if (
        -not $process -or
        $process.Name -ne 'node.exe' -or
        $process.CommandLine.IndexOf($viteCli, [StringComparison]::OrdinalIgnoreCase) -lt 0
    ) {
        return $null
    }

    try {
        $page = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/" -TimeoutSec 2
        $clientModule = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/src/api/client.ts" -TimeoutSec 2
    } catch {
        return $null
    }
    if (
        $page.StatusCode -ne 200 -or
        $page.Content -notmatch '<title>\s*DevPilot AI\s*</title>' -or
        $page.Content -notmatch '/@vite/client' -or
        $clientModule.StatusCode -ne 200 -or
        $clientModule.Content.IndexOf($apiBaseUrl, [StringComparison]::Ordinal) -lt 0
    ) {
        return $null
    }

    [pscustomobject]@{ ProcessId = [int]$process.ProcessId }
}

function Test-DevPilotCors {
    param(
        [int]$ApiPort,
        [int]$FrontendPort
    )

    $request = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:$ApiPort/api/v1/health")
    $request.Method = 'OPTIONS'
    $request.Timeout = 2000
    $request.Headers.Add('Origin', "http://127.0.0.1:$FrontendPort")
    $request.Headers.Add('Access-Control-Request-Method', 'GET')
    $response = $null
    try {
        $response = $request.GetResponse()
        return $response.StatusCode -eq [System.Net.HttpStatusCode]::OK -and
            $response.Headers['Access-Control-Allow-Origin'] -eq "http://127.0.0.1:$FrontendPort"
    } catch {
        return $false
    } finally {
        if ($response) {
            $response.Close()
        }
    }
}

function Get-PreviouslyOwned {
    param(
        [string]$Role,
        [int]$Port,
        [int]$ProcessId,
        [object[]]$PreviousEntries
    )

    foreach ($entry in $PreviousEntries) {
        if (
            $entry.role -eq $Role -and
            [int]$entry.port -eq $Port -and
            [int]$entry.pid -eq $ProcessId -and
            $entry.owned -eq $true -and
            $entry.projectRoot -and
            [IO.Path]::GetFullPath([string]$entry.projectRoot) -eq $projectRoot
        ) {
            return $true
        }
    }
    return $false
}

$previousEntries = @()
if (Test-Path -LiteralPath $stateFile) {
    try {
        $previousEntries = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
        if ($null -eq $previousEntries) {
            $previousEntries = @()
        }
    } catch {
        throw "The DevPilot process state file is invalid and was left untouched: $stateFile"
    }
}

$apiListeners = @(Get-PortListeners -Port $apiPort)
$frontendListeners = @(Get-PortListeners -Port $frontendPort)
$backendInfo = $null
$frontendInfo = $null
if ($apiListeners.Count -gt 0) {
    $backendInfo = Test-DevPilotBackend -Port $apiPort
    if (-not $backendInfo) {
        $listenerPid = $apiListeners[0].ProcessId
        throw "Port $apiPort is occupied by a process that could not be verified as a healthy DevPilot backend (PID $listenerPid). It was not stopped."
    }
}
if ($frontendListeners.Count -gt 0) {
    $frontendInfo = Test-DevPilotFrontend -Port $frontendPort
    if (-not $frontendInfo) {
        $listenerPid = $frontendListeners[0].ProcessId
        throw "Port $frontendPort is occupied by a process that could not be verified as the healthy DevPilot frontend (PID $listenerPid). It was not stopped."
    }
} else {
    $otherProjectVite = @(
        Get-CimInstance Win32_Process |
            Where-Object {
                $_.Name -eq 'node.exe' -and
                $_.CommandLine -and
                $_.CommandLine.IndexOf($viteCli, [StringComparison]::OrdinalIgnoreCase) -ge 0
            }
    )
    if ($otherProjectVite.Count -gt 0) {
        throw "A Vite process for this project is already running on a different port (PID $($otherProjectVite[0].ProcessId)). Use that port rather than starting a second instance."
    }
}

if (-not $backendInfo) {
    if (Test-Path -LiteralPath $localPython) {
        $python = $localPython
    } else {
        $python = (Get-Command python.exe -ErrorAction Stop).Source
    }
}
$node = (Get-Command node.exe -ErrorAction Stop).Source
if (-not (Test-Path -LiteralPath $viteCli)) {
    throw 'Frontend dependencies are missing. Run npm ci in the frontend directory first.'
}

New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
$corsOrigins = $env:CORS_ORIGINS
if ([string]::IsNullOrWhiteSpace($corsOrigins)) {
    $envFile = Join-Path $projectRoot '.env'
    if (Test-Path -LiteralPath $envFile) {
        $corsLine = Get-Content -LiteralPath $envFile | Where-Object { $_ -match '^\s*CORS_ORIGINS\s*=' } | Select-Object -First 1
        if ($corsLine) {
            $corsOrigins = ($corsLine -split '=', 2)[1].Trim().Trim('"').Trim("'")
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
$startedProcesses = @()
$previousCorsOrigins = $env:CORS_ORIGINS
$previousApiBaseUrl = $env:VITE_API_BASE_URL

try {
    if (-not $backendInfo) {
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
        $startedProcesses += [pscustomobject]@{ ProcessId = $backend.Id; Role = 'backend' }
    } else {
        Write-Output "Reusing verified DevPilot backend (PID $($backendInfo.ProcessId))."
    }

    if (-not $frontendInfo) {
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
        $startedProcesses += [pscustomobject]@{ ProcessId = $frontend.Id; Role = 'frontend' }
    } else {
        Write-Output "Reusing verified DevPilot frontend (PID $($frontendInfo.ProcessId))."
    }

    if (-not $backendInfo) {
        $backendInfo = $null
    }
    if (-not $frontendInfo) {
        $frontendInfo = $null
    }
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        if (-not $backendInfo) {
            $expectedPid = ($startedProcesses | Where-Object Role -eq 'backend' | Select-Object -First 1).ProcessId
            $backendInfo = Test-DevPilotBackend -Port $apiPort -ExpectedProcessId $expectedPid
        }
        if (-not $frontendInfo) {
            $expectedPid = ($startedProcesses | Where-Object Role -eq 'frontend' | Select-Object -First 1).ProcessId
            $frontendInfo = Test-DevPilotFrontend -Port $frontendPort -ExpectedProcessId $expectedPid
        }
        if ($backendInfo -and $frontendInfo) {
            break
        }
        foreach ($started in $startedProcesses) {
            if (-not (Get-Process -Id $started.ProcessId -ErrorAction SilentlyContinue)) {
                throw "$($started.Role) exited during startup. Review the corresponding logs in $stateRoot."
            }
        }
        Start-Sleep -Seconds 1
    }
    if (-not $backendInfo -or -not $frontendInfo) {
        throw "DevPilot AI did not become ready. Review the logs in $stateRoot."
    }
    if (-not (Test-DevPilotCors -ApiPort $apiPort -FrontendPort $frontendPort)) {
        throw "The backend does not allow the configured frontend origin http://127.0.0.1:$frontendPort."
    }

    $state = @(
        @{
            pid = $backendInfo.ProcessId
            role = 'backend'
            port = $apiPort
            owned = [bool]($startedProcesses | Where-Object Role -eq 'backend')
            projectRoot = $projectRoot
        },
        @{
            pid = $frontendInfo.ProcessId
            role = 'frontend'
            port = $frontendPort
            owned = [bool]($startedProcesses | Where-Object Role -eq 'frontend')
            projectRoot = $projectRoot
        }
    )
    foreach ($entry in $state) {
        if (-not $entry.owned) {
            $entry.owned = Get-PreviouslyOwned -Role $entry.role -Port $entry.port -ProcessId $entry.pid -PreviousEntries $previousEntries
        }
    }
    ConvertTo-Json -InputObject $state -Depth 3 | Set-Content -LiteralPath $stateFile -Encoding UTF8
} catch {
    foreach ($started in $startedProcesses) {
        $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($started.ProcessId)" -ErrorAction SilentlyContinue
        $isExpectedProcess = if ($started.Role -eq 'backend') {
            $process -and $process.CommandLine -match '(?i)\s-m\s+uvicorn\s+app\.main:app(?:\s|$)'
        } else {
            $process -and $process.CommandLine.IndexOf($viteCli, [StringComparison]::OrdinalIgnoreCase) -ge 0
        }
        if ($isExpectedProcess) {
            Stop-Process -Id $started.ProcessId -ErrorAction SilentlyContinue
        }
    }
    throw
} finally {
    if ($null -eq $previousCorsOrigins) {
        Remove-Item Env:CORS_ORIGINS -ErrorAction SilentlyContinue
    } else {
        $env:CORS_ORIGINS = $previousCorsOrigins
    }
    if ($null -eq $previousApiBaseUrl) {
        Remove-Item Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue
    } else {
        $env:VITE_API_BASE_URL = $previousApiBaseUrl
    }
}

Write-Output 'DevPilot AI is running locally:'
Write-Output "  Frontend: http://127.0.0.1:$frontendPort/"
Write-Output "  Backend:  http://127.0.0.1:$apiPort/"
Write-Output "  API base: $apiBaseUrl"
Write-Output '  Stop:     .\stop-dev.ps1'
