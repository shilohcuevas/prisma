import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from './combat-fixture.js';

test('mixed hostile species independently attack players without damaging one another',t=>{
 const f=fixture(t),p=f.player('p',4000,4000),wolf=f.npc('wolf',4030,4000),goblin=f.npc('goblin',4200,4000),golem=f.npc('golem',4000,4070);
 f.step();for(const n of [wolf,goblin,golem]){assert.equal(n.state,'windup');assert.equal(n.targetId,p.id);}
 const other=f.player('other',4100,4070);f.run(1250);
 assert.equal(p.hp,43);assert.equal(other.hp,70);
 assert.deepEqual([wolf.hp,goblin.hp,golem.hp],[100,80,220]);assert.equal(f.projectiles.length,0);
 assert.equal(p.character.mastery,0);assert.equal(other.character.mastery,0);
});
test('one player slam defeats mixed species exactly once and persists reward/mastery without duplicate rune',t=>{
 const f=fixture(t),p=f.player('p',4000,4000),other=f.player('other',3750,4000);
 f.unlockAbility(p.character,'stone_slam');p.character.loadout=f.assignSlot(p.character,0,'stone_slam');
 const bunny=f.npc('bunny',3950,4000),wolf=f.npc('wolf',4050,4000),goblin=f.npc('goblin',4000,4080),golem=f.npc('golem',4000,3940);
 bunny.hp=10;bunny.nextHop=Infinity;wolf.hp=20;goblin.hp=15;golem.hp=25;
 for(const n of [wolf,goblin,golem]){n.targetId=p.id;n.state='windup';n.attackUntil=f.now()+5000;}
 assert.ok(f.tryCastAbility(p,{slot:0,angle:0}));f.run(1250);
 assert.equal(f.wildlife.size,0);assert.equal(p.character.mastery,190);assert.equal(p.character.abilityMastery.stone_slam.xpUnits,7000);
 assert.equal(p.character.learnedAbilities.filter(id=>id==='stone_slam').length,1);assert.equal(other.hp,100);assert.equal(other.character.mastery,0);
 const saved=f.readCharacters();assert.equal(saved.p.mastery,190);assert.equal(saved.p.abilityMastery.stone_slam.xpUnits,7000);assert.equal(saved.other.mastery,0);
 f.run(300);assert.equal(p.character.mastery,190);
});
test('different species habitats maintain independent populations and respawn deadlines',t=>{
 const f=fixture(t),species=['bunny','wolf','goblin','golem'];
 const anchors=species.map((s,i)=>({id:'npc-'+randomUUID(),kind:'npc',species:s,x:20+i*20,y:20,radius:1,population:1,respawnMs:1000}));
 f.anchors.npc.push(...anchors);for(const a of anchors)f.addHabitat(a);f.step();
 assert.equal(f.wildlife.size,4);
 const goblin=[...f.wildlife.values()].find(n=>n.species==='goblin'),p=f.player('p',4000,4000);
 f.damageTarget(p,goblin,100,true,'cleave');assert.equal(f.wildlife.size,3);assert.equal(p.character.mastery,45);
 f.run(900);assert.equal(f.wildlife.size,3);f.run(200);assert.equal(f.wildlife.size,4);
 const replacement=[...f.wildlife.values()].find(n=>n.species==='goblin');assert.notEqual(replacement.id,goblin.id);assert.equal(replacement.anchorId,goblin.anchorId);assert.equal(replacement.hp,80);
 for(const a of anchors)assert.equal([...f.wildlife.values()].filter(n=>n.anchorId===a.id).length,1);
});
