import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCourse,readCourseStore} from '../lib/courses.js';
import {fixture} from './combat-fixture.js';
function sample(){
 const size=32;return {name:'Trial',size,tiles:Array.from({length:size},()=>Array(size).fill(0)),start:{x:2,y:2},finish:{x:29,y:29},encounters:[
  {kind:'single',x:8,y:8,radius:2,waves:[[{species:'wolf',x:8,y:8}]]},
  {kind:'arena',x:20,y:20,radius:3,waves:[[{species:'bunny',x:19,y:20},{species:'goblin',x:21,y:20}],[{species:'golem',x:20,y:20}]]}
 ]};
}
function editor(f,id='editor',role='editor'){const p=f.player(id,3200,3200);p.accountId=id;f.accounts[id]={role};return p;}
test('course validation normalizes fields and preserves sequential waves',()=>{
 const c=sample();c.name='  Trial  ';c.extra='ignored';const v=validateCourse(c);assert.equal(v.name,'Trial');assert.equal(v.extra,undefined);assert.equal(v.encounters[1].waves.length,2);assert.notEqual(v.tiles,c.tiles);
});
test('invalid terrain, markers, overlapping encounter areas and wave spawns rejected',()=>{
 for(const mutate of [
  c=>c.tiles[0][0]=6,c=>c.start=c.finish,c=>c.tiles[2][2]=3,c=>c.encounters[1].x=8,c=>c.encounters[0].radius=12,
  c=>c.encounters[1].waves[0][1].x=19,c=>c.encounters[1].waves[1][0].species='invalid',c=>c.encounters[1].waves[1][0].x=2,
  c=>c.encounters[0].waves.push([]),c=>c.encounters[1].waves[0]=[],c=>c.tiles[20][19]=2
 ]){const c=sample();mutate(c);assert.throws(()=>validateCourse(c));}
});
test('course writes are permission gated, revisioned, independent and persisted',t=>{
 const f=fixture(t),p=editor(f),q=editor(f,'player','player');const c=sample();
 assert.throws(()=>f.courseList(q),/permission/);assert.throws(()=>f.saveCourse(q,c),/permission/);
 const saved=f.saveCourse(p,c);assert.equal(saved.revision,1);assert.equal(f.courseList(p).length,1);
 assert.equal(f.getCourse(p,saved.id).name,'Trial');assert.throws(()=>f.getCourse(q,saved.id),/permission/);
 const updated=f.saveCourse(p,{...saved,name:'Updated'});assert.equal(updated.revision,2);
 assert.throws(()=>f.saveCourse(p,saved),/changed/);assert.throws(()=>f.deleteCourse(p,saved.id,1),/changed/);
 assert.equal(f.readCourses()[saved.id].name,'Updated');assert.equal(readCourseStore(f.readCourses())[saved.id].revision,2);
 assert.equal(f.world.tiles[2][2],0);assert.equal(f.deleteCourse(p,saved.id,2),true);assert.equal(f.courseList(p).length,0);
});
test('saved preview uses copied course terrain, start and first waves only',t=>{
 const f=fixture(t),p=editor(f);const c=sample();c.tiles[5][5]=3;const saved=f.saveCourse(p,c);
 const original=JSON.stringify(p.character),ctx=f.enterPrivatePreview(p,f.now(),saved);
 assert.ok(ctx);assert.equal(ctx.world.size,32);assert.equal(p.x,2.5*32);assert.equal(ctx.world.tiles[5][5],3);assert.equal(f.world.tiles[5][5],0);
 assert.equal(ctx.wildlife.size,3);assert.ok(![...ctx.wildlife.values()].some(n=>n.species==='golem'));
 assert.throws(()=>f.saveCourse(p,saved),/permission/);
 for(const n of [...ctx.wildlife.values()])f.damageTarget(p,n,n.hp,true,'cleave');
 assert.equal(JSON.stringify(p.character),original);assert.equal(ctx.wildlife.size,0);
 ctx.world.tiles[5][5]=1;f.exitPrivateInstance(p);assert.equal(f.getCourse(p,saved.id).tiles[5][5],3);
});
test('active previews pin a course revision while another editor updates it',t=>{
 const f=fixture(t),p=editor(f),q=editor(f,'other');const saved=f.saveCourse(p,sample());const ctx=f.enterPrivatePreview(p,f.now(),saved);
 const next=f.saveCourse(q,{...saved,name:'New'});assert.equal(next.revision,2);assert.equal(ctx.course.revision,1);assert.equal(ctx.course.name,'Trial');
 f.deleteCourse(q,next.id,next.revision);assert.equal(ctx.course.name,'Trial');assert.equal(ctx.active,true);
});
test('multiple course templates and count limit',t=>{
 const f=fixture(t),p=editor(f);for(let i=0;i<8;i++)f.saveCourse(p,{...sample(),name:'Course '+i});assert.equal(f.courseList(p).length,8);assert.throws(()=>f.saveCourse(p,sample()),/limit/);
});
