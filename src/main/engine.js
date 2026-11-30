'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { dialog, shell } = require('electron');
const { repairMissingAssets, sanitizeLogMessage } = require('./asset-repair');
const { downloadJava, findJava, SUPPORTED } = require('./java-runtime');
const { targetMemoryMB } = require('./performance');
const { SkinManager } = require('./skin-manager');
const { ContentCatalog } = require('./content-catalog');

const execFileAsync = promisify(execFile);
const VALID_LOADERS = new Set(['vanilla', 'fabric', 'forge', 'neoforge', 'optifine']);
const RELEASE_RE = /^[0-9A-Za-z._-]{1,100}$/;
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const MANIFEST_SOURCES = [
  'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json',
  'https://launchermeta.mojang.com/mc/game/version_manifest_v2.json'
];
const FORGE_MAVEN_METADATA = 'https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml';

function describeNetworkError(err) {
  const raw = [err?.message, err?.cause?.message, err?.code, err?.cause?.code, ...downloadErrorDetails(err)].filter(Boolean).join(' | ');
  if (/ENOTFOUND|EAI_AGAIN|DNS|name resolution|getaddrinfo/i.test(raw)) return 'Nu pot rezolva adresa serviciului de descărcare (DNS). Verifică internetul / DNS-ul și reîncearcă.';
  if (/CERT_|certificate|SSL|TLS|SELF_SIGNED/i.test(raw)) return 'Conexiunea HTTPS a fost respinsă (certificat/proxy/antivirus). Verifică data PC-ului, proxy-ul și certificatul, fără a dezactiva verificarea SSL.';
  if (/EACCES|EPERM|permission denied|access denied/i.test(raw)) return 'Windows blochează scrierea unui fișier. Închide Minecraft și verifică permisiunile folderului și antivirusul.';
  if (/ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|timeout|ECONNRESET|ECONNREFUSED|socket hang up|fetch failed/i.test(raw)) return 'Conexiunea către serverul Minecraft/loader a fost întreruptă sau a expirat. Verifică internetul și reîncearcă.';
  if (/HTTP (429|502|503|504)/i.test(raw)) return 'Serverul de descărcare este temporar ocupat. Reîncearcă peste câteva minute.';
  return '';
}

// A download aggregate often hides the useful HTTP/DNS error inside `errors`/`cause`.
// Keep diagnostics bounded; never log query strings, bearer tokens, or full stacks.
function downloadErrorDetails(error) {
  const queue = [error];
  const seen = new Set();
  const detail = [];
  while (queue.length && seen.size < 35 && detail.length < 12) {
    const current = queue.shift();
    if (!current || seen.has(current)) continue;
    if (typeof current === 'string') {
      detail.push(current.slice(0, 300));
      continue;
    }
    if (typeof current !== 'object') continue;
    seen.add(current);
    const pieces = [current.name, current.code, current.statusCode && `HTTP ${current.statusCode}`, current.message]
      .filter(Boolean).map(String);
    for (const key of ['url', 'uri']) {
      if (typeof current[key] === 'string') {
        try {
          const parsed = new URL(current[key]);
          pieces.push(`${parsed.hostname}${parsed.pathname.slice(0, 100)}`);
        } catch { /* invalid URL */ }
      }
    }
    if (pieces.length) {
      const summary = pieces.join(' | ').replace(/(access[_-]?token|refresh[_-]?token|password)=\S+/ig, '$1=[redacted]').slice(0, 360);
      if (!detail.includes(summary)) detail.push(summary);
    }
    for (const key of ['errors', 'causes', 'failures']) {
      const children = current[key];
      if (Array.isArray(children)) queue.push(...children.slice(0, 20));
    }
    if (current.cause) queue.push(current.cause);
  }
  return detail;
}

function safeGameMemory(requestedMB, totalMB, bits, base) {
  const configured = Number.isInteger(requestedMB) ? requestedMB : 1024;
  let cap = configured;
  // Windows with 4GB RAM needs space for the OS and launcher too.
  if (totalMB <= 4608) cap = Math.min(cap, /^1\.(?:7|8|9)\./.test(base) ? 1024 : 1536);
  if (bits === 32) cap = Math.min(cap, 1024);
  return Math.max(512, cap);
}

