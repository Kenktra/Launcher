@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1
title GameLauncher — Lanceur Automatique (Liquid Glass Edition)

:: ==============================================================================
:: 1. Detection automatique du dossier racine du projet (aucun chemin absolu)
:: ==============================================================================
cd /d "%~dp0"
set "PROJECT_ROOT=%CD%"

echo.
echo ============================================================================
echo   GAMELAUNCHER — LIQUID GLASS EDITION (LANCEUR AUTOMATIQUE WINDOWS 11)
echo ============================================================================
echo   Dossier du projet : "%PROJECT_ROOT%"
echo ============================================================================
echo.

:: ==============================================================================
:: 2. Verification des outils requis (Node.js, npm, et optionnellement .NET SDK)
:: ==============================================================================
echo [1/6] Verification des outils installes sur le systeme...

where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERREUR] Node.js n'est pas installe ou n'est pas present dans le PATH.
    echo Veuillez installer Node.js 20 LTS ou superieur depuis https://nodejs.org/
    goto :ERROR_EXIT
)

for /f "delims=" %%v in ('node -v 2^>nul') do set "NODE_VER=%%v"
echo   [OK] Node.js detecte : %NODE_VER%

where npm.cmd >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo.
    echo [ERREUR] npm.cmd est introuvable dans l'installation Node.js.
    goto :ERROR_EXIT
)
for /f "delims=" %%v in ('npm.cmd -v 2^>nul') do set "NPM_VER=%%v"
echo   [OK] npm detecte     : v%NPM_VER%

set "HAS_DOTNET=0"
where dotnet >nul 2>&1
if %ERRORLEVEL% equ 0 (
    set "HAS_DOTNET=1"
    for /f "delims=" %%v in ('dotnet --version 2^>nul') do set "DOTNET_VER=%%v"
    echo   [OK] .NET SDK detecte : v!DOTNET_VER!
) else (
    echo   [INFO] .NET SDK non detecte : bascule automatique sur le serveur autonome si disponible.
)

:: ==============================================================================
:: 3. Detection de l'architecture du projet (Monorepo apps\web + backend ou Racine)
:: ==============================================================================
set "WEB_DIR=%PROJECT_ROOT%"
set "WEB_PORT=3000"
set "API_PORT=5080"
set "MODE=STANDALONE"

if exist "%PROJECT_ROOT%\apps\web\package.json" (
    if not exist "%PROJECT_ROOT%\server.ts" (
        set "WEB_DIR=%PROJECT_ROOT%\apps\web"
        set "WEB_PORT=5173"
        set "MODE=MONOREPO"
    )
)

echo.
echo [2/6] Configuration detectee :
echo   - Mode d'execution  : %MODE%
echo   - Dossier Web       : "%WEB_DIR%"
echo   - Port Application  : http://localhost:%WEB_PORT%

:: ==============================================================================
:: 4. Verification et installation uniquement des dependances manquantes
:: ==============================================================================
echo.
echo [3/6] Verification des dependances Node.js...

pushd "%WEB_DIR%"
if not exist "node_modules" (
    echo   [INSTALLATION] Dossier node_modules absent. Installation des dependances...
    call npm.cmd install --no-audit --no-fund
    if !ERRORLEVEL! neq 0 (
        popd
        echo [ERREUR] L'installation des dependances npm a echoue.
        goto :ERROR_EXIT
    )
    echo   [OK] Dependances installees avec succes.
) else (
    if not exist "node_modules\.bin\vite.cmd" (
        echo   [INSTALLATION] Binaires incomplets dans node_modules. Mise a niveau...
        call npm.cmd install --no-audit --no-fund
        if !ERRORLEVEL! neq 0 (
            popd
            echo [ERREUR] La mise a niveau des dependances npm a echoue.
            goto :ERROR_EXIT
        )
    ) else (
        echo   [OK] Les dependances Node.js sont deja presentes.
    )
)
popd

:: ==============================================================================
:: 5. Demarrage des services locaux et du Backend (si Monorepo .NET + PostgreSQL/MinIO)
:: ==============================================================================
echo.
echo [4/6] Verification des services locaux et du serveur...

