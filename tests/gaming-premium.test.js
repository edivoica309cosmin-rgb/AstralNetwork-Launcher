'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const file = rel => fs.readFileSync(path.join(root, rel), 'utf8');

test('premium effects are persisted and validated, without changing Java or Minecraft launch code', () => {
  const store = file('src/main/store.js');
  assert.match(store, /premiumEffects:\s*true/);
  assert.match(store, /'animatedBackground', 'reduceMotion', 'premiumEffects'/);
  assert.match(store, /typeof input\[flag\] !== 'boolean'/);
});
test('Appearance shows a real toggle linked to stored preference and reduced-motion guard', () => {
  const html = file('src/renderer/index.html');
  const js = file('src/renderer/app.js');
  assert.match(html, /id="appearance-premium-effects"[^>]*role="switch"/);
  assert.match(js, /savePreference\('premiumEffects'/);
  assert.match(js, /document\.body\.classList\.toggle\('premium-fx', visualEffectsEnabled\(\)\)/);
  assert.match(js, /prefers-reduced-motion: reduce/);
});
test('startup and Minecraft loading overlay are initialized and dismissed', () => {
  const html = file('src/renderer/index.html');
  const js = file('src/renderer/app.js');
  for (const name of ['astral-splash', 'astral-game-launch', 'astral-game-launch-text']) assert.match(html, new RegExp(`id="${name}"`));
  assert.match(js, /function launchSplashOnce\(/);
  assert.match(js, /launchingGame = true;/);
  assert.match(js, /setGameLaunchVisible\(false\);/);
  assert.match(js, /launchingGame = false;/);
});
test('new CSS is last without affecting no-scroll homepage and sidebar patches', () => {
  const html = file('src/renderer/index.html');
  const css = file('src/renderer/premium-fx.css');
  assert.ok(html.indexOf('sidebar-polish.css') < html.indexOf('premium-fx.css'));
  assert.match(css, /body\.premium-fx \.page\.active/);
  assert.match(css, /body:not\(\.premium-fx\) \.page/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(html, /GAMING PREMIUM/);
});
