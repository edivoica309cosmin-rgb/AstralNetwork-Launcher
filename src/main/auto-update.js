'use strict';
// The packaged NSIS application uses electron-updater's HTTPS GitHub feed,
// checksum verification and its native installer handoff. Never execute a URL
// supplied by the renderer; never disable the updater's signature checks.
function createAutoUpdate({updater,current,checkRelease,report=()=>{},canInstall=()=>true}){
 let snapshot={status:'idle',current,automatic:!!updater},pending=null,ready=false,installing=false;
 const publish=(patch)=>{snapshot={...snapshot,...patch};report({...snapshot});return {...snapshot};};
 if(updater){
  updater.autoDownload=false;updater.autoInstallOnAppQuit=false;updater.allowPrerelease=false;updater.allowDowngrade=false;
  updater.on('download-progress',p=>{if(snapshot.status==='downloading')publish({percent:Math.max(0,Math.min(100,Number(p.percent)||0)),bytesPerSecond:Math.max(0,Number(p.bytesPerSecond)||0),transferred:Number(p.transferred)||0,total:Number(p.total)||0});});
  updater.on('error',e=>{ready=false;publish({status:'error',error:String(e?.message||e).slice(0,500)});});
 }
 async function check(){
  if(ready||installing)return {...snapshot};
  if(pending)return pending;
  pending=(async()=>{
   publish({status:'checking',error:'',percent:0,latest:null,notes:''});
   try{
    const release=await checkRelease(current);
    if(release.status!=='available'||!updater)return publish({...release,automatic:!!updater});
    if(!release.hasUpdateMetadata)return publish({...release,status:'manual-only'});
    const result=await updater.checkForUpdates();
    if(!result?.isUpdateAvailable || result.updateInfo?.version!==release.latest)throw Error('Metadatele de actualizare nu corespund versiunii publicate.');
    const expected=`AstralNetwork-Launcher-${release.latest}-Setup.exe`;
    const files=result.updateInfo.files||[];
    if(!files.some(f=>f.url===expected&&typeof f.sha512==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(f.sha512)))throw Error('Lipsește instalatorul NSIS oficial sau suma SHA-512.');
    publish({...release,status:'downloading',percent:0});
    const downloaded=await updater.downloadUpdate();
    if(!Array.isArray(downloaded)||!downloaded.length)throw Error('Actualizarea nu a fost descărcată.');
    ready=true;return publish({status:'downloaded',percent:100});
   }catch(e){ready=false;return publish({status:'error',error:String(e?.message||e).slice(0,500)});}
  })();
  try{return await pending;}finally{pending=null;}
 }
 function install(){
  if(!updater||!ready||installing)throw Error('Nu există o actualizare pregătită.');
  if(!canInstall())throw Error('Închide Minecraft și așteaptă terminarea instalărilor înainte de actualizare.');
  installing=true;publish({status:'installing'});
  try{updater.quitAndInstall(true,true);}catch(e){installing=false;publish({status:'downloaded'});throw e;}
  return true;
 }
 return {check,install,state:()=>({...snapshot})};
}
module.exports={createAutoUpdate};
