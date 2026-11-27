'use strict';
// Electron-builder 25 can reset $INSTDIR when the installation scope is chosen.
// Teach the two scope macros to accept our explicit, quoted silent-install option.
// The template is restored even on build failure; ordinary NSIS UI/update behavior
// remains unchanged when /ASTRALDIR is not supplied.
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const insertion=`
  ; AstralNetwork: enforce the custom wizard's destination after scope initialization.
  !ifndef BUILD_UNINSTALLER
    \${If} \${Silent}
      Push $R8
      Push $R9
      \${GetParameters} $R8
      ClearErrors
      \${GetOptions} $R8 "/ASTRALDIR=" $R9
      \${IfNot} \${Errors}
        \${If} $R9 != ""
          StrCpy $INSTDIR $R9
        \${EndIf}
      \${EndIf}
      ClearErrors
      Pop $R9
      Pop $R8
    \${EndIf}
  !endif
`;
function patchTemplate(text){
 const eol=text.includes('\r\n')?'\r\n':'\n';
 if(text.includes('; AstralNetwork: enforce'))throw Error('NSIS template already patched; reinstall node_modules before building.');
 let result=text;
 for(const name of ['setInstallModePerUser','setInstallModePerAllUsers']){
  const re=new RegExp('(^[ \\t]*!macro[ \\t]+'+name+'[ \\t]*\\r?\\n[\\s\\S]*?)(^[ \\t]*!macroend\\b)','m');
  if(!re.test(result))throw Error('NSIS template incompatible: missing '+name);
  result=result.replace(re,(_all,start,end)=>start+insertion.replaceAll('\n',eol)+end);
 }
 return '!include "FileFunc.nsh"'+eol+result;
}
function build(){
 const builderPath=require.resolve('electron-builder/package.json');
 const root=path.dirname(require.resolve('app-builder-lib/package.json',{paths:[path.dirname(builderPath)]}));
 const template=path.join(root,'templates','nsis','multiUser.nsh');
 const original=fs.readFileSync(template,'utf8');
 const patched=patchTemplate(original);
 const pkg=require(builderPath);
 const cli=path.resolve(path.dirname(builderPath),typeof pkg.bin==='string'?pkg.bin:pkg.bin['electron-builder']);
 try{
  fs.writeFileSync(template,patched,'utf8');
  const r=spawnSync(process.execPath,[cli,'--win','nsis',...process.argv.slice(2)],{stdio:'inherit',env:process.env});
  if(r.error)throw r.error;
  process.exitCode=r.status===null?1:r.status;
 }finally{fs.writeFileSync(template,original,'utf8');}
}
if(require.main===module){try{build();}catch(e){console.error('[Astral NSIS]',e.message);process.exitCode=1;}}
module.exports={patchTemplate};
