'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { ContentCatalog, ensureProfile, safeName, modrinthSearchURL, cfSearchURL, verifiedDownload, isHostAllowed } = require('../src/main/content-catalog');

const P = { id:'profile-test', base:'1.21.8', loader:'fabric' };
const BUFFER = Buffer.from('PK\x03\x04' + 'Jar contents mock');
const sha512 = crypto.createHash('sha512').update(BUFFER).digest('hex');
const http = (obj, status=200) => ({ ok: status===200, status, json:async()=>obj, headers:{ get:()=>null } });
const download = () => ({ok:true,status:200,body:Readable.toWeb(Readable.from([BUFFER])),headers:{get:()=>null}});

test('filtre Modrinth și CurseForge respectă versiunea și modloaderul profilului', () => {
  const m = modrinthSearchURL({query:'sodium',kind:'mod',profile:P});
  assert.deepEqual(JSON.parse(m.searchParams.get('facets')), [['project_type:mod'],['versions:1.21.8'],['categories:fabric']]);
  const t = modrinthSearchURL({query:'faithful',kind:'resourcepack',profile:{...P,loader:'vanilla'}});
  assert.ok(!t.searchParams.get('facets').includes('categories:'));
  const c = cfSearchURL({query:'sodium',kind:'mod',profile:P});
  assert.equal(c.searchParams.get('classId'),'6');
  assert.equal(c.searchParams.get('modLoaderType'),'4');
  const ct = cfSearchURL({query:'faithful',kind:'resourcepack',profile:P});
  assert.equal(ct.searchParams.get('classId'),'12');
  assert.equal(ct.searchParams.has('modLoaderType'),false);
  assert.throws(()=>ensureProfile({...P,loader:'vanilla'},'mod'),/Fabric/);
});
test('respinge numele cu traversal și CDN neautorizat', () => {
  assert.throws(()=>safeName('../../hack.jar','mod'),/valid/);
  assert.throws(()=>safeName('icon.png','resourcepack'),/valid/);
  assert.equal(isHostAllowed('https://cdn.modrinth.com/data/test/file.jar','modrinth'),true);
  assert.equal(isHostAllowed('https://cdn.modrinth.com.evil.test/data/file.jar','modrinth'),false);
  assert.equal(isHostAllowed('http://cdn.modrinth.com/data/file.jar','modrinth'),false);
  assert.equal(isHostAllowed('https://edge.forgecdn.net/files/a.jar','curseforge'),true);
});
test('Modrinth: căutare, filtrare și instalare mod + dependență obligatorie',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'mythral-modrinth-'));
  const calls=[];
  const api=(value)=>http(value);
  const fetcher=async (url)=>{
    calls.push(String(url));
    const u=new URL(String(url));
    if(u.hostname==='cdn.modrinth.com')return download();
    if(u.pathname==='/v2/search')return api({total_hits:1,hits:[{project_id:'mod-A',title:'Mod A',description:'un mod',downloads:3000,author:'dev',slug:'mod-a'}]});
    if(u.pathname==='/v2/project/mod-A')return api({project_type:'mod',title:'Mod A'});
    if(u.pathname==='/v2/project/mod-B')return api({project_type:'mod',title:'Dependență'});
    if(u.pathname==='/v2/project/mod-A/version')return api([{game_versions:['1.21.8'],loaders:['fabric'],files:[{url:'https://cdn.modrinth.com/data/mod-A/file.jar',filename:'a.jar',hashes:{sha512},size:BUFFER.length}],dependencies:[{project_id:'mod-B',dependency_type:'required'}],date_published:'2026-01-01'}]);
    if(u.pathname==='/v2/project/mod-B/version')return api([{game_versions:['1.21.8'],loaders:['fabric'],files:[{url:'https://cdn.modrinth.com/data/mod-B/file.jar',filename:'b.jar',hashes:{sha512},size:BUFFER.length}],dependencies:[],date_published:'2026-01-01'}]);
    throw Error('Unexpected route '+u.href);
  };
  const catalog=new ContentCatalog({root,profile:id=>id===P.id?P:null,fetcher});
  try{
    const found=await catalog.search({source:'modrinth',kind:'mod',profileId:P.id,query:'a'});
    assert.equal(found.items.length,1);
    const result=await catalog.install({source:'modrinth',kind:'mod',profileId:P.id,id:'mod-A'});
    assert.deepEqual(result.files,['b.jar','a.jar']);
    assert.deepEqual(await fs.readdir(path.join(root,'instances',P.id,'mods')),['a.jar','b.jar']);
    assert.equal((await catalog.install({source:'modrinth',kind:'mod',profileId:P.id,id:'mod-A'})).files.length,2);
    assert.equal((await fs.readdir(path.join(root,'instances',P.id,'mods'))).length,2);
  } finally {await fs.rm(root,{recursive:true,force:true});}
});
test('Modrinth: texturi într-un profil Vanilla, cu hash valid',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'mythral-texturi-'));
  const plain={...P,loader:'vanilla'};
  const fetcher=async url=>{
    const u=new URL(String(url));
    if(u.hostname==='cdn.modrinth.com')return download();
    if(u.pathname==='/v2/project/pack')return http({project_type:'resourcepack',title:'Pack'});
    if(u.pathname==='/v2/project/pack/version')return http([{game_versions:['1.21.8'],loaders:['minecraft'],files:[{url:'https://cdn.modrinth.com/data/pack/pack.zip',filename:'pack.zip',hashes:{sha512}}]}]);
    throw Error(u.href);
  };
  try {
    const c=new ContentCatalog({root,profile:()=>plain,fetcher});
    await c.install({source:'modrinth',kind:'resourcepack',profileId:P.id,id:'pack'});
    assert.deepEqual(await fs.readdir(path.join(root,'instances',P.id,'resourcepacks')),['pack.zip']);
  } finally {await fs.rm(root,{recursive:true,force:true});}
});
test('CurseForge necesită cheie și poate căuta, instala cu verificarea hash-ului',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'mythral-cf-'));
  const headers=[];
  const fetcher=async (url,opts)=>{
    headers.push(opts?.headers?.['x-api-key']);
    const u=new URL(String(url));
    if(u.hostname==='edge.forgecdn.net')return download();
    if(u.pathname==='/v1/mods/search')return http({data:[{id:12345,name:'CF Mod',slug:'cf-mod',summary:'test',authors:[{name:'dev'}]}],pagination:{totalCount:1}});
    if(u.pathname==='/v1/mods/12345')return http({data:{id:12345,classId:6,allowModDistribution:true,isAvailable:true,name:'CF Mod'}});
    if(u.pathname==='/v1/mods/12345/files')return http({data:[{id:789,gameVersions:['1.21.8'],fileName:'cf-mod.jar',downloadUrl:'https://edge.forgecdn.net/files/cf-mod.jar',fileLength:BUFFER.length,hashes:[{algo:1,value:crypto.createHash('sha1').update(BUFFER).digest('hex')}],dependencies:[]} ]});
    throw Error(u.href);
  };
  const c=new ContentCatalog({root,profile:()=>P,fetcher,key:()=>''});
  try {
    await assert.rejects(c.search({source:'curseforge',kind:'mod',profileId:P.id,query:'test'}),/cheie API/);
    c.key=()=>'approved-key-123';
    const items=await c.search({source:'curseforge',kind:'mod',profileId:P.id,query:'test'});
    assert.equal(items.items[0].id,12345);
    const added=await c.install({source:'curseforge',kind:'mod',profileId:P.id,id:12345});
    assert.deepEqual(added.files,['cf-mod.jar']);
    assert.ok(headers.every(x=>x==='approved-key-123'));
  } finally {await fs.rm(root,{recursive:true,force:true});}
});
test('Refuză fișiere corupte, nu lasă descărcări parțiale',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'mythral-bad-file-'));
  try{
    await assert.rejects(verifiedDownload({fetcher:async()=>download(),url:'https://cdn.modrinth.com/data/file.jar',destDir:root,filename:'bad.jar',source:'modrinth',hashes:{sha512:'0'.repeat(128)}}),/Hash-ul/);
    assert.equal((await fs.readdir(root)).length,0);
    await assert.rejects(verifiedDownload({fetcher:async()=>download(),url:'https://bad.example/file.jar',destDir:root,filename:'bad.jar',source:'modrinth'}),/CDN/);
  } finally {await fs.rm(root,{recursive:true,force:true});}
});

