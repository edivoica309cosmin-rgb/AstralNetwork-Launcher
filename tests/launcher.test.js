'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const Module = require('node:module');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'mythral-test-'));
const root = path.join(temp, 'minecraft');
const calls = [];
const mockElectron = {
  app: { getPath: () => temp }, safeStorage: { isEncryptionAvailable: () => false },
  dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
  shell: { openPath: async () => '' }
};
function mockVersion(version) {
  const fileDir = path.join(root, 'versions', version);
  fs.mkdirSync(fileDir, { recursive: true });
  fs.writeFileSync(path.join(fileDir, `${version}.json`), JSON.stringify({ javaVersion: { majorVersion: 21 } }));
  fs.writeFileSync(path.join(fileDir, `${version}.jar`), 'mock-client-jar');
  return version;
}
const fakeProcess = () => {
  const proc = new EventEmitter();
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.pid = 1234;
  proc.exitCode = null;
  return proc;
};
const core = {
  Version: { parse: async (_root, version) => ({ id: version }) },
  launch: async options => { calls.push({ method: 'launch', options }); return fakeProcess(); }
};
const installer = {
  getVersionList: async () => ({ versions: [
    { id: '1.21.5', type: 'release' },
    { id: '1.20.1', type: 'release' }
  ] }),
  install: async (meta) => { calls.push({ method: 'vanilla', meta }); mockVersion(meta.id); },
  installVersion: async meta => {
    calls.push({ method: 'client', meta });
    if (!fs.existsSync(path.join(root, 'versions', meta.id, `${meta.id}.json`))) mockVersion(meta.id);
    const jar = path.join(root, 'versions', meta.id, `${meta.id}.jar`);
    fs.writeFileSync(jar, 'test-jar');
  },
  installLibraries: async () => { calls.push({ method: 'libraries' }); },
  getLoaderArtifactListFor: async () => [{ loader: { version: '0.16.0', stable: true } }],
  installFabric: async (artifact, _root) => { calls.push({ method: 'fabric', artifact }); return mockVersion('1.20.1-fabric0.16.0'); },
  getForgeVersionList: async () => ({ versions: [{ version: '47.0.0', mcversion: '1.20.1' }] }),
  installForge: async (forge, _root) => { calls.push({ method: 'forge', forge }); return mockVersion('1.20.1-forge47.0.0'); },
  installNeoForged: async (_, ver) => { calls.push({ method: 'neoforge', ver }); return mockVersion('neoforge-' + ver); },
  installOptifine: async () => { calls.push({ method: 'optifine' }); return mockVersion('1.20.1-OptiFine_HD_U_I6'); },
  installDependencies: async version => { calls.push({ method: 'dependencies', version }); }
};
const oldLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'electron') return mockElectron;
  if (request === '@xmcl/core') return core;
  if (request === '@xmcl/installer') return installer;
  return oldLoad.apply(this, arguments);
};
const { Store } = require('../src/main/store');
const { Engine, parseMavenVersions, describeNetworkError, downloadErrorDetails, safeGameMemory } = require('../src/main/engine');
// Keep scoped mocks active until tests complete, including runtime lazy requires.
const store = new Store();
const engine = new Engine(store, () => {});
engine.javaStatus = async () => ({ ok: true, java: { path: 'java', major: 21 } });
engine.fetchJson = async () => ({ javaVersion: { majorVersion: 21 } });
engine.fetchManifest = async () => ({ versions: [
  { id: '1.21.5', type: 'release', url: 'https://piston-meta.mojang.com/v1/packages/test/1.21.5.json' },
  { id: '1.20.1', type: 'release', url: 'https://piston-meta.mojang.com/v1/packages/test/1.20.1.json' }
] });
engine.fetchText = async url => {
  if (url.includes('maven.neoforged.net')) return '<metadata><versioning><versions><version>21.5.14</version><version>21.5.21</version><version>21.4.0</version></versions></versioning></metadata>';
  if (!url.includes('maven.minecraftforge.net')) throw new Error('Unexpected Maven endpoint');
  return '<metadata><versioning><versions><version>1.20.1-47.2.0</version><version>1.21.5-55.0.0</version><version>1.20.1-47.4.13</version><version>1.20.1-47.3.0-beta</version></versions></versioning></metadata>';
};

