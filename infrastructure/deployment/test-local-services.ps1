<#
.SYNOPSIS
    Vérifie en temps réel la disponibilité de PostgreSQL 17 (`127.0.0.1:5432`) et MinIO S3 (`127.0.0.1:9000`).
#>
[CmdletBinding()]
param(
    [int]$PgPort = 5432,
    [int]$MinioApiPort = 9000,
    [string]$S3Bucket = "gamelauncher-assets"
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$LocalDir = Join-Path $RepoRoot ".local-services"

Write-Host "=== 1. Vérification PostgreSQL 17 (127.0.0.1:$PgPort) ==="
$Psql = Join-Path $LocalDir "pgsql\bin\psql.exe"
$env:PGPASSWORD = if ($env:POSTGRES_PASSWORD) { $env:POSTGRES_PASSWORD } else { "gamelauncher_dev_local" }
$sqlOut = & $Psql -h 127.0.0.1 -p $PgPort -U gamelauncher -d gamelauncher_db -tAc "SELECT version() || ' | db=' || current_database() || ' | user=' || current_user;"
if ($LASTEXITCODE -ne 0) {
    throw "Échec de connexion SQL à PostgreSQL 17 sur 127.0.0.1:$PgPort."
}
Write-Host "SQL OK : $($sqlOut.Trim())"

Write-Host "=== 2. Vérification MinIO S3 (http://127.0.0.1:$MinioApiPort) ==="
$resp = Invoke-WebRequest -Uri "http://127.0.0.1:$MinioApiPort/minio/health/live" -UseBasicParsing -TimeoutSec 5
if ($resp.StatusCode -ne 200) {
    throw "MinIO healthcheck inattendu : HTTP $($resp.StatusCode)"
}
Write-Host "HTTP OK : $($resp.StatusCode) $($resp.StatusDescription)"

$McExe = Join-Path $LocalDir "minio\mc.exe"
if (Test-Path $McExe) {
    $mcConfig = Join-Path $LocalDir "minio\mc-config"
    $user = if ($env:MINIO_ROOT_USER) { $env:MINIO_ROOT_USER } else { "gamelauncher_minio" }
    $pass = if ($env:MINIO_ROOT_PASSWORD) { $env:MINIO_ROOT_PASSWORD } else { "gamelauncher_minio_secret" }
    & $McExe --config-dir $mcConfig alias set local "http://127.0.0.1:$MinioApiPort" $user $pass | Out-Null
    $buckets = & $McExe --config-dir $mcConfig ls local
    Write-Host "Buckets S3 disponibles :"
    $buckets | ForEach-Object { Write-Host "  $_" }
}

Write-Host "=== Tous les services locaux sont VERIFIED ===" -ForegroundColor Green