test('Preview 10: icons use provider URLs only, including the actual search result',async()=>{
  const {projectIcon}=require('../src/main/content-catalog');
  const mr='https://cdn.modrinth.com/data/example/icon.webp';
  const cf='https://media.forgecdn.net/avatars/123/456.png';
  assert.equal(projectIcon(mr,'modrinth'),mr);assert.equal(projectIcon(cf,'curseforge'),cf);
  for(const unsafe of ['javascript:alert(1)','http://cdn.modrinth.com/x','https://cdn.modrinth.com.evil.test/a','https://user@cdn.modrinth.com/x','https://cdn.modrinth.com:444/x',null])assert.equal(projectIcon(unsafe,'modrinth'),'');
  const fetcher=async url=>new URL(url).hostname==='api.modrinth.com'?http({hits:[{project_id:'test',title:'Test',icon_url:mr}],total_hits:1}):http({data:[{id:12,name:'Test',logo:{thumbnailUrl:cf}}],pagination:{totalCount:1}});
  const c=new ContentCatalog({root:os.tmpdir(),profile:()=>P,fetcher,key:()=> 'test'});
  for(const kind of ['mod','resourcepack','shader'])assert.equal((await c.search({source:'modrinth',kind,profileId:P.id})).items[0].iconUrl,mr);
  for(const kind of ['mod','resourcepack'])assert.equal((await c.search({source:'curseforge',kind,profileId:P.id})).items[0].iconUrl,cf);
});
test('Preview 10: shaders use project type, version and rendering loader, install ZIP to shaderpacks only',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'astral-shader-'));
  const calls=[];
  const fetcher=async url=>{
    const u=new URL(url);calls.push(u);
    if(u.hostname==='cdn.modrinth.com')return download();
    if(u.pathname==='/v2/search')return http({total_hits:1,hits:[{project_id:'shader-A',title:'Shader',slug:'shader-a'}]});
    if(u.pathname==='/v2/project/shader-A')return http({project_type:'shader',title:'Shader'});
    if(u.pathname==='/v2/project/shader-A/version')return http([
      {game_versions:['1.21.8'],loaders:['optifine'],files:[{filename:'wrong.zip',url:'https://cdn.modrinth.com/wrong.zip'}]},
      {game_versions:['1.21.7'],loaders:['iris'],files:[{filename:'old.zip',url:'https://cdn.modrinth.com/old.zip'}]},
      {game_versions:['1.21.8'],loaders:['iris'],files:[{filename:'correct.zip',url:'https://cdn.modrinth.com/correct.zip',hashes:{sha512},size:BUFFER.length}]}]);
    throw Error(u.href);
  };
  try{
    const c=new ContentCatalog({root,profile:()=>P,fetcher});
    const items=await c.search({source:'modrinth',kind:'shader',profileId:P.id});
    assert.deepEqual(JSON.parse(calls[0].searchParams.get('facets')),[['project_type:shader'],['versions:1.21.8'],['categories:iris']]);
    assert.equal(items.items[0].url,'https://modrinth.com/shader/shader-a');
    assert.deepEqual((await c.install({source:'modrinth',kind:'shader',profileId:P.id,id:'shader-A'})).files,['correct.zip']);
    assert.deepEqual(await fs.readdir(path.join(root,'instances',P.id)),['shaderpacks']);
    assert.deepEqual(await fs.readdir(path.join(root,'instances',P.id,'shaderpacks')),['correct.zip']);
    assert.deepEqual(JSON.parse(calls.find(u=>u.pathname.endsWith('/version')).searchParams.get('loaders')),['iris']);
    await assert.rejects(c.search({source:'curseforge',kind:'shader',profileId:P.id}),/numai prin Modrinth/);
    assert.throws(()=>ensureProfile({...P,loader:'vanilla'},'shader'),/motor de shadere/);
    assert.throws(()=>ensureProfile({...P,loader:'constructor'},'shader'),/motor de shadere/);
    assert.deepEqual(JSON.parse(modrinthSearchURL({kind:'shader',profile:{...P,loader:'optifine'}}).searchParams.get('facets')).at(-1),['categories:optifine']);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
