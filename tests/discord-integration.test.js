'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('Discord settings are saved, disabled by default, and the user controls version privacy', () => {
 const js=source('src/main/store.js');
 assert.match(js, /discordPresence: false/);
 assert.match(js, /discordShowVersion: true/);
 assert.match(js, /'discordPresence', 'discordShowVersion'/);
});

test('Discord status comes from the actual Minecraft process, not a simulated UI state', () => {
 const main=source('src/main/main.js');
 const engine=source('src/main/engine.js');
 assert.match(main, /current\.running \? \(current\.activeProfile \|\| selected\)/);
 assert.match(main, /presence\?\.configure\(store\.settings, !!current\.running, profile \|\| null\)/);
 assert.match(engine, /this\.activeProfile = \{ id: profile\.id, base: profile\.base, loader: profile\.loader \}/);
 assert.match(engine, /this\.activeProfile = null/);
});

test('Settings provide live preview, connection check, version toggle and Discord invitation UI', () => {
 const html=source('src/renderer/index.html');
 const js=source('src/renderer/app.js');
 const preload=source('src/main/preload.js');
 for (const id of ['settings-discord-presence','settings-discord-version','discord-preview-details',
   'discord-preview-state','discord-presence-status','discord-refresh','discord-open-community'])
   assert.match(html, new RegExp(`id="${id}"`));
 assert.match(js, /syncDiscordProfile\(\)/);
 assert.match(js, /savePreference\('discordShowVersion'/);
 assert.match(preload, /'discord-select-profile', 'discord-refresh'/);
 assert.match(html, /src="assets\/discord-icon.png"/);
 assert.ok(fs.existsSync(path.join(__dirname,'..','src/renderer/assets/discord-icon.png')));
});
