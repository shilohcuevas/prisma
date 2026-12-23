import {io} from 'socket.io-client';
import {spawn} from 'node:child_process';
import {randomUUID,randomBytes,scryptSync} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createSampleCourse} from '../public/course-sample.js';
import {fileURLToPath} from 'node:url';
import net from 'node:net';
const root=fileURLToPath(new URL('..',import.meta.url)),dir=fs.mkdtempSync(path.join(os.tmpdir(),'prisma-ranked-browser-'));
const password='isolated-test-password-2026';
const accounts={};const ids={};for(const [username,role] of [['QAeditor','admin'],['QArunner','player'],['QAsecond','player'],['QAstrong','player']]){const salt=randomBytes(16).toString('hex'),id=randomUUID();ids[username]=id;accounts[id]={id,username,role,passwordHash:salt+':'+scryptSync(password,salt,64).toString('hex')};}
fs.writeFileSync(path.join(dir,'accounts.json'),JSON.stringify(accounts));fs.writeFileSync(path.join(dir,'characters-v2.json'),JSON.stringify({[ids.QAstrong]:{gold:7,mastery:12,damageLevel:60,healthLevel:18,speedLevel:18}}));
const probe=net.createServer();await new Promise((resolve,reject)=>probe.once('error',reject).listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const url='http://127.0.0.1:'+port;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let server,passed=false;const sockets=[];
async function healthy(){for(let i=0;i<50;i++){try{let r=await fetch(url+'/healthz');if(r.ok)return;}catch{}await sleep(100);}throw Error('Server startup failed');}
async function startServer(){server=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:String(port),PRISMA_DATA_DIR:dir},stdio:['ignore','inherit','inherit']});await healthy();}
async function stopServer(){if(!server||server.exitCode!==null)return;const exited=new Promise(r=>server.on('exit',r));server.kill();await exited;}
async function client(username){
 const response=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});assert.equal(response.status,200);
 const socket=io(url,{autoConnect:false,transports:['websocket'],extraHeaders:{cookie:response.headers.get('set-cookie').split(';')[0]}});sockets.push(socket);let state,world,keeper,result,character;
 socket.on('state',v=>state=v);socket.on('worldSnapshot',v=>world=v);socket.on('trialKeeper',v=>keeper=v);socket.on('trialResult',v=>result=v);socket.on('character',v=>character=v);
 const joined=new Promise((resolve,reject)=>{socket.on('connect',()=>socket.emit('join'));socket.once('welcome',v=>{character=v.character;resolve(v);});socket.once('connect_error',reject);});socket.connect();await joined;
 return {socket,get state(){return state;},get world(){return world;},get keeper(){return keeper;},get result(){return result;},get character(){return character;},get me(){return state?.players.find(p=>p.id===socket.id);},request:(event,v={})=>new Promise((resolve,reject)=>socket.timeout(5000).emit(event,v,(err,r)=>err?reject(err):r?.ok?resolve(r.data):reject(Error(r?.error))))};
}
async function wait(check,description,timeout=8000){const until=Date.now()+timeout;while(Date.now()<until){const value=check();if(value)return value;await sleep(35);}throw Error('Timeout: '+description);}
function quickCourse(){const size=16;return {name:'QA sprint',size,tiles:Array.from({length:size},()=>Array(size).fill(0)),start:{x:2,y:8},finish:{x:7,y:8},checkpoints:[{x:4,y:8}],encounters:[],gates:[]};}
async function publish(admin,c){const saved=await admin.request('courseSave',c);await sleep(530);await admin.request('coursePublish',{id:saved.id,revision:saved.revision});await sleep(530);return saved;}
async function moveTo(c,x,y,timeout=12000){
 const tx=(x+.5)*32,ty=(y+.5)*32,end=Date.now()+timeout;
 while(Date.now()<end){if(c.result)return;const me=c.me;if(!me)throw Error('Missing player');const dx=tx-me.x,dy=ty-me.y,d=Math.hypot(dx,dy);if(d<8){c.socket.emit('input',{x:0,y:0,angle:0});return;}c.socket.emit('input',{x:dx/d,y:dy/d,angle:Math.atan2(dy,dx)});await sleep(60);}c.socket.emit('input',{x:0,y:0,angle:0});throw Error('Move blocked at '+JSON.stringify(c.me)+' toward '+x+','+y);
}
async function killWave(c,index,untilDone=true){
 const end=Date.now()+40000;let kills=0;
 while(Date.now()<end){
  if(c.state?.trial?.encounters[index]?.done)return kills;
  const n=c.state?.wildlife[0],p=c.me;if(!p)throw Error('Player disconnected/failure');
  if(n){let dx=n.x-p.x,dy=n.y-p.y,d=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
   // Stay at range from Golem; use Magic Bolt repeatedly in the disposable upgraded fixture.
   if(d>430)c.socket.emit('input',{x:dx/d,y:dy/d,angle});
   else if(d<150&&n.species==='golem')c.socket.emit('input',{x:-dx/d,y:-dy/d,angle});
   else{c.socket.emit('input',{x:0,y:0,angle});c.socket.emit('castAbility',{slot:0,angle});if(d<75)c.socket.emit('castAbility',{slot:1,angle});}
  }
  await sleep(85);
 }
 throw Error('Encounter did not clear: '+index+' '+JSON.stringify(c.state?.trial));
}
try{
 await startServer();const admin=await client('QAeditor');const quick=await publish(admin,quickCourse()),sample=await publish(admin,createSampleCourse());console.log('PASS: saved and published two independent courses using real Socket.IO');
 const first=await client('QArunner'),second=await client('QAsecond');
 await first.request('trialStart',{id:quick.id,revision:quick.revision});await second.request('trialStart',{id:quick.id,revision:quick.revision});
 await wait(()=>first.state?.trial?.phase==='running'&&second.state?.trial?.phase==='running','two countdowns');
 assert.notEqual(first.state.instanceId,second.state.instanceId);assert.equal(first.state.players.length,1);assert.equal(second.state.players.length,1);
 await Promise.all([moveTo(first,4,8),moveTo(second,4,8)]);
 await Promise.all([moveTo(first,7,8),moveTo(second,7,8)]);
 await wait(()=>first.result&&second.result,'both results');assert.equal(first.result.saved,true);assert.equal(second.result.saved,true);console.log('PASS: two simultaneous distinct private runs, checkpoint verified, both ranked');
 // Complete the shipped example using actual inputs/abilities from a synthetic upgraded account.
 const strong=await client('QAstrong');await strong.request('trialStart',{id:sample.id,revision:sample.revision});await wait(()=>strong.state?.trial?.phase==='running','sample countdown');
 await moveTo(strong,5,16);await killWave(strong,0);
 // Use the walk-around path (gap mechanics tested independently in the simulation suite).
 await moveTo(strong,8,16);await moveTo(strong,8,26);await moveTo(strong,13,26);await moveTo(strong,13,16);await moveTo(strong,12,16);await moveTo(strong,15,11);await killWave(strong,1);
 await moveTo(strong,18,12);await moveTo(strong,20,16);await killWave(strong,2);
 await moveTo(strong,27,16);await moveTo(strong,28,16);await moveTo(strong,29,16);await wait(()=>strong.result,'sample finish');
 assert.equal(strong.result.saved,true);assert.equal(strong.character.mastery,12);assert.equal(strong.character.gold,7);console.log('PASS: sample cleared with all four enemies, two checkpoints and gate; no character progression awarded');
 const records=JSON.parse(fs.readFileSync(path.join(dir,'trial-ranked.json'),'utf8'));assert.equal(Object.keys(records.records[quick.id+':1']).length,2);assert.equal(Object.keys(records.records[sample.id+':1']).length,1);
 for(const s of sockets)s.close();await stopServer();await startServer();
 const again=await client('QAsecond'),list=await again.request('trialMenu');assert.equal(list.find(c=>c.id===quick.id).rankings.total,2);assert.ok(list.find(c=>c.id===quick.id).rankings.own);assert.equal(list.find(c=>c.id===sample.id).rankings.total,1);
 console.log('PASS: real server restart preserves separate leaderboards');passed=true;
}finally{for(const s of sockets)s.close();await stopServer();if(passed)fs.rmSync(dir,{recursive:true,force:true});else console.log('Disposable failed-test save directory:',dir);}
