import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initAdventure,publicAdventure,recordAdventure,claimAdventure,claimChapterBonus,trackAdventure} from '../lib/adventure.js';
import {fixture} from './combat-fixture.js';
const q=(c,id)=>publicAdventure(c).chapters.flatMap(ch=>ch.quests).find(q=>q.id===id);
const chapter=(c,id)=>publicAdventure(c).chapters.find(ch=>ch.id===id);
const claim=(c,...ids)=>ids.forEach(id=>assert.ok(claimAdventure(c,id),id));
function firstTwo(c){
 c.healthLevel=1;
 recordAdventure(c,'kill','bunny',3);recordAdventure(c,'damage','magic_bolt',3000);recordAdventure(c,'damage','cleave',3000);
 claim(c,'first_hunt','harnessing_magic','close_quarters');
 recordAdventure(c,'kill','wolf',1);claim(c,'into_the_wild','stronger_self');
}
function third(c){
 recordAdventure(c,'effective_dash','dash',3);recordAdventure(c,'kill','goblin',3);
 c.abilityMastery??={};c.abilityMastery.magic_bolt??={ranks:{}};c.abilityMastery.magic_bolt.ranks.damage=1;
 claim(c,'tactical_movement','goblin_encounter','rune_specialization');
}
function fresh(){const c={mastery:0,gold:12,healthLevel:0};initAdventure(c);return c;}

test('new catalog has five chapters, 14 stable objectives, and earlier saved completion unlocks chapter III',()=>{
 const old=fresh();firstTwo(old);const five=Object.keys(old.adventure.quests).slice(0,5);
 old.adventure.quests=Object.fromEntries(five.map(id=>[id,old.adventure.quests[id]]));delete old.adventure.bonuses;
 initAdventure(old);
 const view=publicAdventure(old);assert.equal(view.chapters.length,5);assert.equal(view.chapters.flatMap(ch=>ch.quests).length,14);
 assert.ok(five.every(id=>q(old,id).status==='claimed'));assert.equal(q(old,'tactical_movement').status,'active');
 assert.equal(old.mastery,85);assert.equal(chapter(old,'awakening').bonus.status,'ready');assert.equal(view.complete,false);
});
test('chapter bonuses are optional, once-only, persisted and awarded to mastery only',()=>{
 const c=fresh();assert.equal(claimChapterBonus(c,'awakening'),null);assert.equal(claimChapterBonus(c,'__proto__'),null);
 firstTwo(c);assert.equal(q(c,'tactical_movement').status,'active');assert.equal(claimChapterBonus(c,'wilderness').reward,25);
 const saved=JSON.parse(JSON.stringify(c));initAdventure(saved);
 assert.equal(claimChapterBonus(saved,'wilderness'),null);assert.equal(claimChapterBonus(saved,'awakening').reward,20);assert.equal(saved.mastery,130);assert.equal(saved.gold,12);
 assert.equal(chapter(saved,'awakening').bonus.status,'claimed');
});
test('durable mastery rank and rune ownership are credited only when their chapter is unlocked',()=>{
 const c=fresh();c.abilityMastery={dash:{ranks:{range:1}}};c.learnedAbilities=['magic_bolt','cleave','dash','stone_slam'];
 assert.equal(q(c,'rune_specialization').status,'locked');firstTwo(c);assert.equal(q(c,'rune_specialization').status,'ready');
 third(c);assert.equal(q(c,'new_power').status,'ready');assert.equal(q(c,'stone_trial').status,'active');assert.equal(q(c,'change_your_runes').status,'active');
});
test('complete all 14 quests, preserve previous quest credit, and do not count locked or repeated events',()=>{
 const c=fresh();firstTwo(c);assert.equal(recordAdventure(c,'kill','golem',4),false);third(c);
 c.learnedAbilities=['magic_bolt','cleave','dash','stone_slam'];
 recordAdventure(c,'kill','golem',1);recordAdventure(c,'loadout_change','runes',1);claim(c,'stone_trial','new_power','change_your_runes');
 assert.equal(q(c,'golem_hunter').progress,0);
 recordAdventure(c,'kill','wolf',7);recordAdventure(c,'kill','goblin',6);recordAdventure(c,'kill','golem',3);
 claim(c,'wolf_hunter','goblin_hunter','golem_hunter');
 assert.equal(publicAdventure(c).complete,true);assert.equal(c.mastery,395);
 assert.equal(recordAdventure(c,'kill','wolf',1),false);assert.equal(claimAdventure(c,'golem_hunter'),null);
 for(const ch of publicAdventure(c).chapters)assert.ok(claimChapterBonus(c,ch.id));
 assert.equal(c.mastery,600);
});
test('only a validated effective Dash against NPCs increments the combat quest',t=>{
 const f=fixture(t),p=f.player('p',4000,4000);firstTwo(p.character);
 const target=f.npc('wolf',4120,4000);
 p.lastCombat={id:target.id,at:f.now()};
 const d={targetId:target.id,startX:4000,startY:4000,startDistance:120,startVisible:true};
 p.x=4001;f.finishDash(p,d);assert.equal(q(p.character,'tactical_movement').progress,0);
 p.x=4070;f.finishDash(p,d);assert.equal(q(p.character,'tactical_movement').progress,1);
 const other=f.player('other',4120,4000);p.lastCombat={id:other.id,at:f.now()};
 f.finishDash(p,{...d,targetId:other.id});assert.equal(q(p.character,'tactical_movement').progress,1);
 assert.equal(f.readCharacters().p.adventure.quests.tactical_movement.progress,1);
});
test('validated loadout changes count once; no-op, invalid or outside-spawn swap does not',t=>{
 const f=fixture(t),p=f.player('p',4000,4000);firstTwo(p.character);third(p.character);
 assert.equal(f.changeRuneLoadout(p,0,'magic_bolt'),true);
 assert.equal(f.changeRuneLoadout(p,0,'not-a-rune'),false);
 assert.equal(q(p.character,'change_your_runes').progress,0);
 p.x=2000;assert.equal(f.changeRuneLoadout(p,0,'cleave'),false);p.x=4112;
 assert.equal(f.changeRuneLoadout(p,0,'cleave'),true);
 assert.equal(q(p.character,'change_your_runes').status,'ready');
 assert.equal(f.readCharacters().p.adventure.quests.change_your_runes.progress,1);
});
test('actual server Golem defeat simultaneously advances hunt and rune acquisition',t=>{
 const f=fixture(t),p=f.player('p',4000,4000);firstTwo(p.character);third(p.character);
 const n=f.npc('golem');f.damageTarget(p,n,1000,true,'cleave');
 assert.equal(q(p.character,'stone_trial').status,'ready');assert.equal(q(p.character,'new_power').status,'ready');
 assert.ok(p.character.learnedAbilities.includes('stone_slam'));
 assert.ok(f.claimChapterReward(p,'awakening'));assert.equal(f.claimChapterReward(p,'awakening'),null);
 assert.equal(f.readCharacters().p.adventure.bonuses.awakening,true);
});
