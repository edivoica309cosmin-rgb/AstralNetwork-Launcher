'use strict';
const os=require('node:os');
function cpuSample(source=os){return (source.cpus()||[]).map(c=>({idle:c.times.idle,total:Object.values(c.times).reduce((a,b)=>a+b,0)}));}
function cpuPercent(a,b){if(!a.length||a.length!==b.length)return null;let idle=0,total=0;for(let i=0;i<a.length;i++){const dt=b[i].total-a[i].total,di=b[i].idle-a[i].idle;if(dt<0||di<0||di>dt)return null;total+=dt;idle+=di;}return total>0?Math.round((1-idle/total)*100):null;}
function createMeter(source=os){let previous=null,lastAt=0,last=null;return ()=>{const now=Date.now();if(now-lastAt<750&&last)return last;const sample=cpuSample(source);const cpu=previous&&now-lastAt<20000?cpuPercent(previous,sample):null;previous=sample;lastAt=now;const total=source.totalmem(),used=Math.max(0,total-source.freemem());return last={cpu,ram:total>0?Math.min(100,Math.round(100*used/total)):null,usedMB:Math.round(used/1048576),totalMB:Math.round(total/1048576),launcherMB:Math.round(process.memoryUsage().rss/1048576),uptime:Math.floor(source.uptime())};};}
module.exports={cpuSample,cpuPercent,createMeter};
