const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const checker = path.join(root, 'VERIFICA-PACHETE.cjs');
test('source package metadata is usable without a fabricated lock', () => {
  const pkg = require(path.join(root, 'package.json'));
  assert.equal(pkg.name, 'astralnetwork-launcher');
  assert.ok(pkg.dependencies['@xmcl/installer']);
  assert.ok(pkg.devDependencies.electron);
});
test('npm preflight is non-invasive and accepts source before lock regeneration', () => {
  const res = spawnSync(process.execPath, [checker], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
});
test('build scripts regenerate npm lock via official registry', () => {
  const build = fs.readFileSync(path.join(root, 'CONSTRUIESTE-EXE.bat'), 'utf8');
  const prep = fs.readFileSync(path.join(root, 'PREPARA-DEPENDINTE.bat'), 'utf8');
  assert.match(build, /PREPARA-DEPENDINTE\.bat/);
  assert.match(prep, /npm install --package-lock-only --ignore-scripts/);
  assert.match(prep, /npm ci --include=dev/);
  assert.match(prep, /npm_config_registry=https:\/\/registry\.npmjs\.org\//);
  assert.doesNotMatch(prep, /strict-ssl=false|--force|--legacy-peer-deps/);
});
