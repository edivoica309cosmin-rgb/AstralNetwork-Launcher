'use strict';

const path = require('node:path');
const net = require('node:net');
const os = require('node:os');
const { AutoHide, DiscordPresence } = require('./desktop-features');
const { app, BrowserWindow, ipcMain, shell, screen, clipboard } = require('electron');
const { windowOptionsFor } = require('./window-layout');
const { Store } = require('./store');
const { chooseDataDirectory } = require('./data-directory');
const { Engine, normalizedError, safeGameMemory } = require('./engine');
const { targetMemoryMB, hardwareSnapshot } = require('./performance');

const {checkRelease,RELEASES}=require('./update-center');
const {createAutoUpdate}=require('./auto-update');
const {createMeter}=require('./system-meter');
const readMeter=createMeter();
let window;
let engine;
let store;
let autoHide;
let presence;
let discordStatus = 'Dezactivat';
let discordSelectedProfile = '';
function syncFeatures(snapshot) {
  if (!engine || !store) return;
  const current = snapshot && typeof snapshot === 'object' ? snapshot : engine.state();
  autoHide?.update(!!current.running, !!store.settings.autoHideLauncher);
  const selected = current.profiles.find(p => p.id === discordSelectedProfile) || current.profiles[0];
  const profile = current.running ? (current.activeProfile || selected) : selected;
  presence?.configure(store.settings, !!current.running, profile || null);
}

function send(type, payload) {
  if (type === 'state') syncFeatures(payload);
  if (window && !window.isDestroyed()) window.webContents.send('launcher:' + type, payload);
}

function allowedExternal(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return false;
    return ['www.optifine.net', 'optifine.net', 'minecraft.net', 'www.minecraft.net', 'www.java.com', 'adoptium.net', 'discord.gg', 'discord.com', 'www.discord.com', 'modrinth.com', 'www.modrinth.com', 'curseforge.com', 'www.curseforge.com'].includes(url.hostname);
  } catch { return false; }
}

function createWindow() {
  const windowSize = windowOptionsFor(screen.getPrimaryDisplay().workArea);
  window = new BrowserWindow({
    ...windowSize,
    resizable: true, maximizable: true, fullscreen: false,
    show: false, backgroundColor: '#090713', frame: false,
    title: 'AstralNetwork Launcher',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      webSecurity: true, devTools: !app.isPackaged
    }
  });
  window.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  window.once('ready-to-show', () => window.show());
  // Frame border follows the native window state, including Windows Snap/maximize.
  const notifyFrameState = () => {
    if (!window.isDestroyed()) window.webContents.send('launcher:window-state', { maximized: window.isMaximized() });
  };
  window.on('maximize', notifyFrameState);
  window.on('unmaximize', notifyFrameState);
  window.webContents.on('did-finish-load', notifyFrameState);
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (allowedExternal(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });
}

function handler(channel, fn) {
  ipcMain.handle('launcher:' + channel, async (_event, ...args) => {
    try { return { ok: true, data: await fn(...args) }; }
    catch (err) {
      const message = normalizedError(err);
      if (engine) engine.log('EROARE: ' + message);
      return { ok: false, error: message };
    }
  });
}

