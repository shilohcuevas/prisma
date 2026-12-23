import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './combat-fixture.js';

test('duplicate authenticated tab waits for explicit replacement and preserves original session if cancelled',t=>{
 const f=fixture(t),a=f.connect('a','player'),b=f.connect('b','player');
 a.receive('join');b.receive('join');
 assert.equal(f.connectedPlayers.size,1);assert.ok(a.active);assert.ok(b.active);
 assert.ok(b.events.some(e=>e.event==='accountInUse'));assert.ok(!b.events.some(e=>e.event==='welcome'));
 b.disconnect();assert.equal(f.connectedPlayers.size,1);assert.ok(f.players.has('a'));
});
test('confirmed replacement disconnects old runtime and retains durable character progress',t=>{
 const f=fixture(t),a=f.connect('a','player'),b=f.connect('b','player');
 a.receive('join');const original=f.players.get('a');original.character.mastery=123;f.sendProgress(original);
 b.receive('join');b.receive('join',{replace:true});
 assert.equal(a.active,false);assert.ok(a.events.some(e=>e.event==='sessionReplaced'));
 assert.equal(f.connectedPlayers.size,1);assert.equal(f.players.has('a'),false);assert.equal(f.players.get('b').character.mastery,123);
 assert.ok(b.events.some(e=>e.event==='welcome'));a.lateDisconnect();assert.equal(f.players.has('b'),true);
 b.disconnect();assert.equal(f.connectedPlayers.size,0);
});
test('replacement discards prior private preview and original saved character is retained',t=>{
 const f=fixture(t),a=f.connect('a','editor','editor'),b=f.connect('b','editor','editor');
 a.receive('join');const p=f.players.get('a');p.character.mastery=67;f.sendProgress(p);const ctx=f.enterPrivatePreview(p);assert.ok(ctx);p.character.mastery=999;
 b.receive('join');b.receive('join',{replace:true});
 assert.equal(ctx.active,false);assert.equal(f.privateInstances.size,0);assert.equal(f.players.get('b').character.mastery,67);
 assert.equal(f.connectedPlayers.size,1);assert.equal(a.active,false);
});
test('different accounts remain independent and revoked session cannot replace another tab',t=>{
 const f=fixture(t),a=f.connect('a','player'),b=f.connect('b','player'),c=f.connect('c','other');
 a.receive('join');c.receive('join',{replace:true});assert.equal(f.connectedPlayers.size,2);
 b.receive('join');b.revoke();b.receive('join',{replace:true});assert.equal(b.active,false);assert.ok(a.active);assert.ok(c.active);assert.equal(f.connectedPlayers.size,2);
});
