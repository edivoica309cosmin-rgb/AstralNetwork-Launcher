@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title AstralNetwork v1.4.7 - Build Windows (NPM RESET)

echo ==============================================
echo  ASTRALNETWORK v1.4.7 - MODERN ANIMATED SETUP - FIX LOCATIE
echo ==============================================
echo.
echo [1/5] Refac dependintele npm si lock-ul cu SHA512 valid...
echo [INFO] Prima rulare necesita internet. Mesajele WARN deprecated nu sunt erori.
call "%~dp0PREPARA-DEPENDINTE.bat"
if errorlevel 1 goto failed

echo.
echo [2/5] Verific si repar Electron...
call "%~dp0REPARA-ELECTRON.bat" --repair-only
if errorlevel 1 goto failed

echo.
echo [3/5] Verific sintaxa si testele automate...
call npm run verify
if errorlevel 1 goto failed

echo.
echo [4/5] Pregatesc electron-builder pentru Windows...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0REPARA-WIN-CODESIGN.ps1"
if errorlevel 1 (
 echo [ATENTIE] Ajustarea Windows code-sign nu a reusit; continui build-ul.
)

echo.
echo [5/5] Compilez installerul modern animat AstralNetwork EXE...
set "CSC_IDENTITY_AUTO_DISCOVERY=false"
call npm run dist:modern
if errorlevel 1 goto failed

echo.
echo [OK] Installerul este in folderul dist.
echo [OK] Installer modern: AstralNetwork-Launcher-1.4.7-ModernSetup.exe
echo [INFO] Motor NSIS de rezerva: AstralNetwork-Launcher-1.4.7-Setup.exe
pause
exit /b 0

:failed
echo.
echo [EROARE] Compilarea s-a oprit. Trimite PRIMELE linii npm error.
echo [INFO] Foloseste un folder extras nou si inchide procesele Electron/Node daca apare EPERM.
pause
exit /b 1
