'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, safeStorage } = require('electron');

const DEFAULTS = Object.freeze({
  ramMB: 1024,
  // Custom preserves the exact v1.3.5 RAM behavior until a preset is chosen.
  performanceMode: 'custom',
  theme: 'astral',
  accentStyle: 'theme',
  backgroundStyle: 'nebula',
  panelOpacity: 90,
  motionSpeed: 'normal',
  updateCheckOnStart: true,
  eclipseWallpaper: 'eclipse',
  eclipseSound: false,
  eclipseVolume: 30,
  eclipseInteractive: true,
  animatedBackground: true,
  reduceMotion: false,
  premiumEffects: true,
  javaPath: '',
  width: 1280,
  height: 720,
  fullscreen: false,
  serverHost: '',
  serverPort: 25565,
  discordUrl: '',
  showSnapshots: false,
  closeOnLaunch: false,
  autoHideLauncher: false,
  discordPresence: false,
  discordShowVersion: true,
  accountMode: 'none',
  offlineName: '',
  selectedSkinId: ''
});

class Store {
  constructor() {
    this.dir = app.getPath('userData');
    fs.mkdirSync(this.dir, { recursive: true });
    this.gameRoot = path.join(this.dir, 'minecraft');
    fs.mkdirSync(this.gameRoot, { recursive: true });
    this.file = path.join(this.dir, 'launcher-settings.json');
    this.authFile = path.join(this.dir, 'login.enc');
    this.curseForgeKeyFile = path.join(this.dir, 'curseforge-key.enc');
    const loaded = this.readJSON(this.file) || {};
    this.settings = { ...DEFAULTS, ...(loaded.settings || {}) };
    this.profiles = Array.isArray(loaded.profiles) ? loaded.profiles : [];
  }

