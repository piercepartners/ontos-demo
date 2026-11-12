#!/usr/bin/env pwsh
param(
  [switch]$Down
)

$ErrorActionPreference = "Stop"

if ($Down) {
  Write-Host "Stopping ontos-demo stack and removing volumes..." -ForegroundColor Cyan
  docker compose down --volumes --remove-orphans
  if ($LASTEXITCODE -ne 0) {
    throw "docker compose down --volumes failed with exit code $LASTEXITCODE"
  }
  exit 0
}

$port = if ($env:APP_PORT) { $env:APP_PORT } else { "3000" }
$url = "http://127.0.0.1:$port"

Write-Host "[1/3] Starting ontos-demo stack (MySQL 8.4 + open-ontologies + read-only app)..." -ForegroundColor Cyan
docker compose up --build -d
if ($LASTEXITCODE -ne 0) {
  throw "docker compose up --build -d failed with exit code $LASTEXITCODE"
}

Write-Host "[2/3] Waiting for database migration, Acme Corp workspace seed, and health check..." -ForegroundColor Cyan
$ready = $false
for ($i = 0; $i -lt 90; $i++) {
  try {
    $res = Invoke-RestMethod -Uri "$url/api/health" -Method Get -TimeoutSec 2
    if ($res.status -eq "ok" -and $res.database -eq "connected" -and $res.semanticEngine.status -eq "connected") {
      $ready = $true
      break
    }
  } catch {
    # Still starting
  }
  Start-Sleep -Seconds 2
}

if (-not $ready) {
  throw "Timed out waiting for $url/api/health"
}

Write-Host "[3/3] Ontos read-only demo is ready: $url" -ForegroundColor Green
Write-Host ""
Write-Host "  Workspace : Acme Corp - Production (Read-Only Demo)"
Write-Host "  Nodes     : 3,621 (3,482 domain + 139 digital twin)"
Write-Host "  Edges     : 7,744 (7,357 domain + 387 digital twin)"
Write-Host "  Twins     : 130 digital twins + 9 DTDL v3 TwinModel nodes"
Write-Host "  Local URL : $url"
Write-Host ""
Write-Host "To stop and remove volumes: ./demo.ps1 -Down" -ForegroundColor DarkGray
