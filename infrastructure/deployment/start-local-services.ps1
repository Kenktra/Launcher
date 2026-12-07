<#
.SYNOPSIS
    Démarre en 1 commande PostgreSQL 17 local (`127.0.0.1:5432`) et MinIO S3 local (`127.0.0.1:9000`) sans UAC ni Docker.
#>
[CmdletBinding()]
param(
    [int]$PgPort = 5432,
    [int]$MinioApiPort = 9000,
    [int]$MinioConsolePort = 9001,
    [string]$S3Bucket = "gamelauncher-assets"
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$LocalDir = Join-Path $RepoRoot ".local-services"
$LogsDir  = Join-Path $LocalDir "logs"
New-Item -ItemType Directory -Force -Path $LogsDir | Out-Null

# ==============================================================================
# 1. PostgreSQL 17 Local (.local-services/pgsql)
# ==============================================================================
$PgBin     = Join-Path $LocalDir "pgsql\bin"
$PgData    = Join-Path $LocalDir "pgdata"
$PgLog     = Join-Path $LogsDir "postgresql.log"
$PgCtl     = Join-Path $PgBin "pg_ctl.exe"
$PgIsReady = Join-Path $PgBin "pg_isready.exe"
$Psql      = Join-Path $PgBin "psql.exe"
$InitDb    = Join-Path $PgBin "initdb.exe"

if (-not (Test-Path $PgCtl)) {
    throw "Binaires PostgreSQL introuvables dans '$PgBin'. Consultez docs/ENVIRONMENT.md."
}

if (-not (Test-Path (Join-Path $PgData "PG_VERSION"))) {
    Write-Host "[PostgreSQL] Initialisation du cluster local dans $PgData ..."
    & $InitDb -D $PgData -U postgres -E UTF8 --locale=C -A trust
    if ($LASTEXITCODE -ne 0) { throw "Échec initdb ($LASTEXITCODE)." }
    Add-Content -Path (Join-Path $PgData "postgresql.conf") -Value "`nlisten_addresses = '127.0.0.1'`nport = $PgPort`ntimezone = 'UTC'`n" -Encoding UTF8
}

& $PgIsReady -h 127.0.0.1 -p $PgPort -q
if ($LASTEXITCODE -ne 0) {
    Write-Host "[PostgreSQL] Démarrage sur 127.0.0.1:$PgPort ..."
    & $PgCtl -D $PgData -l $PgLog -w start
    if ($LASTEXITCODE -ne 0) { throw "Impossible de démarrer PostgreSQL 17 (voir $PgLog)." }
} else {
    Write-Host "[PostgreSQL] Déjà actif sur 127.0.0.1:$PgPort."
}

# Provisionnement idempotent du rôle gamelauncher, de la base gamelauncher_db et de init.sql
"DO `$`$ BEGIN IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'gamelauncher') THEN CREATE ROLE gamelauncher WITH LOGIN SUPERUSER CREATEDB PASSWORD 'gamelauncher_dev_local'; END IF; END `$`$;" | & $Psql -h 127.0.0.1 -p $PgPort -U postgres -d postgres -v ON_ERROR_STOP=1 | Out-Null
$dbCheck = (& $Psql -h 127.0.0.1 -p $PgPort -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'gamelauncher_db'").Trim()
if ($dbCheck -ne "1") {
    & $Psql -h 127.0.0.1 -p $PgPort -U postgres -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE gamelauncher_db OWNER gamelauncher ENCODING 'UTF8';" | Out-Null
}
$InitSql = Join-Path $RepoRoot "infrastructure\database\init.sql"
if (Test-Path $InitSql) {
    $env:PGPASSWORD = "gamelauncher_dev_local"
    & $Psql -h 127.0.0.1 -p $PgPort -U gamelauncher -d gamelauncher_db -v ON_ERROR_STOP=1 -f $InitSql | Out-Null
}

# ==============================================================================
# 2. Stockage Objet S3 MinIO Local (.local-services/minio)
# ==============================================================================
$MinioDir  = Join-Path $LocalDir "minio"
$MinioExe  = Join-Path $MinioDir "minio.exe"
$McExe     = Join-Path $MinioDir "mc.exe"
$MinioData = Join-Path $LocalDir "minio-data"
$MinioPid  = Join-Path $MinioDir "minio.pid"
$MinioOut  = Join-Path $LogsDir "minio.stdout.log"
$MinioErr  = Join-Path $LogsDir "minio.stderr.log"

if (-not (Test-Path $MinioExe)) {
    throw "Binaire MinIO introuvable dans '$MinioExe'. Consultez docs/ENVIRONMENT.md."
}
New-Item -ItemType Directory -Force -Path $MinioData | Out-Null

$minioHealthy = $false
try {
    $resp = Invoke-WebRequest -Uri "http://127.0.0.1:$MinioApiPort/minio/health/live" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
    if ($resp.StatusCode -eq 200) { $minioHealthy = $true }
} catch {
    $minioHealthy = $false
}

$env:MINIO_ROOT_USER     = if ($env:MINIO_ROOT_USER) { $env:MINIO_ROOT_USER } else { "gamelauncher_minio" }
$env:MINIO_ROOT_PASSWORD = if ($env:MINIO_ROOT_PASSWORD) { $env:MINIO_ROOT_PASSWORD } else { "gamelauncher_minio_secret" }

if (-not $minioHealthy) {
    Write-Host "[MinIO] Démarrage sur 127.0.0.1:$MinioApiPort (console 127.0.0.1:$MinioConsolePort) ..."
    $proc = Start-Process -FilePath $MinioExe `
        -ArgumentList @("server", $MinioData, "--address", "127.0.0.1:$MinioApiPort", "--console-address", "127.0.0.1:$MinioConsolePort") `
        -WindowStyle Hidden `
        -RedirectStandardOutput $MinioOut `
        -RedirectStandardError $MinioErr `
        -PassThru
    Set-Content -Path $MinioPid -Value $proc.Id -Encoding ASCII

    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:$MinioApiPort/minio/health/live" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
            if ($r.StatusCode -eq 200) {
                $minioHealthy = $true
                break
            }
        } catch {}
    }
    if (-not $minioHealthy) {
        throw "MinIO n'a pas répondu 200 OK dans le délai imparti (voir $MinioErr)."
    }
} else {
    Write-Host "[MinIO] Déjà actif sur 127.0.0.1:$MinioApiPort."
}

if (Test-Path $McExe) {
    $mcConfig = Join-Path $MinioDir "mc-config"
    & $McExe --config-dir $mcConfig alias set local "http://127.0.0.1:$MinioApiPort" $env:MINIO_ROOT_USER $env:MINIO_ROOT_PASSWORD | Out-Null
    & $McExe --config-dir $mcConfig mb --ignore-existing "local/$S3Bucket" | Out-Null
    Write-Host "[MinIO] Bucket '$S3Bucket' prêt."
}

Write-Host ""
Write-Host "=== Services locaux GameLauncher opérationnels ===" -ForegroundColor Green
Write-Host " - PostgreSQL 17 : 127.0.0.1:$PgPort (DB: gamelauncher_db, User: gamelauncher)"
Write-Host " - MinIO S3 API  : http://127.0.0.1:$MinioApiPort (Bucket: $S3Bucket)"
Write-Host " - MinIO Console : http://127.0.0.1:$MinioConsolePort"
