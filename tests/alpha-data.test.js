import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {scryptSync} from 'node:crypto';
import {backupSave,exportAlphaWorld,verifyPackage,restoreCopy,createFirstAdmin,validateOverworld} from '../lib/alpha-data.js';
import {createSampleCourse} from '../public/course-sample.js';
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'prisma-release-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const src=path.join(root,'source');fs.mkdirSync(src);
 const world={size:256,seed:12,tiles:Array.from({length:256},()=>Array(256).fill(0))};world.tiles[10][10]=3;
 const id='course-00000000-0000-0000-0000-000000000001',course={...createSampleCourse(),id,revision:1};
 const files={'world.json':world,'spawn-anchors.json':{player:{id:'player-spawn',kind:'player',x:128,y:128,radius:1,swapRadius:8},npc:[]},'trial-courses.json':{[id]:course},'trial-ranked.json':{published:{[id]:course},records:{[id+':1']:{player:1234}}},'accounts.json':{player:{id:'player',passwordHash:'synthetic'}},'sessions.json':{secret:'synthetic'},'characters-v2.json':{player:{mastery:99}},'characters.json':{legacy:123}};
 for(const [name,data] of Object.entries(files))fs.writeFileSync(path.join(src,name),JSON.stringify(data));
 return {root,src,files,id};
}
test('complete backup and restore-copy preserve all data and reject overwrite',t=>{
 const {root,src,files}=setup(t);fs.mkdirSync(path.join(src,'nested'));fs.writeFileSync(path.join(src,'nested','other.txt'),'data');
 const pkg=path.join(root,'archive'),dest=path.join(root,'restore');backupSave(src,pkg);assert.equal(verifyPackage(pkg).files.length,9);restoreCopy(pkg,dest);
 for(const [name,data] of Object.entries(files))assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dest,name))),data);
 assert.equal(fs.readFileSync(path.join(dest,'nested','other.txt'),'utf8'),'data');assert.throws(()=>backupSave(src,pkg));assert.throws(()=>restoreCopy(pkg,dest));assert.throws(()=>backupSave(src,path.join(src,'bad')));
});
test('world export preserves authored world, anchors, drafts and published revisions but no accounts or records',t=>{
 const {root,src,files,id}=setup(t);const pkg=path.join(root,'world-package');exportAlphaWorld(src,pkg);assert.equal(verifyPackage(pkg).files.length,4);
 const dest=path.join(root,'clean');restoreCopy(pkg,dest);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dest,'world.json'))),files['world.json']);
 const ranked=JSON.parse(fs.readFileSync(path.join(dest,'trial-ranked.json')));assert.equal(ranked.published[id].revision,1);assert.deepEqual(ranked.records,{});
 for(const name of ['accounts.json','sessions.json','characters.json','characters-v2.json'])assert.equal(fs.existsSync(path.join(dest,name)),false);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(src,'trial-ranked.json'))),files['trial-ranked.json']);
});
test('backup manifest catches corruption; malformed world or unsafe spawn rejected',t=>{
 const {root,src,files}=setup(t),pkg=path.join(root,'archive');backupSave(src,pkg);fs.appendFileSync(path.join(pkg,'save','world.json'),'corrupt');assert.throws(()=>verifyPackage(pkg),/Checksum/);
 assert.throws(()=>validateOverworld({size:256,tiles:[]}));files['world.json'].tiles[128][128]=3;files['spawn-anchors.json'].player.radius=0;fs.writeFileSync(path.join(src,'world.json'),JSON.stringify(files['world.json']));fs.writeFileSync(path.join(src,'spawn-anchors.json'),JSON.stringify(files['spawn-anchors.json']));assert.throws(()=>exportAlphaWorld(src,path.join(root,'bad')),/spawn/);
});
test('first admin is fresh, password hashed, and cannot overwrite existing accounts',t=>{
 const {root,src}=setup(t),pkg=path.join(root,'world-package'),dest=path.join(root,'clean');exportAlphaWorld(src,pkg);restoreCopy(pkg,dest);
 const p=createFirstAdmin(dest,'Creator','synthetic-long-password');
 const account=JSON.parse(fs.readFileSync(path.join(dest,'accounts.json')))[p.id];assert.equal(account.role,'admin');
 const [salt,hash]=account.passwordHash.split(':');assert.equal(scryptSync('synthetic-long-password',salt,64).toString('hex'),hash);
 assert.throws(()=>createFirstAdmin(dest,'Other','synthetic-long-password'),/Not a fresh/);
});
