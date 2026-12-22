import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {randomBytes, randomUUID, scrypt, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';

// Execute the actual server simulation with isolated saves, a controllable clock,
// and mocked network transport. Browser/input acceptance remains a separate test.
const source=fs.readFileSync(new URL('../server.js',import.meta.url),'utf8');
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prisma-9c-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const tiles=Array.from({length:256},()=>Array(256).fill(0));
 fs.writeFileSync(path.join(dir,'world.json'),JSON.stringify({size:256,tiles}));
 let clock=10000;const intervals=[];
 class Clock extends Date{static now(){return clock;}}
 const app={use(){},get(){},post(){}};
 const io={on(){},use(){},emit(){},to(){return {emit(){}};}};
 const context=vm.createContext({console:{log(){}},fs,path,fileURLToPath,randomBytes,randomUUID,scryptCallback:scrypt,promisify,timingSafeEqual,createHash,
  express:Object.assign(()=>app,{static(){},json(){}}),http:{createServer(){return {listen(){}};}},Server:class{constructor(){return io;}},
  process:{env:{PRISMA_DATA_DIR:dir},on(){}},Date:Clock,setInterval(fn){intervals.push(fn);return {unref(){}};},setTimeout(){},clearTimeout(){}});
 vm.runInContext(source.replace(/^import .*;$/gm,'').replace('import.meta.url',JSON.stringify(new URL('../server.js',import.meta.url).href))+
  '\n globalThis.sim={players,wildlife,projectiles,world,NPC_SPECIES,advanceHostile,resolveNpcAttack,damageTarget,executeAbility,initAbilityMastery,initLoadout,validNpcAnchor,removeHabitat,anchors,addHabitat,liveCombatTarget};',context);
 const sim=context.sim;
 function player(id,x,y){
  const character={gold:0,mastery:0,damageLevel:0,healthLevel:0,speedLevel:0};sim.initAbilityMastery(character);sim.initLoadout(character);
  const p={id,x,y,hp:100,character,input:{x:0,y:0},lastCast:{},lastCombat:null,dash:null};sim.players.set(id,p);return p;
 }
 function npc(species='goblin',x=4000,y=4000){
  const def=sim.NPC_SPECIES[species],n={id:'wildlife-1',anchorId:'habitat',species,x,y,homeX:x,homeY:y,hp:def.hp,maxHp:def.hp,angle:0,state:'idle',targetId:null,attackUntil:0,attackAngle:0,nextAttack:0,lastPursuit:clock,returnSince:0};sim.wildlife.set(n.id,n);return n;
 }
 function step(ms=33){clock+=ms;intervals.at(-1)();}
 function run(ms){for(let elapsed=0;elapsed<ms;elapsed+=33)step();}
 return {...sim,player,npc,step,run,now:()=>clock};
}
test('Goblin parameters and species-aware anchor validation',t=>{
 const f=fixture(t),d=f.NPC_SPECIES.goblin;
 assert.deepEqual([d.hp,d.mastery,d.awareness,d.speed,d.minRange,d.range,d.projectileRange,d.projectileSpeed,d.damage,d.windupMs,d.cooldownMs],[80,45,384,112,128,256,384,384,15,600,2500]);
 for(const species of ['bunny','wolf','goblin'])assert.ok(f.validNpcAnchor({id:'npc-'+randomUUID(),kind:'npc',species,x:1,y:1,radius:1,population:1,respawnMs:1000}));
});
test('approaches, retreats, and locks a 600ms windup',t=>{
 const f=fixture(t),n=f.npc(),p=f.player('p',4300,4000);f.run(200);assert.ok(n.x>4000);assert.equal(n.state,'chase');
 p.x=n.x+60;const before=n.x;f.run(300);assert.ok(n.x<before);assert.equal(n.state,'retreat');
 p.x=n.x+180;f.step();assert.equal(n.state,'windup');assert.equal(n.attackAngle,0);f.run(300);assert.equal(f.projectiles.length,0);
 p.y+=100;f.run(330);assert.equal(f.projectiles.length,1);assert.equal(f.projectiles[0].vy,0);
 f.run(1100);assert.equal(p.hp,100);assert.equal(f.projectiles.length,0);assert.ok(n.nextAttack>f.now());
});
test('traveling shot hits first player only; no NPC damage or mastery',t=>{
 const f=fixture(t),n=f.npc(),p=f.player('p',4200,4000),second=f.player('second',4120,4000);
 const bunny={id:'bunny-test',species:'bunny',x:4050,y:4000,hp:30,maxHp:30,nextHop:Infinity};f.wildlife.set(bunny.id,bunny);
 n.targetId=p.id;n.state='windup';n.attackUntil=f.now();n.attackAngle=0;
 f.step();assert.equal(second.hp,100);f.run(350);assert.equal(second.hp,85);assert.equal(p.hp,100);assert.equal(bunny.hp,30);
 assert.equal(second.character.mastery,0);assert.equal(second.character.gold,0);assert.equal(second.character.abilityMastery.magic_bolt.xpUnits,0);
 assert.equal(f.liveCombatTarget(second),n);
});
test('terrain blocks shots, and deleted habitats cancel in-flight shots',t=>{
 const f=fixture(t),n=f.npc(),p=f.player('p',4200,4000);n.targetId=p.id;n.state='chase';n.nextAttack=Infinity;
 f.world.tiles[125][127]=4;f.resolveNpcAttack(n,p,f.NPC_SPECIES.goblin,f.now());f.run(700);assert.equal(p.hp,100);assert.equal(f.projectiles.length,0);
 f.world.tiles[125][127]=0;f.resolveNpcAttack(n,p,f.NPC_SPECIES.goblin,f.now());f.removeHabitat('habitat');f.step();assert.equal(f.projectiles.length,0);
});
test('defeating Goblin grants 45 General Mastery and actual-damage ability XP',t=>{
 const f=fixture(t),n=f.npc(),p=f.player('p',3950,4000);
 f.damageTarget(p,n,100,true,'magic_bolt');assert.equal(p.character.mastery,45);assert.equal(p.character.gold,0);assert.equal(p.character.abilityMastery.magic_bolt.xpUnits,8000);assert.equal(f.wildlife.size,0);
});
test('leash cancels windup and returns to full health; wolf bite remains functional',t=>{
 const f=fixture(t),n=f.npc(),p=f.player('p',4200,4000);n.hp=40;f.step();assert.equal(n.state,'windup');p.x=4800;f.step();assert.equal(n.state,'return');f.step();assert.equal(n.hp,80);assert.equal(f.projectiles.length,0);
 f.wildlife.clear();const wolf=f.npc('wolf');p.x=4030;p.y=4000;f.run(500);assert.equal(p.hp,88);assert.equal(f.projectiles.length,0);
});
test('player death uses existing respawn and does not award NPC shooter progression',t=>{
 const f=fixture(t),n=f.npc(),p=f.player('p',4200,4000);p.hp=15;n.targetId=p.id;n.state='windup';n.attackUntil=f.now();n.attackAngle=0;
 f.run(600);assert.equal(p.hp,100);assert.equal(p.x,4112);assert.equal(p.y,4112);assert.equal(p.character.mastery,0);assert.equal(f.projectiles.length,0);
});

test('player Magic Bolt still collides with NPC and awards actual damage XP',t=>{
 const f=fixture(t),n=f.npc(),p=f.player('p',3800,4000);f.executeAbility(p,'magic_bolt',0);f.run(350);
 assert.equal(n.hp,70);assert.equal(p.character.abilityMastery.magic_bolt.xpUnits,1000);
});
test('retreat reaches firing band and recovery prevents early recast',t=>{
 const f=fixture(t),n=f.npc(),p=f.player('p',4060,4000);f.run(850);
 assert.equal(n.state,'windup');f.run(700);assert.ok(n.nextAttack>f.now());
 const next=n.nextAttack;f.run(1500);assert.equal(n.nextAttack,next);assert.notEqual(n.state,'windup');
});