test('nickname valid și UUID offline determinist', () => {
  assert.throws(() => engine.setOfflineName('a'), /3–16/);
  assert.throws(() => engine.setOfflineName('../test'), /3–16/);
  const a = engine.setOfflineName('Test_Player');
  const b = engine.setOfflineName('Test_Player');
  assert.match(a.id, /^[0-9a-f]{32}$/);
  assert.equal(a.id, b.id);
  assert.equal(store.settings.accountMode, 'offline');
  assert.equal(store.settings.offlineName, 'Test_Player');
});

test('stocarea și restaurarea nickname-ului offline', () => {
  const secondStore = new Store();
  const secondEngine = new Engine(secondStore, () => {});
  assert.equal(secondEngine.account.name, 'Test_Player');
  assert.equal(secondEngine.account.type, 'Offline');
});

test('instalare Vanilla și lansare offline cu argumentele corecte', async () => {
  const p = await engine.installProfile({ version: '1.20.1', loader: 'vanilla' });
  assert.equal(p.loader, 'vanilla');
  const launch = await engine.launchProfile({ id: p.id });
  assert.equal(launch.pid, 1234);
  const args = calls.find(c => c.method === 'launch').options;
  assert.equal(args.accessToken, '0');
  assert.equal(args.userType, 'legacy');
  assert.equal(args.gameProfile.name, 'Test_Player');
  assert.equal(args.resourcePath, root);
  assert.ok(args.gamePath.startsWith(path.join(root, 'instances')));
  engine.process.emit('exit', 0, null);
});

test('instalare Fabric: loader, biblioteci și profil individual', async () => {
  const p = await engine.installProfile({ version: '1.20.1', loader: 'fabric' });
  assert.equal(p.versionId, '1.20.1-fabric0.16.0');
  assert.ok(calls.some(c => c.method === 'fabric'));
  assert.ok(calls.some(c => c.method === 'libraries'));
});

test('instalare Forge cu versiune compatibilă', async () => {
  const p = await engine.installProfile({ version: '1.20.1', loader: 'forge' });
  assert.equal(p.loader, 'forge');
  assert.equal(calls.find(c => c.method === 'forge').forge.version, '47.4.13');
  assert.equal(calls.find(c => c.method === 'forge').forge.mcversion, '1.20.1');
});

test('instalare NeoForge cu build introdus explicit', async () => {
  const p = await engine.installProfile({ version: '1.21.5', loader: 'neoforge', loaderVersion: '21.5.14' });
  assert.equal(p.loader, 'neoforge');
  assert.ok(calls.some(c => c.method === 'neoforge'));
});

test('OptiFine cere un installer ales și verifică versiunea', async () => {
  await assert.rejects(engine.installProfile({ version: '1.20.1', loader: 'optifine' }), /Selectează/);
  engine.optifineJar = '/tmp/OptiFine_1.21.5_HD_U_I6.jar';
  await assert.rejects(engine.installProfile({ version: '1.20.1', loader: 'optifine' }), /nu pentru/);
  engine.optifineJar = '/tmp/OptiFine_1.20.1_HD_U_I6.jar';
  const p = await engine.installProfile({ version: '1.20.1', loader: 'optifine' });
  assert.equal(p.loader, 'optifine');
});

test('logout dezactivează autentificarea și nu permite lansare fără profil', async () => {
  engine.logout();
  assert.equal(engine.account, null);
  assert.equal(store.settings.accountMode, 'none');
  await assert.rejects(engine.launchProfile({ id: store.profiles[0].id }), /Alege un nume offline/);
});


test('Forge Maven: sortare numerică, filtrare builduri incompatibile', () => {
  const xml = '<versions><version>1.20.1-47.2.0</version><version>1.21.5-55.1.0</version><version>1.20.1-47.10.0</version><version>1.20.1-47.10.0-beta</version></versions>';
  assert.deepEqual(parseMavenVersions(xml, '1.20.1'), ['47.10.0', '47.2.0']);
});