  readJSON(file) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch { return undefined; }
  }

  persist() {
    const temp = this.file + '.tmp';
    fs.writeFileSync(temp, JSON.stringify({ settings: this.settings, profiles: this.profiles }, null, 2), { mode: 0o600 });
    fs.renameSync(temp, this.file);
  }

  updateSettings(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Setări invalide.');
    const next = { ...this.settings };
    if ('ramMB' in input) {
      if (!Number.isInteger(input.ramMB) || input.ramMB < 512 || input.ramMB > 32768) throw new Error('RAM trebuie să fie între 512 MB și 32768 MB.');
      next.ramMB = input.ramMB;
    }
    if ('performanceMode' in input) {
      if (!['custom', 'low', 'balanced', 'high'].includes(input.performanceMode)) throw new Error('Profil de performanță invalid.');
      next.performanceMode = input.performanceMode;
    }
    if ('theme' in input) {
      if (!['astral', 'nebula', 'midnight'].includes(input.theme)) throw new Error('Temă invalidă.');
      next.theme = input.theme;
    }
    for (const [key, choices] of Object.entries({accentStyle:['theme','violet','cyan','rose','emerald'],backgroundStyle:['nebula','grid','solid'],motionSpeed:['slow','normal','fast']})) {
      if (key in input) { if (!choices.includes(input[key])) throw new Error('Preferință vizuală invalidă.'); next[key]=input[key]; }
    }
    if ('eclipseWallpaper' in input) { if (!['eclipse','aurora','still'].includes(input.eclipseWallpaper)) throw new Error('Fundal invalid.'); next.eclipseWallpaper=input.eclipseWallpaper; }
    if ('eclipseVolume' in input) { if (!Number.isInteger(input.eclipseVolume)||input.eclipseVolume<0||input.eclipseVolume>100) throw new Error('Volum invalid.'); next.eclipseVolume=input.eclipseVolume; }
    if ('panelOpacity' in input) { if (!Number.isInteger(input.panelOpacity)||input.panelOpacity<55||input.panelOpacity>100) throw new Error('Opacitate invalidă.'); next.panelOpacity=input.panelOpacity; }
    for (const flag of ['animatedBackground', 'reduceMotion', 'premiumEffects','updateCheckOnStart','eclipseSound','eclipseInteractive']) {
      if (flag in input) {
        if (typeof input[flag] !== 'boolean') throw new Error('Preferință vizuală invalidă.');
        next[flag] = input[flag];
      }
    }
    if ('javaPath' in input) {
      if (typeof input.javaPath !== 'string' || input.javaPath.length > 1024) throw new Error('Cale Java invalidă.');
      next.javaPath = input.javaPath.trim();
    }
    for (const k of ['width', 'height']) {
      if (k in input) {
        if (!Number.isInteger(input[k]) || input[k] < 480 || input[k] > 7680) throw new Error('Rezoluție invalidă.');
        next[k] = input[k];
      }
    }
    for (const k of ['fullscreen', 'showSnapshots', 'closeOnLaunch', 'autoHideLauncher', 'discordPresence', 'discordShowVersion']) {
      if (k in input) next[k] = Boolean(input[k]);
    }
    if ('serverHost' in input) {
      const host = String(input.serverHost).trim();
      if (host.length > 253 || /[^a-zA-Z0-9.\-:\[\]]/.test(host)) throw new Error('Adresă server invalidă.');
      next.serverHost = host;
    }
    if ('serverPort' in input) {
      if (!Number.isInteger(input.serverPort) || input.serverPort < 1 || input.serverPort > 65535) throw new Error('Portul trebuie să fie între 1 și 65535.');
      next.serverPort = input.serverPort;
    }
    if ('accountMode' in input) {
      if (!['none', 'offline', 'microsoft'].includes(input.accountMode)) throw new Error('Tip cont invalid.');
      next.accountMode = input.accountMode;
    }
    if ('offlineName' in input) {
      if (typeof input.offlineName !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(input.offlineName)) throw new Error('Nickname offline invalid.');
      next.offlineName = input.offlineName;
    }
    if ('selectedSkinId' in input) {
      if (typeof input.selectedSkinId !== 'string' || (input.selectedSkinId && !/^[0-9a-f-]{36}$/.test(input.selectedSkinId))) throw new Error('Skin invalid.');
      next.selectedSkinId = input.selectedSkinId;
    }
    if ('discordUrl' in input) {
      const url = String(input.discordUrl).trim();
      if (url && !/^https:\/\/(discord\.gg|discord\.com|www\.discord\.com)\//i.test(url)) throw new Error('Este necesar un link Discord HTTPS.');
      next.discordUrl = url;
    }
    this.settings = next;
    this.persist();
    return this.settings;
  }

  addProfile(profile) {
    if (this.profiles.some(p => p.id === profile.id)) throw new Error('Profilul există deja.');
    this.profiles.push(profile);
    this.persist();
  }

  saveRefreshToken(raw) {
    if (!safeStorage.isEncryptionAvailable()) return false;
    const encrypted = safeStorage.encryptString(raw);
    fs.writeFileSync(this.authFile, encrypted, { mode: 0o600 });
    return true;
  }

  readRefreshToken() {
    if (!safeStorage.isEncryptionAvailable()) return null;
    try { return safeStorage.decryptString(fs.readFileSync(this.authFile)); }
    catch { return null; }
  }

  saveCurseForgeKey(raw) {
    const key = String(raw || '').trim();
    if (!key) { try { fs.unlinkSync(this.curseForgeKeyFile); } catch {} return false; }
    if (key.length < 12 || key.length > 300 || /\s/.test(key)) throw new Error('Cheie CurseForge invalidă.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows nu oferă stocare criptată pentru cheia CurseForge.');
    fs.writeFileSync(this.curseForgeKeyFile, safeStorage.encryptString(key), { mode: 0o600 });
    return true;
  }
  readCurseForgeKey() {
    if (!safeStorage.isEncryptionAvailable()) return '';
    try { return safeStorage.decryptString(fs.readFileSync(this.curseForgeKeyFile)); } catch { return ''; }
  }

  clearRefreshToken() {
    try { fs.unlinkSync(this.authFile); } catch { /* already removed */ }
  }
}

module.exports = { Store };
