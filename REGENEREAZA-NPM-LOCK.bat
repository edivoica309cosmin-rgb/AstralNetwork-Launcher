@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
if exist ".astral-npm-lock-v2" del /f /q ".astral-npm-lock-v2"
echo [INFO] Refac package-lock.json din sursa oficiala npm.
call "%~dp0PREPARA-DEPENDINTE.bat"
if errorlevel 1 goto failed
echo [OK] Dependintele au fost reinstalate. Poti rula CONSTRUIESTE-EXE.bat.
pause
exit /b 0
:failed
pause
exit /b 1
