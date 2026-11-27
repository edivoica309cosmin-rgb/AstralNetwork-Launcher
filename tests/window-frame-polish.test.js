'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const css = read('src/renderer/window-frame-polish.css');
const html = read('src/renderer/index.html');
test('The frame stylesheet is the final theme override',()=>{
  assert.ok(html.indexOf('window-frame-polish.css') > html.indexOf('brand-status-polish.css'));
  assert.match(css,/\.app-shell\s*\{[\s\S]*?border:1px solid/);
  assert.match(css,/\.app-shell::after/);
});
test('A maximized Electron window has squared, borderless outer edges',()=>{
  assert.match(css,/body\.window-maximized \.app-shell/);
  assert.match(css,/border:0 !important/);
  assert.match(read('src/main/main.js'),/window\.on\('maximize', notifyFrameState\)/);
  assert.match(read('src/main/main.js'),/window\.on\('unmaximize', notifyFrameState\)/);
  assert.match(read('src/main/preload.js'),/'window-state'/);
  assert.match(read('src/renderer/app.js'),/body\.classList\.toggle\('window-maximized'/);
});
test('The original no-scroll Home, Discord and Java engines remain included',()=>{
  assert.match(html,/home-no-scroll\.css/);
  assert.match(html,/discord-premium\.css/);
  assert.match(html,/Performance Mode/);
  assert.match(html,/Launcher v1\.4\.7/);
  assert.match(read('src/main/main.js'),/installJava/);
});