if "%MODE%"=="MONOREPO" (
    if exist "%PROJECT_ROOT%\infrastructure\deployment\start-local-services.ps1" (
        echo   [SERVICES] Verification de PostgreSQL 17 et MinIO S3 locaux...
        powershell -NoProfile -ExecutionPolicy Bypass -File "%PROJECT_ROOT%\infrastructure\deployment\start-local-services.ps1"
        if !ERRORLEVEL! neq 0 (
            echo   [AVERTISSEMENT] Les services locaux .local-services n'ont pas pu demarrer automatiquement.
        )
    )

    if "%HAS_DOTNET%"=="1" (
        if exist "%PROJECT_ROOT%\backend\GameLauncher.Api\GameLauncher.Api.csproj" (
            netstat -ano | findstr /R /C:":%API_PORT% .*LISTENING" >nul 2>&1
            if !ERRORLEVEL! equ 0 (
                echo   [OK] API Backend deja en cours d'execution sur http://localhost:%API_PORT%
            ) else (
                echo   [DEMARRAGE] Lancement de l'API Backend ASP.NET Core sur http://localhost:%API_PORT% ...
                start "GameLauncher API Backend (:5080)" cmd /k "cd /d "%PROJECT_ROOT%" && dotnet run --project .\backend\GameLauncher.Api\GameLauncher.Api.csproj"
                timeout /t 4 /nobreak >nul
            )
        )
    )
) else (
    echo   [OK] Serveur unifie Express + Vite configure sur le port %WEB_PORT%.
)

:: ==============================================================================
:: 6. Verification anti-doublon et lancement du serveur Web
:: ==============================================================================
echo.
echo [5/6] Verification du port Web (%WEB_PORT%)...

set "WEB_ALREADY_RUNNING=0"
netstat -ano | findstr /R /C:":%WEB_PORT% .*LISTENING" >nul 2>&1
if %ERRORLEVEL% equ 0 (
    set "WEB_ALREADY_RUNNING=1"
    echo   [OK] Le serveur Web est deja actif sur le port %WEB_PORT% (aucune instance en double lancee).
) else (
    echo   [DEMARRAGE] Lancement du serveur Web GameLauncher sur http://localhost:%WEB_PORT% ...
    start "GameLauncher Web Server (:%WEB_PORT%)" cmd /k "cd /d "%WEB_DIR%" && npm.cmd run dev"
)

:: Attente active de la disponibilite du serveur (jusqu'a 15 secondes)
set /a "WAIT_COUNT=0"
:WAIT_LOOP
netstat -ano | findstr /R /C:":%WEB_PORT% .*LISTENING" >nul 2>&1
if %ERRORLEVEL% equ 0 goto :SERVER_READY
set /a "WAIT_COUNT+=1"
if %WAIT_COUNT% geq 15 goto :SERVER_TIMEOUT
timeout /t 1 /nobreak >nul
goto :WAIT_LOOP

:SERVER_READY
echo   [OK] Serveur Web actif et pret a recevoir les connexions.

:: ==============================================================================
:: 7. Ouverture automatique du navigateur et confirmation de succes
:: ==============================================================================
echo.
echo [6/6] Ouverture du navigateur sur http://localhost:%WEB_PORT% ...
start "" "http://localhost:%WEB_PORT%"

echo.
echo ============================================================================
echo   [SUCCES] GAMELAUNCHER EST DEMARRE ET OPERATIONNEL !
echo   URL : http://localhost:%WEB_PORT%
echo ============================================================================
echo.
echo Vous pouvez utiliser votre application dans le navigateur qui vient de s'ouvrir.
echo Appuyez sur une touche pour fermer cette fenetre de diagnostic (le serveur restera actif).
pause >nul
exit /b 0

:SERVER_TIMEOUT
echo.
echo ============================================================================
echo   [AVERTISSEMENT] Le serveur met plus de temps que prevu a repondre sur le port %WEB_PORT%.
echo   Consultez la fenetre "GameLauncher Web Server" pour suivre la compilation initiale.
echo ============================================================================
start "" "http://localhost:%WEB_PORT%"
pause
exit /b 0

:ERROR_EXIT
echo.
echo ============================================================================
echo   [ECHEC] LE LANCEMENT AUTOMATIQUE A RENCONTRE UNE ERREUR.
echo   La console reste ouverte afin que vous puissiez lire le diagnostic ci-dessus.
echo ============================================================================
echo.
pause
exit /b 1
