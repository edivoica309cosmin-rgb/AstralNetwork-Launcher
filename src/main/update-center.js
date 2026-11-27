'use strict';
const REPO='edivoica309cosmin-rgb/AstralNetwork-Launcher';
const RELEASES=`https://github.com/${REPO}/releases`;
function parseVersion(input){const m=/^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/.exec(String(input));return m?m.slice(1).map(Number):null;}
function compareVersions(a,b){const x=parseVersion(a),y=parseVersion(b);if(!x||!y)throw Error('Versiune nevalidă.');for(let i=0;i<3;i++)if(x[i]!==y[i])return Math.sign(x[i]-y[i]);return 0;}
function classifyRelease(release,current){
  if(!release||release.draft||release.prerelease||!parseVersion(release.tag_name))return {status:'unavailable',current};
  const latest=parseVersion(release.tag_name).join('.');
  const hasSetup=Array.isArray(release.assets)&&release.assets.some(a=>a.name===`AstralNetwork-Launcher-${latest}-ModernSetup.exe`||a.name===`AstralNetwork-Launcher-${latest}-Setup.exe`);
  const hasUpdateMetadata=Array.isArray(release.assets)&&release.assets.some(a=>a.name==='latest.yml')&&release.assets.some(a=>a.name===`AstralNetwork-Launcher-${latest}-Setup.exe`);
  return {hasUpdateMetadata,status:compareVersions(latest,current)>0?(hasSetup?'available':'no-installer'):'current',current,latest,notes:String(release.body||'').slice(0,6000),published:release.published_at||null,hasSetup};
}
async function checkRelease(current,request=fetch){
  const res=await request(`https://api.github.com/repos/${REPO}/releases/latest`,{headers:{Accept:'application/vnd.github+json','User-Agent':'AstralNetwork-Launcher'},signal:AbortSignal.timeout(12000),redirect:'error'});
  if(res.status===404)return {status:'unavailable',current};
  if(!res.ok)throw Error(`GitHub nu poate fi accesat (HTTP ${res.status}).`);
  return classifyRelease(await res.json(),current);
}
module.exports={RELEASES,parseVersion,compareVersions,classifyRelease,checkRelease};
