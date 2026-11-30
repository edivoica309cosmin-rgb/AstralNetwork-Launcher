const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = path.join(__dirname, '..', 'src', 'renderer');
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(base, 'sidebar-polish.css'), 'utf8');

test('ultima foaie CSS rafinează meniul după toate celelalte stiluri', () => {
  const position = html.indexOf('href="sidebar-polish.css"');
  assert.ok(position > html.indexOf('href="home-no-scroll.css"'));
  assert.ok(position > html.indexOf('href="premium-responsive.css"'));
});
test('meniul păstrează cele 11 destinații funcționale și ordinea lor', () => {
  const pages = [...html.matchAll(/class="nav-item(?: active)?" data-page="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(pages, ['home', 'account', 'skins', 'versions', 'mods', 'textures', 'shaders', 'servers', 'performance', 'appearance', 'settings']);
  assert.match(html, /class="nav-divider" role="separator"/);
});
test('textul și pictogramele folosesc aceeași grilă inclusiv pentru Performanță', () => {
  assert.match(css, /grid-template-columns:\s*25px minmax\(0, 1fr\)/);
  assert.match(css, /\.sidebar \.nav-item\[data-page="performance"\]/);
  assert.match(css, /text-overflow:\s*ellipsis/);
});
test('meniul compact păstrează butoanele și ascunde etichetele pe lățimi mici', () => {
  assert.match(css, /@media \(max-width:\s*1040px\)/);
  assert.match(css, /display:\s*none !important/);
  assert.match(css, /\.nav-divider\s*\{[\s\S]*display:\s*block !important/);
});
