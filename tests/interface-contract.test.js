const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ui = path.join(__dirname,'../src/renderer');
const html=fs.readFileSync(path.join(ui,'index.html'),'utf8');
const css=fs.readFileSync(path.join(ui,'styles.css'),'utf8');
const app=fs.readFileSync(path.join(ui,'app.js'),'utf8');

test('Skin-uri între Cont și Versiuni și buton de Java activ',()=>{
  const c=html.indexOf('data-page="account"'), s=html.indexOf('data-page="skins"'),v=html.indexOf('data-page="versions"');
  assert.ok(c>=0 && c<s && s<v);
  assert.match(html, /id="install-java-quick"/);
  assert.match(app,/bind\('install-java-quick','click'/);
  assert.match(app,/\$\('install-java'\)\.click\(\)/);
});

test('Derularea verticală permisă doar în zona centrală, nu în Acasă sau panoul de status',()=>{
  assert.match(css,/\.sidebar\s*\{[^}]*overflow:hidden!important/);
  assert.match(css,/\.right-rail\s*\{[^}]*overflow:hidden!important/);
  assert.match(css,/\.main-content\s*\{[^}]*overflow-y:auto!important/);
  assert.match(css,/\.body-layout\s*\{[^}]*overflow:hidden!important/);
});
