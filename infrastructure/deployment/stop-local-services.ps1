<#
.SYNOPSIS
    Arrête proprement MinIO S3 local (`127.0.0.1:9000`) et PostgreSQL 17 local (`127.0.0.1:5432`) sans supprimer aucune donnée.
#>
[CmdletBinding()]
param(
    [int]$PgPort = 5432,
    [int]$MinioApiPort = 9000
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$LocalDir = Join-Path $RepoRoot ".local-services"

# ==============================================================================
# 1. Arrêt propre de MinIO S3 local
# ==============================================================================
$MinioExe = Join-Path $LocalDir "minio\minio.exe"
$MinioPid = Join-Path $LocalDir "minio\minio.pid"
$stoppedMinio = $false

if (Test-Path $MinioPid) {
    $savedPid = (Get-Content $MinioPid -Raw).Trim()
    if ($savedPid -match '^\d+$') {
        $proc = Get-Process -Id ([int]$savedPid) -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -ieq "minio") {
            Stop-Process -Id $proc.Id -Force
            $stoppedMinio = $true
            Write-Host "[MinIO] Processus arrêté (PID $($proc.Id))."
        }
    }
    Remove-Item -Force $MinioPid -ErrorAction SilentlyContinue
}

if (-not $stoppedMinio) {
    $conns = Get-NetTCPConnection -LocalAddress "127.0.0.1" -LocalPort $MinioApiPort -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
        if ($p -and $p.ProcessName -ieq "minio") {
            Stop-Process -Id $p.Id -Force
            $stoppedMinio = $true
            Write-Host "[MinIO] Processus sur le port $MinioApiPort arrêté (PID $($p.Id))."
        }
    }
}
if (-not $stoppedMinio) {
    Write-Host "[MinIO] Aucun service MinIO local en cours d'exécution."
}

# ==============================================================================
# 2. Arrêt transactionnel propre de PostgreSQL 17 (`pg_ctl stop -m fast`)
# ==============================================================================
$PgCtl  = Join-Path $LocalDir "pgsql\bin\pg_ctl.exe"
$PgData = Join-Path $LocalDir "pgdata"

if ((Test-Path $PgCtl) -and (Test-Path (Join-Path $PgData "postmaster.pid"))) {
    Write-Host "[PostgreSQL] Arrêt propre du cluster ($PgData) ..."
    & $PgCtl -D $PgData -m fast stop
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[PostgreSQL] Cluster arrêté proprement."
    } else {
        Write-Warning "[PostgreSQL] pg_ctl stop a retourné le code $LASTEXITCODE."
    }
} else {
    Write-Host "[PostgreSQL] Aucun cluster PostgreSQL local en cours d'exécution."
}

Write-Host "Données persistantes conservées intégralement dans $LocalDir."
