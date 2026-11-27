'use strict';
// Optional, user-initiated portable Temurin JDK installation on Windows x64.
// Official Adoptium API provides the metadata and SHA-256 hash; do not use unverified mirrors.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { createTransferMeter } = require('./transfer-meter');
const { pipeline } = require('node:stream/promises');
const { Readable, Transform } = require('node:stream');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);
const SUPPORTED = Object.freeze([8, 16, 17, 21, 25]);
const PERMITTED_HOSTS = new Set(['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com', 'api.adoptium.net']);
const HASH_RE = /^[0-9a-f]{64}$/i;
// Windows Defender and filesystem indexers can temporarily hold extracted JDK
// files open. Retry directory publication and use a verified copy as fallback.
const MOVE_BLOCKED = new Set(['EPERM', 'EACCES', 'EBUSY', 'EEXIST', 'ENOTEMPTY']);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
function isBlockedFileOperation(error) { return MOVE_BLOCKED.has(error?.code); }
async function pathExists(file) {
  try { await fsp.lstat(file); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}
function recoveryDir(root, major) {
  return path.join(root, `temurin-${major}-recovery-${crypto.randomUUID()}`);
}
async function installedCandidates(root, major) {
  const stable = path.join(root, `temurin-${major}`);
  const items = await fsp.readdir(root, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  const recovered = items.filter(entry => entry.isDirectory() &&
    entry.name.startsWith(`temurin-${major}-recovery-`))
    .map(entry => path.join(root, entry.name));
  return [stable, ...recovered];
}
async function availableJava(major, root, inspect) {
  for (const directory of await installedCandidates(root, major)) {
    const executable = await findJava(directory);
    if (!executable) continue;
    if (!inspect) return executable;
    const info = await inspect(executable).catch(() => null);
    if (info?.major === major && info.bits !== 32) return executable;
  }
  return null;
}
async function publishDirectory(source, target, options = {}) {
  const { renameDirectory = fsp.rename, copyDirectory = (from, to) => fsp.cp(from, to, {
    recursive: true, force: false, errorOnExist: true
  }), delay = pause, onProgress = () => {}, major = '?' } = options;
  // Do not overwrite an existing (possibly running) JDK. A unique recovery
  // destination is used by the caller if the target is occupied.
  if (await pathExists(target)) {
    const error = new Error(`Directorul Java este deja ocupat: ${path.basename(target)}`);
    error.code = 'EEXIST';
    throw error;
  }
  let renameFailure;
  const waits = [160, 320, 600, 1000, 1700, 2400];
  for (let trial = 0; trial <= waits.length; trial++) {
    try {
      await renameDirectory(source, target);
      return 'moved';
    } catch (error) {
      if (!isBlockedFileOperation(error)) throw error;
      renameFailure = error;
      if (trial < waits.length) {
        if (trial === 0) onProgress(`Java ${major}: Windows a blocat temporar mutarea. Reîncerc...`);
        await delay(waits[trial]);
      }
    }
  }
  // A copy avoids the Windows directory rename restriction caused by open
  // handles from antivirus / ZIP extraction. SHA-256 was checked before unzip.
  onProgress(`Java ${major}: mutarea a fost blocată (${renameFailure.code}); încerc o copiere sigură...`);
  if (await pathExists(target)) {
    const error = new Error('Destinația a apărut în timpul instalării.');
    error.code = 'EEXIST';
    throw error;
  }
  await copyDirectory(source, target);
  return 'copied';
}

function metadataUrl(major) {
  if (!SUPPORTED.includes(major)) throw new Error('Versiune Java indisponibilă. Sunt acceptate Java ' + SUPPORTED.join(', ') + '.');
  return `https://api.adoptium.net/v3/assets/latest/${major}/hotspot?architecture=x64&image_type=jdk&os=windows&vendor=eclipse`;
}
function metadataBackupUrl(major) {
  if (!SUPPORTED.includes(major)) throw new Error('Versiune Java indisponibilă.');
  return `https://api.adoptium.net/v3/assets/feature_releases/${major}/ga?architecture=x64&image_type=jdk&os=windows&vendor=eclipse&page_size=10&sort_method=DATE&sort_order=DESC`;
}
function choosePackage(assets) {
  const record = Array.isArray(assets) ? assets.find(a => {
    const p = a?.binary?.package;
    try { const url = new URL(p?.link); return url.protocol === 'https:' && PERMITTED_HOSTS.has(url.hostname) && url.pathname.toLowerCase().endsWith('.zip') && HASH_RE.test(p.checksum); }
    catch { return false; }
  }) : null;
  if (!record) throw new Error('Nu am primit un ZIP Windows x64 și un SHA-256 valid de la Eclipse Temurin.');
  return { url: record.binary.package.link, checksum: record.binary.package.checksum.toLowerCase(), size: Number(record.binary.package.size) || null };
}
async function extractWindowsZip(archive, dir) {
  // PowerShell cannot access a .ps1 inside Electron app.asar. Copy the known,
  // bundled static script to a real temporary file beside the downloaded ZIP.
  const script = path.join(path.dirname(archive), 'unzip-java.ps1');
  await fsp.copyFile(path.join(__dirname, 'unzip-java.ps1'), script);
  try {
    await execFileAsync('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', script, archive, dir
    ], { timeout: 300000, windowsHide: true, maxBuffer: 1024 * 1024 });
  } catch (error) {
    throw new Error('Extragerea Java cu Windows PowerShell a eșuat: ' + (error.stderr || error.message));
  } finally {
    await fsp.rm(script, { force: true }).catch(() => {});
  }
}
async function findJava(dir) {
  // Support legacy runtime layout as well as unzipped Temurin distributions.
  const pending = [{ dir, depth: 0 }];
  while (pending.length) {
    const item = pending.shift();
    const candidate = path.join(item.dir, 'bin', 'java.exe');
    if (fs.existsSync(candidate)) return candidate;
    if (item.depth >= 3) continue;
    const contents = await fsp.readdir(item.dir, { withFileTypes: true }).catch(() => []);
    for (const entry of contents) {
      if (entry.isDirectory() && entry.name !== 'bin' && !entry.name.startsWith('.')) {
        pending.push({ dir: path.join(item.dir, entry.name), depth: item.depth + 1 });
      }
    }
  }
  return null;
}
async function downloadJava(major, root, options = {}) {
  const { fetcher = fetch, extract = extractWindowsZip, inspect = null, onProgress = () => {}, onTransfer = () => {} } = options;
  if (process.platform !== 'win32' && !options.allowTestPlatform) throw new Error('Instalarea integrată Java este disponibilă pe Windows x64.');
  if (process.arch !== 'x64' && !options.allowTestPlatform) throw new Error('Ai nevoie de Windows x64 pentru acest installer Java.');
  await fsp.mkdir(root, { recursive: true });
  const existing = await availableJava(major, root, inspect);
  if (existing) return { path: existing, major, alreadyInstalled: true };
  const stable = path.join(root, `temurin-${major}`);
  if (await pathExists(stable)) {
    onProgress(`Java ${major}: folderul existent nu trece verificarea. Îl păstrez și instalez separat, fără să-l șterg.`);
  }
  onProgress(`Consult Eclipse Temurin ${major}...`);
  let pkg;
  const metadataErrors = [];
  for (const url of [metadataUrl(major), metadataBackupUrl(major)]) {
    try {
      const metadata = await fetcher(url, { signal: AbortSignal.timeout(30000) });
      if (!metadata.ok) throw new Error(`HTTP ${metadata.status}`);
      pkg = choosePackage(await metadata.json());
      break;
    } catch (error) { metadataErrors.push(String(error.message || error)); }
  }
  if (!pkg) throw new Error(`Eclipse Temurin ${major} nu a returnat un pachet Windows x64 valid: ${metadataErrors.join(' | ')}`);
  const staging = path.join(root, `.java-${major}-${crypto.randomUUID()}`);
  const archive = path.join(staging, 'temurin.zip');
  const extracted = path.join(staging, 'extracted');
  await fsp.mkdir(staging, { recursive: true });
  try {
    let lastError;
    for (let trial = 1; trial <= 2; trial++) {
      try {
        onProgress(`Descarc Java ${major} (${trial}/2)...`);
        const res = await fetcher(pkg.url, { signal: AbortSignal.timeout(180000) });
        const actual = new URL(res.url || pkg.url);
        if (!res.ok || !res.body || actual.protocol !== 'https:' || !PERMITTED_HOSTS.has(actual.hostname)) {
          throw new Error(`Descărcare Java blocată (HTTP ${res.status}, gazdă ${actual.hostname}).`);
        }
        const digest = crypto.createHash('sha256');
        let downloaded = 0;
        const transfer = createTransferMeter({ name: `Java ${major} · Temurin ZIP`, total: pkg.size || Number(res.headers?.get?.('content-length')), report: onTransfer });
        const maxBytes = 400 * 1024 * 1024;
        const meter = new Transform({ transform(chunk, encoding, done) {
          downloaded += chunk.length;
          if (downloaded > maxBytes) return done(new Error('Arhiva Java depășește 400 MB.'));
          digest.update(chunk);
          transfer.add(chunk.length);
          if (downloaded % (8 * 1024 * 1024) < chunk.length) onProgress(`Java ${major}: ${Math.round(downloaded / 1048576)} MB descărcați...`);
          done(null, chunk);
        } });
        await pipeline(Readable.fromWeb(res.body), meter, fs.createWriteStream(archive));
        transfer.finish();
        if (digest.digest('hex') !== pkg.checksum) throw new Error('SHA-256 invalid. Arhiva Java nu va fi instalată.');
        lastError = null;
        break;
      } catch (err) { lastError = err; await fsp.rm(archive, { force: true }); }
    }
    if (lastError) throw lastError;
    onProgress(`Java ${major}: SHA-256 verificat, extrag fișierele...`);
    await fsp.mkdir(extracted, { recursive: true });
    await extract(archive, extracted);
    const executable = await findJava(extracted);
    if (!executable) throw new Error('Arhiva Java nu conține bin/java.exe în structura așteptată.');
    if (inspect && (await inspect(executable))?.major !== major) throw new Error(`Java extras nu corespunde versiunii ${major}.`);
    // Do not rename/delete a runtime that might be in use by a running game.
    // Publish a new runtime to the stable path, or to a dedicated recovery
    // directory if the stable path is occupied or Windows blocks it.
    const firstTarget = (await pathExists(stable)) ? recoveryDir(root, major) : stable;
    let installedPath = null;
    let publishError = null;
    const chosenTargets = [firstTarget, recoveryDir(root, major)];
    for (const destination of chosenTargets) {
      try {
        const method = await publishDirectory(extracted, destination, {
          onProgress, major,
          renameDirectory: options.renameDirectory,
          copyDirectory: options.copyDirectory,
          delay: options.delay
        });
        const installed = await findJava(destination);
        if (!installed) throw new Error('Java copiat, dar executabilul bin/java.exe lipsește.');
        if (inspect) {
          const checked = await inspect(installed).catch(() => null);
          if (checked?.major !== major || checked?.bits === 32) {
            throw new Error(`Java ${major} instalat, dar nu trece verificarea executabilului / arhitecturii.`);
          }
        }
        installedPath = installed;
        onProgress(`Java ${major}: instalarea a fost verificată (${method === 'copied' ? 'copiere compatibilă Windows' : 'mutare'}).`);
        break;
      } catch (error) {
        publishError = error;
        // Don't retry a damaged archive or failed version validation in a
        // different directory: these cannot be repaired by changing its name.
        if (!isBlockedFileOperation(error)) throw error;
        onProgress(`Java ${major}: Windows a blocat directorul ${path.basename(destination)} (${error.code}). Încerc o locație nouă...`);
      }
    }
    if (!installedPath) {
      const details = publishError?.message || 'Windows a blocat copierea Java';
      throw new Error(`Nu pot salva Java ${major} în folderul runtimes: ${details}. Închide Minecraft / alt launcher și verifică protecția antivirus pentru folderul AppData.`);
    }
    onProgress(`Java ${major} instalat și verificat.`);
    return { path: installedPath, major, alreadyInstalled: false };

  } finally { await fsp.rm(staging, { recursive: true, force: true }).catch(() => {}); }
}
module.exports = { SUPPORTED, metadataUrl, metadataBackupUrl, choosePackage, findJava, downloadJava, extractWindowsZip, publishDirectory, installedCandidates };
