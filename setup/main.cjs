'use strict';
const {app,BrowserWindow,ipcMain,dialog,screen}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {spawn,execFile}=require('node:child_process');
const {promisify}=require('node:util');
const meta=require('./installer-meta.json');
const exec=promisify(execFile);
const product='AstralNetwork Launcher';
const {clean,equal,contains,validatePath,installerArgs,isExeName}=require('./install-path.cjs');
const executable=isExeName(meta.exeName)?meta.exeName:product+'.exe';
const legacyExecutables=[executable,product+'.exe','astralnetwork-launcher.exe','MythralCraft Launcher.exe','mythralcraft-launcher.exe'];
function hasLauncher(dir,names=legacyExecutables){
 return names.some(name=>fs.existsSync(path.join(dir,name)))&&fs.existsSync(path.join(dir,'resources','app.asar'));
}
let win,busy=false,complete=false,installedPath,existing,initializationError;
const defaultPath=()=>path.join(process.env.LOCALAPPDATA||app.getPath('home'),'Programs',product);
const payload=()=>app.isPackaged?path.join(process.resourcesPath,'launcher-installer.exe'):path.join(__dirname,'..','dist',meta.originalName);
const status=(phase,message)=>{if(win&&!win.isDestroyed())win.webContents.send('setup:status',{phase,message});};
const cleanEnv=()=>Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('PORTABLE_EXECUTABLE_')));
async function detectExisting(){
 // Read both installation scopes, including the 32-bit registry view. No user data is passed to PowerShell.
 const ps=String.raw`$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); $r=@(); foreach($h in @('HKCU','HKLM')){foreach($k in @('Software\Microsoft\Windows\CurrentVersion\Uninstall','Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall')){$p=$h+':\'+$k;if(Test-Path -LiteralPath $p){foreach($i in (Get-ChildItem -LiteralPath $p -ErrorAction SilentlyContinue)){$v=Get-ItemProperty -LiteralPath $i.PSPath -ErrorAction SilentlyContinue;if($v.DisplayName -match '^(AstralNetwork Launcher|MythralCraft Launcher)(\s+[vV]?\d.*)?$'){$d=$v.InstallLocation;if(!$d -and $v.UninstallString -match '^"?(.+?\.exe)"?(?:\s|$)'){$d=Split-Path -Parent $Matches[1]};$r+=@{directory=$d;scope=$h}}}}}}; ConvertTo-Json -InputObject @($r) -Compress`;
 const {stdout}=await exec('powershell.exe',['-NoProfile','-NonInteractive','-Command',ps],{windowsHide:true,timeout:15000,maxBuffer:1024*1024});
 const rows=JSON.parse(stdout.trim()||'[]');
 const unique=new Map();for(const row of rows){if(row.directory){row.directory=clean(String(row.directory).replace(/^"|"$/g,''));if(hasLauncher(row.directory))unique.set(row.scope+':'+row.directory.toLowerCase(),row);}}
 if(unique.size>1)throw Error('Există mai multe instalări AstralNetwork. Folosește instalatorul NSIS standard pentru a alege instalarea corectă.');
 return [...unique.values()][0]||null;
}
function validateDirectory(value){
 const forbidden=[process.env.SystemRoot,app.getPath('home'),app.getPath('appData'),process.env.LOCALAPPDATA,process.env.ProgramFiles,process.env['ProgramFiles(x86)']];
 const dest=validatePath(value,forbidden,process.env.SystemRoot);
 if(contains(app.getPath('appData'),dest))throw Error('Alege un folder în afara AppData Roaming, unde se păstrează profilurile.');
 if(existing&&!equal(existing.directory,dest)&&(contains(existing.directory,dest)||contains(dest,existing.directory)))throw Error('Alege un folder separat de vechea instalare, nu un folder părinte sau subfolder.');
 if(fs.existsSync(dest)){
  const stat=fs.lstatSync(dest);
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Alege un folder local normal.');
  if(fs.readdirSync(dest).length&&!(existing&&equal(existing.directory,dest)&&hasLauncher(dest)))throw Error('Alege un folder gol dedicat launcherului, pentru a proteja celelalte fișiere.');
 }
 return dest;
}
async function verify(file){
 if(!isExeName(meta.exeName)||!/^[a-f0-9]{64}$/i.test(meta.sha256)||!Number.isSafeInteger(meta.bytes)||meta.bytes<1024*1024)throw Error('Manifestul nu a fost generat. Reconstruiește pachetul.');
 if((await fs.promises.stat(file)).size!==meta.bytes)throw Error('Dimensiunea pachetului este incorectă.');
 const hash=crypto.createHash('sha256');for await(const chunk of fs.createReadStream(file))hash.update(chunk);
 if(hash.digest('hex')!==meta.sha256.toLowerCase())throw Error('Pachetul nu a trecut verificarea SHA-256.');
}
function installNSIS(file,dest,scope){
 // The paired NSIS engine reads /ASTRALDIR after selecting the installation scope.
 // Quote just the value and bypass automatic Windows argument quoting.
 return new Promise((resolve,reject)=>{
 const child=spawn(file,installerArgs(dest,scope),{windowsHide:true,stdio:'ignore',env:cleanEnv(),windowsVerbatimArguments:true,argv0:'"'+file+'"'});
 child.once('error',reject);child.once('close',(code,signal)=>code===0?resolve():reject(Error('Instalarea NSIS a eșuat: '+(code??signal??'necunoscut')+'. Închide launcherul și încearcă din nou.')));
 });
}
app.whenReady().then(async()=>{
 if(process.platform!=='win32'){dialog.showErrorBox('AstralNetwork Setup','Acest setup este pentru Windows x64.');app.quit();return;}
 if(!app.requestSingleInstanceLock()){app.quit();return;}
 app.on('second-instance',()=>{if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.focus();}});
 const area=screen.getPrimaryDisplay().workAreaSize;
 win=new BrowserWindow({width:Math.min(1000,area.width),height:Math.min(650,area.height),minWidth:Math.min(700,area.width),minHeight:Math.min(500,area.height),frame:false,show:false,backgroundColor:'#0c0b16',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 win.once('ready-to-show',()=>win.show());win.on('close',e=>{if(busy){e.preventDefault();status('working','Instalarea este în curs. Așteaptă finalizarea.');}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
 const trusted=e=>win&&!win.isDestroyed()&&e.sender===win.webContents;
 const guard=e=>{if(!trusted(e))throw Error('Acces neautorizat.');};
 const detection=detectExisting().then(r=>{existing=r;}).catch(e=>{initializationError='Nu am putut identifica instalările existente. '+e.message;});
 ipcMain.handle('setup:info',async e=>{guard(e);await detection;if(initializationError)throw Error(initializationError);return {version:meta.version,existing:!!existing,directory:existing?.directory||defaultPath(),scope:existing?.scope||'HKCU'};});
 ipcMain.handle('setup:browse',async e=>{guard(e);await detection;if(busy||initializationError)return null;const result=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory'],title:'Alege folderul pentru AstralNetwork',defaultPath:existing?.directory||defaultPath()});return result.canceled?null:result.filePaths[0];});
 ipcMain.on('setup:close',e=>{if(trusted(e)&&!busy)win.close();});ipcMain.on('setup:minimize',e=>{if(trusted(e))win.minimize();});
 ipcMain.handle('setup:install',async(e,value)=>{guard(e);if(busy||complete)throw Error('Instalarea nu este disponibilă.');busy=true;try{
 await detection;if(initializationError)throw Error(initializationError);
 existing=await detectExisting();
 const dest=validateDirectory(value);const file=payload();
 status('verifying','Verific integritatea pachetului SHA-256.');await verify(file);
 status('installing','Instalez launcherul și creez scurtăturile Windows.');await installNSIS(file,dest,existing?.scope||'HKCU');
 status('checking','Verific executabilul și fișierele instalate.');
 if(!hasLauncher(dest,[executable])){
  let found;try{found=await detectExisting();}catch{}
  throw Error('Instalarea nu a fost confirmată în '+dest+' (așteptat: '+executable+').'+(found?' Locație detectată: '+found.directory:' Verifică permisiunile și închide launcherul.'));
 }
 const registered=await detectExisting();
 if(!registered||!equal(registered.directory,dest))throw Error('Fișierele există, dar Windows nu a confirmat locația instalării: '+dest+'.');
 installedPath=dest;complete=true;status('complete','Instalarea a reușit.');return {ok:true,directory:dest};
 }catch(e){return {ok:false,error:String(e.message||e).slice(0,420)};}finally{busy=false;}});
 ipcMain.handle('setup:launch',async e=>{guard(e);if(!complete)throw Error('Instalarea nu este finalizată.');await new Promise((resolve,reject)=>{const child=spawn(path.join(installedPath,executable),[],{detached:true,stdio:'ignore',cwd:installedPath,env:cleanEnv()});child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});});setTimeout(()=>app.quit(),150);return true;});
 await win.loadFile(path.join(__dirname,'index.html'));
}).catch(e=>{dialog.showErrorBox('AstralNetwork Setup',e.message);app.quit();});
app.on('window-all-closed',()=>app.quit());
