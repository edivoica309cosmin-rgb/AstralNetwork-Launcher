'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {classifyRelease,compareVersions,checkRelease}=require('../src/main/update-center');
const {cpuPercent,createMeter}=require('../src/main/system-meter');
test('Update Center only accepts stable semver and checks executable presence',()=>{
 assert.equal(compareVersions('1.10.0','1.9.9'),1);
 assert.equal(classifyRelease({tag_name:'v1.4.7',prerelease:true},'1.4.6').status,'unavailable');
 assert.equal(classifyRelease({tag_name:'v1.4.7',assets:[]},'1.4.6').status,'no-installer');
 assert.equal(classifyRelease({tag_name:'v1.4.7',assets:[{name:'AstralNetwork-Launcher-1.4.7-ModernSetup.exe'}]},'1.4.6').status,'available');
 assert.equal(classifyRelease({tag_name:'v1.4.5'},'1.4.6').status,'current');
});
test('Missing release is not incorrectly reported as up to date',async()=>{
 assert.equal((await checkRelease('1.4.6',async()=>({status:404}))).status,'unavailable');
 await assert.rejects(checkRelease('1.4.6',async()=>({status:403,ok:false})),/403/);
});
test('CPU percentage is derived from deltas, not synthetic values',()=>{
 assert.equal(cpuPercent([{idle:10,total:20}],[{idle:35,total:120}]),75);
 assert.equal(cpuPercent([{idle:10,total:20}],[{idle:10,total:20}]),null);
 assert.equal(cpuPercent([],[{idle:1,total:2}]),null);
 assert.equal(cpuPercent([{idle:10,total:20}],[{idle:100,total:30}]),null);
 const m=createMeter({cpus:()=>[],totalmem:()=>4*1048576,freemem:()=>1048576,uptime:()=>100})()
 assert.equal(m.cpu,null);assert.equal(m.ram,75);assert.equal(m.usedMB,3);
});
