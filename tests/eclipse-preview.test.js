'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('Eclipse keeps original play controls singular and all new controls available',()=>{
 const html=read('src/renderer/index.html');const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(new Set(ids).size,ids.length);
 for(const id of ['play-button','quick-profile','island-game','island-meter','island-notifications','download-center-open','update-open','eclipse-control-dialog','eclipse-notice-dialog','eclipse-play-slot','eclipse-home-rail','eclipse-sound-test'])assert.ok(ids.includes(id),id);
 assert.ok(html.indexOf('eclipse.js')<html.indexOf('app.js'));assert.ok(html.indexOf('eclipse.css')>html.indexOf('astral-studio.css'));
});
test('Stable Eclipse uses existing data, packaged auto-update and enabled release workflow',()=>{
 const main=read('src/main/main.js');assert.match(main,/app\.setPath\('userData', chooseDataDirectory\(app\.getPath\('appData'\), app\.getPath\('userData'\)\)\)/);
 assert.match(main,/const updater=app\.isPackaged && process\.platform==='win32' && !process\.env\.PORTABLE_EXECUTABLE_FILE/);
 assert.match(read('src/main/store.js'),/updateCheckOnStart: true/);
 assert.doesNotMatch(read('scripts/build-nsis.cjs'),/throw new Error\('ECLIPSE PREVIEW/);
 assert.ok(fs.existsSync(path.join(root,'.github/workflows/installer-windows.yml')));
 assert.ok(!fs.existsSync(path.join(root,'.github/workflows/installer-windows.yml.disabled')));
 const pkg=JSON.parse(read('package.json'));assert.equal(pkg.version,'1.4.8');assert.equal(pkg.build.appId,'ro.mythralcraft.launcher');assert.equal(pkg.build.publish[0].repo,'AstralNetwork-Launcher');
});
test('Preview preferences are whitelisted and renderer consumes actual telemetry',()=>{
 const store=read('src/main/store.js'),app=read('src/renderer/app.js');assert.match(store,/\['eclipse','aurora','still'\]/);assert.match(store,/input\.eclipseVolume<0\|\|input\.eclipseVolume>100/);assert.match(app,/eclipse\.meter\(m\)/);assert.match(app,/eclipse\.transfer\(op,percent\)/);assert.match(app,/eclipse\.notice\(message,error\)/);
});

test('Preview 3 removes the decorative eclipse and keeps the install CTA actionable',()=>{
 const html=read('src/renderer/index.html'),css=read('src/renderer/eclipse.css'),app=read('src/renderer/app.js');
 assert.doesNotMatch(html,/class="eclipse-halo"/);assert.doesNotMatch(css,/\.eclipse-halo/);
 assert.match(app,/play\.disabled=mode!=='ready' && mode!=='missing'/);
 assert.match(app,/dataset\.playState === 'missing'\) \{ switchPage\('versions'\); return; \}/);
 assert.match(app,/select\.id === 'quick-profile' \? state\.selectedId/);
});

test('Preview 4 uses real native bars in both surfaces and semantic separate status labels',()=>{
 const html=read('src/renderer/index.html'),css=read('src/renderer/eclipse.css');
 for(const prefix of ['eclipse','island']) for(const key of ['cpu','ram'])assert.match(html,new RegExp(`<progress id="${prefix}-${key}-bar" max="100"`));
 assert.match(css,/\.eclipse-gauges>div\.eclipse-metric:before\{content:none!important/);
 assert.match(html,/<strong>Minecraft<\/strong><span class="eclipse-status-value" id="status-minecraft-text">/);
 assert.match(html,/<strong>Java<\/strong><span class="eclipse-status-value" id="status-java-text">/);
});
test('Preview 4 meter updates both visible sets, handles missing telemetry and clamps values',()=>{
 const vm=require('node:vm');const map=new Map();const classes=new Map();
 function get(id){if(!map.has(id))map.set(id,{parentElement:{dataset:{}},textContent:'',value:null,hidden:false,removeAttribute(k){delete this[k]}});return map.get(id);}
 const window={};const document={getElementById:get,body:{classList:{toggle(k,v){classes.set(k,v)}}}};
 vm.runInNewContext(read('src/renderer/eclipse.js'),{window,document});
 window.AstralEclipse.meter({cpu:57,ram:87,usedMB:3482,totalMB:3994});
 for(const prefix of ['island','eclipse']){assert.equal(get(prefix+'-cpu').textContent,'57%');assert.equal(get(prefix+'-ram').textContent,'87%');assert.equal(get(prefix+'-cpu-bar').value,57);assert.equal(get(prefix+'-ram-bar').value,87);assert.equal(get(prefix+'-ram-bar').parentElement.dataset.load,'high');}
 assert.equal(get('eclipse-meter-detail').textContent,'RAM 3.4 / 3.9 GB');assert.equal(classes.get('eclipse-low-resource'),true);
 window.AstralEclipse.meter({cpu:120,ram:-10});assert.equal(get('island-cpu-bar').value,100);assert.equal(get('eclipse-ram-bar').value,0);
 window.AstralEclipse.meter(null);assert.equal(get('island-cpu').textContent,'—');assert.equal(get('eclipse-ram-bar').value,undefined);assert.equal(get('island-ram-bar').parentElement.dataset.load,'unknown');
});


test('Preview 5 shows the right rail only on Home and preserves the original Play panel',()=>{
 const vm=require('node:vm'); const rail={hidden:false}; const classes=new Map(); const window={};
 const document={getElementById(id){assert.equal(id,'eclipse-home-rail');return rail;},body:{classList:{toggle(k,v){classes.set(k,v)}}}};
 vm.runInNewContext(read('src/renderer/eclipse.js'),{window,document});
 for(const id of ['account','skins','versions','mods','textures','servers','settings','performance','appearance','home','mods','home']){
  window.AstralEclipse.page(id);assert.equal(rail.hidden,id!=='home');assert.equal(classes.get('eclipse-home'),id==='home');
 }
 const html=read('src/renderer/index.html'),css=read('src/renderer/eclipse.css');
 assert.match(html,/<div id="eclipse-play-slot"><div class="surface play-rail" id="eclipse-play-panel">/);
 assert.match(css,/\.eclipse-preview:not\(\.eclipse-home\) \.body-layout\{grid-template-columns:184px minmax\(0,1fr\)!important\}/);
 assert.match(css,/#eclipse-home-rail\[hidden\]\{display:none!important\}/);
});
test('Preview 5 reserves three equal titlebar controls and includes four independent card images',()=>{
 const html=read('src/renderer/index.html'),css=read('src/renderer/eclipse.css');
 assert.deepEqual([...html.matchAll(/data-window="(.*?)"/g)].map(m=>m[1]),['minimize','maximize','close']);
 assert.match(css,/grid-template-columns:repeat\(3,32px\)!important/);
 assert.match(css,/min-width:104px!important;max-width:104px!important/);
 for(const id of ['skin','texture','mod','wall']){
  const asset=`assets/eclipse-card-${id}.webp`;
  assert.match(html,new RegExp(`src="${asset}"`));
  assert.ok(fs.statSync(path.join(root,'src/renderer',asset)).size>100);
 }
 assert.match(css,/\.eclipse-tile:before\{content:none!important;display:none!important\}/);
 assert.match(css,/object-fit:cover!important;object-position:center!important/);
});

test('Preview 6 uses display-only profile and telemetry without navigation handlers',()=>{
 const html=read('src/renderer/index.html'),js=read('src/renderer/eclipse.js'),css=read('src/renderer/eclipse.css');
 for(const id of ['island-game','island-meter']){
  assert.match(html,new RegExp('<div id="'+id+'" class="island-readout"'));
  assert.doesNotMatch(html,new RegExp('<button[^>]*id="'+id+'"'));
  assert.doesNotMatch(js,new RegExp("on\\('"+id+"'"));
  assert.doesNotMatch(html,new RegExp('<div id="'+id+'"[^>]*(?:tabindex|onclick)='));
 }
 assert.match(css,/\.island-readout\{display:flex!important;align-items:center!important;cursor:default!important/);
 assert.doesNotMatch(css,/#island-game:hover/);
 for(const id of ['download-center-open','island-notifications','update-open'])assert.match(html,new RegExp('<button[^>]*id="'+id+'"'));
 const vm=require('node:vm'),map=new Map(),window={};
 const document={getElementById(id){if(!map.has(id))map.set(id,{dataset:{},textContent:'',title:''});return map.get(id);}};
 vm.runInNewContext(js,{window,document});
 window.AstralEclipse.profile({version:'1.8.9'},'ready');
 assert.equal(map.get('island-game-state').textContent,'Gata de lansare');
 assert.equal(map.get('island-game').dataset.state,'ready');
});

test('Preview 7 uses separate artwork with gradient blending and keeps home controls live',()=>{
 const html=read('src/renderer/index.html'),css=read('src/renderer/eclipse.css');
 for(const name of ['eclipse-card-skin','eclipse-card-texture','eclipse-card-mod','eclipse-card-wall','eclipse-server-art','eclipse-news-winter-art','eclipse-news-server-art']){
  const data=fs.readFileSync(path.join(root,'src/renderer/assets',name+'.webp'));assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');assert.ok(data.length>500);
 }
 assert.match(css,/mask-image:linear-gradient\(90deg,transparent 0%,#000 32%\)/);
 assert.match(css,/url\('assets\/eclipse-server-art.webp'\)/);
 assert.match(css,/\.news-item>img,\.eclipse-preview #page-home \.news-thumb\{[^}]*content:normal!important/);
 for(const page of ['skins','textures','mods']) assert.match(html,new RegExp('class="eclipse-tile [^"]+" data-page="'+page+'"'));
 assert.match(html,/<button[^>]+id="eclipse-wall-open"/);assert.match(html,/<button[^>]+id="promo-join"/);
 assert.match(html,/AstralNetwork v1\.4\.8 · Eclipse Experience/);assert.doesNotMatch(html,/Eclipse Preview \d+|PREVIEW 8|nepublicată/);
});

test('Preview 9 blends full-bleed server art behind the text and real CTA',()=>{
 const html=read('src/renderer/index.html'),css=read('src/renderer/eclipse.css');
 const last=css.split('/* Preview 9')[1].split('/* Five bounded grid')[0];
 assert.match(html,/<div class="promo-image" aria-hidden="true"><img src="assets\/eclipse-server-art.webp" alt="" draggable="false"\/><\/div>/);
 assert.match(last,/\.promo-image\{\s*position:absolute!important;inset:0 0 0 27%!important/);
 assert.match(last,/object-fit:cover!important;object-position:right 20%!important/);
 assert.match(last,/\.promo-image:after\{[^}]*linear-gradient\(90deg/);
 assert.doesNotMatch(last,/object-fit:contain|grid-column:2/);
 assert.match(last,/#promo-join\{grid-column:1;grid-row:2/);
 assert.match(html,/<button id="promo-join"/);
});
test('Preview 8 right rail has five bounded tracks, a complete status grid and no scrollbar',()=>{
 const html=read('src/renderer/index.html'),css=read('src/renderer/eclipse.css'),last=css.split('/* Five bounded grid')[1];
 const rail=html.split('id="eclipse-home-rail"')[1].split('</aside>')[0];
 for(const c of ['account-rail','eclipse-control','eclipse-telemetry','java-rail','status-rail']) assert.match(rail,new RegExp('class="surface '+c+'"'));
 assert.equal((rail.match(/class="status-row"/g)||[]).length,3);
 assert.match(last,/#eclipse-home-rail:not\(\[hidden\]\)\{\s*display:grid!important;grid-template-columns:minmax\(0,1fr\)!important;\s*grid-template-rows:(?:minmax\(0,\.?\d+(?:\.\d+)?fr\) ?){5}!important/);
 assert.match(last,/height:100%!important;min-height:0!important;max-height:100%!important;\s*overflow:hidden!important;scrollbar-width:none!important/);
 assert.match(last,/\.status-rail\{display:grid!important;grid-template-rows:auto repeat\(3,minmax\(0,1fr\)\)!important/);
 assert.match(last,/@media\(max-height:510px\)/);
});

test('Preview 10: server text remains above art, without clipping or ellipsis',()=>{
 const css=read('src/renderer/eclipse.css').split('/* Preview 10:')[1],html=read('src/renderer/index.html');
 assert.match(css,/\.promo-text strong\{[^}]*overflow:visible!important;[^}]*text-overflow:clip!important/);
 assert.match(css,/\.promo-status\{[^}]*max-width:100%!important;[^}]*overflow:visible!important/);
 assert.match(html,/<strong>AstralNetwork<\/strong><span>Server Oficial<\/span><div id="promo-status" class="promo-status">Configurează adresa serverului/);
});
test('Preview 10: Shadere follows Texturi, project art has fallback, IPC stays restricted',()=>{
 const html=read('src/renderer/index.html'),js=read('src/renderer/app.js'),css=read('src/renderer/eclipse.css');
 assert.match(html,/data-page="textures"[^\n]*\n\s*<button class="nav-item" data-page="shaders"/);
 assert.match(html,/id="page-shaders"/);assert.match(html,/img-src 'self' data: https:\/\/cdn.modrinth.com/);assert.match(html,/connect-src 'none'/);
 assert.match(js,/img\.addEventListener\('error',\(\)=>\{img\.remove\(\)/);
 assert.match(js,/img\.referrerPolicy='no-referrer'/);assert.match(css,/\.has-project-art svg\{visibility:hidden/);
});
