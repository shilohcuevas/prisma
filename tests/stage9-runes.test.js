import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './combat-fixture.js';

function equipSlam(f,p,slot=0){assert.ok(f.unlockAbility(p.character,'stone_slam'));p.character.loadout=f.assignSlot(p.character,slot,'stone_slam');}
test('existing and new characters retain starter runes, Stone Slam initially locked',t=>{
 const f=fixture(t),p=f.player('p',4112,4112);
 assert.deepEqual([...p.character.learnedAbilities],['magic_bolt','cleave','dash']);assert.equal(f.assignSlot(p.character,0,'stone_slam'),null);
 const save={gold:7,mastery:123,damageLevel:2,healthLevel:3,speedLevel:4,learnedAbilities:['cleave','dash'],loadout:[null,'cleave','dash'],abilityMastery:{cleave:{xpUnits:1800,ranks:{damage:0,cooldown:0,range:0,arc:0}}}};
 f.initAbilityMastery(save);f.initLoadout(save);assert.deepEqual(save.learnedAbilities,['cleave','dash']);assert.deepEqual(save.loadout,[null,'cleave','dash']);assert.equal(save.abilityMastery.cleave.xpUnits,1800);assert.equal(save.abilityMastery.stone_slam.xpUnits,0);assert.equal(save.mastery,123);assert.equal(save.gold,7);
});
test('first Golem kill unlocks one rune, awards mastery and saves without equipping',t=>{
 const f=fixture(t),p=f.player('p',3950,4000),other=f.player('other',3950,4050),n=f.npc('golem');f.damageTarget(p,n,250,true,'cleave');
 assert.deepEqual([...p.character.learnedAbilities],['magic_bolt','cleave','dash','stone_slam']);assert.deepEqual([...p.character.loadout],['magic_bolt','cleave','dash']);assert.equal(p.character.mastery,90);assert.equal(other.character.learnedAbilities.includes('stone_slam'),false);
 assert.equal(f.readCharacters().p.learnedAbilities.at(-1),'stone_slam');
 const saved=f.readCharacters().p;f.initAbilityMastery(saved);f.initLoadout(saved);assert.ok(saved.learnedAbilities.includes('stone_slam'));
 const n2=f.npc('golem');f.damageTarget(p,n2,250,true,'cleave');assert.equal(p.character.learnedAbilities.filter(x=>x==='stone_slam').length,1);assert.equal(p.character.mastery,180);
});
test('non-Golem kills do not unlock and no player can force a fourth equipped rune',t=>{
 const f=fixture(t),p=f.player('p',4112,4112);f.damageTarget(p,f.npc('wolf'),250,true,'cleave');assert.ok(!p.character.learnedAbilities.includes('stone_slam'));
 assert.equal(f.assignSlot(p.character,3,'stone_slam'),null);
 assert.equal(f.assignSlot(p.character,0,'stone_slam'),null);
 p.character.loadout[0]='stone_slam';assert.equal(f.tryCastAbility(p,{slot:0,angle:0}),null);
});
test('earned rune can occupy any slot, swaps retain mastery and only work in spawn ring',t=>{
 const f=fixture(t),p=f.player('p',4112,4112);equipSlam(f,p,2);assert.deepEqual([...p.character.loadout],['magic_bolt','cleave','stone_slam']);
 p.character.abilityMastery.stone_slam.xpUnits=5500;p.character.loadout=f.assignSlot(p.character,2,'dash');p.character.loadout=f.assignSlot(p.character,1,'stone_slam');
 assert.equal(p.character.abilityMastery.stone_slam.xpUnits,5500);assert.equal(p.character.loadout.length,3);assert.equal(f.canSwapLoadout(p),true);p.x=3500;assert.equal(f.canSwapLoadout(p),false);
});
test('Stone Slam charges while stationary, blocks other casts and has independent cooldown',t=>{
 const f=fixture(t),p=f.player('p',4112,4112);equipSlam(f,p);p.input={x:1,y:0};const cast=f.tryCastAbility(p,{slot:0,angle:0});assert.equal(cast.cooldownMs,5200);assert.equal(cast.id,'stone_slam');
 f.run(1000);assert.equal(p.x,4112);assert.ok(p.slamCast);assert.equal(f.tryCastAbility(p,{slot:1,angle:0}),null);assert.equal(f.canSwapLoadout(p),false);f.run(300);assert.equal(p.slamCast,null);assert.ok(p.x>4112);assert.equal(f.tryCastAbility(p,{slot:0,angle:0}),null);assert.ok(f.tryCastAbility(p,{slot:1,angle:0}));f.run(4000);assert.ok(f.tryCastAbility(p,{slot:0,angle:0}));
});
test('Stone Slam deals area damage to visible NPCs and players, no self damage or reflection',t=>{
 const f=fixture(t),p=f.player('p',4000,4000);equipSlam(f,p);const n=f.npc('golem',4050,4000);n.nextAttack=Infinity;const other=f.player('other',4000,4080),far=f.player('far',4000,4150),blocked=f.player('blocked',4095,4000);f.world.tiles[125][127]=4;
 f.tryCastAbility(p,{slot:0,angle:0});f.run(1000);assert.equal(n.hp,220);assert.equal(other.hp,100);f.run(260);assert.equal(n.hp,190);assert.equal(other.hp,70);assert.equal(far.hp,100);assert.equal(blocked.hp,100);assert.equal(p.hp,100);assert.equal(p.character.abilityMastery.stone_slam.xpUnits,6000);assert.equal(f.projectiles.length,0);
});
test('empty slam earns no XP; death cancels unresolved slam',t=>{
 const f=fixture(t),p=f.player('p',2000,2000);equipSlam(f,p);f.tryCastAbility(p,{slot:0,angle:0});f.run(1300);assert.equal(p.character.abilityMastery.stone_slam.xpUnits,0);f.run(4000);f.tryCastAbility(p,{slot:0,angle:0});const other=f.player('other',2020,2000);f.damageTarget(null,p,100,false,null);assert.equal(p.slamCast,null);f.run(1300);assert.equal(other.hp,100);assert.equal(p.character.abilityMastery.stone_slam.xpUnits,0);
});
test('Stone Slam mastery upgrades use existing diminishing returns, without unlocking additional runes',t=>{
 const f=fixture(t),p=f.player('p',4112,4112);equipSlam(f,p);const a=f.ABILITIES.stone_slam;assert.equal(a.range(p.character),128);assert.equal(a.damage(p.character),30);
 p.character.abilityMastery.stone_slam.xpUnits=100000;p.character.abilityMastery.stone_slam.ranks={damage:5,range:5,cooldown:5};assert.ok(a.range(p.character)>128&&a.range(p.character)<192);assert.ok(a.damage(p.character)>30&&a.damage(p.character)<45);assert.ok(a.cooldown(p.character)<5200&&a.cooldown(p.character)>4000);
});
