import {io} from 'socket.io-client';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {backupSave,exportAlphaWorld,verifyPackage,restoreCopy,createFirstAdmin} from '../lib/alpha-data.js';
const root=fileURLToPath(new URL('..',import.meta.url)),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'prisma-release-smoke-'));
const source=path.join(tmp,'source'),archive=path.join(tmp,'archive'),restored=path.join(tmp,'restored'),pack=path.join(tmp,'pack'),data=path.join(tmp,'fresh');
fs.mkdirSync(source);const world={size:256,seed:123,tiles:Array.from({length:256},()=>Array(256).fill(0))};world.tiles[10][10]=3;
fs.writeFileSync(path.join(source,'world.json'),JSON.stringify(world));fs.writeFileSync(path.join(source,'characters.json'),JSON.stringify({legacy:{gold:99}}));
backupSave(source,archive);verifyPackage(archive);restoreCopy(archive,restored);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(restored,'characters.json'))),{legacy:{gold:99}});
exportAlphaWorld(source,pack);verifyPackage(pack);restoreCopy(pack,data);assert.equal(fs.existsSync(path.join(data,'characters.json')),false);
const password='isolated-release-test-password',admin=createFirstAdmin(data,'QAadmin',password);
const probe=net.createServer();await new Promise((resolve,reject)=>probe.once('error',reject).listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const url='http://127.0.0.1:'+port,sha='a'.repeat(40),sleep=ms=>new Promise(r=>setTimeout(r,ms));let child;const sockets=[];
const request=(route,body,cookie,origin=url)=>fetch(url+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Origin:origin,...(cookie?{Cookie:cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
async function ready(){for(let i=0;i<100;i++){try{const r=await fetch(url+'/healthz');if(r.ok)return r.json();}catch{}await sleep(50);}throw Error('Server unavailable');}
async function start(){child=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,NODE_ENV:'production',PORT:String(port),PRISMA_DATA_DIR:data,RENDER_GIT_COMMIT:sha},stdio:['ignore','inherit','inherit']});return ready();}
async function stop(){if(child&&child.exitCode===null){const exited=new Promise(r=>child.once('exit',r));child.kill();await exited;}}
function loginCookie(r){const value=r.headers.get('set-cookie');assert.match(value,/HttpOnly/);assert.match(value,/SameSite=Strict/);assert.match(value,/; Secure/);return value.split(';')[0];}
async function joined(cookie,origin=url){const s=io(url,{autoConnect:false,reconnection:false,transports:['websocket'],extraHeaders:{Cookie:cookie,Origin:origin}});sockets.push(s);const welcome=new Promise((res,rej)=>{s.once('connect',()=>s.emit('join'));s.once('welcome',v=>res(v));s.once('connect_error',rej);setTimeout(()=>rej(Error('Join timeout')),3000).unref();});s.connect();return {s,w:await welcome};}
try{
 assert.deepEqual(await start(),{status:'ok',game:'prisma',version:'0.3.0',commit:sha});
 const adminLogin=await request('/api/login',{username:admin.username,password});assert.equal(adminLogin.status,200);const adminCookie=loginCookie(adminLogin);
 const reg=await request('/api/register',{username:'QAplayer',password});assert.equal(reg.status,200);const playerCookie=loginCookie(reg);
 const player=await joined(playerCookie);assert.equal(player.w.account.role,'player');assert.equal(player.w.character.mastery,0);assert.equal(player.w.character.gold,0);
 const adminClient=await joined(adminCookie);assert.equal(adminClient.w.account.role,'admin');
 assert.equal((await request('/api/admin/accounts',undefined,playerCookie)).status,403);
 assert.equal((await request('/api/admin/accounts',undefined,adminCookie)).status,200);
 assert.equal((await request('/api/username',{username:'WrongOrigin'},playerCookie,'https://evil.invalid')).status,403);
 await assert.rejects(()=>joined(playerCookie,'https://evil.invalid'),/Invalid origin/);
 const denied=await new Promise((resolve,reject)=>player.s.timeout(3000).emit('courseList',{},(e,v)=>e?reject(e):resolve(v)));assert.equal(denied.ok,false);
 const disconnected=new Promise((resolve,reject)=>{player.s.once('disconnect',resolve);setTimeout(()=>reject(Error('Logout did not disconnect live socket')),3000).unref();});
 assert.equal((await request('/api/logout',{},playerCookie)).status,200);await disconnected;assert.equal((await request('/api/me',undefined,playerCookie)).status,401);
 await stop();assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data,'world.json'))),world);await start();
 const newLogin=await request('/api/login',{username:'QAplayer',password});assert.equal(newLogin.status,200);const rejoined=await joined(loginCookie(newLogin));assert.equal(rejoined.w.character.mastery,0);
 console.log('PASS: complete backup/restore, fresh world-only startup, fresh admin, registration, secure cookies, origin/role checks, logout revocation, restart.');
}finally{for(const socket of sockets)socket.close();await stop();fs.rmSync(tmp,{recursive:true,force:true});}
