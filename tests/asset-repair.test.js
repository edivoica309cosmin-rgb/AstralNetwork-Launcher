'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { sanitizeLogMessage, readAssetIndex, downloadAsset, repairMissingAssets, isValidFile } = require('../src/main/asset-repair');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mythral-assets-'));
const base = '1.21.11';
const data = Buffer.from('resurse de test pentru AstralNetwork v1.0.8');
const hash = crypto.createHash('sha1').update(data).digest('hex');
const index = { objects: { 'minecraft/sounds/test.ogg': { hash, size: data.length } } };
const indexBytes = Buffer.from(JSON.stringify(index));
const indexHash = crypto.createHash('sha1').update(indexBytes).digest('hex');
const indexUrl = 'https://piston-meta.mojang.com/test/assets.json';
const assetUrl = `https://resources.download.minecraft.net/${hash.slice(0,2)}/${hash}`;
const assetFile = path.join(root, 'assets', 'objects', hash.slice(0,2), hash);
const indexFile = path.join(root, 'assets', 'indexes', '29.json');
const versionFile = path.join(root, 'versions', base, base + '.json');
fs.mkdirSync(path.dirname(versionFile), { recursive: true });
fs.writeFileSync(versionFile, JSON.stringify({ assetIndex: { id: '29', url: indexUrl, sha1: indexHash } }));
const fetched = [];
const fetcher = async url => {
  fetched.push(url);
  if (url === indexUrl) return new Response(indexBytes, { status: 200 });
  if (url === assetUrl) return new Response(data, { status: 200 });
  throw Error('Untrusted request URL: ' + url);
};

test('detectează și elimină identificatorii de sesiune din log', () => {
  const raw = 'Session ID is token:0:deadbeef; Authorization: Bearer abc.def.ghi; https://host/?token=s3cr3t';
  const safe = sanitizeLogMessage(raw);
  assert.doesNotMatch(safe, /deadbeef|abc\.def|s3cr3t/);
  assert.match(safe, /REDACTAT/);
});

test('citește indexul oficial și validează SHA1', async () => {
  const contents = await readAssetIndex(root, base, fetcher);
  assert.deepEqual(contents, index);
  assert.deepEqual(fetched, [indexUrl]);
  assert.equal(fs.readFileSync(indexFile, 'utf8'), indexBytes.toString());
});

test('descarcă din Mojang doar asset-ul lipsă, și verifică hash/dimensiune', async () => {
  const progress = [];
  const result = await repairMissingAssets(root, base, { fetcher, onProgress: x => progress.push(x) });
  assert.equal(result.missing, 1);
  assert.equal(result.repaired, 1);
  assert.equal(result.failed, 0);
  assert.equal(fs.readFileSync(assetFile, 'utf8'), data.toString());
  assert.ok(progress.some(x => x.phase === 'downloading'));
  assert.ok(fetched.includes(assetUrl));
  assert.equal(await isValidFile(assetFile, hash, data.length), true);
});

test('nu descarcă din nou fișierele valide', async () => {
  fetched.length = 0;
  const result = await repairMissingAssets(root, base, { fetcher });
  assert.equal(result.missing, 0);
  assert.equal(result.repaired, 0);
  assert.deepEqual(fetched, []);
});

test('repară fișierele corupte chiar când dimensiunea este aceeași', async () => {
  fs.writeFileSync(assetFile, Buffer.alloc(data.length, 65));
  assert.equal(await isValidFile(assetFile, hash, data.length), false);
  const result = await repairMissingAssets(root, base, { fetcher });
  assert.equal(result.repaired, 1);
  assert.equal(await isValidFile(assetFile, hash, data.length), true);
});

test('respinge asset-urile cu SHA1 incorect, fără fișiere parțiale rămase', async () => {
  await fsp.unlink(assetFile);
  const corruptFetcher = async () => new Response(Buffer.alloc(data.length, 90), { status: 200 });
  await assert.rejects(downloadAsset(root, { hash, size: data.length }, { fetcher: corruptFetcher, retries: 1 }), /SHA1/);
  assert.equal(fs.existsSync(assetFile), false);
  const leftovers = (await fsp.readdir(path.dirname(assetFile))).filter(x => x.includes('.part-'));
  assert.deepEqual(leftovers, []);
});

test('raportează eroarea exactă după descărcare eșuată, fără a marca succes', async () => {
  const errors = [];
  const result = await repairMissingAssets(root, base, {
    fetcher: async (url) => url === assetUrl ? new Response('', { status: 503 }) : fetcher(url),
    onError: error => errors.push(error)
  });
  assert.equal(result.failed, 1);
  assert.equal(result.repaired, 0);
  assert.match(errors[0], /HTTP 503/);
});

test.after(() => fs.rmSync(root, { recursive: true, force: true }));
