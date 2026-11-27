'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { metadataUrl, metadataBackupUrl, choosePackage, downloadJava, findJava } = require('../src/main/java-runtime');
const { SkinManager, inspectSkin } = require('../src/main/skin-manager');

test('Java: acceptă doar versiunile Temurin suportate', () => {
  assert.match(metadataUrl(8), /latest\/8\/hotspot/);
  assert.match(metadataUrl(17), /architecture=x64/);
  assert.match(metadataUrl(21), /image_type=jdk/);
  assert.throws(() => metadataUrl(19), /indisponibilă/);
});
test('Java: respinge metadate fără SHA-256 sau fără sursă permisă', () => {
  assert.throws(() => choosePackage([{ binary: { package: { link: 'http://evil.example/java.zip', checksum: 'f'.repeat(64) } } }]), /ZIP Windows/);
  assert.throws(() => choosePackage([{ binary: { package: { link: 'https://github.com/test.zip', checksum: 'xx' } } }]), /SHA-256/);
});
test('Java: descarcă, validează hash, instalează portabil și detectează Java existent', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mythral-java-test-'));
  const bytes = Buffer.from('Arhiva zip de test, executabilul este creat prin extragere simulată');
  const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
  let downloaded = 0;
  const url = 'https://github.com/adoptium/test.zip';
  const fetcher = async input => {
    if (String(input).startsWith('https://api.adoptium.net')) return { ok:true,json:async () => [{binary:{package:{link:url,checksum}}}] };
    downloaded++;
    return { ok:true,status:200,url,body:Readable.toWeb(Readable.from([bytes])) };
  };
  try {
    const options={fetcher,allowTestPlatform:true,extract:async(_a,dir)=>{
      const bindir=path.join(dir,'jdk-test','bin');await fs.mkdir(bindir,{recursive:true});await fs.writeFile(path.join(bindir,'java.exe'),'test');
    },inspect:async()=>({major:17})};
    const r1=await downloadJava(17,root,options);
    assert.equal(r1.alreadyInstalled,false);
    assert.match(r1.path,/java\.exe$/);
    assert.equal(downloaded,1);
    assert.equal(await findJava(path.join(root,'temurin-17')),r1.path);
    const r2=await downloadJava(17,root,options);
    assert.equal(r2.alreadyInstalled,true);
    assert.equal(downloaded,1);
  } finally {await fs.rm(root,{recursive:true,force:true});}
});
test('Java: nu instalează arhivă cu hash invalid', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mythral-java-badhash-'));
  const url='https://github.com/adoptium/test.zip';
  const fetcher=async input => String(input).startsWith('https://api.adoptium.net')
    ? {ok:true,json:async()=>[{binary:{package:{link:url,checksum:'0'.repeat(64)}}}]}
    : {ok:true,status:200,url,body:Readable.toWeb(Readable.from([Buffer.from('wrong')]))};
  try {
    await assert.rejects(downloadJava(21,root,{fetcher,allowTestPlatform:true}),/SHA-256 invalid/);
    assert.equal(await findJava(path.join(root,'temurin-21')).catch(()=>null),null);
  } finally {await fs.rm(root,{recursive:true,force:true});}
});
function fakeSkin(w=64,h=64) {
  // Test parser IHDR (not a complete PNG image); runtime stores originals.
  const bytes=Buffer.alloc(36);Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);
  bytes.write('IHDR',12,'ascii');bytes.writeUInt32BE(w,16);bytes.writeUInt32BE(h,20);bytes[25]=6;return bytes;
}
test('Skin: validare dimensiuni, format și limită de fișier', () => {
  assert.deepEqual(inspectSkin(fakeSkin()),{width:64,height:64});
  assert.throws(()=>inspectSkin(fakeSkin(128,128)),/64×64/);
  assert.throws(()=>inspectSkin(fakeSkin(64,32)),/64×64/);
  assert.throws(()=>inspectSkin(Buffer.alloc(50)),/Skin invalid/);
});
test('Skin: import, selecție, preview, ștergere și protecție cale locală', async () => {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'mythral-skin-test-'));
  try {
    const file=path.join(root,'skin.png');await fs.writeFile(file,fakeSkin());
    const skins=new SkinManager(root),entry=await skins.addFile(file,'slim');
    assert.equal(entry.variant,'slim');
    assert.equal((await skins.read()).length,1);
    assert.match((await skins.preview(entry.id)).dataUrl,/^data:image\/png;base64,/);
    await assert.rejects(skins.selected('../outside'),/necunoscut/);
    await skins.remove(entry.id);
    assert.equal((await skins.read()).length,0);
  } finally {await fs.rm(root,{recursive:true,force:true});}
});

