'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const read = p => fs.readFileSync(path.join(root, p));
const conf = pkg.build.nsis;

test('Premium setup keeps the existing Windows app identity, migration and assisted NSIS flow', () => {
  assert.equal(pkg.version, '1.4.8');
  assert.equal(pkg.build.appId, 'ro.mythralcraft.launcher');
  assert.equal(conf.oneClick, false);
  assert.equal(conf.allowToChangeInstallationDirectory, true);
  assert.equal(conf.createDesktopShortcut, true);
  assert.equal(conf.createStartMenuShortcut, true);
  assert.equal(conf.runAfterFinish, true);
  assert.equal(conf.include, 'build/installer.nsh');
  assert.equal(pkg.build.win.target[0], 'nsis');
  assert.equal(pkg.build.win.artifactName, 'AstralNetwork-Launcher-${version}-Setup.${ext}');
});

test('Installer visuals have NSIS-required 24-bit RGB BMP dimensions and copied icon', () => {
  for (const [property, width, height] of [
    ['installerSidebar', 164, 314],
    ['uninstallerSidebar', 164, 314],
    ['installerHeader', 150, 57],
  ]) {
    const binary = read(conf[property]);
    assert.equal(binary.toString('ascii', 0, 2), 'BM', `${property}: signature BMP`);
    assert.equal(binary.readUInt32LE(18), width, `${property}: width`);
    assert.equal(binary.readUInt32LE(22), height, `${property}: height`);
    assert.equal(binary.readUInt16LE(28), 24, `${property}: bits per pixel`);
    assert.equal(binary.readUInt32LE(30), 0, `${property}: uncompressed`);
  }
  assert.deepEqual(read(conf.installerIcon), read('assets/icon.ico'));
  assert.deepEqual(read(conf.uninstallerIcon), read('assets/icon.ico'));
});

test('Setup is branded using an NSIS include rather than replacing default installer engine', () => {
  const script = read('build/installer.nsh').toString('utf8');
  assert.match(script, /!macro customWelcomePage/);
  assert.match(script, /!insertmacro MUI_PAGE_WELCOME/);
  assert.match(script, /!macro customUnWelcomePage/);
  assert.match(script, /MUI_WELCOMEPAGE_TITLE/);
  assert.match(script, /MUI_FINISHPAGE_RUN_TEXT/);
  assert.match(script, /MUI_BGCOLOR/);
  assert.doesNotMatch(script, /Delete\s+\"?\$APPDATA|RMDir\s+\"?\$APPDATA/i);
  assert.equal(conf.language, '1048');
});

test('Windows build script and visible UI version match the premium installer', () => {
  assert.match(read('CONSTRUIESTE-EXE.bat').toString(), /1\.4\.8-Setup\.exe/);
  assert.match(read('src/renderer/index.html').toString(), /Launcher v1\.4\.8/);
});
