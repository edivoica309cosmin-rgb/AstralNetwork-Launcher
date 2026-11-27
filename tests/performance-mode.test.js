'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { targetMemoryMB, hardwareSnapshot } = require('../src/main/performance');

test('performance profiles do not modify the legacy custom RAM default', () => {
  assert.equal(targetMemoryMB({totalRamMB:4096, base:'1.8.9', mode:'custom', manualMB:1024}), 1024);
  assert.equal(targetMemoryMB({totalRamMB:8192, base:'1.21.8', mode:'custom', manualMB:3072}), 3072);
  assert.throws(() => targetMemoryMB({totalRamMB:8192, mode:'boost-9999'}), /necunoscut/);
});
test('presets choose conservative RAM targets and keep final safety caps', () => {
  const low = targetMemoryMB({totalRamMB:4096, base:'1.8.9', mode:'low'});
  const balanced = targetMemoryMB({totalRamMB:4096, base:'1.8.9', mode:'balanced'});
  assert.ok(low < balanced);
  assert.ok(targetMemoryMB({totalRamMB:4096, base:'1.8.9', mode:'high'}) <= 2048);
  assert.ok(targetMemoryMB({totalRamMB:4096, base:'1.21.8', mode:'high'}) <= 2048);
  assert.ok(targetMemoryMB({totalRamMB:8192, mode:'high'}) > targetMemoryMB({totalRamMB:8192, mode:'low'}));
  assert.ok(targetMemoryMB({totalRamMB:16384, mode:'high'}) <= 8192);
});
test('hardware status contains only readable aggregate system information', () => {
  const output = hardwareSnapshot({totalmem:()=>8*1024**3, freemem:()=>3*1024**3,cpus:()=>[{model:'Demo CPU'},{}]});
  assert.deepEqual(output,{totalRamMB:8192, freeRamMB:3072, usedRamMB:5120, cpuName:'Demo CPU', cpuThreads:2});
});
test('appearance and performance controls are wired to actual bridge methods', () => {
  const src = name => fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
  const main = src('main/main.js'), preload=src('main/preload.js'), renderer=src('renderer/app.js'), html=src('renderer/index.html');
  assert.match(main,/handler\('performance-info'/);
  assert.match(src('main/engine.js'), /safeGameMemory\(requestedRam, totalRam, java\.bits, profile\.base\)/);
  assert.match(preload,/'performance-info'/);
  assert.match(renderer,/run\('performanceInfo'/);
  for (const id of ['page-performance','page-appearance','perf-modes','perf-find-mods','appearance-ambient','appearance-reduced-motion']) assert.match(html, new RegExp('id="'+id+'"'));
  assert.match(renderer,/run\('installContent'/);
  assert.match(renderer,/performanceMode/);
  assert.match(src('main/store.js'),/animatedBackground/);
  assert.match(html,/evolution\.css/);
});
