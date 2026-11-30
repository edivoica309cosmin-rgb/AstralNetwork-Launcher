'use strict';

// Content browser for approved third-party APIs. No scraping or unauthorized CDN URLs.
// All URLs and output filenames are validated before downloaded bytes touch an instance.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { createTransferMeter } = require('./transfer-meter');

const MODRINTH = 'https://api.modrinth.com/v2';
const CURSEFORGE = 'https://api.curseforge.com/v1';
const USER_AGENT = 'AstralNetworkLauncher/1.4.0 (Minecraft desktop launcher)';
const MAX_SIZE = 250 * 1024 * 1024;
const SOURCE = new Set(['modrinth', 'curseforge']);
const TYPE = new Set(['mod', 'resourcepack', 'shader']);
const SHADER_LOADERS = {optifine:['optifine'],fabric:['iris'],forge:['iris','oculus','optifine'],neoforge:['iris']};
function shaderLoaders(profile) { return Object.hasOwn(SHADER_LOADERS, profile.loader) ? SHADER_LOADERS[profile.loader] : []; }
function projectIcon(value, source) {
  try { const u = new URL(value);
    const hosts = source === 'modrinth' ? ['cdn.modrinth.com'] : ['media.forgecdn.net','mediafilez.forgecdn.net','mediafiles.forgecdn.net','edge.forgecdn.net'];
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && hosts.includes(u.hostname) ? u.href : '';
  } catch { return ''; }
}
const LOADER = new Set(['fabric', 'forge', 'neoforge']);

