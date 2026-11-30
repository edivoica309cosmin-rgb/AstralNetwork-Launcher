'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const methods = [
  'state', 'system-meter', 'check-update', 'update-state', 'install-update', 'open-releases', 'versions', 'java-status', 'performance-info', 'install-java', 'compatibility', 'skins', 'import-skin', 'skin-preview', 'choose-skin', 'remove-skin', 'upload-skin', 'apply-local-skin', 'diagnostics', 'copy-diagnostics', 'open-logs', 'login', 'offline-login', 'logout', 'save-settings',
  'pick-java', 'pick-optifine', 'install', 'launch', 'mods', 'add-mods',
  'remove-mod', 'shaders', 'remove-shader', 'open-shaders', 'textures', 'remove-texture', 'curseforge-status', 'set-curseforge-key', 'search-content', 'install-content', 'open-mods', 'open-textures', 'add-textures', 'open-game-folder', 'server-status',
  'open-external', 'discord-select-profile', 'discord-refresh', 'minimize', 'maximize', 'close'
];
const api = Object.fromEntries(methods.map(name => [name.replace(/-([a-z])/g, (_m, l) => l.toUpperCase()),
  (...args) => ipcRenderer.invoke('launcher:' + name, ...args)]));
api.subscribe = (type, callback) => {
  if (!['progress', 'log', 'state', 'discord-status', 'window-state', 'update-status'].includes(type) || typeof callback !== 'function') return () => {};
  const listener = (_event, data) => callback(data);
  ipcRenderer.on('launcher:' + type, listener);
  return () => ipcRenderer.removeListener('launcher:' + type, listener);
};
contextBridge.exposeInMainWorld('astral', Object.freeze(api));
