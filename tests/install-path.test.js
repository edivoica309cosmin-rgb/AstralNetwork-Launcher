'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {validatePath,installerArgs,equal,contains,isExeName}=require('../setup/install-path.cjs');
const {patchTemplate}=require('../scripts/build-nsis.cjs');
const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('custom NSIS option preserves spaces, Unicode and drive choice',()=>{
 for(const p of [String.raw`D:\Jocuri\Astral Network`,String.raw`E:\Aplicații\Launcher`,String.raw`C:\Users\Demo\AppData\Local\Programs\AstralNetwork Launcher`]){
  assert.deepEqual(installerArgs(p,'HKCU'),['/S','/currentuser',`/ASTRALDIR="${p}"`]);
  assert.deepEqual(installerArgs(p,'HKLM'),['/S','/allusers',`/ASTRALDIR="${p}"`]);
 }
});
test('unsafe folders and argument injection are rejected',()=>{
 for(const p of ['D:\\','relative','C:\\a" /S','C:\\CON','C:\\Windows\\System32','C:\\Users\\Demo','C:\\data:stream','C:\\folder.'])assert.throws(()=>validatePath(p,['C:\\Users\\Demo'],'C:\\Windows'));
 assert.equal(validatePath('D:\\Games\\Astral\\'),'D:\\Games\\Astral');
 assert.ok(equal('D:\\Games\\ASTRAL\\','d:\\games\\astral'));assert.ok(contains('D:\\Games','D:\\Games\\Astral'));assert.ok(!contains('D:\\Games','D:\\Games2'));
});
test('both install scope macros apply explicit location after default; no uninstaller change',()=>{
 const fixture='!macro setInstallModePerUser\nStrCpy $INSTDIR "default user"\n!macroend\n!macro setInstallModePerAllUsers\nStrCpy $INSTDIR "default machine"\n!macroend\n';
 const patched=patchTemplate(fixture);assert.equal((patched.match(/\/ASTRALDIR=/g)||[]).length,2);
 for(const m of patched.matchAll(/!macro setInstallMode\w+\n([\s\S]*?)!macroend/g)){
  const body=m[1];assert.ok(body.indexOf('StrCpy $INSTDIR "default')<body.indexOf('StrCpy $INSTDIR $R9'));assert.match(body,/!ifndef BUILD_UNINSTALLER/);assert.match(body,/\$\{GetOptions\}/);assert.match(body,/\$\{Silent\}/);
 }
 assert.throws(()=>patchTemplate(''));assert.throws(()=>patchTemplate(patched));
});
test('existing installation no longer locks folder selection',()=>{
 const ui=read('setup/renderer.js'),main=read('setup/main.cjs');assert.match(ui,/readOnly=false/);assert.match(ui,/browse'\)\.disabled=false/);assert.doesNotMatch(main,/busy\|\|existing\|\|initializationError/);assert.match(main,/installerArgs\(dest,scope\)/);assert.match(main,/registered\.directory,dest/);
});
test('packaged executable is identified at build time, not assumed from display name',()=>{
 assert.ok(isExeName('AstralNetwork Launcher.exe'));assert.ok(isExeName('astralnetwork-launcher.exe'));assert.ok(!isExeName('../bad.exe'));assert.ok(!isExeName('Uninstall AstralNetwork Launcher.exe'));assert.match(read('scripts/prepare-modern-setup.cjs'),/win-unpacked/);assert.match(read('setup/main.cjs'),/meta\.exeName/);
});
