@echo off
setlocal EnableExtensions
chcp 65001 >nul 2>&1
title GameLauncher — Démarrage local

cd /d "%~dp0"
set "WEB_PORT=3000"
set "APP_URL=http://localhost:%WEB_PORT%/launcher"

echo ============================================================================
echo   GAMELAUNCHER — SERVEUR LOCAL
echo ============================================================================
echo   Dossier : "%CD%"
echo.

where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERREUR] Node.js 20+ est requis : https://nodejs.org/
    goto :FAIL
)

where npm.cmd >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERREUR] npm.cmd est introuvable dans l'installation Node.js.
    goto :FAIL
)

for /f "delims=" %%v in ('node -v 2^>nul') do set "NODE_VER=%%v"
echo [OK] Node.js %NODE_VER%

if not exist "node_modules" (
    echo [INSTALLATION] Dépendances absentes : installation...
    call npm.cmd install --no-audit --no-fund
    if errorlevel 1 goto :FAIL
)

netstat -ano | findstr /R /C:":%WEB_PORT% .*LISTENING" >nul 2>&1
if %ERRORLEVEL% equ 0 (
    echo [OK] Serveur déjà actif sur le port %WEB_PORT% : aucune instance en double.
    goto :OPEN
)

echo [DÉMARRAGE] Lancement du serveur GameLauncher...
start "GameLauncher Server (:%WEB_PORT%)" cmd /k "cd /d ""%CD%"" && npm.cmd run dev"

set /a "WAIT_COUNT=0"
:WAIT
netstat -ano | findstr /R /C:":%WEB_PORT% .*LISTENING" >nul 2>&1
if %ERRORLEVEL% equ 0 goto :OPEN
set /a "WAIT_COUNT+=1"
if %WAIT_COUNT% geq 20 goto :TIMEOUT
timeout /t 1 /nobreak >nul
goto :WAIT

:OPEN
echo [OK] Ouverture de %APP_URL%
start "" "%APP_URL%"
echo.
echo Le serveur reste actif dans sa fenêtre. Fermez cette fenêtre quand vous voulez.
exit /b 0

:TIMEOUT
echo [AVERTISSEMENT] Le serveur met plus de temps que prévu.
echo Consultez la fenêtre "GameLauncher Server" pour la compilation initiale.
start "" "%APP_URL%"
exit /b 0

:FAIL
echo.
echo [ÉCHEC] Consultez le message ci-dessus.
pause
exit /b 1
