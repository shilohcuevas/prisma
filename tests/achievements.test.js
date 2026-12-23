import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initAchievements,recordAchievementKill,refreshAchievements,publicAchievements} from '../lib/achievements.js';
import {fixture} from './combat-fixture.js';
const levelForXp=xp=>{let level=0;while(2500*(level+1)*(level+4)<=xp)level++;return level;};
function fresh(){const c={mastery:40,gold:12,learnedAbilities:['magic_bolt','cleave','dash'],abilityMastery:{magic_bolt:{xpUnits:0},cleave:{xpUnits:0},dash:{xpUnits:0}}};initAchievements(c);return c;}
const entry=(c,id)=>publicAchievements(c,levelForXp).entries.find(a=>a.id===id);
test('new achievement catalog starts at zero kills and three learned runes',()=>{
 const c=fresh(),a=publicAchievements(c,levelForXp);
 assert.equal(a.entries.length,5);assert.equal(a.earned,0);
 assert.equal(entry(c,'seasoned_hunter').progress,0);assert.equal(entry(c,'rune_collector').progress,3);
 for(const invalid of ['dummy','player','__proto__',null,{}])assert.equal(recordAchievementKill(c,invalid),false);
});
test('separate kill counters, parallel milestones, and no cap on stored lifetime totals',()=>{
 const c=fresh();for(let i=0;i<99;i++)recordAchievementKill(c,'wolf');
 assert.equal(entry(c,'seasoned_hunter').progress,99);assert.equal(entry(c,'wolf_hunter_achievement').progress,99);
 assert.deepEqual(refreshAchievements(c,levelForXp),[]);
 recordAchievementKill(c,'wolf');assert.deepEqual(refreshAchievements(c,levelForXp),['seasoned_hunter','wolf_hunter_achievement']);
 for(let i=0;i<110;i++)recordAchievementKill(c,'golem');
 assert.deepEqual(refreshAchievements(c,levelForXp),['golem_slayer']);
 assert.equal(c.achievements.kills.total,210);assert.equal(c.achievements.kills.golem,110);assert.equal(entry(c,'golem_slayer').progress,100);
 assert.deepEqual(refreshAchievements(c,levelForXp),[]);assert.equal(c.mastery,40);assert.equal(c.gold,12);
});
test('legacy character migration credits verified mastery and rune ownership but not historical kills',()=>{
 const c=fresh();delete c.achievements;c.learnedAbilities.push('stone_slam');c.abilityMastery.stone_slam={xpUnits:325000};initAchievements(c);
 assert.deepEqual(refreshAchievements(c,levelForXp),['dedicated_practitioner','rune_collector']);
 assert.equal(entry(c,'seasoned_hunter').progress,0);assert.equal(c.mastery,40);
 const reloaded=JSON.parse(JSON.stringify(c));initAchievements(reloaded);assert.deepEqual(refreshAchievements(reloaded,levelForXp),[]);
 assert.equal(publicAchievements(reloaded,levelForXp).earned,2);
 // Permanent flags remain earned if future respec or ownership rules change.
 reloaded.learnedAbilities.pop();assert.equal(entry(reloaded,'rune_collector').earned,true);assert.equal(entry(reloaded,'dedicated_practitioner').earned,true);
});
test('bad achievement saves fail validation instead of resetting progress',()=>{
 const c=fresh();c.achievements.kills.total=-1;assert.throws(()=>initAchievements(c),/Invalid achievement kill/);
 const d=fresh();d.achievements.earned.seasoned_hunter='yes';assert.throws(()=>initAchievements(d),/Invalid earned/);
});
test('server kills count before book ownership and independently for each player; dummies and PvP excluded',t=>{
 const f=fixture(t),p=f.player('p',4000,4000),other=f.player('other',4050,4000);
 p.character.adventure.owned=false;
 f.damageTarget(p,f.npc('wolf'),1000,true,'cleave');
 f.damageTarget(p,{id:'dummy-test',x:4000,y:4000,hp:10},100,true,'cleave');
 f.damageTarget(p,other,1000,false,'cleave');
 assert.equal(p.character.achievements.kills.total,1);assert.equal(p.character.achievements.kills.wolf,1);
 assert.equal(other.character.achievements.kills.total,0);assert.equal(p.character.adventure.quests.first_hunt.progress,0);
 assert.equal(f.readCharacters().p.achievements.kills.total,1);
});
test('actual Golem kill awards rune achievement once with no extra currency',t=>{
 const f=fixture(t),p=f.player('p',4000,4000);
 p.character.achievements.kills.golem=99;p.character.achievements.kills.total=99;
 const n=f.npc('golem');f.damageTarget(p,n,1000,true,'cleave');
 assert.equal(p.character.mastery,90);assert.equal(p.character.gold,0);
 const state=f.publicCharacter(p).achievements;assert.equal(state.earned,3);
 const save=f.readCharacters().p;assert.ok(save.achievements.earned.rune_collector);assert.ok(save.achievements.earned.golem_slayer);
 f.damageTarget(p,n,1000,true,'cleave');assert.equal(p.character.achievements.kills.golem,100);
 assert.equal(p.character.mastery,90);
});
test('actual XP threshold auto-earns mastery achievement and stores it immediately',t=>{
 const f=fixture(t),p=f.player('p',4000,4000);
 p.character.abilityMastery.magic_bolt.xpUnits=324900;
 assert.equal(f.publicCharacter(p).achievements.entries.find(a=>a.id==='dedicated_practitioner').progress,9);
 const n=f.npc('bunny');f.damageTarget(p,n,1,true,'magic_bolt');
 assert.equal(f.publicCharacter(p).achievements.entries.find(a=>a.id==='dedicated_practitioner').earned,true);
 assert.equal(f.readCharacters().p.achievements.earned.dedicated_practitioner,true);
});
