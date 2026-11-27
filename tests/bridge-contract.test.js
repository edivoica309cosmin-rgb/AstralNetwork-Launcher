'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
test('Astral renderer uses the exposed IPC bridge and available controls', async () => {
  const root = path.join(__dirname, '../src');
  const renderer = fs.readFileSync(path.join(root,'renderer/app.js'),'utf8');
  const html = fs.readFileSync(path.join(root,'renderer/index.html'),'utf8');
  const main = fs.readFileSync(path.join(root,'main/main.js'),'utf8');
  let name, api;
  const calls = [];
  vm.runInNewContext(fs.readFileSync(path.join(root,'main/preload.js'),'utf8'), {
    require: () => ({contextBridge:{exposeInMainWorld:(n,a)=>{name=n;api=a;}},ipcRenderer:{invoke:(...args)=>{calls.push(args);return Promise.resolve({ok:true});}}})
  });
  assert.match(renderer,new RegExp('window\\.'+name+'\\b'));
  for (const match of renderer.matchAll(/run\('([^']+)'/g)) {
    assert.equal(typeof api[match[1]],'function',match[1]);
    await api[match[1]]();
    const channel=calls.at(-1)[0].replace('launcher:','');
    assert.ok(main.includes("handler('"+channel+"'"),channel);
  }
  for (const match of renderer.matchAll(/(?:\$\(|bind\()'([^']+)'/g)) {
    assert.ok(html.includes('id="'+match[1]+'"'), 'Missing control: '+match[1]);
  }
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size,'Duplicate HTML ids');
});
