@echo off
setlocal EnableExtensions
cd /d "%~dp0"
chcp 65001 >nul
title AstralNetwork Launcher - Reparare directa Electron

echo.
echo ==============================================
echo   ASTRALNETWORK v1.3.5 - REPARARE ELECTRON

echo ==============================================
echo.
where node >nul 2>nul || goto no_node
where npm >nul 2>nul || goto no_node
if not exist "node_modules\electron\package.json" (
  echo [1/3] Pachetul Electron lipseste. Instalez dependintele...
  call "%~dp0PREPARA-DEPENDINTE.bat"
  if errorlevel 1 goto failed
) else (
  echo [1/3] Pachetul npm Electron exista.
)
call :check_electron
if errorlevel 1 (
  echo [2/3] Executabilul Electron lipseste. Folosesc descarcarea DIRECTA verificata.
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0INSTALARE-ELECTRON-DIRECT.ps1"
  if errorlevel 1 goto failed
  call :check_electron
  if errorlevel 1 goto failed
) else (
  echo [2/3] Electron este deja instalat corect.
)
echo [3/3] Electron este pregatit.
if /I "%~1"=="--repair-only" exit /b 0
call npm start
if errorlevel 1 goto failed
exit /b 0

:check_electron
node "%~dp0VERIFICA-ELECTRON.cjs"
exit /b %errorlevel%

:no_node
echo [EROARE] Node.js sau npm nu exista. Instaleaza Node.js LTS de la https://nodejs.org/
pause
exit /b 1
:failed
echo.
echo [EROARE] Repararea nu s-a incheiat.
echo In caz de blocaj de retea, incearca internetul de pe telefon prin USB.
echo Trimite o captura cu primele mesaje [EROARE] sau [ATENTIE].
pause
exit /b 1
