// Verifica instalarea Electron fara expresii node -e (probleme de quoting in PowerShell).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const electronDir = path.join(__dirname, 'node_modules', 'electron');
const exeName = process.platform === 'win32' ? 'electron.exe' : 'electron';
const expectedExe = path.resolve(electronDir, 'dist', exeName);
const pathFile = path.join(electronDir, 'path.txt');

function fail(message) {
  console.error('[INFO] Electron incomplet: ' + message);
  process.exit(1);
}
if (!fs.existsSync(pathFile)) fail('lipseste node_modules\\electron\\path.txt');
const relativeExe = fs.readFileSync(pathFile, 'utf8').trim();
if (relativeExe !== exeName) fail('path.txt nu indica ' + exeName);
if (!fs.existsSync(expectedExe)) fail('nu exista ' + expectedExe);
if (fs.statSync(expectedExe).size < 1024 * 1024) fail('executabilul pare incomplet');
let resolved;
try { resolved = require('electron'); }
catch (error) { fail(error.message); }
if (typeof resolved !== 'string' || path.resolve(resolved) !== expectedExe) {
  fail('require("electron") nu indica executabilul asteptat');
}
console.log('[OK] Electron este instalat: ' + resolved);
