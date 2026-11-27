'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { AutoHide, DiscordPresence } = require('../src/main/desktop-features');
const tick = () => new Promise(resolve => setImmediate(resolve));
test('Auto-hide hides once, restores on exit and handles disabling during play', () => {
 const calls=[];
 const window={isDestroyed:()=>false,isMinimized:()=>true,hide:()=>calls.push('hide'),restore:()=>calls.push('restore'),show:()=>calls.push('show'),focus:()=>calls.push('focus')};
 const control=new AutoHide(()=>window);
 control.update(true,false); assert.deepEqual(calls,[]);
 control.update(true,true); control.update(true,true); assert.deepEqual(calls,['hide']);
 control.update(false,true); assert.deepEqual(calls,['hide','restore','show','focus']);
 control.update(false,true); assert.equal(calls.length,4);
 control.update(true,true); control.update(true,false); assert.deepEqual(calls.slice(4),['hide','restore','show','focus']);
});
function setup(t, applicationId='123456789012345678', assetKey='') {
 const clients=[],statuses=[];
 const rpc=new DiscordPresence({applicationId,assetKey,interval:100000,report:m=>statuses.push(m),createClient:()=>{
  const client=new EventEmitter(); client.activities=[];client.destroyed=false;
  client.login=async args=>{client.loginArgs=args;};
  client.setActivity=async activity=>client.activities.push(activity);
  client.destroy=async()=>{client.destroyed=true;client.emit('disconnected');};
  clients.push(client);return client;
 }});
 t.after(()=>rpc.dispose());return {rpc,clients,statuses};
}
test('Presence requires publisher ID, never asks users for IDs or tokens', async t=>{
 const {rpc,clients,statuses}=setup(t,'');rpc.configure({discordPresence:true,discordClientId:'999999999999999999'},false);await tick();
 assert.equal(clients.length,0);assert.match(statuses.at(-1),/dezvoltator/);
});
test('Presence uses one publisher ID and updates activity without account data', async t=>{
 const {rpc,clients}=setup(t);rpc.configure({discordPresence:true,discordClientId:'999999999999999999'},false);await tick();
 const client=clients[0];assert.deepEqual(client.loginArgs,{clientId:'123456789012345678'});
 client.emit('ready');await tick();assert.equal(client.activities[0].details,'În launcher');
 rpc.configure({discordPresence:true},true);await tick();assert.equal(client.activities.at(-1).details,'Joacă Minecraft');
 rpc.configure({discordPresence:true},true);await tick();assert.equal(client.activities.length,2);
 rpc.configure({discordPresence:true},false);await tick();assert.equal(client.activities.at(-1).details,'În launcher');
 assert.deepEqual(Object.keys(client.activities[0]).sort(),['details','instance','startTimestamp','state']);
});
test('Disabling presence closes IPC and ignores stale ready events', async t=>{
 const {rpc,clients}=setup(t);rpc.configure({discordPresence:true},false);await tick();
 rpc.configure({discordPresence:false},false);clients[0].emit('ready');await tick();
 assert.equal(clients[0].destroyed,true);assert.equal(clients[0].activities.length,0);rpc.sync();assert.equal(clients.length,1);
});
test('Discord disconnection permits a later reconnection without duplicate clients', async t=>{
 const {rpc,clients}=setup(t);rpc.configure({discordPresence:true},false);rpc.sync();await tick();assert.equal(clients.length,1);
 clients[0].emit('disconnected');await tick();rpc.sync();await tick();assert.equal(clients.length,2);
 clients[0].emit('ready');await tick();assert.equal(clients[0].activities.length,0);
 clients[1].emit('ready');await tick();assert.equal(clients[1].activities.length,1);
});

test('Public Discord app ID is shared and has a branded activity asset', () => {
 const config=require('../src/main/brand-config.json');
 assert.equal(config.discordApplicationId,'1571969213512548533');
 assert.equal(config.discordAssetKey,'astralnetwork');
});
test('Discord Rich Presence displays logo asset when available', async t => {
 const {rpc,clients}=setup(t,'123456789012345678','astralnetwork');
 rpc.configure({discordPresence:true},false); await tick();
 clients[0].emit('ready'); await tick();
 assert.equal(clients[0].activities.length,1);
 assert.equal(clients[0].activities[0].largeImageKey,'astralnetwork');
 assert.equal(clients[0].activities[0].largeImageText,'AstralNetwork Launcher');
});
test('Discord Rich Presence remains usable when the logo asset has not been uploaded yet', async t => {
 const {rpc,clients,statuses}=setup(t,'123456789012345678','astralnetwork');
 rpc.configure({discordPresence:true},false); await tick();
 const client=clients[0];
 client.setActivity=async activity=>{
  if(activity.largeImageKey) throw new Error('Asset not found');
  client.activities.push(activity);
 };
 client.emit('ready'); await tick(); await tick();
 assert.equal(client.activities.length,1);
 assert.equal(client.activities[0].details,'În launcher');
 assert.equal(client.activities[0].largeImageKey,undefined);
 assert.match(statuses.at(-1),/fără imagine/);
});

