// Verifica structura locala; integritatea reala este verificata de npm ci.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const lockPath = path.join(root, 'package-lock.json');
const mustHaveLock = process.argv.includes('--require-lock');
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (!fs.existsSync(lockPath)) {
    if (mustHaveLock) throw new Error('Lipseste lock-ul; executa PREPARA-DEPENDINTE.bat.');
    console.log('[INFO] package-lock.json se genereaza la prima compilare prin registry-ul oficial.');
    process.exit(0);
  }
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  if (lock.name !== pkg.name || lock.version !== pkg.version || lock.lockfileVersion !== 3) {
    throw new Error('Lock-ul nu corespunde versiunii din package.json.');
  }
  if (!lock.packages || typeof lock.packages !== 'object') throw new Error('Lock-ul nu are packages.');
  for (const group of ['dependencies', 'devDependencies']) {
    const expected = pkg[group] || {};
    const actual = lock.packages['']?.[group] || {};
    for (const [name, spec] of Object.entries(expected)) {
      if (actual[name] !== spec || !lock.packages[`node_modules/${name}`]) {
        throw new Error(`Lock inconsistent: ${name} (${group})`);
      }
    }
  }
  const broken = [
    ['node_modules/get-intrinsic', '1.3.1', 'sha512-9fSjSaos/fRIVIp+xSJlE6lfwhES7LNtKaCBIamHsjr2na1BiABJPo0mOjjz8GJDURarmCPGqaiVg5mfjb98CQ=='],
    ['node_modules/string_decoder', '1.3.1', 'sha512-hkRX8U1WjJFd8LsDJ2yQ/wWWxaopEsABU1XfkM8A+j0+85JAGppt16cr1Whg6KIbb4okU6Mql6BOj+uup/wKeA=='],
  ];
  for (const [key, badVersion, badHash] of broken) {
    const item = lock.packages[key];
    if (item?.version === badVersion && item?.integrity === badHash) {
      throw new Error(`Lock vechi cu SHA512 eronat: ${key}. Este necesara regenerarea.`);
    }
  }
  console.log('[OK] Lock npm structural valid. npm ci va verifica SHA512 la descarcare.');
} catch (error) {
  console.error('[EROARE] ' + error.message);
  process.exitCode = 1;
}
