# AstralNetwork Launcher 1.0.4 - instalare directa a executabilului Electron.
# Sursa: release oficial Electron de pe GitHub; mirror-ul este folosit doar cu hash oficial.
# Nu necesita drepturi de administrator.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$project = Split-Path -Parent $MyInvocation.MyCommand.Path
$electronRoot = Join-Path $project 'node_modules\electron'
$electronJson = Join-Path $electronRoot 'package.json'
if (-not (Test-Path -LiteralPath $electronJson)) {
    throw 'Lipseste pachetul Electron. Executa npm install in folderul launcherului, apoi reincearca.'
}
$pkg = Get-Content -LiteralPath $electronJson -Raw | ConvertFrom-Json
$version = [string]$pkg.version
if ($version -notmatch '^\d+\.\d+\.\d+([-.][a-zA-Z0-9.-]+)?$') { throw "Versiune Electron neasteptata: $version" }
$arch = ((& node -p 'process.arch') | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or @('x64','arm64','ia32') -notcontains $arch) { throw "Arhitectura Windows neacceptata: $arch" }
$asset = "electron-v$version-win32-$arch.zip"
$releaseBase = "https://github.com/electron/electron/releases/download/v$version"
$officialZip = "$releaseBase/$asset"
$officialChecksums = "$releaseBase/SHASUMS256.txt"
$mirrorZip = "https://repo.huaweicloud.com/electron/$version/$asset"
$work = Join-Path $env:TEMP ("AstralNetwork-Electron-" + [guid]::NewGuid().ToString('N'))
$zip = Join-Path $work $asset
$stage = Join-Path $electronRoot ("dist-new-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $work | Out-Null

function Download-File([string]$url, [string]$dest) {
    Write-Host "[DESCARCARE] $url"
    Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing -TimeoutSec 900 -Headers @{ 'User-Agent' = 'AstralNetwork-Launcher/1.0.4' }
}
function Official-Hash([string]$file) {
    $shaPath = Join-Path $work 'SHASUMS256.txt'
    try {
        Download-File $officialChecksums $shaPath
        $regex = '^([a-fA-F0-9]{64})\s+\*?' + [regex]::Escape($file) + '$'
        foreach ($line in [System.IO.File]::ReadAllLines($shaPath)) {
            if ($line.Trim() -match $regex) { return $Matches[1].ToLowerInvariant() }
        }
        Write-Host '[INFO] Arhiva nu a fost gasita in lista oficiala de checksum-uri.'
    } catch {
        Write-Host "[INFO] Nu pot descarca fisierul SHASUMS oficial: $($_.Exception.Message)"
    }
    try {
        $apiUrl = "https://api.github.com/repos/electron/electron/releases/tags/v$version"
        $response = Invoke-RestMethod -Uri $apiUrl -Headers @{ 'User-Agent' = 'AstralNetwork-Launcher/1.0.4'; 'Accept' = 'application/vnd.github+json' } -TimeoutSec 90
        $matched = @($response.assets | Where-Object { $_.name -eq $file })
        if ($matched.Count -ge 1 -and ([string]$matched[0].digest) -match '^sha256:([a-fA-F0-9]{64})$') {
            return $Matches[1].ToLowerInvariant()
        }
    } catch {
        Write-Host "[INFO] Nu pot obtine hash-ul din GitHub API: $($_.Exception.Message)"
    }
    throw 'Nu am putut obtine un SHA256 oficial. Verifica accesul la github.com si api.github.com. Nu instalez un executabil neverificat.'
}

try {
    Write-Host "[1/5] Electron $version pentru Windows $arch"
    $expected = Official-Hash $asset
    Write-Host "[2/5] Hash SHA256 oficial obtinut: $expected"
    try {
        Download-File $officialZip $zip
        Write-Host '[OK] Arhiva descarcata de pe GitHub Releases.'
    } catch {
        Write-Host "[ATENTIE] GitHub Releases nu raspunde: $($_.Exception.Message)"
        Write-Host '[INFO] Incerc oglinda alternativa; SHA256 ramane verificat cu hash-ul oficial GitHub.'
        if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
        Download-File $mirrorZip $zip
    }
    Write-Host '[3/5] Verific integritatea arhivei SHA256...'
    $actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $expected) { throw "Hash-ul arhivei nu corespunde! Asteptat: $expected; obtinut: $actual. Instalarea a fost oprita." }
    Write-Host '[OK] SHA256 valid.'

    Write-Host '[4/5] Extrag executabilul Electron...'
    Expand-Archive -LiteralPath $zip -DestinationPath $stage -Force
    $newExe = Join-Path $stage 'electron.exe'
    if (-not (Test-Path -LiteralPath $newExe -PathType Leaf)) { throw 'Arhiva nu contine electron.exe la calea asteptata.' }
    $dist = Join-Path $electronRoot 'dist'
    if (Test-Path -LiteralPath $dist) { Remove-Item -LiteralPath $dist -Recurse -Force }
    Move-Item -LiteralPath $stage -Destination $dist
    [System.IO.File]::WriteAllText((Join-Path $electronRoot 'path.txt'), 'electron.exe', [System.Text.Encoding]::ASCII)

    Write-Host '[5/5] Verific executabilul folosind fisierul JavaScript dedicat...'
    $verifier = Join-Path $project 'VERIFICA-ELECTRON.cjs'
    if (-not (Test-Path -LiteralPath $verifier -PathType Leaf)) { throw 'Lipseste VERIFICA-ELECTRON.cjs.' }
    & node $verifier
    if ($LASTEXITCODE -ne 0) { throw 'Electron nu a trecut verificarea dupa extragere.' }
    Write-Host '[OK] Electron pregatit pentru pornire.' 
} finally {
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue }
}