test('Java: reîncearcă lista de versiuni Eclipse când endpointul latest e gol', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'astral-java-fallback-'));
  const bytes = Buffer.from('fake Java archive');
  const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
  const url = 'https://github.com/adoptium/temurin-test.zip';
  const fetched = [];
  const fetcher = async input => {
    fetched.push(input);
    if (input === metadataUrl(16)) return { ok: true, json: async () => [] };
    if (input === metadataBackupUrl(16)) return { ok: true, json: async () => [{ binary: { package: { link: url, checksum } } }] };
    return { ok: true, status: 200, url, body: Readable.toWeb(Readable.from([bytes])) };
  };
  try {
    const result = await downloadJava(16, root, {
      fetcher, allowTestPlatform: true,
      extract: async (_archive, dest) => {
        const bin = path.join(dest, 'windows', 'temurin', 'jdk-16', 'bin');
        await fs.mkdir(bin, { recursive: true });
        await fs.writeFile(path.join(bin, 'java.exe'), 'fake');
      },
      inspect: async () => ({ major: 16 })
    });
    assert.equal(result.major, 16);
    assert.equal(fetched[1], metadataBackupUrl(16));
    assert.ok(result.path.endsWith('java.exe'));
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('Java: EPERM la rename (Windows Defender) revine la copiere si verifica executabilul', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'astral-java-eperm-'));
  const bytes = Buffer.from('java archive with valid sha');
  const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
  const url = 'https://github.com/adoptium/test.zip';
  let renames = 0;
  const progress = [];
  const fetcher = async input => String(input).startsWith('https://api.adoptium.net')
    ? { ok: true, json: async () => [{ binary: { package: { link: url, checksum } } }] }
    : { ok: true, status: 200, url, body: Readable.toWeb(Readable.from([bytes])) };
  try {
    const result = await downloadJava(21, root, {
      allowTestPlatform: true, fetcher, onProgress: p => progress.push(p),
      delay: async () => {},
      renameDirectory: async () => {
        renames++;
        const e = new Error('EPERM: Windows temporar blocheaza rename'); e.code = 'EPERM'; throw e;
      },
      extract: async (_archive, dir) => {
        const bindir = path.join(dir, 'jdk-test', 'bin');
        await fs.mkdir(bindir, { recursive: true });
        await fs.writeFile(path.join(bindir, 'java.exe'), 'mock-valid-jdk21');
      },
      inspect: async exe => ({ major: (await fs.readFile(exe, 'utf8')).includes('jdk21') ? 21 : 17, bits: 64 })
    });
    assert.equal(result.alreadyInstalled, false);
    assert.ok(renames >= 2, 'retries rename first');
    assert.ok(result.path.endsWith('java.exe'));
    assert.equal(await fs.readFile(result.path, 'utf8'), 'mock-valid-jdk21');
    assert.match(progress.join(' '), /copiere compatibilă Windows/);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('Java: instalare incompleta existenta ramane intacta, se creeaza recovery si este reutilizat', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'astral-java-recovery-'));
  const stableBin = path.join(root, 'temurin-21', 'bin');
  await fs.mkdir(stableBin, { recursive: true });
  await fs.writeFile(path.join(stableBin, 'java.exe'), 'old-invalid');
  const bytes = Buffer.from('java archive');
  const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
  const url = 'https://github.com/adoptium/test.zip';
  let downloads = 0;
  const fetcher = async input => String(input).startsWith('https://api.adoptium.net')
    ? { ok: true, json: async () => [{ binary: { package: { link: url, checksum } } }] }
    : (downloads++, { ok: true, status: 200, url, body: Readable.toWeb(Readable.from([bytes])) });
  const opts = {
    fetcher, allowTestPlatform: true,
    extract: async (_archive, dir) => {
      const bin = path.join(dir, 'jdk-real', 'bin');
      await fs.mkdir(bin, { recursive: true });
      await fs.writeFile(path.join(bin, 'java.exe'), 'new-valid-java21');
    },
    inspect: async exe => ({ major: (await fs.readFile(exe, 'utf8')).startsWith('new-valid') ? 21 : null, bits: 64 })
  };
  try {
    const first = await downloadJava(21, root, opts);
    assert.match(first.path, /temurin-21-recovery-[0-9a-f-]{36}/);
    assert.equal(await fs.readFile(path.join(stableBin, 'java.exe'), 'utf8'), 'old-invalid');
    const second = await downloadJava(21, root, opts);
    assert.equal(second.alreadyInstalled, true);
    assert.equal(second.path, first.path);
    assert.equal(downloads, 1);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('Java: cand mutarea si copierea la destinatia fixa esueaza EPERM, se instaleaza in recovery', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'astral-java-retry-recovery-'));
  const bytes = Buffer.from('java archive');
  const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
  const url = 'https://github.com/adoptium/test.zip';
  const fetcher = async input => String(input).startsWith('https://api.adoptium.net')
    ? { ok: true, json: async () => [{ binary: { package: { link: url, checksum } } }] }
    : { ok: true, status: 200, url, body: Readable.toWeb(Readable.from([bytes])) };
  const progress = [];
  try {
    const result = await downloadJava(21, root, {
      fetcher, allowTestPlatform: true, delay: async () => {}, onProgress: p => progress.push(p),
      renameDirectory: async () => { const e = new Error('locked'); e.code = 'EPERM'; throw e; },
      copyDirectory: async (from, dest) => {
        if (path.basename(dest) === 'temurin-21') {
          const e = new Error('target is held open'); e.code = 'EPERM'; throw e;
        }
        await fs.cp(from, dest, { recursive: true });
      },
      extract: async (_archive, dir) => {
        const bin = path.join(dir, 'jdk', 'bin'); await fs.mkdir(bin, { recursive: true });
        await fs.writeFile(path.join(bin, 'java.exe'), 'new-valid-java21');
      },
      inspect: async () => ({ major: 21, bits: 64 })
    });
    assert.match(result.path, /temurin-21-recovery-[0-9a-f-]{36}/);
    assert.match(progress.join(' '), /locație nouă/);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test('Skin local: păstrează config, folosește numele jucătorului și schimbă modelul fără duplicat', async () => {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'astral-local-skin-'));
  try {
    const png=path.join(root,'test.png');await fs.writeFile(png,fakeSkin());
    const skins=new SkinManager(root), a=await skins.addFile(png,'classic'), b=await skins.addFile(png,'slim');
    const game=path.join(root,'instance'), dir=path.join(game,'CustomSkinLoader');
    await fs.mkdir(dir,{recursive:true});
    const conf=path.join(dir,'CustomSkinLoader.json');
    await fs.writeFile(conf,JSON.stringify({cacheExpiry:30,loadlist:[{name:'Mojang',type:'MojangAPI'}]}));
    await skins.applyLocal(a.id,game,'Player_1');
    await skins.applyLocal(a.id,game,'Player_2');
    await skins.applyLocal(b.id,game,'Player_1');
    assert.deepEqual(await fs.readFile(path.join(dir,'AstralNetwork','slim','Player_1.png')),fakeSkin());
    await assert.rejects(fs.stat(path.join(dir,'AstralNetwork','classic','Player_1.png')), /ENOENT/);
    assert.deepEqual(await fs.readFile(path.join(dir,'AstralNetwork','classic','Player_2.png')),fakeSkin());
    const config=JSON.parse(await fs.readFile(conf,'utf8'));
    assert.equal(config.cacheExpiry,30);assert.equal(config.loadlist.length,3);
    assert.equal(config.loadlist[0].skin,'AstralNetwork/classic/{USERNAME}.png');
    assert.equal(config.loadlist[1].model,'slim');assert.equal(config.loadlist[2].name,'Mojang');
    await assert.rejects(skins.applyLocal(a.id,game,'../bad'),/Nume Minecraft invalid/);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('Skin Microsoft: multipart oficial, token în header, refuză răspunsurile eșuate',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'astral-skin-api-'));
  try{
    const file=path.join(root,'skin.png');await fs.writeFile(file,fakeSkin());
    const manager=new SkinManager(root), skin=await manager.addFile(file,'slim');
    const fetcher=async(url,opts)=>{
      assert.equal(url,'https://api.minecraftservices.com/minecraft/profile/skins');
      assert.equal(opts.headers.Authorization,'Bearer test-token');assert.equal(opts.redirect,'error');
      assert.equal(opts.body.get('variant'),'slim');assert.equal(opts.body.get('file').type,'image/png');
      return {ok:true};
    };
    assert.equal(await manager.uploadToMinecraft(skin.id,'test-token',fetcher),true);
    await assert.rejects(manager.uploadToMinecraft(skin.id,'test-token',async()=>({ok:false,status:401})),/HTTP 401/);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
