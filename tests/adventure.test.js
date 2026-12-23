import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initAdventure,publicAdventure,recordAdventure,claimAdventure,trackAdventure} from '../lib/adventure.js';
import {fixture} from './combat-fixture.js';

const fresh=(healthLevel=0)=>{const c={mastery:0,healthLevel,gold:12};initAdventure(c);return c;};
const quest=(c,id)=>publicAdventure(c).chapters.flatMap(ch=>ch.quests).find(q=>q.id===id);
function finishFirstChapter(c){
 recordAdventure(c,'kill','bunny',3);
 recordAdventure(c,'damage','magic_bolt',3000);
 recordAdventure(c,'damage','cleave',3000);
 for(const id of ['first_hunt','harnessing_magic','close_quarters'])assert.ok(claimAdventure(c,id));
}
test('new and old characters start with first chapter; existing data remains intact',()=>{
 const c={mastery:300,healthLevel:8,gold:10,loadout:['dash',null,'cleave'],learnedAbilities:['dash','cleave','stone_slam'],abilityMastery:{dash:{xpUnits:900,ranks:{}}}};
 initAdventure(c);assert.equal(c.mastery,300);assert.equal(c.gold,10);assert.deepEqual(c.loadout,['dash',null,'cleave']);assert.equal(c.abilityMastery.dash.xpUnits,900);
 assert.equal(quest(c,'first_hunt').status,'active');assert.equal(quest(c,'stronger_self').status,'locked');assert.equal(quest(c,'first_hunt').progress,0);
});
test('active objectives progress independently and cap; locked events do not count',()=>{
 const c=fresh();assert.equal(recordAdventure(c,'kill','wolf',5),false);
 recordAdventure(c,'kill','bunny',2);recordAdventure(c,'damage','magic_bolt',2450);recordAdventure(c,'damage','cleave',4000);
 assert.equal(quest(c,'first_hunt').progress,2);assert.equal(quest(c,'harnessing_magic').progress,24.5);assert.equal(quest(c,'close_quarters').progress,30);
 assert.equal(quest(c,'close_quarters').status,'ready');assert.equal(quest(c,'into_the_wild').progress,0);
 for(const val of [0,-1,NaN,Infinity,1.5])assert.equal(recordAdventure(c,'kill','bunny',val),false);
});
test('server claims only available completed quests once, with no gold changes',()=>{
 const c=fresh();for(const id of ['first_hunt','into_the_wild','__proto__',{},null])assert.equal(claimAdventure(c,id),null);
 recordAdventure(c,'kill','bunny',3);assert.deepEqual(claimAdventure(c,'first_hunt'),{title:'First Hunt',reward:15});assert.equal(c.mastery,15);assert.equal(c.gold,12);
 assert.equal(claimAdventure(c,'first_hunt'),null);assert.equal(recordAdventure(c,'kill','bunny',3),false);assert.equal(c.mastery,15);
});
test('next chapter unlocks only after every previous quest reward is claimed',()=>{
 const c=fresh(1);recordAdventure(c,'kill','bunny',3);recordAdventure(c,'damage','magic_bolt',3000);recordAdventure(c,'damage','cleave',3000);
 assert.equal(quest(c,'into_the_wild').status,'locked');claimAdventure(c,'first_hunt');claimAdventure(c,'harnessing_magic');assert.equal(quest(c,'into_the_wild').status,'locked');claimAdventure(c,'close_quarters');
 assert.equal(quest(c,'into_the_wild').status,'active');assert.equal(quest(c,'stronger_self').status,'ready');
 recordAdventure(c,'kill','wolf',1);claimAdventure(c,'into_the_wild');claimAdventure(c,'stronger_self');assert.equal(publicAdventure(c).complete,false);assert.equal(quest(c,'tactical_movement').status,'active');assert.equal(c.mastery,85);
 assert.equal(recordAdventure(c,'kill','wolf',1),false);assert.equal(claimAdventure(c,'stronger_self'),null);
});
test('health milestone uses verified permanent character state, not client progress',()=>{
 const c=fresh();finishFirstChapter(c);assert.equal(quest(c,'stronger_self').status,'active');c.healthLevel=1;assert.equal(quest(c,'stronger_self').status,'ready');
});
test('tracking only one available objective, survives reload, auto-clears on reward',()=>{
 const c=fresh();assert.equal(trackAdventure(c,'into_the_wild'),false);assert.equal(trackAdventure(c,'invalid'),false);assert.equal(trackAdventure(c,'first_hunt'),true);assert.equal(trackAdventure(c,'close_quarters'),true);
 const saved=JSON.parse(JSON.stringify(c));initAdventure(saved);assert.equal(publicAdventure(saved).tracked,'close_quarters');
 recordAdventure(saved,'damage','cleave',3000);claimAdventure(saved,'close_quarters');assert.equal(publicAdventure(saved).tracked,null);assert.equal(trackAdventure(saved,'close_quarters'),false);assert.equal(trackAdventure(saved,null),true);
});
test('corrupt saved quest records are rejected, not silently reset',()=>{
 const c=fresh();c.adventure.quests.first_hunt.progress=-1;assert.throws(()=>initAdventure(c),/Invalid quest/);
 const d=fresh();d.adventure.version=2;assert.throws(()=>initAdventure(d),/Invalid Adventure/);
});
test('actual combat integration: NPC health removed, overkill, kill attribution, PvP exclusion',t=>{
 const f=fixture(t),p=f.player('p',4000,4000),other=f.player('other',4050,4000);
 f.damageTarget(p,other,10,false,'magic_bolt');assert.equal(quest(p.character,'harnessing_magic').progress,0);
 const n=f.npc('bunny');n.hp=5;f.damageTarget(p,n,100,true,'magic_bolt');f.damageTarget(p,n,100,true,'magic_bolt');
 assert.equal(quest(p.character,'first_hunt').progress,1);assert.equal(quest(p.character,'harnessing_magic').progress,5);assert.equal(quest(other.character,'first_hunt').progress,0);
 for(let i=0;i<2;i++)f.damageTarget(p,f.npc('bunny'),30,true,'cleave');
 assert.equal(quest(p.character,'first_hunt').progress,3);assert.equal(quest(p.character,'close_quarters').progress,30);assert.equal(p.character.mastery,45);
 const save=f.readCharacters();assert.equal(quest(save.p,'first_hunt').status,'ready');assert.equal(quest(save.other,'first_hunt').progress,0);
});
test('reflected and resisted hits use actual NPC damage, not nominal attack value',t=>{
 const f=fixture(t),p=f.player('p',3700,4000),n=f.npc('golem',4000,4000);
 const projectile={abilityId:'magic_bolt',owner:p.id,x:3985,y:4000,vx:650,vy:0,damage:10,range:510};
 f.hitNpcWithProjectile(projectile,n,f.now());assert.equal(quest(p.character,'harnessing_magic').progress,2.5);
 p.x=3900;f.hitNpcWithProjectile(projectile,n,f.now());assert.equal(quest(p.character,'harnessing_magic').progress,12.5);
});
test('server reward and tracking persist immediately; reward retries cannot duplicate',t=>{
 const f=fixture(t),p=f.player('p',4000,4000);
 for(let i=0;i<3;i++)f.damageTarget(p,f.npc('bunny'),30,true,'cleave');
 assert.equal(f.setTrackedQuest(p,'first_hunt'),true);assert.equal(f.readCharacters().p.adventure.tracked,'first_hunt');
 assert.equal(f.claimQuestReward(p,'first_hunt').reward,15);assert.equal(f.claimQuestReward(p,'first_hunt'),null);assert.equal(f.claimQuestReward(p,'into_the_wild'),null);
 const save=f.readCharacters().p;initAdventure(save);assert.equal(save.mastery,60);assert.equal(save.gold,0);assert.equal(quest(save,'first_hunt').status,'claimed');assert.equal(save.adventure.tracked,null);
 assert.equal(f.publicCharacter(p).adventure.chapters[0].quests[0].status,'claimed');
});
