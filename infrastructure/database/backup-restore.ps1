<#
.SYNOPSIS
    Sauvegarde compressée (`pg_dump -Fc`), restauration et vérification symétrique PostgreSQL 17 pour GameLauncher.

.DESCRIPTION
    Supporte automatiquement l'instance locale `.local-services/pgsql/bin` ou `pg_dump`/`pg_restore` présents dans le PATH.
    Actions disponibles :
      - Backup  : Crée une sauvegarde `.dump` au format custom compressé + empreinte `.sha256` et applique la rétention.
      - Restore : Vérifie le checksum `.sha256` puis restaure vers la base cible (`-ConfirmRestore` requis sur la base principale).
      - Verify  : Exécute un test complet sauvegarde -> restauration sur une base temporaire isolée (`gamelauncher_restore_verify`) puis la supprime.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\infrastructure\database\backup-restore.ps1 -Action Backup
    powershell -ExecutionPolicy Bypass -File .\infrastructure\database\backup-restore.ps1 -Action Verify
    powershell -ExecutionPolicy Bypass -File .\infrastructure\database\backup-restore.ps1 -Action Restore -DumpFile ".\.local-services\backups\gamelauncher_db_20261206_150000.dump" -ConfirmRestore
#>
[CmdletBinding()]
param(
    [ValidateSet("Backup", "Restore", "Verify")]
    [string]$Action = "Backup",

    [string]$DbHost = "127.0.0.1",
    [int]$DbPort = 5432,
    [string]$DbName = "gamelauncher_db",
    [string]$DbUser = "gamelauncher",
    [string]$DbPassword = $(if ($env:POSTGRES_PASSWORD) { $env:POSTGRES_PASSWORD } else { "gamelauncher_dev_local" }),
    [string]$BackupDir = "",
    [string]$DumpFile = "",
    [int]$KeepCount = 7,
    [switch]$ConfirmRestore
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
if ([string]::IsNullOrWhiteSpace($BackupDir)) {
    $BackupDir = Join-Path $RepoRoot ".local-services\backups"
}

$LocalPgBin = Join-Path $RepoRoot ".local-services\pgsql\bin"
if (Test-Path (Join-Path $LocalPgBin "pg_dump.exe")) {
    $PgDump = Join-Path $LocalPgBin "pg_dump.exe"
    $PgRestore = Join-Path $LocalPgBin "pg_restore.exe"
    $Psql = Join-Path $LocalPgBin "psql.exe"
} else {
    $PgDump = (Get-Command pg_dump -ErrorAction Stop).Source
    $PgRestore = (Get-Command pg_restore -ErrorAction Stop).Source
    $Psql = (Get-Command psql -ErrorAction Stop).Source
}

$env:PGPASSWORD = $DbPassword

function Invoke-DatabaseBackup {
    New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
    $timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd_HHmmss")
    $targetDump = Join-Path $BackupDir ("{0}_{1}.dump" -f $DbName, $timestamp)

    Write-Host "[Backup] Sauvegarde de '$DbName' ($DbHost`:$DbPort) vers $targetDump ..."
    & $PgDump -h $DbHost -p $DbPort -U $DbUser -d $DbName -Fc --no-owner --no-acl -Z 6 -f $targetDump
    if ($LASTEXITCODE -ne 0) {
        throw "Échec de pg_dump (code $LASTEXITCODE)."
    }

    $hash = (Get-FileHash -Path $targetDump -Algorithm SHA256).Hash.ToLowerInvariant()
    Set-Content -Path "$targetDump.sha256" -Value "$hash  $(Split-Path $targetDump -Leaf)" -Encoding ASCII

    # Politique de rétention
    $allDumps = Get-ChildItem -Path $BackupDir -Filter "$DbName`_*.dump" | Sort-Object LastWriteTime -Descending
    if ($allDumps.Count -gt $KeepCount) {
        $toRemove = $allDumps | Select-Object -Skip $KeepCount
        foreach ($old in $toRemove) {
            Remove-Item -Force $old.FullName -ErrorAction SilentlyContinue
            Remove-Item -Force "$($old.FullName).sha256" -ErrorAction SilentlyContinue
            Write-Host "[Retention] Ancienne sauvegarde purgée : $($old.Name)"
        }
    }

    Write-Host "[Backup] OK — Fichier : $targetDump (SHA-256 : $hash)"
    return $targetDump
}

function Invoke-DatabaseRestore {
    param(
        [Parameter(Mandatory = $true)][string]$SourceDump,
        [Parameter(Mandatory = $true)][string]$TargetDatabase
    )

    if (-not (Test-Path $SourceDump)) {
        throw "Fichier de sauvegarde introuvable : $SourceDump"
    }

    $shaFile = "$SourceDump.sha256"
    if (Test-Path $shaFile) {
        $expected = ((Get-Content $shaFile -Raw).Trim() -split '\s+')[0].ToLowerInvariant()
        $actual = (Get-FileHash -Path $SourceDump -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($expected -ne $actual) {
            throw "Intégrité compromise ! SHA-256 attendu=$expected, calculé=$actual"
        }
        Write-Host "[Integrity] Empreinte SHA-256 validée ($actual)."
    }

    Write-Host "[Restore] Restauration vers '$TargetDatabase' depuis $SourceDump ..."
    & $PgRestore -h $DbHost -p $DbPort -U $DbUser -d $TargetDatabase --clean --if-exists --no-owner --no-acl $SourceDump
    if ($LASTEXITCODE -ne 0) {
        throw "Échec de pg_restore (code $LASTEXITCODE)."
    }
    Write-Host "[Restore] Restauration terminée avec succès sur '$TargetDatabase'."
}

switch ($Action) {
    "Backup" {
        Invoke-DatabaseBackup | Out-Null
    }
    "Restore" {
        if ([string]::IsNullOrWhiteSpace($DumpFile)) {
            throw "Le paramètre -DumpFile est requis pour -Action Restore."
        }
        if ($DbName -eq "gamelauncher_db" -and -not $ConfirmRestore) {
            throw "Sécurité : ajoutez -ConfirmRestore pour autoriser l'écrasement de '$DbName'."
        }
        Invoke-DatabaseRestore -SourceDump $DumpFile -TargetDatabase $DbName
    }
    "Verify" {
        $createdDump = Invoke-DatabaseBackup
        $verifyDb = "${DbName}_restore_verify"
        try {
            Write-Host "[Verify] Création de la base isolée de test '$verifyDb'..."
            & $Psql -h $DbHost -p $DbPort -U $DbUser -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS ""$verifyDb"";" | Out-Null
            & $Psql -h $DbHost -p $DbPort -U $DbUser -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE ""$verifyDb"" OWNER ""$DbUser"" ENCODING 'UTF8';" | Out-Null

            Invoke-DatabaseRestore -SourceDump $createdDump -TargetDatabase $verifyDb

            $extCount = (& $Psql -h $DbHost -p $DbPort -U $DbUser -d $verifyDb -tAc "SELECT count(*) FROM pg_extension;").Trim()
            Write-Host "[Verify] SUCCÈS — Base restaurée et interrogée avec succès ($extCount extensions actives)."
        } finally {
            & $Psql -h $DbHost -p $DbPort -U $DbUser -d postgres -c "DROP DATABASE IF EXISTS ""$verifyDb"";" | Out-Null
            Write-Host "[Verify] Base temporaire '$verifyDb' nettoyée."
        }
    }
}
