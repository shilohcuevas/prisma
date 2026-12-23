import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './combat-fixture.js';
import {validateCourse} from '../lib/courses.js';
import {emptyTrialStore,readTrialStore,publishTrial,recordTrial,trialRankings} from '../lib/trials.js';
const at=(p,x,y)=>{p.x=(x+.5)*32;p.y=(y+.5)*32;p.input={x:0,y:0};};
function sample(){const size=32,tiles=Array.from({length:size},()=>Array(size).fill(0));tiles[5][6]=5;return {name:'Test course',size,tiles,start:{x:2,y:2},finish:{x:29,y:29},checkpoints:[{x:5,y:5}],gates:[{x:22,y:20,encounter:0}],encounters:[{kind:'arena',x:15,y:15,radius:3,waves:[[{species:'bunny',x:15,y:15}],[{species:'wolf',x:15,y:15}]]}]};}
function player(f,id,role='player'){
 const p=f.player(id,f.trialKeeper.x,f.trialKeeper.y);p.accountId=id;f.accounts[id]={role,username:id};const events=[];
 p.socket={join(){},leave(){},emit:(event,data)=>events.push({event,data})};return {p,events};
}
test('course checkpoints, unique linked gates and dash gaps validated',()=>{
 const c=sample();assert.equal(validateCourse(c).tiles[5][6],5);assert.equal(validateCourse(c).checkpoints.length,1);
 for(const change of [c=>c.gates[0].encounter=1,c=>c.checkpoints[0]=c.start,c=>c.checkpoints[0]={x:15,y:15},c=>c.gates[0]={x:15,y:15,encounter:0},c=>c.tiles[5][5]=5]){const v=sample();change(v);assert.throws(()=>validateCourse(v));}
});
test('publishing pins saved revision separately from drafts, and is editor-only',t=>{
 const f=fixture(t),{p}=player(f,'editor','editor'),{p:q}=player(f,'player');
 const saved=f.saveCourse(p,sample());assert.throws(()=>f.publishCourse(q,saved.id,1),/permission/);assert.equal(f.publicTrialMenu(q).length,0);
 assert.equal(f.publishCourse(p,saved.id,1).revision,1);
 const update=f.saveCourse(p,{...saved,name:'New layout'});assert.equal(update.revision,2);
 assert.equal(f.publicTrialMenu(q)[0].name,saved.name);assert.equal(f.readTrialStore().published[saved.id].revision,1);
 assert.throws(()=>f.publishCourse(p,saved.id,1),/changed/);assert.throws(()=>f.deleteCourse(p,saved.id,2),/Unpublish/);
 f.publishCourse(p,saved.id,2);assert.equal(f.publicTrialMenu(q)[0].revision,2);
 f.unpublishCourse(p,saved.id,2);assert.equal(f.publicTrialMenu(q).length,0);
});
test('ranked trial entry restricted to keeper; private countdown blocks movement/casts; separate instances',t=>{
 const f=fixture(t),{p}=player(f,'editor','editor'),{p:a}=player(f,'runnerA'),{p:b}=player(f,'runnerB');
 const c=f.saveCourse(p,sample());f.publishCourse(p,c.id,c.revision);
 at(a,10,10);assert.equal(f.enterCourseTrial(a,f.now(),c,true),null);
 a.x=f.trialKeeper.x;a.y=f.trialKeeper.y;
 const x=f.enterCourseTrial(a,f.now(),c,true),y=f.enterCourseTrial(b,f.now(),c,true);assert.ok(x&&y);assert.notEqual(x.id,y.id);
 a.input={x:1,y:0};const oldX=a.x;assert.equal(f.tryCastAbility(a,{slot:0,angle:0}),null);f.run(1000);assert.equal(a.x,oldX);assert.equal(x.wildlife.size,0);assert.equal(y.wildlife.size,0);
 f.run(2100);assert.ok(f.tryCastAbility(a,{slot:0,angle:0}));assert.equal(x.projectiles.length,1);assert.equal(y.projectiles.length,0);
});
test('checkpoints and sequential waves unlock gates, finish exactly once, preserve progression and rank',t=>{
 const f=fixture(t),{p:editor}=player(f,'editor','editor'),{p,events}=player(f,'runner');
 const c=f.saveCourse(editor,sample());f.publishCourse(editor,c.id,1);p.hp=62;const original=JSON.stringify(p.character);
 const ctx=f.enterCourseTrial(p,f.now(),c,true);f.run(3050);
 assert.equal(f.validPosition(22.5*32,20.5*32,ctx),false);
 at(p,29,29);f.step();assert.ok(ctx.active);
 at(p,5,5);f.step();assert.equal(ctx.trial.checkpoints[0],true);
 at(p,14,15);f.step();assert.equal(ctx.wildlife.size,1);assert.equal([...ctx.wildlife.values()][0].species,'bunny');
 let n=[...ctx.wildlife.values()][0];f.damageTarget(p,n,n.hp,true,'cleave');f.step();assert.equal(ctx.wildlife.size,1);assert.equal([...ctx.wildlife.values()][0].species,'wolf');
 n=[...ctx.wildlife.values()][0];f.damageTarget(p,n,n.hp,true,'cleave');f.step();assert.equal(ctx.trial.encounters[0].done,true);assert.equal(f.validPosition(22.5*32,20.5*32,ctx),true);
 at(p,29,29);f.step();assert.equal(ctx.active,false);assert.equal(p.hp,62);assert.equal(JSON.stringify(p.character),original);
 assert.equal(events.filter(e=>e.event==='trialResult').length,1);assert.equal(events.find(e=>e.event==='trialResult').data.saved,true);
 assert.ok(f.readTrialStore().records[c.id+':1'].runner>0);
});
test('practice, death and abandonment never create ranked records',t=>{
 const f=fixture(t),{p}=player(f,'editor','editor');const c=f.saveCourse(p,sample());f.publishCourse(p,c.id,1);
 let ctx=f.enterCourseTrial(p,f.now(),c,false);f.run(3050);ctx.trial.checkpoints[0]=true;ctx.trial.encounters[0].done=true;
 at(p,29,29);f.step();assert.equal(ctx.active,false);assert.deepEqual(f.readTrialStore().records,{});
 ctx=f.enterCourseTrial(p,f.now(),c,true);assert.ok(ctx);f.damageTarget(null,p,p.hp,false,null,ctx);assert.equal(ctx.active,false);assert.deepEqual(f.readTrialStore().records,{});
 ctx=f.enterCourseTrial(p,f.now(),c,true);assert.ok(ctx);f.exitPrivateInstance(p);assert.deepEqual(f.readTrialStore().records,{});
});
test('dash crosses gap only if it has a valid landing; walking and wall crossing remain blocked',t=>{
 const f=fixture(t),{p}=player(f,'editor','editor');const c=sample();c.tiles[5][8]=3;const saved=f.saveCourse(p,c),ctx=f.enterCourseTrial(p,f.now(),saved,false);f.run(3050);
 assert.equal(f.validPosition(6.5*32,5.5*32,ctx),false);
 at(p,5,5);const distance=f.safeDashDistance(p.x,p.y,1,0,128,ctx);
 assert.ok(distance>=64&&distance<96);f.executeAbility(p,'dash',0);f.run(300);assert.ok(p.x>7*32&&p.x<8*32-9);assert.equal(f.validPosition(p.x,p.y,ctx),true);
 at(p,5,5);assert.ok(f.safeDashDistance(p.x,p.y,1,0,32,ctx)<16);assert.equal(f.validPosition(p.x,p.y,ctx),true);
});
test('rankings keep personal best, ties and course revisions, survive store roundtrip',()=>{
 const c={...validateCourse(sample()),id:'course-12345678-1234-1234-1234-123456789abc',revision:1};
 let s=publishTrial(emptyTrialStore(),c);const accounts={a:{username:'Alice'},b:{username:'Bob'},c:{username:'Cora'}};
 for(const [id,time] of [['a',10000],['b',9000],['c',9000],['a',11000],['a',8000]])s=recordTrial(s,c,id,time).store;
 s=readTrialStore(JSON.parse(JSON.stringify(s)));assert.deepEqual(trialRankings(s,c,accounts,'a').top.map(x=>[x.username,x.ms,x.rank]),[['Alice',8000,1],['Bob',9000,2],['Cora',9000,2]]);
 const newer={...c,revision:2};s=publishTrial(s,newer);assert.equal(trialRankings(s,newer,accounts,'a').own,null);assert.equal(trialRankings(s,c,accounts,'a').own.ms,8000);
});