function pingHost(host, port) {
  return new Promise(resolve => {
    const socket = net.createConnection({ host, port });
    let done = false;
    const finish = online => { if (done) return; done = true; socket.destroy(); resolve(online); };
    socket.setTimeout(3500);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

app.whenReady().then(() => {
  // Stable channel: keep the existing 1.4.7 profiles and settings.
  app.setPath('userData', chooseDataDirectory(app.getPath('appData'), app.getPath('userData')));
  store = new Store();
  engine = new Engine(store, send);
  handler('state', () => ({ ...engine.state(), totalRamMB: Math.floor(os.totalmem() / 1048576), discordStatus }));
  handler('discord-select-profile', id => {
    discordSelectedProfile = typeof id === 'string' && id.length < 130 && store.profiles.some(p => p.id === id) ? id : '';
    syncFeatures();
    return true;
  });
  handler('discord-refresh', () => presence?.refresh() || { enabled: false, connected: false });
  handler('system-meter', () => readMeter());
  const updater=app.isPackaged && process.platform==='win32' && !process.env.PORTABLE_EXECUTABLE_FILE ? require('electron-updater').autoUpdater : null;
  const updates=createAutoUpdate({updater,current:app.getVersion(),checkRelease,report:data=>send('update-status',data),canInstall:()=>{const s=engine.state();return !s.running&&!s.busy;}});
  handler('check-update', () => updates.check());
  handler('update-state', () => updates.state());
  handler('install-update', () => updates.install());
  handler('open-releases', () => shell.openExternal(RELEASES));
  handler('versions', () => engine.versionCatalog());
  handler('java-status', () => engine.javaStatus());
  handler('performance-info', options => {
    const hw = hardwareSnapshot();
    const s = store.settings;
    const base = typeof options?.base === 'string' ? options.base.slice(0, 80) : '';
    const requestedMB = targetMemoryMB({ totalRamMB: hw.totalRamMB, base,
      mode: s.performanceMode || 'custom', manualMB: s.ramMB });
    return { ...hw, selectedMode: s.performanceMode || 'custom',
      recommendedMode: hw.totalRamMB <= 4608 ? 'low' : 'balanced',
      effectiveMemoryMB: safeGameMemory(requestedMB, hw.totalRamMB, 64, base),
      note: 'Estimare pentru Java 64-bit; limita finală poate fi mai mică dacă Java este pe 32-bit.' };
  });
  handler('install-java', major => engine.installJava(major));
  handler('compatibility', options => engine.compatibilityCheck(options));
  handler('skins', () => engine.listSkins());
  handler('import-skin', model => engine.importSkin(model));
  handler('skin-preview', id => engine.skinPreview(id));
  handler('choose-skin', id => engine.chooseSkin(id));
  handler('remove-skin', id => engine.removeSkin(id));
  handler('upload-skin', id => engine.uploadSkin(id));
  handler('apply-local-skin', options => engine.applyLocalSkin(options));
  handler('diagnostics', () => engine.diagnostics());
  handler('copy-diagnostics', () => { clipboard.writeText(engine.diagnostics().text); return true; });
  handler('open-logs', () => shell.openPath(path.dirname(engine.diagnostics().path)));
  handler('login', () => engine.login());
  handler('offline-login', nickname => engine.setOfflineName(nickname));
  handler('logout', () => engine.logout());
  handler('save-settings', value => { const settings = store.updateSettings(value); syncFeatures(); return settings; });
  handler('pick-java', () => engine.pickJava());
  handler('pick-optifine', () => engine.selectOptifine());
  handler('install', options => engine.installProfile(options));
  handler('launch', options => engine.launchProfile(options));
  handler('mods', id => engine.mods(id));
  handler('textures', id => engine.textures(id));
  handler('shaders', id => engine.shaders(id));
  handler('remove-shader', (id, file) => engine.removeShader(id, file));
  handler('open-shaders', id => engine.openShadersFolder(id));
  handler('remove-texture', (id, filename) => engine.removeTexture(id, filename));
  handler('curseforge-status', () => engine.curseForgeStatus());
  handler('set-curseforge-key', key => engine.setCurseForgeKey(key));
  handler('search-content', input => engine.searchContent(input));
  handler('install-content', input => engine.installContent(input));
  handler('add-mods', id => engine.addMods(id));
  handler('remove-mod', (id, file) => engine.removeMod(id, file));
  handler('open-mods', id => engine.openProfileFolder(id));
  handler('open-textures', id => engine.openTexturesFolder(id));
  handler('add-textures', id => engine.addTextures(id));
  handler('open-game-folder', () => engine.openGameRoot());
  handler('server-status', async () => {
    const s = store.settings;
    if (!s.serverHost) return { configured: false, online: false };
    return { configured: true, online: await pingHost(s.serverHost, s.serverPort) };
  });
  handler('open-external', url => {
    if (!allowedExternal(url)) throw new Error('Linkul nu este permis.');
    shell.openExternal(url);
    return true;
  });
  handler('minimize', () => { window.minimize(); return true; });
  handler('maximize', () => {
    if (window.isMaximized()) window.unmaximize(); else window.maximize();
    return window.isMaximized();
  });
  handler('close', () => { window.close(); return true; });
  createWindow();
  autoHide = new AutoHide(() => window);
  presence = new DiscordPresence({
    createClient: () => new (require('discord-rpc').Client)({ transport: 'ipc' }),
    report: message => { discordStatus = message; send('discord-status', message); }
  });
  syncFeatures();
  // Don't block the interface if Microsoft login restoration fails / internet is down.
  engine.restoreLogin().catch(err => engine.log('Autentificare: ' + normalizedError(err)));
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

app.on('before-quit', () => presence?.dispose());
