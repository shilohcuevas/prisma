import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './combat-fixture.js';

function setup(t,distance=100){
 const f=fixture(t),n=f.npc('golem'),p=f.player('p',4000-distance,4000);
 n.targetId=p.id;n.state='chase';n.nextAttack=Infinity;
 return {f,n,p};
}
test('Golem stats and editor anchor validation',t=>{
 const {f}=setup(t),d=f.NPC_SPECIES.golem;
 assert.deepEqual([d.hp,d.mastery,d.awareness,d.speed,d.range,d.slamRadius,d.damage,d.windupMs,d.cooldownMs,d.recoveryMs,d.boltResistance],[220,90,320,64,80,128,30,1200,4000,1000,.75]);
 assert.ok(f.validNpcAnchor({id:'npc-'+randomUUID(),kind:'npc',species:'golem',x:1,y:1,radius:1,population:1,respawnMs:1000}));
});
test('outside slam range Magic Bolt deals 25% and grants actual-damage XP',t=>{
 const {f,n,p}=setup(t,250);f.executeAbility(p,'magic_bolt',0);f.run(400);
 assert.equal(n.hp,217.5);assert.equal(p.hp,100);assert.equal(p.character.abilityMastery.magic_bolt.xpUnits,250);assert.equal(f.projectiles.length,0);
});
test('inside slam range full damage and original bolt damage reflected only at caster',t=>{
 const {f,n,p}=setup(t,100);f.executeAbility(p,'magic_bolt',0);f.run(160);
 assert.equal(n.hp,210);assert.equal(p.character.abilityMastery.magic_bolt.xpUnits,1000);
 const reflected=f.projectiles.find(a=>a.kind==='reflected');assert.ok(reflected);assert.equal(reflected.targetId,p.id);
 const other=f.player('other',3950,4000);f.run(200);
 assert.equal(p.hp,90);assert.equal(other.hp,100);assert.equal(p.character.abilityMastery.magic_bolt.xpUnits,1000);assert.equal(f.projectiles.length,0);
});
test('reflection uses position at impact and exact 4-tile inclusive boundary',t=>{
 const {f,n,p}=setup(t,250);
 n.state='recovery';n.recoveryUntil=Infinity;
 f.executeAbility(p,'magic_bolt',0);f.run(100);p.x=n.x-128;f.run(240);
 assert.equal(n.hp,210);assert.ok(p.hp<100||f.projectiles.some(a=>a.kind==='reflected'));
});
test('reflection can be dodged without homing or double damage',t=>{
 const {f,n,p}=setup(t,100);f.executeAbility(p,'magic_bolt',0);f.run(132);
 assert.equal(n.hp,210);assert.ok(f.projectiles.some(a=>a.kind==='reflected'));p.y+=80;f.run(900);
 assert.equal(p.hp,100);assert.equal(n.hp,210);assert.equal(f.projectiles.length,0);
});
test('reflection is blocked by terrain and cannot hit other NPCs',t=>{
 const {f,n,p}=setup(t,120);f.executeAbility(p,'magic_bolt',0);f.run(165);
 assert.ok(f.projectiles.some(a=>a.kind==='reflected'));
 const bunny={id:'bunny-test',species:'bunny',x:3950,y:4000,hp:30,maxHp:30,nextHop:Infinity};f.wildlife.set(bunny.id,bunny);
 f.world.tiles[125][122]=4;f.run(250);assert.equal(p.hp,100);assert.equal(bunny.hp,30);assert.equal(n.hp,210);
});
test('melee does full damage and does not reflect',t=>{
 const {f,n,p}=setup(t,50);f.executeAbility(p,'cleave',0);
 assert.equal(n.hp,202);assert.equal(p.character.abilityMastery.cleave.xpUnits,1800);assert.equal(f.projectiles.length,0);
});
test('slam windup is stationary and hits all visible players within radius once',t=>{
 const {f,n,p}=setup(t,60);n.nextAttack=0;
 const other=f.player('other',4000,4110),far=f.player('far',4000,4140);
 f.step();assert.equal(n.state,'windup');const x=n.x,y=n.y;
 f.run(1100);assert.equal(p.hp,100);assert.equal(other.hp,100);
 f.run(130);assert.equal(p.hp,70);assert.equal(other.hp,70);assert.equal(far.hp,100);assert.equal(n.state,'recovery');assert.equal(n.x,x);assert.equal(n.y,y);
 p.x=3750;f.run(700);assert.equal(n.x,x);assert.equal(n.y,y);assert.equal(p.hp,70);f.run(600);assert.ok(n.x<x);assert.notEqual(n.state,'windup');
});
test('slam can be dodged and terrain protects players; no NPC friendly fire',t=>{
 const {f,n,p}=setup(t,60);n.nextAttack=0;const block=f.player('block',4090,4000),near=f.player('near',4000,4060);
 const bunny={id:'bunny-test',species:'bunny',x:4020,y:4000,hp:30,maxHp:30,nextHop:Infinity};f.wildlife.set(bunny.id,bunny);
 f.world.tiles[125][126]=4;
 f.step();p.x=3800;f.run(1250);assert.equal(p.hp,100);assert.equal(block.hp,100);assert.equal(near.hp,70);assert.equal(bunny.hp,30);assert.equal(near.character.mastery,0);assert.equal(f.liveCombatTarget(near),n);
});
test('slam death respawns target, still damages other victims, and returns home',t=>{
 const {f,n,p}=setup(t,60);n.nextAttack=0;n.homeX=3900;p.hp=30;const other=f.player('other',4000,4080);
 f.step();f.run(1250);assert.equal(p.hp,100);assert.equal(p.x,4112);assert.equal(p.y,4112);assert.equal(other.hp,70);assert.equal(n.state,'return');
});
test('Golem leash cancels windup and resets health',t=>{
 const {f,n,p}=setup(t,60);n.nextAttack=0;n.hp=80;f.step();p.x=3000;f.step();assert.equal(n.state,'return');f.step();assert.equal(n.hp,220);assert.equal(p.hp,100);
});
test('Golem kill grants 90 General Mastery and actual damage XP, including lethal reflection',t=>{
 const {f,n,p}=setup(t,100);n.hp=5;f.executeAbility(p,'magic_bolt',0);f.run(330);
 assert.equal(f.wildlife.size,0);assert.equal(p.character.mastery,90);assert.equal(p.character.gold,0);assert.equal(p.character.abilityMastery.magic_bolt.xpUnits,500);assert.equal(p.hp,90);
});
test('reflected bolt does not follow a caster into a new life',t=>{
 const {f,n,p}=setup(t,100);f.executeAbility(p,'magic_bolt',0);f.run(132);assert.ok(f.projectiles.some(a=>a.kind==='reflected'));
 p.lifeId=1;f.run(400);assert.equal(p.hp,100);assert.equal(f.projectiles.length,0);
});
