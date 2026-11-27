'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const {createTransferMeter}=require('../src/main/transfer-meter');
test('reports actual bytes, interval speed, ETA and completion',()=>{
  let clock=0;const events=[];const meter=createTransferMeter({name:'test.zip',total:1000,now:()=>clock,report:x=>events.push(x)});
  assert.equal(events[0].speed,null);clock=500;meter.add(250);
  assert.deepEqual(events.at(-1),{name:'test.zip',bytes:250,total:1000,speed:500,eta:1.5,done:false});
  clock=1000;meter.add(750);meter.finish();assert.equal(events.at(-1).bytes,1000);assert.equal(events.at(-1).done,true);assert.equal(events.at(-1).eta,null);
});
test('unknown length or mismatched length never fabricates ETA',()=>{
  for(const total of [null,4]){let clock=0;const events=[];const m=createTransferMeter({name:'file',total,now:()=>clock,report:x=>events.push(x)});clock=600;m.add(20);assert.equal(events.at(-1).total,null);assert.equal(events.at(-1).eta,null);}
});
