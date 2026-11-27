'use strict';
const path = require('node:path');
const fs = require('node:fs');
const root = __dirname;
const version = require('./package.json').version;
const payload = path.join(root, 'dist', `AstralNetwork-Launcher-${version}-Setup.exe`);
if (!fs.existsSync(payload)) throw Error('Construieste mai intai installerul NSIS.');
module.exports = {
  appId: 'ro.astralnetwork.setup', productName: 'AstralNetwork Setup',
  electronVersion: require('electron/package.json').version,
  directories: {app: path.join(root, 'setup'), output: path.join(root, 'dist'), buildResources: path.join(root, 'build')},
  asar: true, npmRebuild: false,
  files: ['package.json','main.cjs','install-path.cjs','preload.cjs','index.html','styles.css','renderer.js','emblem.svg','installer-meta.json'],
  extraResources: [{from: payload, to: 'launcher-installer.exe'}],
  win: {icon: path.join(root, 'assets', 'icon.ico'), target: [{target:'portable',arch:['x64']}], artifactName:'AstralNetwork-Launcher-${version}-ModernSetup.${ext}'}
};
