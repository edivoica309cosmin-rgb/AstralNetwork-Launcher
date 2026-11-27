'use strict';

// Independent fallback for interrupted Mojang asset downloads.
// Only official SHA1-addressed resources are accepted and written atomically.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { setTimeout: sleep } = require('node:timers/promises');

const SHA1 = /^[a-f0-9]{40}$/i;
const SAFE_ID = /^[a-zA-Z0-9._-]{1,100}$/;
const OFFICIAL_ASSETS = 'https://resources.download.minecraft.net';

function sanitizeLogMessage(message) {
  return String(message)
    // Offline and Microsoft session identifiers must not be published in diagnostic logs.
    .replace(/(Session ID is\s+token:)[^\s<>]+/gi, '$1[REDACTAT]')
    .replace(/(\bAuthorization\s*[:=]\s*Bearer\s+)[A-Za-z0-9._~-]+/gi, '$1[REDACTAT]')
    .replace(/(\b(?:access[_-]?token|refresh[_-]?token|password|session[_-]?id)\b\s*[=:]\s*)[^\s"'<>]+/gi, '$1[REDACTAT]')
    .replace(/([?&](?:access_token|token|key|signature)=)[^&\s]+/gi, '$1[REDACTAT]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~-]+/gi, '$1[REDACTAT]');
}

async function checksum(file) {
  const hasher = crypto.createHash('sha1');
  for await (const chunk of fs.createReadStream(file)) hasher.update(chunk);
  return hasher.digest('hex');
}

async function isValidFile(file, expectedHash, expectedSize) {
  try {
    const stat = await fsp.stat(file);
    if (!stat.isFile() || (Number.isInteger(expectedSize) && stat.size !== expectedSize)) return false;
    return (await checksum(file)).toLowerCase() === expectedHash.toLowerCase();
  } catch (err) {
    if (err.code === 'ENOENT') return false;
    throw err;
  }
}

async function readAssetIndex(root, base, fetcher = fetch) {
  if (!SAFE_ID.test(base)) throw new Error('Identificator Minecraft invalid.');
  const versionFile = path.join(root, 'versions', base, `${base}.json`);
  let version;
  try { version = JSON.parse(await fsp.readFile(versionFile, 'utf8')); }
  catch (err) { throw new Error(`Metadatele ${base} lipsesc sau sunt invalide: ${err.message}`); }
  const info = version.assetIndex;
  if (!info || !SAFE_ID.test(info.id || '')) throw new Error(`Indexul de resurse nu există în metadatele ${base}.`);
  const indexFile = path.join(root, 'assets', 'indexes', `${info.id}.json`);
  let bytes;
  try { bytes = await fsp.readFile(indexFile); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  if (!bytes || (SHA1.test(info.sha1 || '') && crypto.createHash('sha1').update(bytes).digest('hex') !== info.sha1.toLowerCase())) {
    if (!/^https:\/\//.test(info.url || '')) throw new Error('URL index resurse invalid (necesită HTTPS).');
    const host = new URL(info.url).hostname;
    if (!['piston-meta.mojang.com', 'launchermeta.mojang.com', 'resources.download.minecraft.net'].includes(host)) {
      throw new Error('Indexul de resurse nu este găzduit de un domeniu Mojang cunoscut.');
    }
    const response = await fetcher(info.url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Nu pot descărca indexul: HTTP ${response.status} (${host}).`);
    bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 25 * 1024 * 1024) throw new Error('Indexul depășește dimensiunea permisă.');
    if (SHA1.test(info.sha1 || '') && crypto.createHash('sha1').update(bytes).digest('hex') !== info.sha1.toLowerCase()) {
      throw new Error('Hash SHA1 invalid pentru indexul de resurse Mojang.');
    }
    await fsp.mkdir(path.dirname(indexFile), { recursive: true });
    const temp = indexFile + '.part-' + crypto.randomUUID();
    try { await fsp.writeFile(temp, bytes); await fsp.rename(temp, indexFile); }
    finally { await fsp.rm(temp, { force: true }).catch(() => {}); }
  }
  let index;
  try { index = JSON.parse(bytes.toString('utf8')); }
  catch { throw new Error('Indexul de resurse este corupt sau invalid JSON.'); }
  if (!index.objects || typeof index.objects !== 'object' || Array.isArray(index.objects)) {
    throw new Error('Indexul de resurse nu conține obiectele Minecraft.');
  }
  return index;
}

async function downloadAsset(root, entry, { fetcher = fetch, retries = 3 } = {}) {
  const { hash, size } = entry;
  if (!SHA1.test(hash) || !Number.isSafeInteger(size) || size < 0) throw new Error('Asset cu hash/mărime invalidă.');
  const destination = path.join(root, 'assets', 'objects', hash.slice(0, 2), hash);
  if (await isValidFile(destination, hash, size)) return false;
  await fsp.mkdir(path.dirname(destination), { recursive: true });
  let lastError;
  for (let attempt = 0; attempt < retries; attempt++) {
    const temporary = `${destination}.part-${crypto.randomUUID()}`;
    try {
      const url = `${OFFICIAL_ASSETS}/${hash.slice(0, 2)}/${hash}`;
      const response = await fetcher(url, { signal: AbortSignal.timeout(40000) });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status} pentru asset ${hash.slice(0, 12)}`);
      await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(temporary, { flags: 'wx' }));
      if (!(await isValidFile(temporary, hash, size))) throw new Error(`SHA1 / dimensiune incorectă pentru asset ${hash.slice(0, 12)}`);
      await fsp.rename(temporary, destination);
      return true;
    } catch (error) {
      lastError = error;
      if (attempt < retries - 1) await sleep(300 * (attempt + 1));
    } finally {
      await fsp.rm(temporary, { force: true }).catch(() => {});
    }
  }
  throw lastError || new Error('Descărcarea unui asset a eșuat.');
}

async function repairMissingAssets(root, base, options = {}) {
  const { fetcher = fetch, concurrency = 2, onProgress = () => {}, onError = () => {} } = options;
  const index = await readAssetIndex(root, base, fetcher);
  const entries = new Map();
  for (const object of Object.values(index.objects)) {
    if (object && SHA1.test(object.hash || '') && Number.isSafeInteger(object.size) && object.size >= 0) {
      entries.set(object.hash, { hash: object.hash, size: object.size });
    }
  }
  if (!entries.size) throw new Error('Indexul Minecraft nu conține asset-uri valide.');
  const all = [...entries.values()];
  let cursor = 0;
  let repaired = 0;
  let missing = 0;
  let failed = 0;
  const failures = [];
  onProgress({ phase: 'checking', total: all.length, checked: 0 });
  // Check for corrupt assets too, not only missing paths.
  const needs = [];
  for (const [i, entry] of all.entries()) {
    const file = path.join(root, 'assets', 'objects', entry.hash.slice(0, 2), entry.hash);
    if (!(await isValidFile(file, entry.hash, entry.size))) needs.push(entry);
    if ((i + 1) % 100 === 0) onProgress({ phase: 'checking', total: all.length, checked: i + 1 });
  }
  missing = needs.length;
  onProgress({ phase: 'downloading', total: missing, done: 0, repaired: 0, failed: 0 });
  if (!missing) return { total: all.length, missing, repaired, failed, failures };
  const worker = async () => {
    while (true) {
      const i = cursor++;
      if (i >= needs.length) break;
      try { await downloadAsset(root, needs[i], { fetcher }); repaired++; }
      catch (error) {
        failed++;
        const message = sanitizeLogMessage(error.message || String(error)).slice(0, 180);
        if (failures.length < 6) failures.push(message);
        onError(message);
      }
      const done = repaired + failed;
      if (done === missing || done % 25 === 0) onProgress({ phase: 'downloading', total: missing, done, repaired, failed });
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, Math.floor(concurrency)), 4) }, worker));
  return { total: all.length, missing, repaired, failed, failures };
}

module.exports = { sanitizeLogMessage, readAssetIndex, downloadAsset, repairMissingAssets, isValidFile };
