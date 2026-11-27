'use strict';
const path=require('node:path').win32;
const clean=value=>path.normalize(String(value||'').trim()).replace(/\\+$/,'');
const equal=(a,b)=>clean(a).toLowerCase()===clean(b).toLowerCase();
const contains=(a,b)=>clean(b).toLowerCase().startsWith(clean(a).toLowerCase()+'\\');
function validatePath(value,forbidden=[],systemRoot){
 if(typeof value!=='string'||!value.trim())throw Error('Alege folderul de instalare.');
 const raw=value.trim();if(!/^[a-z]:\\/i.test(raw)||/[\x00-\x1f"<>|?*]/.test(raw)||raw.slice(2).includes(':'))throw Error('Alege o cale locală Windows validă.');
 const dest=clean(raw);
 if(dest.length<4||dest.length>200||dest.split('\\').slice(1).some(part=>/[. ]$/.test(part)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)))throw Error('Folderul ales nu este valid.');
 if(forbidden.filter(Boolean).some(p=>equal(p,dest))||(systemRoot&&(equal(systemRoot,dest)||contains(systemRoot,dest))))throw Error('Alege un subfolder dedicat launcherului.');
 return dest;
}
function installerArgs(dest,scope){
 const normalized=validatePath(dest);
 return ['/S',scope==='HKLM'?'/allusers':'/currentuser','/ASTRALDIR="'+normalized+'"'];
}
function isExeName(value){return typeof value==='string'&&/^[^\\/:*?"<>|\x00-\x1f]+\.exe$/i.test(value)&&!/^uninstall/i.test(value);}
module.exports={clean,equal,contains,validatePath,installerArgs,isExeName};