function ensureProfile(profile, kind) {
  if (!profile || typeof profile.base !== 'string' || !/^\d[\w.\-]*$/.test(profile.base)) throw new Error('Profil Minecraft invalid.');
  if (!TYPE.has(kind)) throw new Error('Tip de conținut invalid.');
  if (kind === 'mod' && !LOADER.has(profile.loader)) throw new Error('Pentru moduri alege un profil Fabric, Forge sau NeoForge, nu Vanilla/OptiFine.');
  if (kind === 'shader' && !shaderLoaders(profile).length) throw new Error('Shaderele necesită un profil OptiFine sau Fabric/Forge/NeoForge cu motor de shadere compatibil.');
  return profile;
}
function safeName(name, kind) {
  const extension = kind === 'mod' ? '.jar' : '.zip';
  const base = path.basename(String(name || ''));
  if (base !== String(name) || base.includes('..') || base.length > 140 || /[<>:"/\\|?*\x00-\x1f]/.test(base) || /[. ]$/.test(base) || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])\./i.test(base) || !base.toLowerCase().endsWith(extension)) {
    throw new Error(`Fișierul furnizat nu este un ${extension} valid.`);
  }
  return base;
}
function validateSource(source, kind, id) {
  if (!SOURCE.has(source) || !TYPE.has(kind)) throw new Error('Sursă sau categorie invalidă.');
  if (kind === 'shader' && source !== 'modrinth') throw new Error('Shaderele sunt disponibile numai prin Modrinth.');
  if (source === 'modrinth' && !/^[\w-]{2,80}$/.test(String(id))) throw new Error('ID Modrinth invalid.');
  if (source === 'curseforge' && (!Number.isSafeInteger(Number(id)) || Number(id) <= 0)) throw new Error('ID CurseForge invalid.');
}
function modrinthSearchURL({ query, kind, profile, offset = 0 }) {
  ensureProfile(profile, kind);
  const facets = [[`project_type:${kind}`], [`versions:${profile.base}`]];
  if (kind === 'mod') facets.push([`categories:${profile.loader}`]);
  if (kind === 'shader') facets.push(shaderLoaders(profile).map(loader => `categories:${loader}`));
  const url = new URL(`${MODRINTH}/search`);
  url.searchParams.set('query', String(query || '').slice(0, 90));
  url.searchParams.set('facets', JSON.stringify(facets));
  url.searchParams.set('limit', '18');
  url.searchParams.set('offset', String(Math.max(0, Math.min(1000, Number(offset) || 0))));
  url.searchParams.set('index', 'downloads');
  return url;
}
function cfSearchURL({ query, kind, profile, offset = 0 }) {
  ensureProfile(profile, kind);
  if (kind === 'shader') throw new Error('Shaderele sunt disponibile numai prin Modrinth.');
  const url = new URL(`${CURSEFORGE}/mods/search`);
  url.searchParams.set('gameId', '432');
  url.searchParams.set('classId', kind === 'mod' ? '6' : '12');
  url.searchParams.set('gameVersion', profile.base);
  url.searchParams.set('searchFilter', String(query || '').slice(0, 90));
  url.searchParams.set('sortField', '6');
  url.searchParams.set('pageSize', '18');
  url.searchParams.set('index', String(Math.max(0, Math.min(1000, Number(offset) || 0))));
  if (kind === 'mod') url.searchParams.set('modLoaderType', String({ forge:1, fabric:4, neoforge:6 }[profile.loader]));
  return url;
}
function isHostAllowed(value, source) {
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password) return false;
    if (source === 'modrinth') return u.hostname === 'cdn.modrinth.com';
    return ['edge.forgecdn.net', 'mediafilez.forgecdn.net', 'mediafiles.forgecdn.net'].includes(u.hostname);
  } catch { return false; }
}
async function streamedSha256(filename) {
  const h = crypto.createHash('sha256');
  for await (const part of require('node:fs').createReadStream(filename)) h.update(part);
  return h.digest('hex');
}
function selectModrinthVersion(versions, profile, kind) {
  const valid = (Array.isArray(versions) ? versions : []).filter(v => Array.isArray(v.game_versions) && v.game_versions.includes(profile.base)
    && Array.isArray(v.loaders) && (kind === 'mod' ? v.loaders.includes(profile.loader) : kind === 'shader' ? shaderLoaders(profile).some(loader=>v.loaders.includes(loader)) : v.loaders.includes('minecraft'))
    && Array.isArray(v.files) && v.files.length);
  valid.sort((a, b) => (a.version_type === 'release' ? -1 : 0) - (b.version_type === 'release' ? -1 : 0) || Date.parse(b.date_published || 0) - Date.parse(a.date_published || 0));
  return valid[0];
}
function chooseCurseForgeFile(files, profile, kind) {
  const a = (Array.isArray(files) ? files : []).filter(f => Array.isArray(f.gameVersions) && f.gameVersions.includes(profile.base)
    && typeof f.fileName === 'string' && (kind === 'mod' ? /\.jar$/i : /\.zip$/i).test(f.fileName)
    && f.isAvailable !== false);
  return a.sort((x, y) => (x.releaseType || 3) - (y.releaseType || 3) || Date.parse(y.fileDate || 0) - Date.parse(x.fileDate || 0))[0];
}
async function verifiedDownload({ fetcher, url, destDir, filename, source, hashes = {}, apiKey = '', size = 0, onTransfer = () => {} }) {
  if (!isHostAllowed(url, source)) throw new Error('URL-ul de descărcare nu provine de la CDN-ul oficial permis. Deschide pagina proiectului pentru descărcare manuală.');
  const kind = /\.jar$/i.test(filename) ? 'mod' : 'resourcepack';
  const safe = safeName(filename, kind);
  if (size && size > MAX_SIZE) throw new Error('Fișierul depășește limita de 250 MB.');
  await fs.mkdir(destDir, { recursive: true });
  const expected = typeof hashes.sha512 === 'string' && /^[a-f0-9]{128}$/i.test(hashes.sha512) ? ['sha512', hashes.sha512]
    : typeof hashes.sha1 === 'string' && /^[a-f0-9]{40}$/i.test(hashes.sha1) ? ['sha1', hashes.sha1]
    : null;
  const temp = path.join(destDir, `.${crypto.randomUUID()}.download`);
  let finalPath = path.join(destDir, safe);
  try {
    let location = url;
    let response;
    // Explicit redirects prevent a trusted CDN from redirecting to a local/unknown address.
    for (let i = 0; i < 4; i++) {
      if (!isHostAllowed(location, source)) throw new Error('Redirect către un domeniu de descărcare nepermis.');
      response = await fetcher(location, { redirect: 'manual', signal: AbortSignal.timeout(90000), headers: { 'User-Agent': USER_AGENT, ...(source === 'curseforge' && apiKey ? { 'x-api-key': apiKey } : {}) } });
      if (response.status < 300 || response.status >= 400) break;
      const next = response.headers?.get('location');
      if (!next) throw new Error('Redirect fără adresă.');
      location = new URL(next, location).href;
    }
    if (!response?.ok || !response.body) throw new Error(`Descărcare eșuată (HTTP ${response?.status || 'necunoscut'}).`);
    const file = await fs.open(temp, 'wx');
    const hasher = expected && crypto.createHash(expected[0]);
    let total = 0;
    const transfer = createTransferMeter({ name: safe, total: Number(size) || Number(response.headers?.get?.('content-length')), report: onTransfer });
    let firstBytes = Buffer.alloc(0);
    try {
      for await (const chunk of response.body) {
        const data = Buffer.from(chunk);
        total += data.length;
        if (total > MAX_SIZE) throw new Error('Fișierul descărcat depășește 250 MB.');
        if (firstBytes.length < 4) firstBytes = Buffer.concat([firstBytes, data]).subarray(0, 4);
        if (hasher) hasher.update(data);
        await file.write(data);
        transfer.add(data.length);
      }
    } finally { await file.close(); }
    transfer.finish();
    if (total < 4 || firstBytes[0] !== 0x50 || firstBytes[1] !== 0x4b) throw new Error('Fișierul descărcat nu este o arhivă JAR/ZIP.');
    if (size && total !== size) throw new Error('Dimensiunea descărcată nu corespunde fișierului oficial.');
    if (hasher && hasher.digest('hex').toLowerCase() !== expected[1].toLowerCase()) throw new Error('Hash-ul descărcării nu corespunde. Fișierul a fost eliminat.');
    // Never overwrite an unrelated mod/resource pack silently.
    try {
      const st = await fs.stat(finalPath);
      if (st.isFile()) {
        if (st.size === total && await streamedSha256(finalPath) === await streamedSha256(temp)) {
          await fs.unlink(temp); return { filename: safe, duplicate: true };
        }
        const ext = path.extname(safe); finalPath = path.join(destDir, safe.slice(0,-ext.length) + '-' + crypto.randomBytes(4).toString('hex') + ext);
      }
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await fs.rename(temp, finalPath);
    return { filename: path.basename(finalPath), duplicate: false };
  } finally { await fs.unlink(temp).catch(() => {}); }
}

class ContentCatalog {
  constructor({ root, profile, fetcher = fetch, key = () => '', progress = () => {}, onTransfer = () => {} }) {
    this.root = root;
    this.profile = profile;
    this.fetcher = fetcher;
    this.key = key;
    this.progress = progress;
    this.onTransfer = onTransfer;
  }
  async json(url, source) {
    const origin = new URL(url);
    if (origin.protocol !== 'https:' || origin.host !== (source === 'modrinth' ? 'api.modrinth.com' : 'api.curseforge.com')) throw new Error('Adresă API nepermisă.');
    const apiKey = source === 'curseforge' ? this.key() : '';
    if (source === 'curseforge' && !apiKey) throw new Error('CurseForge necesită o cheie API autorizată. Configureaz-o în pagina Moduri sau Texturi. Modrinth funcționează fără cheie.');
    const response = await this.fetcher(url, { signal: AbortSignal.timeout(20000), headers: { Accept: 'application/json', 'User-Agent': USER_AGENT, ...(apiKey ? { 'x-api-key': apiKey } : {}) } });
    if (!response.ok) throw new Error(response.status === 403 || response.status === 401 ? 'Cheia API CurseForge nu este autorizată sau a expirat.' : `API ${source}: HTTP ${response.status}`);
    return response.json();
  }
  async search({ source, kind, profileId, query = '', offset = 0 }) {
    validateSource(source, kind, source === 'modrinth' ? 'dummy' : 1);
    const profile = ensureProfile(this.profile(profileId), kind);
    if (source === 'modrinth') {
      const result = await this.json(modrinthSearchURL({ query, kind, profile, offset }).href, source);
      return { items: (result.hits || []).map(p => ({ id:p.project_id, title:p.title, description:p.description || '', author:p.author || '', downloads:p.downloads || 0, iconUrl:projectIcon(p.icon_url,source),
        url:`https://modrinth.com/${kind}/${encodeURIComponent(p.slug || p.project_id)}`, source, kind })), total:result.total_hits || 0 };
    }
    const result = await this.json(cfSearchURL({ query, kind, profile, offset }).href, source);
    return { items: (result.data || []).map(p => ({ id:p.id, title:p.name, description:p.summary || '', author:p.authors?.[0]?.name || '', downloads:p.downloadCount || 0, iconUrl:projectIcon(p.logo?.thumbnailUrl || p.logo?.url,source),
      url:p.links?.websiteUrl || `https://www.curseforge.com/minecraft/${kind === 'mod' ? 'mc-mods' : 'texture-packs'}/${encodeURIComponent(p.slug || p.id)}`, source, kind })), total:result.pagination?.totalCount || 0 };
  }
  outputDir(profile, kind) { return path.join(this.root, 'instances', profile.id, kind === 'mod' ? 'mods' : kind === 'shader' ? 'shaderpacks' : 'resourcepacks'); }
  async install({ source, kind, profileId, id }) {
    validateSource(source, kind, id);
    const profile = ensureProfile(this.profile(profileId), kind);
    if (source === 'modrinth') return this.installModrinth(id, kind, profile, new Set());
    return this.installCurseForge(id, kind, profile, new Set());
  }
  async installModrinth(id, kind, profile, visited) {
    validateSource('modrinth', kind, id);
    if (visited.size >= 16) throw new Error('Prea multe dependențe. Instalează-le manual.');
    if (visited.has(String(id))) return { files: [] };
    visited.add(String(id));
    const project = await this.json(`${MODRINTH}/project/${encodeURIComponent(id)}`, 'modrinth');
    if (project.project_type !== kind) throw new Error('Proiectul Modrinth are alt tip decât cel selectat.');
    const url = new URL(`${MODRINTH}/project/${encodeURIComponent(id)}/version`);
    url.searchParams.set('game_versions', JSON.stringify([profile.base]));
    url.searchParams.set('loaders', JSON.stringify(kind === 'shader' ? shaderLoaders(profile) : [kind === 'mod' ? profile.loader : 'minecraft']));
    url.searchParams.set('include_changelog', 'false');
    const version = selectModrinthVersion(await this.json(url.href, 'modrinth'), profile, kind);
    if (!version) throw new Error(`Nu există ${project.title || 'acest proiect'} pentru Minecraft ${profile.base} (${kind === 'mod' ? profile.loader : kind === 'shader' ? 'shader' : 'resourcepack'}).`);
    const installed = [];
    for (const dep of version.dependencies || []) {
      if (dep.dependency_type !== 'required' || kind !== 'mod') continue;
      // Version-specific dependencies can be resolved to their project's ID.
      let depId = dep.project_id;
      if (!depId && dep.version_id) {
        const meta = await this.json(`${MODRINTH}/version/${encodeURIComponent(dep.version_id)}`, 'modrinth');
        depId = meta.project_id;
      }
      if (!depId) throw new Error('O dependență necesară nu poate fi identificată.');
      const item = await this.installModrinth(depId, 'mod', profile, visited);
      installed.push(...item.files);
    }
    const file = version.files.find(f => f.primary && f.filename?.toLowerCase().endsWith(kind === 'mod' ? '.jar' : '.zip'))
      || version.files.find(f => f.filename?.toLowerCase().endsWith(kind === 'mod' ? '.jar' : '.zip'));
    if (!file) throw new Error('Versiunea nu conține un fișier potrivit.');
    this.progress(`Descarc ${project.title || id} din Modrinth...`);
    const result = await verifiedDownload({ fetcher: this.fetcher, url: file.url, destDir: this.outputDir(profile, kind), filename:file.filename, source:'modrinth', hashes:file.hashes, size:file.size, onTransfer:this.onTransfer });
    installed.push(result.filename);
    return { files:installed, title:project.title, source:'modrinth', kind };
  }
  async installCurseForge(id, kind, profile, visited) {
    validateSource('curseforge', kind, id);
    const numeric = Number(id);
    if (visited.size >= 16) throw new Error('Prea multe dependențe CurseForge.');
    if (visited.has(numeric)) return { files: [] };
    visited.add(numeric);
    const mod = (await this.json(`${CURSEFORGE}/mods/${numeric}`, 'curseforge')).data;
    if (mod?.classId !== (kind === 'mod' ? 6 : 12) || mod.isAvailable === false) throw new Error('Acest proiect CurseForge nu este disponibil în categoria selectată.');
    if (mod.allowModDistribution === false) throw new Error('Autorul nu permite distribuția prin launchere externe. Descarcă manual din CurseForge.');
    const url = new URL(`${CURSEFORGE}/mods/${numeric}/files`);
    url.searchParams.set('gameVersion', profile.base);
    url.searchParams.set('pageSize', '50');
    if (kind === 'mod') url.searchParams.set('modLoaderType', String({ forge:1, fabric:4, neoforge:6 }[profile.loader]));
    const file = chooseCurseForgeFile((await this.json(url.href, 'curseforge')).data, profile, kind);
    if (!file) throw new Error(`Nu există fișier CurseForge compatibil cu ${profile.base} / ${profile.loader}.`);
    const installed = [];
    for (const dep of file.dependencies || []) {
      if (kind !== 'mod' || dep.relationType !== 3) continue;
      const result = await this.installCurseForge(dep.modId, 'mod', profile, visited);
      installed.push(...result.files);
    }
    let downloadUrl = file.downloadUrl;
    if (!downloadUrl) downloadUrl = (await this.json(`${CURSEFORGE}/mods/${numeric}/files/${file.id}/download-url`, 'curseforge')).data;
    if (!downloadUrl) throw new Error('CurseForge nu permite descărcarea automată a acestui fișier. Folosește pagina oficială.');
    const hashes = {};
    for (const hash of file.hashes || []) { if (hash.algo === 1) hashes.sha1 = hash.value; }
    this.progress(`Descarc ${mod.name || id} din CurseForge...`);
    const result = await verifiedDownload({ fetcher:this.fetcher, url:downloadUrl, destDir:this.outputDir(profile,kind), filename:file.fileName, source:'curseforge', hashes, size:file.fileLength, apiKey:this.key(), onTransfer:this.onTransfer });
    installed.push(result.filename);
    return { files:installed, title:mod.name, source:'curseforge', kind };
  }
}

module.exports = { ContentCatalog, projectIcon, shaderLoaders, ensureProfile, safeName, modrinthSearchURL, cfSearchURL, selectModrinthVersion, chooseCurseForgeFile, verifiedDownload, isHostAllowed };
