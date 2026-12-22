import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './combat-fixture.js';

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

