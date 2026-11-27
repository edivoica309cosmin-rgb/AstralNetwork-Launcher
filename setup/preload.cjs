'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('setup',{
 info:()=>ipcRenderer.invoke('setup:info'),
 browse:()=>ipcRenderer.invoke('setup:browse'),
 install:directory=>ipcRenderer.invoke('setup:install',directory),
 launch:()=>ipcRenderer.invoke('setup:launch'),
 close:()=>ipcRenderer.send('setup:close'),
 minimize:()=>ipcRenderer.send('setup:minimize'),
 onStatus:callback=>{if(typeof callback!=='function')return;ipcRenderer.on('setup:status',(_e,value)=>callback(value));}
});
