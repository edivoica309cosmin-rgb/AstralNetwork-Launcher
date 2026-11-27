'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const version=require('../package.json').version;
const originalName=`AstralNetwork-Launcher-${version}-Setup.exe`;
const file=path.join(root,'dist',originalName);
async function run(){
 const unpacked=path.join(root,'dist','win-unpacked');
 const candidates=fs.readdirSync(unpacked,{withFileTypes:true}).filter(e=>e.isFile()&&/\.exe$/i.test(e.name));
 if(candidates.length!==1||!fs.existsSync(path.join(unpacked,'resources','app.asar')))throw Error('Nu pot identifica executabilul real al launcherului.');
 const exeName=candidates[0].name;
 const bytes=fs.statSync(file).size;
 if(bytes<1024*1024)throw Error('Pachetul NSIS este incomplet.');
 const hash=crypto.createHash('sha256');
 for await(const chunk of fs.createReadStream(file))hash.update(chunk);
 const sha256=hash.digest('hex');
 const pkgPath=path.join(root,'setup','package.json');
 const pkg=JSON.parse(fs.readFileSync(pkgPath,'utf8'));pkg.version=version;
 fs.writeFileSync(pkgPath,JSON.stringify(pkg,null,2)+'\n');
 fs.writeFileSync(path.join(root,'setup','installer-meta.json'),JSON.stringify({version,bytes,sha256,originalName,exeName},null,2)+'\n');
 console.log('NSIS SHA256: '+sha256);
}
run().catch(e=>{console.error(e);process.exitCode=1});
