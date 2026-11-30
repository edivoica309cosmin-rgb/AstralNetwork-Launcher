'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/renderer/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/renderer/brand-status-polish.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('Antetul folosește numele complet și nu decupează ultimul k', () => {
  assert.match(html, /class="brand-name">AstralNetwork<\/span>/);
  assert.match(css, /\.brand-copy > \.brand-name\s*\{/);
  assert.match(css, /overflow:visible !important/);
  assert.match(css, /text-overflow:clip !important/);
  assert.match(css, /letter-spacing:-\.65px !important/);
});
test('Cardul nou Astral Core are statusul aplicației și nu pretinde statusul serverului', () => {
  assert.match(html, /class="sidebar-bottom astral-status-card"/);
  assert.match(html, /ASTRAL CORE/);
  assert.match(html, /Launcher activ/);
  assert.match(html, /Pregătit de joc/);
  assert.doesNotMatch(html, /class="sidebar-block" aria-hidden="true"/);
});
test('Stilul nou se încarcă ultimul, păstrând pagina Acasă și sistemul Discord', () => {
  assert.ok(html.indexOf('brand-status-polish.css') > html.indexOf('discord-premium.css'));
  assert.ok(html.includes('home-no-scroll.css'));
  assert.ok(html.includes('premium-fx.css'));
  assert.match(html, /Discord/);
  assert.match(css, /@media \(max-width:1040px\)/);
  assert.match(css, /@media \(max-height:620px\)/);
});
test('Versiunea aplicației și etichetele vizibile sunt sincronizate', () => {
  assert.equal(pkg.version, '1.4.8');
  assert.match(html, /Launcher v1\.4\.8/);
  assert.match(html, /<strong>Launcher<\/strong><span class="eclipse-status-value">v1\.4\.8<\/span>/);
  assert.match(html, /GAMING PREMIUM · 1\.4\.8/);
});
