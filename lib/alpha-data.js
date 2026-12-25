import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomBytes,randomUUID,scryptSync} from 'node:crypto';
import {readCourseStore} from './courses.js';
import {emptyTrialStore,readTrialStore} from './trials.js';

const fail=message=>{throw Error(message);};
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export function validateOverworld(world){
 if(!world||world.size!==256||!Array.isArray(world.tiles)||world.tiles.length!==256||!world.tiles.every(row=>Array.isArray(row)&&row.length===256&&row.every(t=>integer(t,0,4))))fail('Invalid overworld terrain; restore a verified backup.');
 return world;
}
function landIn(world,a){
 for(let dy=-a.radius;dy<=a.radius;dy++)for(let dx=-a.radius;dx<=a.radius;dx++){
  if(dx*dx+dy*dy>a.radius*a.radius)continue;
  if([0,1].includes(world.tiles[a.y+dy]?.[a.x+dx]))return true;
 }
 return false;
}
export function validateAlphaAnchors(raw,world){
 const p=raw?.player,point=a=>a&&integer(a.x,0,255)&&integer(a.y,0,255);
 if(!point(p)||p.id!=='player-spawn'||p.kind!=='player'||!integer(p.radius,0,32)||!integer(p.swapRadius,Math.max(1,p.radius),64)||!landIn(world,p))fail('Invalid player spawn or no walkable land.');
 const npc=raw.npc??[];
 if(!Array.isArray(npc)||npc.length>20||new Set(npc.map(a=>a?.id)).size!==npc.length||!npc.every(a=>point(a)&&typeof a.id==='string'&&/^npc-[0-9a-f-]{36}$/.test(a.id)&&a.kind==='npc'&&['bunny','wolf','goblin','golem'].includes(a.species)&&integer(a.radius,1,48)&&integer(a.population,1,50)&&integer(a.respawnMs,1000,300000)&&landIn(world,a))||npc.reduce((n,a)=>n+a.population,0)>300)fail('Invalid NPC habitat or no walkable land.');
 return {player:{id:p.id,kind:p.kind,x:p.x,y:p.y,radius:p.radius,swapRadius:p.swapRadius},npc:npc.map(({id,kind,species,x,y,radius,population,respawnMs})=>({id,kind,species,x,y,radius,population,respawnMs}))};
}
const read=(dir,name,fallback)=>{
 const file=path.join(dir,name);if(!fs.existsSync(file)){if(fallback!==undefined)return fallback;fail('Missing '+name);}
 if(!fs.lstatSync(file).isFile())fail('Not a regular file: '+name);
 return JSON.parse(fs.readFileSync(file,'utf8'));
};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function filesIn(dir,rel=''){
 const files=[];
 for(const item of fs.readdirSync(path.join(dir,rel),{withFileTypes:true})){
  const name=rel?rel+'/'+item.name:item.name;
  if(item.isDirectory())files.push(...filesIn(dir,name));
  else if(item.isFile())files.push(name);
  else fail('Non-regular file in save: '+name);
 }
 return files.sort();
}
function createDestination(source,destination){
 const src=fs.realpathSync(source),requested=path.resolve(destination),dst=path.join(fs.realpathSync(path.dirname(requested)),path.basename(requested));
 if(dst===src||dst.startsWith(src+path.sep))fail('Destination must be outside source.');
 // Atomic exclusive directory creation; never overwrite any previous package.
 fs.mkdirSync(dst,{mode:0o700});return dst;
}
function manifest(dir,kind){
 const data=path.join(dir,'save'),files=filesIn(data).map(name=>{
  const bytes=fs.readFileSync(path.join(data,name));return {name,bytes:bytes.length,sha256:hash(bytes)};
 });
 const value={format:1,kind,createdAt:new Date().toISOString(),files};
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(value,null,2),{mode:0o600,flag:'wx'});return value;
}
export function backupSave(source,destination){
 const names=filesIn(source);if(!names.length)fail('Save directory is empty.');
 const before=names.map(name=>hash(fs.readFileSync(path.join(source,name))));
 const dst=createDestination(source,destination),data=path.join(dst,'save');fs.mkdirSync(data,{mode:0o700});
 for(const name of names){
  const target=path.join(data,name);fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});fs.copyFileSync(path.join(source,name),target,fs.constants.COPYFILE_EXCL);fs.chmodSync(target,0o600);
 }
 const after=filesIn(source);if(after.length!==names.length||after.some((name,i)=>name!==names[i]||hash(fs.readFileSync(path.join(source,name)))!==before[i]||hash(fs.readFileSync(path.join(data,name)))!==before[i]))fail('Source changed during backup; stop all writers and create a new backup.');
 return manifest(dst,'full-backup');
}
export function exportAlphaWorld(source,destination){
 const w=validateOverworld(read(source,'world.json'));
 const world={size:w.size,tiles:w.tiles};if(Number.isSafeInteger(w.seed))world.seed=w.seed;
 const anchors=validateAlphaAnchors(read(source,'spawn-anchors.json',{player:{id:'player-spawn',kind:'player',x:128,y:128,radius:0,swapRadius:10},npc:[]}),world);
 const courses=readCourseStore(read(source,'trial-courses.json',{}));
 const ranked=readTrialStore(read(source,'trial-ranked.json',emptyTrialStore()));
 const dst=createDestination(source,destination),data=path.join(dst,'save');fs.mkdirSync(data,{mode:0o700});
 const content={'world.json':world,'spawn-anchors.json':anchors,'trial-courses.json':courses,'trial-ranked.json':{published:ranked.published,records:{}}};
 for(const [name,value] of Object.entries(content))fs.writeFileSync(path.join(data,name),JSON.stringify(value,null,2),{mode:0o600,flag:'wx'});
 return manifest(dst,'fresh-alpha-world');
}
export function verifyPackage(directory){
 const m=read(directory,'manifest.json'),data=path.join(directory,'save');
 if(m?.format!==1||!['full-backup','fresh-alpha-world'].includes(m.kind)||!Array.isArray(m.files))fail('Invalid manifest.');
 const actual=filesIn(data);if(actual.length!==m.files.length||actual.some((name,i)=>name!==m.files[i]?.name))fail('Package file list does not match manifest.');
 for(const entry of m.files){const bytes=fs.readFileSync(path.join(data,entry.name));if(bytes.length!==entry.bytes||hash(bytes)!==entry.sha256)fail('Checksum mismatch: '+entry.name);}
 return m;
}
export function restoreCopy(packageDir,destination){
 const m=verifyPackage(packageDir),src=path.join(packageDir,'save'),dst=createDestination(packageDir,destination);
 for(const entry of m.files){const target=path.join(dst,entry.name);fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});fs.copyFileSync(path.join(src,entry.name),target,fs.constants.COPYFILE_EXCL);fs.chmodSync(target,0o600);}
 for(const entry of m.files)if(hash(fs.readFileSync(path.join(dst,entry.name)))!==entry.sha256)fail('Restore copy checksum mismatch: '+entry.name);
 return m;
}

// Run offline, after a verified world package is restored into a new directory.
// Exclusive creation refuses any existing account store, even an empty one.
export function createFirstAdmin(directory,username,password){
 if(typeof username!=='string'||! /^[a-zA-Z0-9_]{3,20}$/.test(username))fail('Username must be 3–20 letters, numbers or underscores.');
 if(typeof password!=='string'||password.length<10||password.length>128)fail('Password must be 10–128 characters.');
 validateOverworld(read(directory,'world.json'));
 for(const name of ['accounts.json','sessions.json','characters-v2.json','characters.json'])if(fs.existsSync(path.join(directory,name)))fail('Not a fresh save directory: '+name+' exists.');
 const id=randomUUID(),salt=randomBytes(16).toString('hex'),passwordHash=salt+':'+scryptSync(password,salt,64).toString('hex');
 fs.writeFileSync(path.join(directory,'accounts.json'),JSON.stringify({[id]:{id,username,role:'admin',passwordHash}},null,2),{mode:0o600,flag:'wx'});
 return {id,username,role:'admin'};
}