test('Forge cere versiune existentă când utilizatorul introduce build manual', async () => {
  await assert.rejects(engine.forgeBuild('1.20.1', '99.9.9'), /nu există/);
});

test('diagnostic rețea și jurnal de instalare persistent', () => {
  assert.match(describeNetworkError({ code: 'ENOTFOUND' }), /DNS/);
  assert.match(describeNetworkError({ message: 'SELF_SIGNED_CERT_IN_CHAIN' }), /HTTPS/);
  engine.log('diagnostic fictiv');
  assert.ok(fs.existsSync(engine.diagnostics().path));
  assert.match(fs.readFileSync(engine.diagnostics().path, 'utf8'), /diagnostic fictiv/);
});

test('eșecul descărcării manifestului eliberează busy și permite reîncercare', async () => {
  const previous = engine.fetchManifest;
  engine.fetchJson = async () => ({ javaVersion: { majorVersion: 21 } });
engine.fetchManifest = async () => { throw new Error('ENOTFOUND'); };
  engine.installCache = null;
  await assert.rejects(engine.installProfile({ version: '1.20.1', loader: 'vanilla' }), /ENOTFOUND/);
  assert.equal(engine.busy, false);
  engine.fetchManifest = previous;
});


test('DownloadAggregateError expune motivul real fără date de autentificare', () => {
  const error = Object.assign(new Error('Multiple errors occurred during download process'), {
    name: 'DownloadAggregateError',
    errors: [Object.assign(new Error('getaddrinfo ENOTFOUND resources.download.minecraft.net'), {
      code: 'ENOTFOUND', url: 'https://resources.download.minecraft.net/ab/abcdef?token=SECRET'
    })]
  });
  const details = downloadErrorDetails(error);
  assert.match(details.join(' | '), /ENOTFOUND/);
  assert.doesNotMatch(details.join(' | '), /SECRET/);
  assert.match(describeNetworkError(error), /DNS/);
});

test('memorie limitată la 1024 MB pe PC de 4 GB pentru 1.8.9', () => {
  assert.equal(safeGameMemory(2048, 4096, 64, '1.8.9'), 1024);
  assert.equal(safeGameMemory(4096, 8192, 32, '1.8.9'), 1024);
  assert.equal(safeGameMemory(2048, 4096, 64, '1.21.11'), 1536);
  assert.equal(safeGameMemory(4096, 16384, 64, '1.21.11'), 4096);
});