const { activityFor, inviteUrl, profileTitle } = require('../src/main/discord-activity');

test('Discord links: accepts actual Discord invites, rejects generic sites or unsafe URLs', () => {
 assert.equal(inviteUrl('https://discord.gg/AStrAL42'), 'https://discord.gg/AStrAL42');
 assert.equal(inviteUrl('https://discord.com/invite/club_12'), 'https://discord.gg/club_12');
 for (const candidate of [
   'http://discord.gg/hello', 'https://evil-discord.gg/foo', 'https://discord.com/channels/@me',
   'https://discord.gg/foo?redirect=1', 'https://user:pwd@discord.gg/code',
   'https://discord.gg/%2e%2e', 'https://discord.gg/x#fragment'
 ]) assert.equal(inviteUrl(candidate), '', candidate);
});

test('Discord activity displays only public game version and loader, not usernames, secrets or IPs', () => {
 const profile = {base:'1.21.11',loader:'fabric',name:'Secret Player Name',id:'private-uuid'};
 const data=activityFor({running:true,profile,settings:{discordShowVersion:true,
   discordUrl:'https://discord.gg/Astral42',serverHost:'10.0.0.5',token:'SECRET'},start:1234567890000});
 assert.equal(data.details,'Joacă Minecraft');
 assert.equal(data.state,'Minecraft 1.21.11 · Fabric');
 assert.deepEqual(data.buttons, [{label:'Comunitatea AstralNetwork', url:'https://discord.gg/Astral42'}]);
 assert.equal(data.startTimestamp.getTime(),1234567890000);
 assert.doesNotMatch(JSON.stringify(data),/Secret Player|private-uuid|SECRET|10\.0\.0\.5/);
 const hide=activityFor({profile,settings:{discordShowVersion:false,discordUrl:'https://discord.com/channels/private'}});
 assert.equal(hide.state,'AstralNetwork');
 assert.equal(hide.buttons,undefined);
 assert.equal(profileTitle({base:'../../secret',loader:'fabric'}),'');
});

test('Discord updates selected version while the same desktop connection remains active', async t => {
 const {rpc,clients}=setup(t);
 rpc.configure({discordPresence:true,discordShowVersion:true},false,{base:'1.8.9',loader:'optifine'});
 await tick();clients[0].emit('ready');await tick();
 assert.equal(clients[0].activities.at(-1).state,'Minecraft 1.8.9 · OptiFine');
 rpc.configure({discordPresence:true,discordShowVersion:true},false,{base:'1.21.11',loader:'fabric'});
 await tick();
 assert.equal(clients.length,1,'avoid IPC reconnect for version change');
 assert.equal(clients[0].activities.at(-1).state,'Minecraft 1.21.11 · Fabric');
 rpc.configure({discordPresence:true,discordShowVersion:false},true,{base:'1.21.11',loader:'fabric'});
 await tick();
 assert.equal(clients[0].activities.at(-1).details,'Joacă Minecraft');
 assert.equal(clients[0].activities.at(-1).state,'AstralNetwork');
});

test('Discord queued updates never leave stale version after an async publish', async t => {
 const {rpc,clients}=setup(t);
 rpc.configure({discordPresence:true},false,{base:'1.8.9',loader:'vanilla'});
 await tick();
 let release;
 const gate=new Promise(resolve => {release=resolve;});
 const client=clients[0];
 client.setActivity=async data => {client.activities.push(data);if(client.activities.length===1) await gate;};
 client.emit('ready');await tick();
 rpc.configure({discordPresence:true},true,{base:'1.21.11',loader:'fabric'});
 release();await tick();await tick();
 assert.equal(client.activities.at(-1).state,'Minecraft 1.21.11 · Fabric');
 assert.equal(client.activities.at(-1).details,'Joacă Minecraft');
});

test('Discord without community invite works and rejects broken community buttons gracefully', async t => {
 const {rpc,clients}=setup(t);
 rpc.configure({discordPresence:true,discordUrl:'https://discord.gg/validCode'},false);
 await tick();
 const client=clients[0];
 client.setActivity=async data => {
  if(data.buttons) throw new Error('Buttons unsupported');
  client.activities.push(data);
 };
 client.emit('ready');await tick();await tick();await tick();
 assert.equal(client.activities.at(-1).buttons,undefined);
 assert.equal(client.activities.at(-1).details,'În launcher');
});
