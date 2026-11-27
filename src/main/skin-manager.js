'use strict';
const fsp = require('node:fs/promises');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SKIN_ID = /^[0-9a-f-]{36}$/;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const MAX_SKIN_BYTES = 1024 * 1024;
function inspectSkin(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 33 || bytes.length > MAX_SKIN_BYTES ||
      !bytes.subarray(0, 8).equals(PNG_SIGNATURE) || bytes.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('Skin invalid: selectează o imagine PNG Minecraft (max. 1 MB).');
  }
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (width !== 64 || height !== 64 || bytes[25] !== 6 && bytes[25] !== 2) {
    throw new Error('Skin-ul trebuie să fie PNG RGB/RGBA, 64×64 pixeli. Skin-urile vechi 64×32 trebuie convertite.');
  }
  return { width, height };
}
function variantValue(variant) {
  if (!['classic', 'slim'].includes(variant)) throw new Error('Alege modelul Classic (Steve) sau Slim (Alex).');
  return variant;
}
class SkinManager {
  constructor(dir) { this.dir = path.join(dir, 'skins'); this.indexFile = path.join(this.dir, 'skins.json'); }
  async read() {
    try {
      const value = JSON.parse(await fsp.readFile(this.indexFile, 'utf8'));
      return Array.isArray(value) ? value.filter(x => SKIN_ID.test(x.id) && ['classic','slim'].includes(x.variant)) : [];
    } catch { return []; }
  }
  async persist(items) {
    await fsp.mkdir(this.dir, { recursive: true });
    const tmp = this.indexFile + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(items, null, 2));
    await fsp.rename(tmp, this.indexFile);
  }
  async addFile(inputFile, variant='classic') {
    variantValue(variant);
    if (!/\.png$/i.test(inputFile)) throw new Error('Alege un fișier PNG.');
    const data = await fsp.readFile(inputFile);
    inspectSkin(data);
    const items = await this.read();
    if (items.length >= 30) throw new Error('Biblioteca permite maximum 30 skin-uri.');
    const id = crypto.randomUUID();
    const item = { id, name: path.basename(inputFile).replace(/\.png$/i, '').slice(0, 48), variant, createdAt: new Date().toISOString() };
    await fsp.mkdir(this.dir, { recursive: true });
    await fsp.writeFile(path.join(this.dir, id + '.png'), data, { flag: 'wx' });
    try { await this.persist([...items, item]); }
    catch (error) { await fsp.rm(path.join(this.dir, id + '.png'), { force: true }); throw error; }
    return item;
  }
  async selected(id) {
    if (!SKIN_ID.test(String(id))) throw new Error('Skin necunoscut.');
    const entry = (await this.read()).find(x => x.id === id);
    if (!entry) throw new Error('Skin-ul nu există în bibliotecă.');
    return entry;
  }
  async preview(id) {
    const entry = await this.selected(id);
    const bytes = await fsp.readFile(path.join(this.dir, id + '.png'));
    inspectSkin(bytes);
    return { ...entry, dataUrl: 'data:image/png;base64,' + bytes.toString('base64') };
  }
  async remove(id) {
    await this.selected(id);
    await this.persist((await this.read()).filter(x => x.id !== id));
    await fsp.rm(path.join(this.dir, id + '.png'), { force: true });
    return true;
  }
  async applyLocal(id, gamePath, username) {
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) throw new Error('Nume Minecraft invalid.');
    const entry = await this.selected(id);
    const bytes = await fsp.readFile(path.join(this.dir, id + '.png'));
    inspectSkin(bytes);
    const dir = path.join(gamePath, 'CustomSkinLoader');
    const configPath = path.join(dir, 'CustomSkinLoader.json');
    const variants = ['classic', 'slim'];
    const sources = variants.map(model => ({ name: 'AstralNetwork-' + model, type: 'Legacy', checkPNG: true,
      skin: 'AstralNetwork/' + model + '/{USERNAME}.png', model: model === 'classic' ? 'auto' : 'slim' }));
    let config;
    try { config = JSON.parse(await fsp.readFile(configPath, 'utf8')); }
    catch (err) {
      if (err.code !== 'ENOENT') throw new Error('Configurația CustomSkinLoader nu poate fi citită. Repar-o înainte de aplicare.');
      config = { loadlist: [{name:'Mojang',type:'MojangAPI',apiRoot:'https://api.mojang.com/',sessionRoot:'https://sessionserver.mojang.com/'}] };
    }
    if (!config || !Array.isArray(config.loadlist)) throw new Error('Configurație CustomSkinLoader invalidă.');
    config.loadlist = [...sources, ...config.loadlist.filter(x => !sources.some(y => y.name === x?.name))];
    await fsp.mkdir(path.join(dir, 'AstralNetwork', entry.variant), {recursive:true});
    const dest = path.join(dir, 'AstralNetwork', entry.variant, username + '.png');
    await fsp.writeFile(dest + '.tmp', bytes);
    await fsp.rename(dest + '.tmp', dest);
    for (const model of variants) if (model !== entry.variant) await fsp.rm(path.join(dir, 'AstralNetwork', model, username + '.png'), {force:true});
    await fsp.writeFile(configPath + '.tmp', JSON.stringify(config, null, 2));
    await fsp.rename(configPath + '.tmp', configPath);
    return entry;
  }
  async uploadToMinecraft(id, token, fetcher = fetch) {
    const entry = await this.selected(id);
    if (typeof token !== 'string' || token.length < 8) throw new Error('Conectează contul Microsoft cu licență Minecraft.');
    const bytes = await fsp.readFile(path.join(this.dir, id + '.png'));
    inspectSkin(bytes);
    const form = new FormData();
    form.append('variant', entry.variant);
    form.append('file', new Blob([bytes], { type: 'image/png' }), 'skin.png');
    const response = await fetcher('https://api.minecraftservices.com/minecraft/profile/skins', {
      method: 'POST', redirect: 'error', headers: { Authorization: `Bearer ${token}` }, body: form,
      signal: AbortSignal.timeout(45000)
    });
    if (!response.ok) throw new Error(`Minecraft nu a acceptat skin-ul (HTTP ${response.status}). Verifică sesiunea, licența și formatul PNG.`);
    return true;
  }
}
module.exports = { SkinManager, inspectSkin, variantValue };