test('eroare la assets: separă clientul, repară fișierele și instalează bibliotecile', async () => {
  const priorInstall = installer.install;
  const priorFetch = global.fetch;
  const priorCache = engine.installCache;
  const base = '1.20.1';
  const payload = Buffer.from('resursa test de succes');
  const hash = require('node:crypto').createHash('sha1').update(payload).digest('hex');
  const objectPath = path.join(root, 'assets', 'objects', hash.slice(0, 2), hash);
  const indexPath = path.join(root, 'assets', 'indexes', 'assets109.json');
  const versionPath = path.join(root, 'versions', base, `${base}.json`);
  fs.mkdirSync(path.dirname(indexPath), { recursive: true });
  fs.mkdirSync(path.dirname(objectPath), { recursive: true });
  fs.writeFileSync(indexPath, JSON.stringify({ objects: { test: { hash, size: payload.length } } }));
  fs.writeFileSync(versionPath, JSON.stringify({ assetIndex: { id: 'assets109' } }));
  let normalAttempts = 0;
  engine.installCache = { rawVersions: [{ id: base, url: 'https://piston-meta.mojang.com/test' }] };
  installer.install = async () => {
    normalAttempts++;
    throw Object.assign(new Error('DownloadAggregateError during install assets'), {
      errors: [Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' })]
    });
  };
  global.fetch = async url => {
    assert.equal(url, `https://resources.download.minecraft.net/${hash.slice(0, 2)}/${hash}`);
    return new Response(payload, { status: 200 });
  };
  const before = calls.filter(c => c.method === 'libraries').length;
  try {
    await engine.ensureVanilla(base, installer);
    assert.equal(normalAttempts, 1, 'XMCL should not retry its broken asset path');
    assert.deepEqual(fs.readFileSync(objectPath), payload);
    assert.equal(calls.filter(c => c.method === 'libraries').length, before + 1);
    assert.match(engine.diagnostics().text, /Resurse Minecraft 1.20.1/);
  } finally {
    installer.install = priorInstall;
    global.fetch = priorFetch;
    engine.installCache = priorCache;
    fs.rmSync(objectPath, { force: true });
  }
});

test('eroare de socket cu zero assets lipsă: succes fără o nouă descărcare', async () => {
  const priorInstall = installer.install;
  const priorFetch = global.fetch;
  const priorCache = engine.installCache;
  const base = '1.20.1';
  const payload = Buffer.from('deja valid');
  const hash = require('node:crypto').createHash('sha1').update(payload).digest('hex');
  const assetPath = path.join(root, 'assets', 'objects', hash.slice(0, 2), hash);
  fs.mkdirSync(path.dirname(assetPath), { recursive: true });
  fs.writeFileSync(assetPath, payload);
  const indexPath = path.join(root, 'assets', 'indexes', 'assets109.json');
  const versionPath = path.join(root, 'versions', base, `${base}.json`);
  fs.writeFileSync(indexPath, JSON.stringify({ objects: { test: { hash, size: payload.length } } }));
  fs.writeFileSync(versionPath, JSON.stringify({ assetIndex: { id: 'assets109' } }));
  engine.installCache = { rawVersions: [{ id: base, url: 'https://piston-meta.mojang.com/test' }] };
  installer.install = async () => { throw new Error('DownloadAggregateError during assets'); };
  let requestCount = 0;
  global.fetch = async () => { requestCount++; throw new Error('Nu trebuia să descarce assets'); };
  try {
    await engine.ensureVanilla(base, installer);
    assert.equal(requestCount, 0);
    assert.match(engine.diagnostics().text, /sunt deja complete/);
  } finally {
    installer.install = priorInstall;
    global.fetch = priorFetch;
    engine.installCache = priorCache;
    fs.rmSync(assetPath, { force: true });
  }
});

test('dacă nu se pot recupera asset-uri, instalarea rămâne eșuată', async () => {
  const priorInstall = installer.install;
  const priorFetch = global.fetch;
  const priorCache = engine.installCache;
  const base = '1.20.1';
  const payload = Buffer.from('resursa indisponibilă');
  const hash = require('node:crypto').createHash('sha1').update(payload).digest('hex');
  fs.writeFileSync(path.join(root, 'assets', 'indexes', 'assets109.json'), JSON.stringify({ objects: { test: { hash, size: payload.length } } }));
  fs.writeFileSync(path.join(root, 'versions', base, `${base}.json`), JSON.stringify({ assetIndex: { id: 'assets109' } }));
  engine.installCache = { rawVersions: [{ id: base, url: 'https://piston-meta.mojang.com/test' }] };
  installer.install = async () => { throw new Error('DownloadAggregateError during assets'); };
  global.fetch = async () => new Response('Server ocupat', { status: 503 });
  try {
    await assert.rejects(engine.ensureVanilla(base, installer), /1 resurse nu au putut fi descărcate/);
    assert.match(engine.diagnostics().text, /DETALIU RESURSĂ/);
  } finally {
    installer.install = priorInstall;
    global.fetch = priorFetch;
    engine.installCache = priorCache;
  }
});

test('alte erori nu sunt tratate ca probleme de assets', async () => {
  const priorInstall = installer.install;
  const priorCache = engine.installCache;
  engine.installCache = { rawVersions: [{ id: '1.20.1', url: 'https://piston-meta.mojang.com/test' }] };
  installer.install = async () => { throw new Error('Permission denied: Minecraft folder'); };
  try {
    await assert.rejects(engine.ensureVanilla('1.20.1', installer), /Permission denied/);
  } finally {
    installer.install = priorInstall;
    engine.installCache = priorCache;
  }
});


test('versiune incompletă: JSON fără JAR nu este instalare validă', () => {
  const id = '1.19.99-incomplete';
  const dir = path.join(root, 'versions', id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ id }));
  assert.equal(engine.isInstalled(id), false);
  const parent = '1.20.1';
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ id, inheritsFrom: parent }));
  assert.equal(engine.isInstalled(id), true);
});

