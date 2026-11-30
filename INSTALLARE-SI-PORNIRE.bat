@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title AstralNetwork Launcher v1.4.8 ECLIPSE EXPERIENCE - Instalare si pornire

echo ==============================================
echo  ASTRALNETWORK v1.4.8 ECLIPSE EXPERIENCE - PORNIRE
echo ==============================================
echo.
if not exist ".astral-npm-lock-v2" goto install
if not exist "node_modules\discord-rpc\package.json" goto install
goto electron
:install
call "%~dp0PREPARA-DEPENDINTE.bat"
if errorlevel 1 goto failed
:electron
call "%~dp0REPARA-ELECTRON.bat" --repair-only
if errorlevel 1 goto failed
call npm start
if errorlevel 1 goto failed
exit /b 0
:failed
echo [EROARE] Pornirea a esuat. Trimite mesajul de eroare.
pause
exit /b 1
