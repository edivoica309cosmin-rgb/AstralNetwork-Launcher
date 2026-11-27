'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = path.join(__dirname, '..', 'src', 'renderer');
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(base, 'home-no-scroll.css'), 'utf8');
test('Pagina Acasă folosește stilurile speciale fără a schimba restul paginilor', () => {
  assert.match(html, /<link href="home-no-scroll\.css" rel="stylesheet"\s*\/>/);
  assert.match(css, /\.main-content:has\(#page-home\.active\)\s*\{/);
  assert.match(css, /overflow-y:\s*hidden\s*!important/);
  assert.match(css, /#page-home\.active\s*\{[^}]*display:\s*grid\s*!important/s);
  assert.doesNotMatch(css, /\.main-content\s*\{/, 'Scroll-ul altor pagini nu trebuie schimbat.');
});
test('Toate cardurile și controalele din Acasă rămân în interfață', () => {
  for (const id of ['page-home','hero-launch','hero-discord','promo-join','promo-status']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.equal((html.match(/class="news-item"/g) || []).length, 3);
  assert.match(css, /grid-template-rows:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
});