test('Minecraft vechi folosește Java 8; versiunile recente aleg runtime-ul corect', () => {
  const { guessRequiredJava } = require('../src/main/engine');
  assert.equal(guessRequiredJava('1.8.9'), 8);
  assert.equal(guessRequiredJava('1.17.1'), 16);
  assert.equal(guessRequiredJava('1.20.1'), 17);
  assert.equal(guessRequiredJava('1.20.4'), 17);
  assert.equal(guessRequiredJava('1.20.5'), 21);
  assert.equal(guessRequiredJava('1.21.11'), 21);
  assert.equal(guessRequiredJava('26.1'), 25);
});

test('instalarea Minecraft pornește automat instalarea Java corecte când lipsește', async () => {
  const priorPlatform = engine.javaPlatform;
  const priorArch = engine.javaArch;
  const priorStatus = engine.javaStatus;
  const priorInstall = engine.downloadJava;
  const priorInspect = engine.inspectJava;
  const priorCache = engine.installCache;
  engine.javaPlatform = 'win32'; engine.javaArch = 'x64';
  engine.javaStatus = async required => ({ ok: false, message: `Java ${required} absent` });
  const installed = [];
  engine.downloadJava = async (major, _root, { onProgress }) => {
    installed.push(major); onProgress(`Java ${major}: simulare instalare`);
    return { major, path: `C:/Temp/temurin-${major}/bin/java.exe` };
  };
  engine.inspectJava = async exe => ({ path: exe, major: 17, bits: 64 });
  engine.installCache = null;
  try {
    // Older Minecraft versions lacking javaVersion metadata must still work.
    engine.fetchManifest = async () => ({ versions: [
      { id: '1.20.1', type: 'release', url: 'https://piston-meta.mojang.com/test' }
    ] });
    engine.fetchJson = async () => ({ javaVersion: { majorVersion: 17 } });
    const profile = await engine.installProfile({ version: '1.20.1', loader: 'vanilla' });
    assert.equal(profile.base, '1.20.1');
    assert.deepEqual(installed, [17]);
    assert.match(engine.diagnostics().text, /Instalez automat Eclipse Temurin/);
  } finally {
    engine.javaPlatform = priorPlatform; engine.javaArch = priorArch;
    engine.javaStatus = priorStatus; engine.downloadJava = priorInstall;
    engine.inspectJava = priorInspect; engine.installCache = priorCache;
  }
});

test('candidatesJava: gaseste si instalarea recovery dupa un EPERM Windows', async () => {
  const previousRoot = engine.javaRoot;
  const root = path.join(temp, 'runtime-recovery');
  const repaired = path.join(root, 'temurin-21-recovery-12345678-1234-1234-1234-123456789abc', 'jdk-21', 'bin');
  fs.mkdirSync(repaired, { recursive: true });
  const java = path.join(repaired, 'java.exe');
  fs.writeFileSync(java, 'placeholder');
  engine.javaRoot = root;
  try { assert.ok(engine.candidatesJava().includes(java)); }
  finally { engine.javaRoot = previousRoot; }
});

test.after(() => { Module._load = oldLoad; fs.rmSync(temp, { recursive: true, force: true }); });

test('Theme Studio and update preference persist and reject invalid inputs',()=>{
 const s=new Store();s.updateSettings({accentStyle:'cyan',backgroundStyle:'grid',motionSpeed:'fast',panelOpacity:70,updateCheckOnStart:true});
 const loaded=new Store();assert.equal(loaded.settings.accentStyle,'cyan');assert.equal(loaded.settings.backgroundStyle,'grid');assert.equal(loaded.settings.motionSpeed,'fast');assert.equal(loaded.settings.panelOpacity,70);assert.equal(loaded.settings.updateCheckOnStart,true);
 for(const bad of [{accentStyle:'random'},{backgroundStyle:'bad'},{motionSpeed:'invalid'},{panelOpacity:10},{updateCheckOnStart:'yes'}])assert.throws(()=>loaded.updateSettings(bad));
});
