import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_BINDINGS,STORAGE_KEY,loadBindings,saveBindings,bindingConflict,actionFor,movementVector,codeLabel,centerCameraPosition} from '../public/controls.js';

function storage(value){const data=new Map();if(value!==undefined)data.set(STORAGE_KEY,value);return {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};}
test('default controls retain existing movement, combat, menus and Creative Editor shortcuts',()=>{
 const b=loadBindings(storage());
 assert.equal(b.center,'Space');assert.equal(b.menu,'Escape');assert.equal(b.slot0,'Mouse0');assert.equal(b.slot1,'Mouse2');assert.equal(b.slot2,'ShiftLeft');
 assert.equal(actionFor(b,'Digit2',false),'health');assert.equal(actionFor(b,'Digit2',true),'tile1');
 assert.equal(actionFor(b,'Mouse0',true),null);assert.equal(actionFor(b,'KeyE',true),'editor');
 assert.deepEqual(movementVector(b,new Set(['KeyD','ArrowUp'])),{x:1,y:-1});
 assert.deepEqual(movementVector(b,new Set(['KeyD','ArrowRight','KeyA'])),{x:0,y:0});
 for(const [id,key] of Object.entries(b))assert.equal(bindingConflict(b,id,key),null);
});
test('custom bindings replace old keys and preserve alternate movements',()=>{
 const b={...DEFAULT_BINDINGS,up:'KeyI',center:'KeyC',slot0:'KeyQ',slot1:'Mouse1',slot2:'Mouse2'};
 assert.deepEqual(movementVector(b,new Set(['KeyI'])),{x:0,y:-1});
 assert.deepEqual(movementVector(b,new Set(['KeyW'])),{x:0,y:0});
 assert.deepEqual(movementVector(b,new Set(['ArrowUp'])),{x:0,y:-1});
 assert.equal(actionFor(b,'Space',false),null);assert.equal(actionFor(b,'KeyC',false),'center');assert.equal(actionFor(b,'KeyQ',false),'slot0');assert.equal(actionFor(b,'Mouse1',false),'slot1');
});
test('conflicts rejected in overlapping contexts, but allowed across game/editor contexts',()=>{
 const b={...DEFAULT_BINDINGS};
 assert.ok(bindingConflict(b,'center','KeyW'));assert.ok(bindingConflict(b,'slot2','Mouse0'));
 assert.ok(bindingConflict(b,'upAlt','KeyW'));assert.ok(bindingConflict(b,'center','Digit1'));
 assert.equal(bindingConflict(b,'health','Digit1'),null);assert.equal(bindingConflict(b,'tile1','Mouse0')?.error!==undefined,true);
 assert.equal(bindingConflict(b,'slot2','Mouse1'),null);
});
test('Escape reserved for safe back action; unsupported modifiers/browser keys rejected',()=>{
 const b={...DEFAULT_BINDINGS};
 for(const code of ['Escape','Tab','Enter','F5','F11','F12','ControlLeft','AltLeft','MetaLeft','Mouse4'])assert.ok(bindingConflict(b,'center',code),code);
 assert.equal(bindingConflict(b,'menu','KeyQ'),null);
});
test('save/load custom settings; reset defaults; malformed storage safe',()=>{
 const st=storage(),b={...DEFAULT_BINDINGS,center:'KeyC',slot1:'Mouse1'};
 assert.equal(saveBindings(st,b),true);assert.deepEqual(loadBindings(st),b);
 assert.equal(saveBindings(st,DEFAULT_BINDINGS),true);assert.deepEqual(loadBindings(st),DEFAULT_BINDINGS);
 assert.deepEqual(loadBindings(storage('bad json')),DEFAULT_BINDINGS);
 assert.deepEqual(loadBindings(storage(JSON.stringify({center:'KeyW'}))),DEFAULT_BINDINGS);
 assert.deepEqual(loadBindings(storage(JSON.stringify({center:'KeyC',slot0:'invalid'}))),{...DEFAULT_BINDINGS,center:'KeyC'});
 const denied={getItem(){throw Error('disabled');},setItem(){throw Error('disabled');}};
 assert.deepEqual(loadBindings(denied),DEFAULT_BINDINGS);assert.equal(saveBindings(denied,b),false);
});
test('camera snaps to player, respecting zoom, viewport bounds and world edges',()=>{
 assert.deepEqual(centerCameraPosition({x:4000,y:4000},1000,600,1,8192),{x:3500,y:3700});
 assert.deepEqual(centerCameraPosition({x:4000,y:4000},1000,600,2,8192),{x:3750,y:3850});
 assert.deepEqual(centerCameraPosition({x:12,y:8180},1000,600,1,8192),{x:0,y:7592});
 assert.deepEqual(centerCameraPosition({x:50,y:50},1000,600,1,300),{x:0,y:0});
});
test('dynamic UI labels are readable for keys, arrows, mouse and modifiers',()=>{
 assert.equal(codeLabel('KeyQ'),'Q');assert.equal(codeLabel('Digit2'),'2');assert.equal(codeLabel('ShiftRight'),'R Shift');assert.equal(codeLabel('Mouse1'),'MMB');assert.equal(codeLabel('ArrowLeft'),'←');assert.equal(codeLabel('Space'),'Space');
});

test('Adventure Book defaults to J but existing custom J bindings are retained',()=>{
 const b=loadBindings(storage());assert.equal(b.adventure,'KeyJ');assert.equal(actionFor(b,'KeyJ',false),'adventure');
 const old={...DEFAULT_BINDINGS,center:'KeyJ'};delete old.adventure;
 const migrated=loadBindings(storage(JSON.stringify(old)));assert.equal(migrated.center,'KeyJ');assert.notEqual(migrated.adventure,'KeyJ');assert.equal(actionFor(migrated,migrated.adventure,false),'adventure');assert.equal(bindingConflict(migrated,'adventure',migrated.adventure),null);
 const custom={...DEFAULT_BINDINGS,adventure:'KeyB'};assert.equal(loadBindings(storage(JSON.stringify(custom))).adventure,'KeyB');
});