function validManifest(manifest) {
  return manifest && Array.isArray(manifest.versions) && manifest.versions.some(v =>
    RELEASE_RE.test(v.id) && (v.type === 'release' || v.type === 'snapshot') && /^https:\/\//.test(v.url || ''));
}
function parseMavenVersions(xml, minecraft) {
  if (typeof xml !== 'string' || !RELEASE_RE.test(minecraft)) return [];
  const prefix = minecraft + '-';
  return [...xml.matchAll(/<version>\s*([^<>\s]+)\s*<\/version>/g)].map(m => m[1])
    .filter(v => v.startsWith(prefix) && !/(?:alpha|beta|rc|pre)/i.test(v))
    .map(v => v.slice(prefix.length))
    .filter(v => RELEASE_RE.test(v))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
}


// Vanilla <=1.16 had no javaVersion metadata; keep a safe fallback when
// Mojang doesn't declare it (or the metadata request is unavailable).
function guessRequiredJava(base) {
  const match = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(base || '');
  if (!match) return null;
  const major = Number(match[1]), minor = Number(match[2] || 0), patch = Number(match[3] || 0);
  if (major >= 26) return 25;
  if (major !== 1) return null;
  if (minor <= 16) return 8;
  if (minor === 17) return 16;
  if (minor < 20 || (minor === 20 && patch <= 4)) return 17;
  return 21;
}

function offlineUuid(username) {
  const bytes = crypto.createHash('md5').update('OfflinePlayer:' + username).digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x30;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytes.toString('hex');
}

function normalizedError(err) {
  const raw = String(err?.message || err || 'Eroare necunoscută');
  return sanitizeLogMessage(raw).slice(0, 1200);
}

class Engine {
  constructor(store, notify) {
    this.store = store;
    this.notify = notify;
    this.busy = false;
    this.process = null;
    this.activeProfile = null;
    this.player = null;
    this.account = null;
    this.token = null;
    this.xbox = null;
    this.optifineJar = null;
    this.installCache = null;
    this.root = store.gameRoot;
    this.skins = new SkinManager(store.dir);
    this.catalog = new ContentCatalog({
      root: this.root, profile: id => this.profile(id), key: () => this.store.readCurseForgeKey(),
      progress: label => this.progress(label), onTransfer: transfer => this.emit('progress', { transfer })
    });
    this.javaRoot = path.join(store.dir, 'runtimes');
    this.downloadJava = downloadJava;
    this.javaPlatform = process.platform;
    this.javaArch = process.arch;
    this.outputLog = [];
    this.logFile = path.join(this.store.dir, 'logs', 'launcher.log');
    try {
      fs.mkdirSync(path.dirname(this.logFile), { recursive: true });
      if (fs.existsSync(this.logFile) && fs.statSync(this.logFile).size > 2 * 1024 * 1024) {
        const tail = fs.readFileSync(this.logFile, 'utf8').slice(-700 * 1024);
        fs.writeFileSync(this.logFile, tail, 'utf8');
      }
    } catch { /* no logging disk access; UI log still works */ }
    if (this.store.settings.accountMode === 'offline' && NAME_RE.test(this.store.settings.offlineName || '')) {
      this.account = { id: offlineUuid(this.store.settings.offlineName), name: this.store.settings.offlineName, type: 'Offline' };
    }
  }

  emit(type, data) { this.notify(type, data); }
  log(message) {
    const text = sanitizeLogMessage(message).slice(0, 1000);
    const record = `[${new Date().toISOString()}] ${text.replace(/[\r\n]+/g, ' ')}`;
    this.outputLog.push(record);
    try { fs.appendFileSync(this.logFile, record + '\n', 'utf8'); } catch { /* keep in-memory log */ }
    if (this.outputLog.length > 220) this.outputLog.shift();
    this.emit('log', text);
  }
  progress(label, percent = null) { this.emit('progress', { label, percent }); this.log(label); }
  diagnostics() { return { path: this.logFile, text: this.outputLog.slice(-100).join('\n') }; }

  state() {
    return {
      settings: this.store.settings,
      profiles: this.store.profiles.map(p => ({ ...p, installed: this.isInstalled(p.versionId) })),
      account: this.account,
      busy: this.busy,
      running: Boolean(this.process && this.process.exitCode === null && !this.process.killed),
      activeProfile: this.activeProfile ? { ...this.activeProfile } : null,
      gameRoot: this.root,
      optifineJar: this.optifineJar ? path.basename(this.optifineJar) : '',
      supportedJava: SUPPORTED,
      logs: this.outputLog.slice(-30)
    };
  }
  isInstalled(versionId) {
    if (!versionId || !RELEASE_RE.test(versionId)) return false;
    const file = path.join(this.root, 'versions', versionId, `${versionId}.json`);
    try {
      const metadata = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!metadata || typeof metadata !== 'object') return false;
      // A leftover version JSON after an interrupted download is NOT installed.
      // Forge, Fabric, NeoForge and OptiFine may inherit the vanilla client jar.
      const possibleJars = [versionId, metadata.jar, metadata.inheritsFrom]
        .filter(id => typeof id === 'string' && RELEASE_RE.test(id));
      return possibleJars.some(id => {
        const jar = path.join(this.root, 'versions', id, `${id}.jar`);
        try { return fs.statSync(jar).isFile() && fs.statSync(jar).size > 0; }
        catch { return false; }
      });
    } catch { return false; }
  }

  async fetchJson(url, timeout = 16000) {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { 'User-Agent': 'AstralNetworkLauncher/1.4.0' } });
    if (!response.ok) throw new Error(`HTTP ${response.status} - ${new URL(url).hostname}`);
    return response.json();
  }

  async fetchText(url, timeout = 16000) {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { 'User-Agent': 'AstralNetworkLauncher/1.4.0' } });
    if (!response.ok) throw new Error(`HTTP ${response.status} - ${new URL(url).hostname}`);
    return response.text();
  }

  async fetchManifest() {
    const failures = [];
    for (const source of MANIFEST_SOURCES) {
      try {
        const manifest = await this.fetchJson(source);
        if (!validManifest(manifest)) throw new Error('Manifest Mojang invalid sau incomplet');
        return manifest;
      } catch (error) {
        failures.push(`${new URL(source).hostname}: ${normalizedError(error)}`);
      }
    }
    // Older versions of @xmcl/installer also provide a built-in Mojang endpoint.
    try {
      const manifest = await require('@xmcl/installer').getVersionList();
      if (validManifest(manifest)) return manifest;
      failures.push('Fallback @xmcl/installer: manifest invalid');
    } catch (error) { failures.push('@xmcl/installer: ' + normalizedError(error)); }
    const cacheFile = path.join(this.store.dir, 'version-manifest-cache.json');
    try {
      const cached = JSON.parse(await fsp.readFile(cacheFile, 'utf8'));
      if (validManifest(cached)) {
        this.log('Folosesc lista Mojang salvată local. Instalarea fișierelor lipsă necesită internet.');
        return cached;
      }
    } catch { /* no cache */ }
    this.log('Manifest eșuat: ' + failures.join(' | '));
    throw new Error('Nu pot încărca lista de versiuni de la Mojang. ' + (describeNetworkError(new Error(failures.join(' | '))) || 'Verifică internetul și încearcă Reîncarcă.') );
  }

  async versionCatalog() {
    const now = Date.now();
    if (this.installCache && now - this.installCache.at < 10 * 60 * 1000) return this.installCache.versions;
    const data = await this.fetchManifest();
    const versions = data.versions.filter(v => RELEASE_RE.test(v.id) && (v.type === 'release' || v.type === 'snapshot'))
      .map(v => ({ id: v.id, type: v.type, releaseTime: v.releaseTime || '' }));
    this.installCache = { versions, rawVersions: data.versions, at: now };
    try { await fsp.writeFile(path.join(this.store.dir, 'version-manifest-cache.json'), JSON.stringify(data)); }
    catch { /* cache not mandatory */ }
    return versions;
  }

  async forgeBuild(base, requested = '') {
    const wanted = requested.trim().startsWith(base + '-') ? requested.trim().slice(base.length + 1) : requested.trim();
    if (wanted && !RELEASE_RE.test(wanted)) throw new Error('Numărul buildului Forge nu este valid.');
    this.progress(`Verific versiunile Forge pentru Minecraft ${base}...`);
    let builds;
    try { builds = parseMavenVersions(await this.fetchText(FORGE_MAVEN_METADATA), base); }
    catch (err) { throw new Error(`Nu pot consulta Forge Maven: ${normalizedError(err)}. ${describeNetworkError(err)}`); }
    if (!builds.length) throw new Error(`Forge nu publică un build pentru Minecraft ${base}. Alege o versiune Minecraft compatibilă.`);
    if (wanted && !builds.includes(wanted)) throw new Error(`Forge ${wanted} nu există pentru Minecraft ${base}. Un build disponibil: ${builds[0]}.`);
    return wanted || builds[0];
  }

  candidatesJava() {
    const found = [];
    // Managed installs are preferred but verified via `java -version`.
    for (const major of SUPPORTED) {
      const parent = path.join(this.javaRoot, `temurin-${major}`);
      const flat = path.join(parent, 'bin', 'java.exe');
      if (fs.existsSync(flat)) found.push(flat);
      try {
        for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
          if (entry.isDirectory()) found.push(path.join(parent, entry.name, 'bin', 'java.exe'));
        }
      } catch { /* not yet installed */ }
    }
    // Java repaired while Windows held the stable directory open is installed
    // side-by-side; discover it automatically on later launcher sessions.
    try {
      for (const name of fs.readdirSync(this.javaRoot)) {
        if (!/^temurin-(8|16|17|21|25)-recovery-[0-9a-f-]{36}$/i.test(name)) continue;
        const runtimeDir = path.join(this.javaRoot, name);
        const flat = path.join(runtimeDir, 'bin', 'java.exe');
        if (fs.existsSync(flat)) found.push(flat);
        for (const entry of fs.readdirSync(runtimeDir, { withFileTypes: true })) {
          if (entry.isDirectory()) found.push(path.join(runtimeDir, entry.name, 'bin', 'java.exe'));
        }
      }
    } catch { /* no repaired Java yet */ }
    if (this.store.settings.javaPath) found.push(this.store.settings.javaPath);
    if (process.env.JAVA_HOME) found.push(path.join(process.env.JAVA_HOME, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'));
    if (process.platform === 'win32') {
      const bases = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA];
      const folders = ['Eclipse Adoptium', 'Microsoft', 'Java', 'Zulu', 'Amazon Corretto', 'BellSoft'];
      for (const base of bases.filter(Boolean)) {
        for (const f of folders) {
          const directory = path.join(base, f);
          try {
            for (const e of fs.readdirSync(directory, { withFileTypes: true })) {
              if (e.isDirectory()) found.push(path.join(directory, e.name, 'bin', 'java.exe'));
            }
          } catch { /* unavailable */ }
        }
      }
      const launchers = [process.env.APPDATA && path.join(process.env.APPDATA, '.minecraft', 'runtime')];
      for (const runtime of launchers.filter(Boolean)) {
        try {
          for (const family of fs.readdirSync(runtime)) {
            const filepath = path.join(runtime, family, 'windows-x64', family, 'bin', 'java.exe');
            found.push(filepath);
          }
        } catch { /* unavailable */ }
      }
    }
    found.push('java');
    return [...new Set(found)].filter(p => p === 'java' || fs.existsSync(p));
  }

  async inspectJava(exe) {
    try {
      const { stdout, stderr } = await execFileAsync(exe, ['-version'], { timeout: 7000, windowsHide: true });
      const output = `${stderr}\n${stdout}`;
      const version = output.match(/version\s+"(\d+)(?:\.(\d+))?/i) || output.match(/openjdk\s+(\d+)/i);
      if (!version) return null;
      const major = Number(version[1]) === 1 ? Number(version[2]) : Number(version[1]);
      const bits = /64[- ]bit/i.test(output) ? 64 : /32[- ]bit|Client VM/i.test(output) ? 32 : null;
      return { path: exe, major, bits, label: output.split('\n').find(x => x.includes('version') || x.includes('openjdk'))?.trim() || `Java ${major}` };
    } catch { return null; }
  }

  async javaStatus(required = null) {
    const items = [];
    for (const candidate of this.candidatesJava()) {
      const info = await this.inspectJava(candidate);
      if (info) items.push(info);
    }
    if (!items.length) return { ok: false, detected: [], message: 'Java nu a fost găsit. Launcherul îl poate instala automat când alegi o versiune Minecraft.' };
    const matching = required ? items.find(j => j.major === required && j.bits !== 32) : items[0];
    if (!matching) {
      return { ok: false, detected: items, message: `Minecraft necesită Java ${required} pe 64-bit. Detectate: ${items.map(x => `Java ${x.major}${x.bits === 32 ? ' (32-bit)' : ''}`).join(', ')}. Launcherul îl poate instala automat.` };
    }
    return { ok: true, java: matching, detected: items };
  }

  async installJava(major) {
    if (this.busy) throw new Error('O instalare este deja în curs.');
    if (!SUPPORTED.includes(major)) throw new Error('Versiune Java invalidă.');
    this.busy = true; this.emit('state', this.state());
    try {
      const result = await this.downloadJava(major, this.javaRoot, { inspect: exe => this.inspectJava(exe), onProgress: text => this.progress(text), onTransfer: transfer => this.emit('progress', { transfer }) });
      const java = await this.inspectJava(result.path);
      if (!java || java.major !== major || java.bits === 32) throw new Error('Java instalat dar executabilul nu a trecut verificarea.');
      this.progress(`Java ${major}: ${result.alreadyInstalled ? 'deja instalat' : 'instalat cu succes'}.`, 100);
      return result;
    } catch (err) {
      this.log('INSTALARE JAVA EȘUATĂ: ' + normalizedError(err));
      const permissionHint = /EPERM|EACCES|EBUSY|permission|access|blocat|folderul runtimes/i.test(normalizedError(err));
      throw new Error('Nu pot instala Java ' + major + ': ' + normalizedError(err) + (permissionHint
        ? '. Windows a blocat accesul la folder. Închide Minecraft/alte launchere și verifică antivirusul.'
        : '. Verifică internetul și spațiul pe disc.'));
    } finally { this.busy = false; this.emit('state', this.state()); }
  }

  requiredJava(base) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(this.root, 'versions', base, `${base}.json`), 'utf8'));
      return Number(raw.javaVersion?.majorVersion) || guessRequiredJava(base);
    } catch { return guessRequiredJava(base); }
  }

  async ensureJava(base) {
    let required = this.requiredJava(base);
    // The official version JSON is authoritative when available (particularly
    // for snapshots and versions not covered by the historical fallback).
    const metadata = this.installCache?.rawVersions?.find(v => v.id === base);
    if (metadata?.url && !this.isInstalled(base)) {
      try {
        const json = await this.fetchJson(metadata.url);
        required = Number(json.javaVersion?.majorVersion) || required;
      } catch (error) { this.log('Metadate Java Mojang indisponibile: ' + normalizedError(error)); }
    }
    if (!required) throw new Error(`Nu pot determina Java necesar pentru Minecraft ${base}.`);
    const status = await this.javaStatus(required);
    if (status.ok) return status.java;
    if (!SUPPORTED.includes(required)) throw new Error(`Minecraft ${base} necesită Java ${required}, momentan neacceptat de installerul integrat. Selectează java.exe manual în Setări.`);
    if (this.javaPlatform !== 'win32' || this.javaArch !== 'x64') throw new Error(status.message);
    this.progress(`Minecraft ${base} necesită Java ${required}. Instalez automat Eclipse Temurin ${required} (64-bit)...`);
    const result = await this.downloadJava(required, this.javaRoot, {
      inspect: exe => this.inspectJava(exe),
      onProgress: label => this.progress(label), onTransfer: transfer => this.emit('progress', { transfer })
    });
    const verified = await this.inspectJava(result.path);
    if (!verified || verified.major !== required || verified.bits === 32) throw new Error(`Java ${required} instalat dar nu a trecut verificarea de versiune / arhitectură.`);
    this.progress(`Java ${required} disponibil pentru Minecraft ${base}.`);
    return verified;
  }

  async reportMissingAssets(base) {
    try {
      const versionFile = path.join(this.root, 'versions', base, `${base}.json`);
      const version = JSON.parse(await fsp.readFile(versionFile, 'utf8'));
      const id = version.assetIndex?.id || version.assets;
      if (!id || !RELEASE_RE.test(id)) return;
      const index = JSON.parse(await fsp.readFile(path.join(this.root, 'assets', 'indexes', `${id}.json`), 'utf8'));
      const objects = Object.entries(index.objects || {});
      let missing = 0;
      const example = [];
      for (const [name, object] of objects) {
        const hash = object?.hash;
        if (!/^[a-f0-9]{40}$/.test(hash || '')) continue;
        const file = path.join(this.root, 'assets', 'objects', hash.slice(0, 2), hash);
        if (!fs.existsSync(file)) {
          missing++;
          if (example.length < 3) example.push(name.slice(0, 80));
        }
      }
      this.log(`Assets pentru ${base}: ${missing} fișiere încă lipsesc din ${objects.length}. Exemple: ${example.join(' / ') || '—'}`);
    } catch (error) {
      this.log('Nu pot verifica lista assets locală: ' + normalizedError(error));
    }
  }

  async ensureVanilla(base, installer) {
    this.progress(`Pregătesc Minecraft ${base} (fișiere, biblioteci și resurse)...`);
    if (!this.installCache) await this.versionCatalog();
    const meta = this.installCache.rawVersions.find(v => v.id === base);
    if (!meta) throw new Error(`Versiunea ${base} nu a fost găsită în manifestul oficial Minecraft.`);
    const options = {
      assetsDownloadConcurrency: 2,
      librariesDownloadConcurrency: 2,
      assetsHost: 'https://resources.download.minecraft.net'
    };
    try {
      // The normal installer is preserved for previously working Vanilla versions.
      await installer.install(meta, this.root, options);
      if (!this.isInstalled(base)) throw new Error(`Client JAR lipsă după instalarea Minecraft ${base}.`);
      return;
    } catch (error) {
      this.log(`Descărcare standard eșuată: ${normalizedError(error)}`);
      for (const detail of downloadErrorDetails(error).slice(0, 8)) this.log('DETALIU DESCĂRCARE: ' + detail);
      const assetFailure = /assets|DownloadAggregateError|download process|Client JAR lipsă/i.test(
        [error?.message, ...downloadErrorDetails(error)].join(' '));
      const permissionFailure = /EACCES|EPERM|permission denied|access denied/i.test(
        [error?.message, ...downloadErrorDetails(error)].join(' '));
      if (permissionFailure || (!assetFailure && !describeNetworkError(error))) {
        throw new Error(`Minecraft ${base}: ${normalizedError(error)}. ${describeNetworkError(error)}`);
      }
    }

    // XMCL can report UND_ERR_SOCKET even if all SHA1-addressed assets have
    // arrived. Never rerun its asset downloader once files are SHA1-verified.
    this.progress(`Cale alternativă pentru ${base}: instalez clientul, verific resursele Mojang și instalez bibliotecile separat...`);
    try {
      await installer.installVersion(meta, this.root);
    } catch (error) {
      this.log('DETALIU CLIENT: ' + normalizedError(error));
      throw new Error(`Nu pot instala fișierele de bază ale Minecraft ${base}: ${normalizedError(error)}. ${describeNetworkError(error)}`);
    }
    const clientJar = path.join(this.root, 'versions', base, `${base}.jar`);
    if (!fs.existsSync(clientJar) || fs.statSync(clientJar).size === 0) {
      throw new Error(`Fișierul clientului Minecraft ${base} (.jar) nu este disponibil după instalare.`);
    }

    let repair;
    try {
      this.progress(`Verific SHA-1 pentru resursele Minecraft ${base}...`);
      repair = await repairMissingAssets(this.root, base, {
        concurrency: 2,
        onProgress: p => {
          if (p.phase === 'downloading' && (p.done === 0 || p.done === p.total || p.done % 100 === 0)) {
            this.progress(`Recuperare resurse: ${p.done}/${p.total} (reușite: ${p.repaired}, eșuate: ${p.failed})`);
          }
        },
        onError: message => this.log('DETALIU RESURSĂ: ' + message)
      });
      this.log(`Resurse Minecraft ${base}: ${repair.total} unice verificate prin SHA-1, ${repair.missing} lipsă/corupte, ${repair.repaired} recuperate, ${repair.failed} eșuate.`);
    } catch (error) {
      this.log('DETALIU RESURSĂ: ' + normalizedError(error));
      throw new Error(`Nu pot verifica resursele Minecraft ${base}: ${normalizedError(error)}. ${describeNetworkError(error)}`);
    }
    if (repair.failed > 0) {
      throw new Error(`Minecraft ${base}: ${repair.failed} resurse nu au putut fi descărcate/validate. ${repair.failures.slice(0, 2).join(' | ')}. Verifică conexiunea la resources.download.minecraft.net.`);
    }
    if (repair.missing === 0) this.log(`Resursele Minecraft ${base} sunt deja complete; nu le descarc din nou.`);
    try {
      const version = await require('@xmcl/core').Version.parse(this.root, base);
      await installer.installLibraries(version, { librariesDownloadConcurrency: 1 });
    } catch (error) {
      this.log('DETALIU BIBLIOTECI: ' + normalizedError(error));
      for (const detail of downloadErrorDetails(error).slice(0, 5)) this.log('DETALIU BIBLIOTECI: ' + detail);
      throw new Error(`Resursele Minecraft ${base} sunt valide, dar bibliotecile nu s-au instalat: ${normalizedError(error)}. ${describeNetworkError(error)}`);
    }
    this.progress(`Minecraft ${base}: clientul, bibliotecile și ${repair.total} resurse validate sunt pregătite.`);
  }

  async compatibilityCheck({ version, loader = 'vanilla', loaderVersion = '' } = {}) {
    const base = String(version || '');
    if (!RELEASE_RE.test(base) || !VALID_LOADERS.has(loader)) throw new Error('Versiune/loader invalid.');
    const versions = await this.versionCatalog();
    if (!versions.some(v => v.id === base)) throw new Error(`Minecraft ${base} nu există în manifestul Mojang.`);
    let java = this.requiredJava(base);
    if (!java) {
      const meta = this.installCache.rawVersions.find(v => v.id === base);
      try { java = Number((await this.fetchJson(meta.url)).javaVersion?.majorVersion) || null; }
      catch { /* compatibility can still be checked */ }
    }
    let detail = 'Compatibilitate confirmată în manifestul oficial Minecraft.';
    if (loader === 'fabric') {
      const artifacts = await require('@xmcl/installer').getLoaderArtifactListFor(base);
      if (!artifacts?.length) throw new Error(`Fabric nu publică un loader compatibil cu ${base}.`);
      if (loaderVersion && !artifacts.some(x => x.loader?.version === loaderVersion)) throw new Error(`Fabric Loader ${loaderVersion} nu este publicat pentru ${base}.`);
      detail = `${artifacts.length} variante Fabric Loader disponibile.`;
    } else if (loader === 'forge') {
      const builds = parseMavenVersions(await this.fetchText(FORGE_MAVEN_METADATA), base);
      if (!builds.length) throw new Error(`Forge nu este disponibil pentru Minecraft ${base}.`);
      detail = `Forge disponibil: build ${builds[0]}.`;
    } else if (loader === 'neoforge') {
      if (base === '1.20.1') throw new Error('NeoForge modern nu suportă 1.20.1; folosește Forge.');
      const prefix = base.startsWith('1.') ? base.slice(2) : base;
      const xml = await this.fetchText('https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml');
      const builds = [...xml.matchAll(/<version>([A-Za-z0-9._-]+)<\/version>/g)]
        .map(x => x[1]).filter(x => x.startsWith(prefix + '.'));
      if (!builds.length) throw new Error(`Nu există build NeoForge publicat pentru ${base}.`);
      if (loaderVersion && !builds.includes(loaderVersion)) throw new Error(`NeoForge ${loaderVersion} nu este disponibil pentru ${base}.`);
      detail = `${builds.length} builduri NeoForge găsite.`;
    } else if (loader === 'optifine') {
      if (!this.optifineJar) throw new Error('OptiFine necesită installerul .jar original pentru versiunea Minecraft aleasă.');
      const optBase = path.basename(this.optifineJar).match(/OptiFine[_-](\d+\.\d+(?:\.\d+)?)/i)?.[1];
      if (!optBase || optBase !== base) throw new Error('Fișier OptiFine incompatibil cu Minecraft ' + base + '.');
      detail = `Fișier OptiFine selectat: ${path.basename(this.optifineJar)}. Compatibilitatea completă necesită instalarea reală.`;
    }
    return { version: base, loader, java, detail };
  }

  async installProfile(input) {
    if (this.busy) throw new Error('O instalare este deja în curs.');
    const base = String(input?.version || '');
    const loader = String(input?.loader || 'vanilla');
    if (!RELEASE_RE.test(base) || !VALID_LOADERS.has(loader)) throw new Error('Versiune sau tip de instalare invalid.');
    if (loader === 'optifine') {
      if (!this.optifineJar) throw new Error('Selectează fișierul OptiFine .jar descărcat de pe optifine.net.');
      const optBase = path.basename(this.optifineJar).match(/OptiFine[_-](\d+\.\d+(?:\.\d+)?)/i)?.[1];
      if (optBase && optBase !== base) throw new Error(`Fișierul OptiFine este pentru ${optBase}, nu pentru ${base}.`);
    }
    this.busy = true;
    this.emit('state', this.state());
    try {
      this.progress(`Încep instalarea: ${base} / ${loader}...`);
      const versionList = await this.versionCatalog();
      if (!versionList.some(v => v.id === base)) throw new Error(`Versiunea ${base} nu există în manifestul Mojang.`);
      if (loader !== 'vanilla') {
        const compat = await this.compatibilityCheck({ version: base, loader, loaderVersion: String(input.loaderVersion || '') });
        this.log(`COMPATIBILITATE ${loader}: ${compat.detail}`);
      }
      const installer = require('@xmcl/installer');
      const core = require('@xmcl/core');
      await fsp.mkdir(this.root, { recursive: true });
      // A single Install click also sets up the correct local Java runtime.
      // Detecting on the machine remains the first choice; no global Java install.
      const javaPreflight = await this.ensureJava(base);
      await this.ensureVanilla(base, installer);
      const required = this.requiredJava(base);
      let versionId = base;
      if (loader !== 'vanilla') {
        this.progress(`Instalez ${loader.toUpperCase()} pentru Minecraft ${base}...`);
        const javaPath = javaPreflight.major === required ? javaPreflight.path : (await this.ensureJava(base)).path;
        if (loader === 'fabric') {
          // Verified against @xmcl/installer 5.4.0: loader artifact + minecraft location.
          const loaders = await installer.getLoaderArtifactListFor(base);
          if (!Array.isArray(loaders) || !loaders.length) throw new Error(`Fabric Loader nu este disponibil pentru Minecraft ${base}.`);
          const chosen = input.loaderVersion
            ? loaders.find(x => x.loader?.version === input.loaderVersion)
            : (loaders.find(x => x.loader?.stable) || loaders[0]);
          if (!chosen) throw new Error(`Fabric Loader ${input.loaderVersion || ''} nu este disponibil pentru ${base}.`);
          versionId = await installer.installFabric(chosen, this.root);
        } else if (loader === 'forge') {
          const build = await this.forgeBuild(base, String(input.loaderVersion || ''));
          this.progress(`Instalez Forge ${build} pentru Minecraft ${base}...`);
          versionId = await installer.installForge({ version: build, mcversion: base }, this.root, { java: javaPath });
        } else if (loader === 'neoforge') {
          let neoversion = String(input.loaderVersion || '').trim();
          if (!neoversion) {
            if (base === '1.20.1') throw new Error('NeoForge modern nu este disponibil pentru 1.20.1. Alege Forge pentru această versiune.');
            // Official NeoForge Maven metadata, rather than an unofficial JSON mirror.
            // 1.21.5 -> NeoForge 21.5.x, 1.20.4 -> 20.4.x, 26.1 -> 26.1.x.
            const prefix = base.startsWith('1.') ? base.slice(2) : base;
            const req = await fetch('https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml', { signal: AbortSignal.timeout(16000) });
            if (!req.ok) throw new Error('Nu am putut obține versiunile NeoForge de pe Maven.');
            const xml = await req.text();
            const possibilities = [...xml.matchAll(/<version>([A-Za-z0-9._-]+)<\/version>/g)]
              .map(m => m[1]).filter(v => v.startsWith(prefix + '.') && !/beta|alpha|rc/i.test(v));
            neoversion = possibilities.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
          }
          if (!neoversion || !RELEASE_RE.test(neoversion)) throw new Error('Nu s-a găsit NeoForge compatibil. Poți introduce versiunea NeoForge manual.');
          versionId = await installer.installNeoForged('neoforge', neoversion, this.root, { java: javaPath });
        } else if (loader === 'optifine') {
          versionId = await installer.installOptifine(this.optifineJar, this.root, { java: javaPath });
        }
        // Vanilla assets were already installed and validated in ensureVanilla.
        // Mod loaders add libraries; installDependencies would needlessly revisit
        // the assets and can fail on UND_ERR_SOCKET even if they are complete.
        this.progress(`Verific bibliotecile ${loader}...`);
        const resolved = await core.Version.parse(this.root, versionId);
        await installer.installLibraries(resolved, { librariesDownloadConcurrency: 1 });
      }
      if (!RELEASE_RE.test(versionId) || !this.isInstalled(versionId)) {
        throw new Error('Instalatorul nu a creat un profil Minecraft valid. Consultă jurnalul.');
      }
      const id = crypto.randomUUID();
      const profile = {
        id, name: `${base} · ${loader === 'vanilla' ? 'Vanilla' : loader === 'optifine' ? 'OptiFine' : loader === 'neoforge' ? 'NeoForge' : loader[0].toUpperCase() + loader.slice(1)}`,
        base, loader, versionId, createdAt: new Date().toISOString()
      };
      this.store.addProfile(profile);
      this.progress(`Instalarea ${profile.name} s-a terminat!`, 100);
      return profile;
    } catch (err) {
      const reason = describeNetworkError(err);
      this.log(`INSTALARE EȘUATĂ (${base} / ${loader}): ${normalizedError(err)}`);
      if (reason) this.log(`SUGESTIE: ${reason}`);
      throw new Error(`${normalizedError(err)}${reason ? ' | ' + reason : ''}`);
    } finally {
      this.busy = false;
      this.emit('state', this.state());
    }
  }

  async selectOptifine() {
    const result = await dialog.showOpenDialog({
      title: 'Selectează installerul OptiFine oficial',
      filters: [{ name: 'OptiFine installer', extensions: ['jar'] }],
      properties: ['openFile']
    });
    if (result.canceled || !result.filePaths.length) return null;
    const selected = result.filePaths[0];
    if (!/\.jar$/i.test(selected) || !path.basename(selected).toLowerCase().includes('optifine')) {
      throw new Error('Alege un installer JAR OptiFine original.');
    }
    this.optifineJar = selected;
    return path.basename(selected);
  }

  gameFolder(profile) { return path.join(this.root, 'instances', profile.id); }
  profile(id) {
    const profile = this.store.profiles.find(x => x.id === id);
    if (!profile) throw new Error('Profilul Minecraft nu a fost găsit.');
    return profile;
  }

  async launchProfile({ id, connect = false } = {}) {
    if (this.busy) throw new Error('Se instalează deja o versiune.');
    if (this.process && this.process.exitCode === null) throw new Error('Minecraft rulează deja.');
    if (!this.account) throw new Error('Alege un nume offline sau conectează un cont Microsoft din pagina Cont.');
    const profile = this.profile(id);
    if (!this.isInstalled(profile.versionId)) throw new Error('Versiunea nu este instalată. Reinstaleaz-o din Versiuni.');
    const required = this.requiredJava(profile.base);
    const j = await this.javaStatus(required);
    const java = j.ok ? j.java : await this.ensureJava(profile.base);
    // If the launcher has been kept open for hours, renew the Minecraft token.
    // This uses the already authenticated Microsoft session, never an offline bypass.
    if (this.account.type === 'Microsoft' && this.xbox) {
      try {
        await this.xbox.refresh();
        const minecraft = await this.xbox.getMinecraft();
        if (!minecraft?.mcToken || !minecraft?.profile?.id) throw new Error('Profil invalid');
        this.token = minecraft.mcToken;
        this.account = { id: minecraft.profile.id, name: minecraft.profile.name, type: 'Microsoft' };
        this.store.saveRefreshToken(this.xbox.save());
      } catch (error) {
        this.token = null;
        this.account = null;
        this.emit('state', this.state());
        throw new Error('Sesiunea Microsoft a expirat. Conectează-te din nou din pagina Cont.');
      }
    }
    const gamePath = this.gameFolder(profile);
    await fsp.mkdir(gamePath, { recursive: true });
    const s = this.store.settings;
    const core = require('@xmcl/core');
    const totalRam = Math.floor(os.totalmem() / 1024 / 1024);
    const requestedRam = targetMemoryMB({
      totalRamMB: totalRam, base: profile.base, mode: s.performanceMode || 'custom', manualMB: s.ramMB
    });
    const gameRam = safeGameMemory(requestedRam, totalRam, java.bits, profile.base);
    this.log(`Astral Performance: ${s.performanceMode || 'custom'} · profil ${profile.base} · RAM ${gameRam} MB.`);
    if (gameRam < requestedRam) this.log(`RAM ajustat automat de la ${requestedRam} MB la ${gameRam} MB (PC: ${totalRam} MB, Java: ${java.bits || '?'}-bit).`);
    this.progress(`Pornesc ${profile.name} cu Java ${java.major}, RAM ${gameRam} MB...`);
    const args = {
      version: profile.versionId,
      gamePath,
      resourcePath: this.root,
      javaPath: java.path,
      gameProfile: { id: this.account.id, name: this.account.name },
      // Local/offline identity is not a paid account or a premium server login.
      accessToken: this.account.type === 'Offline' ? '0' : this.token,
      userType: this.account.type === 'Offline' ? 'legacy' : 'mojang',
      maxMemory: gameRam,
      minMemory: Math.min(512, gameRam),
      launcherName: 'AstralNetworkLauncher',
      launcherBrand: '0.1.0',
      resolution: s.fullscreen ? { fullscreen: true } : { width: s.width, height: s.height },
      ...(connect && s.serverHost ? { server: { ip: s.serverHost, port: s.serverPort } } : {})
    };
    const child = await core.launch(args);
    this.process = child;
    this.activeProfile = { id: profile.id, base: profile.base, loader: profile.loader };
    this.emit('state', this.state());
    child.stdout?.on('data', chunk => this.log(String(chunk).trim().slice(0, 700)));
    child.stderr?.on('data', chunk => {
      const text = String(chunk).trim();
      this.log(text.slice(0, 700));
      if (/Could not reserve enough space|Could not create the Java Virtual Machine/i.test(text)) {
        this.log('SFAT: În Setări redu RAM Minecraft la 1024 MB; verifică și dacă Java folosit este pe 64 de biți.');
      }
    });
    child.on('error', err => {
      this.log('Minecraft: ' + normalizedError(err));
      if (this.process === child) { this.process = null; this.activeProfile = null; this.emit('state', this.state()); }
    });
    child.on('exit', (code, signal) => {
      this.log(`Minecraft s-a închis (cod: ${code ?? '—'}, semnal: ${signal ?? '—'}).`);
      if (this.process === child) { this.process = null; this.activeProfile = null; this.emit('state', this.state()); }
    });
    this.log(`Proces Minecraft pornit (PID ${child.pid || '?'})`);
    return { pid: child.pid, profile: profile.name };
  }

  async pickJava() {
    const r = await dialog.showOpenDialog({ title: 'Alege java.exe sau javaw.exe', properties: ['openFile'], filters: [{ name: 'Java', extensions: process.platform === 'win32' ? ['exe'] : ['*'] }] });
    if (r.canceled || !r.filePaths.length) return null;
    const chosen = r.filePaths[0];
    const java = await this.inspectJava(chosen);
    if (!java) throw new Error('Fișierul ales nu este un executabil Java funcțional.');
    this.store.updateSettings({ javaPath: chosen });
    return java;
  }

  curseForgeStatus() { return { configured: Boolean(this.store.readCurseForgeKey()) }; }
  setCurseForgeKey(key) {
    const saved = this.store.saveCurseForgeKey(key);
    this.log(saved ? 'Cheia API CurseForge a fost salvată criptat.' : 'Cheia API CurseForge a fost eliminată.');
    return { configured: saved };
  }
  async searchContent(input) { return this.catalog.search(input); }
  async installContent(input) {
    if (this.busy) throw new Error('Altă instalare este în curs.');
    this.busy = true;
    this.emit('state', this.state());
    try {
      const result = await this.catalog.install(input);
      this.progress(`Conținut instalat: ${result.title} (${result.files.length} fișier(e)).`, 100);
      return result;
    } catch (error) {
      this.log('Instalare conținut eșuată: ' + normalizedError(error));
      throw error;
    } finally { this.busy = false; this.emit('state', this.state()); }
  }
  async shaders(id) {
    const dir = path.join(this.gameFolder(this.profile(id)), 'shaderpacks');
    await fsp.mkdir(dir, { recursive: true });
    return (await fsp.readdir(dir, { withFileTypes: true })).filter(e => e.isFile() && /\.zip$/i.test(e.name)).map(e => e.name).sort();
  }
  async removeShader(id, file) {
    if (typeof file !== 'string' || path.basename(file) !== file || /[\\/]/.test(file) || !/\.zip$/i.test(file)) throw new Error('Fișier shader invalid.');
    await fsp.unlink(path.join(this.gameFolder(this.profile(id)), 'shaderpacks', file));
    return this.shaders(id);
  }
  async openShadersFolder(id) {
    const dir = path.join(this.gameFolder(this.profile(id)), 'shaderpacks');
    await fsp.mkdir(dir, { recursive: true });
    const error = await shell.openPath(dir);
    if (error) throw new Error(error);
    return true;
  }
  async textures(id) {
    const dir = path.join(this.gameFolder(this.profile(id)), 'resourcepacks');
    await fsp.mkdir(dir, { recursive: true });
    return (await fsp.readdir(dir, { withFileTypes: true }))
      .filter(e => e.isFile() && e.name.toLowerCase().endsWith('.zip'))
      .map(e => e.name).sort();
  }
  async removeTexture(id, file) {
    if (typeof file !== 'string' || path.basename(file) !== file || !file.toLowerCase().endsWith('.zip')) throw new Error('Fișier invalid.');
    await fsp.unlink(path.join(this.gameFolder(this.profile(id)), 'resourcepacks', file));
    return this.textures(id);
  }

  async mods(id) {
    const dir = path.join(this.gameFolder(this.profile(id)), 'mods');
    await fsp.mkdir(dir, { recursive: true });
    return (await fsp.readdir(dir, { withFileTypes: true }))
      .filter(e => e.isFile() && e.name.toLowerCase().endsWith('.jar'))
      .map(e => e.name).sort();
  }
  async addMods(id) {
    const profile = this.profile(id);
    if (profile.loader === 'vanilla') throw new Error('Pentru moduri instalează Fabric, Forge sau NeoForge.');
    const result = await dialog.showOpenDialog({ title: 'Importă moduri .jar', properties: ['openFile','multiSelections'], filters: [{ name:'Minecraft mods', extensions:['jar'] }] });
    if (result.canceled) return this.mods(id);
    const dir = path.join(this.gameFolder(profile), 'mods');
    await fsp.mkdir(dir, { recursive: true });
    for (const from of result.filePaths) {
      if (path.extname(from).toLowerCase() !== '.jar') continue;
      await fsp.copyFile(from, path.join(dir, path.basename(from)));
    }
    return this.mods(id);
  }
  async removeMod(id, file) {
    if (typeof file !== 'string' || path.basename(file) !== file || !file.endsWith('.jar')) throw new Error('Fișier invalid.');
    await fsp.unlink(path.join(this.gameFolder(this.profile(id)), 'mods', file));
    return this.mods(id);
  }
  async openTexturesFolder(id) {
    const dir = path.join(this.gameFolder(this.profile(id)), 'resourcepacks');
    await fsp.mkdir(dir, { recursive: true });
    const error = await shell.openPath(dir);
    if (error) throw new Error(error);
    return true;
  }
  async addTextures(id) {
    const profile = this.profile(id);
    const result = await dialog.showOpenDialog({ title: 'Importă resource pack-uri .zip', properties: ['openFile','multiSelections'], filters: [{ name:'Resource packs', extensions:['zip'] }] });
    if (result.canceled) return [];
    const dir = path.join(this.gameFolder(profile), 'resourcepacks');
    await fsp.mkdir(dir, { recursive: true });
    for (const from of result.filePaths) {
      if (path.extname(from).toLowerCase() === '.zip') await fsp.copyFile(from, path.join(dir, path.basename(from)));
    }
    return result.filePaths.map(f => path.basename(f));
  }
  async openProfileFolder(id) {
    const dir = path.join(this.gameFolder(this.profile(id)), 'mods');
    await fsp.mkdir(dir, { recursive: true });
    const error = await shell.openPath(dir);
    if (error) throw new Error(error);
    return true;
  }
  async openGameRoot() {
    await fsp.mkdir(this.root, { recursive: true });
    const error = await shell.openPath(this.root);
    if (error) throw new Error(error);
    return true;
  }

  async listSkins() { return this.skins.read(); }
  async importSkin(variant = 'classic') {
    const response = await dialog.showOpenDialog({ title: 'Importă skin Minecraft 64×64', properties: ['openFile'], filters: [{ name: 'Minecraft skin PNG', extensions: ['png'] }] });
    if (response.canceled || !response.filePaths.length) return null;
    return this.skins.addFile(response.filePaths[0], variant);
  }
  async skinPreview(id) { return this.skins.preview(id); }
  async chooseSkin(id) {
    await this.skins.selected(id);
    this.store.updateSettings({ selectedSkinId: id });
    this.emit('state', this.state());
    return true;
  }
  async removeSkin(id) {
    await this.skins.remove(id);
    if (this.store.settings.selectedSkinId === id) this.store.updateSettings({ selectedSkinId: '' });
    this.emit('state', this.state());
    return true;
  }
  async applyLocalSkin({ id, profileId } = {}) {
    if (this.account?.type !== 'Offline') throw new Error('Aplicarea locală este destinată profilului Offline.');
    if (this.busy || this.process?.exitCode === null) throw new Error('Închide Minecraft și așteaptă terminarea instalărilor.');
    const profile = this.profile(profileId);
    if (!['fabric','forge','neoforge'].includes(profile.loader)) throw new Error('Alege un profil Fabric, Forge sau NeoForge compatibil. Vanilla și OptiFine standalone nu încarcă acest mod.');
    if (!this.isInstalled(profile.versionId)) throw new Error('Instalează mai întâi profilul Minecraft.');
    const account = this.account;
    this.busy = true; this.emit('state', this.state());
    try {
      await this.skins.selected(id);
      const mods = await this.mods(profile.id);
      if (!mods.some(name => /custom.?skin.?loader.*\.jar$/i.test(name))) {
        this.progress('Instalez CustomSkinLoader compatibil din Modrinth...');
        await this.catalog.install({source:'modrinth',kind:'mod',id:'customskinloader',profileId:profile.id});
      }
      if (this.account !== account) throw new Error('Contul s-a schimbat. Repetă aplicarea.');
      await this.skins.applyLocal(id, this.gameFolder(profile), account.name);
      this.store.updateSettings({selectedSkinId:id});
      this.progress('Skin pregătit local. Pornește profilul ales și verifică în joc cu F5.',100);
      return true;
    } catch (error) {
      this.log('SKIN LOCAL: ' + normalizedError(error)); throw error;
    } finally {this.busy=false; this.emit('state',this.state());}
  }
  async uploadSkin(id) {
    if (this.account?.type !== 'Microsoft' || !this.token) throw new Error('Încărcarea skin-ului în joc necesită un cont Microsoft cu Minecraft Java Edition.');
    if (this.busy) throw new Error('O instalare este deja în curs.');
    this.busy = true; this.emit('state', this.state());
    try {
      const account = this.account;
      const xbox = this.xbox;
      if (xbox) {
        this.progress('Reînnoiesc sesiunea Minecraft...');
        await xbox.refresh();
        const mc = await xbox.getMinecraft();
        if (this.account !== account || this.xbox !== xbox || !mc?.mcToken || mc?.profile?.id !== account.id) throw new Error('Sesiune schimbată sau expirată. Reconectează contul Microsoft.');
        this.token = mc.mcToken;
        try { this.store.saveRefreshToken(xbox.save()); } catch { this.log('Sesiunea nu a putut fi salvată criptat.'); }
      }
      this.progress('Trimit skin-ul prin API-ul oficial Minecraft...');
      await this.skins.uploadToMinecraft(id, this.token);
      this.store.updateSettings({ selectedSkinId: id });
      this.progress('Skin încărcat pe contul Minecraft. Poate dura puțin până apare în joc.', 100);
      return true;
    } catch (error) {
      this.log('ÎNCĂRCARE SKIN: ' + normalizedError(error));
      throw error;
    } finally { this.busy = false; this.emit('state', this.state()); }
  }

  setOfflineName(input) {
    const username = String(input ?? '').trim();
    if (!NAME_RE.test(username)) throw new Error('Numele trebuie să aibă 3–16 caractere: litere, cifre sau _.');
    this.xbox = null;
    this.token = null;
    this.account = { id: offlineUuid(username), name: username, type: 'Offline' };
    this.store.updateSettings({ accountMode: 'offline', offlineName: username });
    this.emit('state', this.state());
    this.progress(`Profil offline activ: ${username}`);
    return this.account;
  }

  async login() {
    const { Auth } = require('msmc');
    const auth = new Auth('select_account');
    this.progress('Se deschide autentificarea Microsoft...');
    const xbox = await auth.launch('electron', { width: 640, height: 780, resizable: true });
    await this.finishLogin(xbox);
    return this.account;
  }
  async finishLogin(xbox) {
    this.progress('Verific licența și profilul Minecraft...');
    const minecraft = await xbox.getMinecraft();
    if (!minecraft?.profile?.id || !minecraft?.mcToken) throw new Error('Nu am primit un profil Minecraft Java valid. Verifică licența contului.');
    this.account = { id: minecraft.profile.id, name: minecraft.profile.name, type: 'Microsoft' };
    this.token = minecraft.mcToken;
    this.xbox = xbox;
    this.store.updateSettings({ accountMode: 'microsoft' });
    try { this.store.saveRefreshToken(xbox.save()); }
    catch { this.log('Sesiunea nu a putut fi salvată criptat; vei putea intra din nou manual.'); }
    this.emit('state', this.state());
    this.progress(`Cont conectat: ${this.account.name}`);
  }
  async restoreLogin() {
    if (this.store.settings.accountMode !== 'microsoft') return;
    const refreshToken = this.store.readRefreshToken();
    if (!refreshToken) return;
    try {
      const { Auth } = require('msmc');
      const auth = new Auth('none');
      const xbox = await auth.refresh(refreshToken);
      await this.finishLogin(xbox);
    } catch (err) {
      this.log('Sesiune expirată: conectează-te din nou prin Microsoft.');
      this.store.clearRefreshToken();
    }
  }
  logout() {
    this.xbox = null;
    this.token = null;
    this.account = null;
    this.store.clearRefreshToken();
    this.store.updateSettings({ accountMode: 'none' });
    this.emit('state', this.state());
    return true;
  }
}

module.exports = { Engine, normalizedError, guessRequiredJava, parseMavenVersions, describeNetworkError, validManifest, downloadErrorDetails, safeGameMemory };
