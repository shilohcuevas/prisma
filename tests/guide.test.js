import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initAdventure,receiveAdventure,publicAdventure,recordAdventure,claimAdventure,trackAdventure} from '../lib/adventure.js';
import {fixture} from './combat-fixture.js';

test('new character needs the Guide, but combat remains available and quest progress is gated',()=>{
 const c={mastery:0,healthLevel:0};initAdventure(c,false);
 assert.equal(publicAdventure(c).owned,false);assert.equal(publicAdventure(c).chapters.length,0);
 assert.equal(recordAdventure(c,'kill','bunny',3),false);
 assert.equal(claimAdventure(c,'first_hunt'),null);assert.equal(trackAdventure(c,'first_hunt'),false);
 assert.equal(receiveAdventure(c),true);assert.equal(receiveAdventure(c),false);
 assert.equal(publicAdventure(c).chapters[0].quests[0].progress,0);
 assert.equal(recordAdventure(c,'kill','bunny',1),true);
 const reloaded=JSON.parse(JSON.stringify(c));initAdventure(reloaded);
 assert.equal(publicAdventure(reloaded).owned,true);assert.equal(publicAdventure(reloaded).chapters[0].quests[0].progress,1);
});
test('book ownership migrates old quest records without losing earned progress or resetting rewards',()=>{
 const c={mastery:12,healthLevel:1};initAdventure(c);
 recordAdventure(c,'kill','bunny',3);claimAdventure(c,'first_hunt');delete c.adventure.owned;
 initAdventure(c,true);assert.equal(publicAdventure(c).owned,true);assert.equal(c.mastery,27);
 assert.equal(publicAdventure(c).chapters[0].quests[0].status,'claimed');
 assert.equal(receiveAdventure(c),false);
 const fresh={mastery:0,healthLevel:0};initAdventure(fresh,false);
 initAdventure(fresh,true);assert.equal(publicAdventure(fresh).owned,false);
});
test('Guide is near spawn, land-valid, not a combat target and relocates with spawn',t=>{
 const f=fixture(t),g=f.chooseGuide();
 assert.equal(g.id,'guide');assert.equal(g.x,4112);assert.equal(g.y,4048);
 assert.equal(f.npcList().some(n=>n.id===g.id),false);
 f.anchors.player.x=80;f.anchors.player.y=80;f.updateGuide();const next=f.chooseGuide();
 assert.equal(next.x,2576);assert.equal(next.y,2512);
 f.world.tiles[78][80]=4;f.updateGuide();const alternative=f.chooseGuide();
 assert.notEqual(alternative.y,next.y);
});
test('Guide validates reach, line of sight, NPC id and alive status; grant persists only once per character',t=>{
 const f=fixture(t),g=f.chooseGuide(),p=f.player('p',g.x,g.y+32),other=f.player('other',g.x,g.y+32);
 p.character.adventure.owned=false;other.character.adventure.owned=false;
 assert.equal(f.canSpeakGuide(p,'not-guide'),false);
 assert.equal(f.grantGuideBook(p,'not-guide'),false);
 p.x=g.x+200;assert.equal(f.grantGuideBook(p,'guide'),false);
 p.x=g.x;p.y=g.y+64;f.world.tiles[Math.floor((g.y+32)/32)][Math.floor(g.x/32)]=4;
 assert.equal(f.grantGuideBook(p,'guide'),false);
 f.world.tiles[Math.floor((g.y+32)/32)][Math.floor(g.x/32)]=0;
 p.hp=0;assert.equal(f.grantGuideBook(p,'guide'),false);
 p.hp=100;assert.equal(f.grantGuideBook(p,'guide'),true);
 assert.equal(f.grantGuideBook(p,'guide'),false);assert.equal(p.character.mastery,0);assert.equal(other.character.adventure.owned,false);
 assert.equal(f.readCharacters().p.adventure.owned,true);
 assert.equal(f.readCharacters().other.adventure.owned,false);
});
test('players can fight before accepting the book without accruing quest progress',t=>{
 const f=fixture(t),p=f.player('p',4000,4000);p.character.adventure.owned=false;
 f.damageTarget(p,f.npc('bunny'),100,true,'magic_bolt');
 assert.ok(p.character.mastery>0);assert.equal(p.character.adventure.quests.first_hunt.progress,0);
});
