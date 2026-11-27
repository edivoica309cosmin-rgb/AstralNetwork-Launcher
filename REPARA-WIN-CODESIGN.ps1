# AstralNetwork Launcher - ocoleste eroarea winCodeSign/7-Zip cu symlink pe Windows
# Foloseste arhiva oficiala GitHub Source ZIP pentru winCodeSign-2.6.0.
# Nu schimba setarile Windows, nu cere administrator si nu dezactiveaza antivirusul.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

if (-not $env:LOCALAPPDATA) { Write-Error 'LOCALAPPDATA lipseste.'; exit 1 }
$cacheRoot = Join-Path $env:LOCALAPPDATA 'electron-builder\Cache\winCodeSign'
$target = Join-Path $cacheRoot 'winCodeSign-2.6.0'
$exe = Join-Path $target 'rcedit-x64.exe'
if (Test-Path -LiteralPath $exe -PathType Leaf) {
  Write-Host '[OK] winCodeSign este deja pregatit.'
  exit 0
}

$temporary = Join-Path $env:TEMP ('AstralNetwork-winCodeSign-' + [Guid]::NewGuid().ToString('N'))
$zipFile = Join-Path $temporary 'winCodeSign-source.zip'
$extract = Join-Path $temporary 'source'
$stage = Join-Path $cacheRoot ('stage-astral-' + [Guid]::NewGuid().ToString('N'))
$downloadUrl = 'https://github.com/electron-userland/electron-builder-binaries/archive/refs/tags/winCodeSign-2.6.0.zip'
try {
  New-Item -ItemType Directory -Force -Path $temporary, $extract, $cacheRoot | Out-Null
  Write-Host '[1/4] Descarc arhiva oficiala winCodeSign (GitHub, Source ZIP)...'
  Invoke-WebRequest -Uri $downloadUrl -OutFile $zipFile -MaximumRedirection 8 -UseBasicParsing -TimeoutSec 120
  if ((Get-Item -LiteralPath $zipFile).Length -lt 10000) {
    throw 'Arhiva descarcata este prea mica sau incompleta.'
  }
  Write-Host '[2/4] Extrag fara linkuri simbolice...'
  Expand-Archive -LiteralPath $zipFile -DestinationPath $extract -Force
  $source = Join-Path $extract 'electron-builder-binaries-winCodeSign-2.6.0\winCodeSign'
  if (-not (Test-Path -LiteralPath (Join-Path $source 'rcedit-x64.exe') -PathType Leaf)) {
    throw 'Arhiva oficiala nu contine rcedit-x64.exe in folderul asteptat.'
  }
  Write-Host '[3/4] Pregatesc cache-ul de compilare Windows...'
  New-Item -ItemType Directory -Force -Path $stage | Out-Null
  Copy-Item -Path (Join-Path $source '*') -Destination $stage -Recurse -Force
  if (-not (Test-Path -LiteralPath (Join-Path $stage 'rcedit-x64.exe') -PathType Leaf)) {
    throw 'rcedit-x64.exe nu a putut fi copiat in cache.'
  }
  if (Test-Path -LiteralPath $target) {
    # Elimina doar folderul tinta incomplet creat anterior de Electron Builder.
    Remove-Item -LiteralPath $target -Recurse -Force
  }
  Move-Item -LiteralPath $stage -Destination $target
  if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) {
    throw 'Verificarea finala a utilitarului rcedit a esuat.'
  }
  Write-Host '[4/4] [OK] Cache reparat. Iconita si metadata EXE se pot aplica normal.'
  exit 0
} catch {
  Write-Host ('[ATENTIE] Nu am putut pregati automat cache-ul: ' + $_.Exception.Message) -ForegroundColor Yellow
  Write-Host 'Solutie alternativa: activeaza Windows Developer Mode (Settings > For developers), apoi ruleaza din nou build-ul.'
  Write-Host 'Nu dezactiva antivirusul sau alte protectii Windows.'
  exit 1
} finally {
  if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Recurse -Force -ErrorAction SilentlyContinue }
}
