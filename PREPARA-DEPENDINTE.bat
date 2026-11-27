@echo off
setlocal EnableExtensions
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto no_node
where npm >nul 2>nul
if errorlevel 1 goto no_node

rem Keep this install isolated from old npm caches and registries.
set "npm_config_registry=https://registry.npmjs.org/"
if defined LOCALAPPDATA (
  set "npm_config_cache=%LOCALAPPDATA%\AstralNetwork\npm-cache-clean-v2"
) else (
  set "npm_config_cache=%TEMP%\AstralNetwork-npm-cache-clean-v2"
)
set "npm_config_fetch_retries=3"
set "npm_config_fetch_retry_mintimeout=2000"
set "npm_config_fetch_retry_maxtimeout=30000"

if /I "%~1"=="--reset" (
  if exist ".astral-npm-lock-v2" del /f /q ".astral-npm-lock-v2"
)
if not exist "package-lock.json" goto renew_lock
if not exist ".astral-npm-lock-v2" goto renew_lock
node "%~dp0VERIFICA-PACHETE.cjs" --require-lock
if errorlevel 1 goto renew_lock

echo [OK] Lock npm deja regenerat din registry-ul oficial.
goto install_dependencies

:renew_lock
echo [1/2] Generez automat un package-lock.json NOU din registry-ul oficial npm...
echo [INFO] Lock-ul anterior continea hash-uri care nu corespundeau versiunilor.
if exist "package-lock.json" (
  if exist "package-lock.anterior.json" del /f /q "package-lock.anterior.json"
  move /y "package-lock.json" "package-lock.anterior.json" >nul
  if errorlevel 1 goto failed
)
rem Only metadata/lock generation; download/install happens after full SHA512 checks.
call npm install --package-lock-only --ignore-scripts --no-audit --no-fund --prefer-online
if errorlevel 1 goto registry_failed
call node "%~dp0VERIFICA-PACHETE.cjs" --require-lock
if errorlevel 1 goto failed
> ".astral-npm-lock-v2" echo npm-regenerated

echo [OK] Lock npm creat din metadatele oficiale, fara hash-uri copiate manual.

:install_dependencies
if /I "%~1"=="--lock-only" exit /b 0

echo [2/2] Instalez dependintele si verific SHA512 folosind npm ci...
call npm ci --include=dev --no-audit --no-fund --prefer-online
if errorlevel 1 goto ci_failed
exit /b 0

:registry_failed
echo [EROARE] Nu am reusit sa generez lock-ul. Verifica internetul si registry.npmjs.org.
exit /b 1
:ci_failed
echo [EROARE] npm ci a esuat. Daca e EINTEGRITY, verifica proxy, antivirus sau conexiunea.
echo [INFO] Integritatea pachetelor NU a fost dezactivata.
exit /b 1
:no_node
echo [EROARE] Node.js 20+ si npm sunt necesare. Recomand Node.js 22 LTS.
exit /b 1
:failed
echo [EROARE] Pregatirea dependintelor a esuat.
exit /b 1
