import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './combat-fixture.js';

function editor(f,id,role='editor'){
 const p=f.player(id,3200,3200);p.accountId=id;f.accounts[id]={role};
 const rooms=new Set([f.overworld.room]),events=[];
 p.socket={join:r=>rooms.add(r),leave:r=>rooms.delete(r),emit:(event,data)=>events.push({event,data})};
 return {p,rooms,events};
}
test('private preview authorization and combat restrictions',t=>{
 const f=fixture(t),{p}=editor(f,'p','player');
 assert.equal(f.enterPrivatePreview(p),null);
 f.accounts.p.role='editor';p.lastCombat={id:'npc',at:f.now()};
 assert.equal(f.enterPrivatePreview(p),null);
 p.lastCombat=null;p.dash={};assert.equal(f.enterPrivatePreview(p),null);
 p.dash=null;assert.ok(f.enterPrivatePreview(p));assert.equal(f.enterPrivatePreview(p),null);
});
test('private contexts isolate terrain, players, NPCs and room snapshots',t=>{
 const f=fixture(t,{capture:true}),{p,rooms,events}=editor(f,'p'),{p:q}=editor(f,'q');
 const normal=f.player('normal',3200,3200);
 const a=f.enterPrivatePreview(p),b=f.enterPrivatePreview(q);
 assert.ok(a&&b);assert.notEqual(a.id,b.id);assert.equal(a.players.size,1);assert.equal(b.players.size,1);
 assert.equal(f.players.size,1);assert.equal(f.players.get(normal.id),normal);
 assert.deepEqual([...rooms],[a.room]);assert.equal(events.find(e=>e.event==='worldSnapshot').data.instanceId,a.id);
 assert.equal(a.wildlife.size,4);assert.equal(b.wildlife.size,4);
 a.world.tiles[10][10]=3;assert.equal(b.world.tiles[10][10],0);assert.equal(f.world.tiles[10][10],0);
 assert.equal(f.validPosition(65*32,65*32,a),false);assert.equal(f.validPosition(65*32,65*32,f.overworld),true);
 f.executeAbility(p,'magic_bolt',0);assert.equal(a.projectiles.length,1);assert.equal(b.projectiles.length,0);assert.equal(f.projectiles.length,0);
 f.step();
 for(const [ctx,id] of [[a,'p'],[b,'q'],[f.overworld,'normal']]){
  const e=f.emitted.find(e=>e.room===ctx.room&&e.event==='state');
  assert.equal(e.data.instanceId,ctx.id);assert.deepEqual(e.data.players.map(v=>v.id),[id]);
 }
});
test('preview kills cannot reward mastery, quest progress, achievements or runes',t=>{
 const f=fixture(t),{p}=editor(f,'p');f.sendProgress(p);
 const saved=JSON.stringify(p.character),ctx=f.enterPrivatePreview(p);
 for(const n of [...ctx.wildlife.values()])f.damageTarget(p,n,n.hp,true,'magic_bolt');
 assert.equal(ctx.wildlife.size,0);assert.equal(JSON.stringify(p.character),saved);
 assert.equal(f.canSwapLoadout(p),false);assert.equal(f.changeRuneLoadout(p,0,null),false);
 assert.equal(f.claimQuestReward(p,'test'),null);
 f.run(2000);assert.equal(ctx.wildlife.size,0);
 assert.equal(JSON.stringify(f.readCharacters().p),saved);
});
test('private death immediately destroys instance and restores overworld state',t=>{
 const f=fixture(t),{p,rooms,events}=editor(f,'p');p.hp=47;p.lastCast={dash:f.now()-1000};const original=p.character;
 const ctx=f.enterPrivatePreview(p);assert.equal(p.hp,100);
 f.damageTarget(null,p,p.hp,false,null,ctx);
 assert.equal(f.privateInstances.size,0);assert.equal(ctx.active,false);assert.equal(f.players.get(p.id),p);
 assert.equal(p.character,original);assert.equal(p.hp,47);assert.equal(p.x,3200);assert.equal(p.lastCast.dash,f.now()-1000);
 assert.deepEqual([...rooms],[f.overworld.room]);assert.match(events.at(-1).data,/failed/);
});
test('manual leave and disconnected context cleanup',t=>{
 const f=fixture(t),{p}=editor(f,'p');let ctx=f.enterPrivatePreview(p);
 assert.equal(f.exitPrivateInstance(p),true);assert.equal(ctx.active,false);assert.equal(f.exitPrivateInstance(p),false);
 ctx=f.enterPrivatePreview(p);f.discardPrivateInstance(p);assert.equal(ctx.active,false);assert.equal(f.privateInstances.size,0);assert.equal(f.players.has(p.id),false);
});
test('invalid private terrain is rejected',t=>{
 const f=fixture(t);assert.throws(()=>f.createPrivateContext({size:8,tiles:[]}),/Invalid/);
});
