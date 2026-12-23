import test from 'node:test';
import assert from 'node:assert/strict';
import {createSampleCourse,COURSE_GAP_TILE} from '../public/course-sample.js';
import {courseEditorIssue} from '../public/course-editor.js';
import {validateCourse} from '../lib/courses.js';
function reachable(c,openGates=false){
 const points=[c.start],seen=new Set([`${c.start.x},${c.start.y}`]);
 for(let i=0;i<points.length;i++){
  const p=points[i];for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const x=p.x+dx,y=p.y+dy,k=`${x},${y}`;
   if(seen.has(k)||![0,1].includes(c.tiles[y]?.[x])||!openGates&&c.gates.some(g=>g.x===x&&g.y===y))continue;
   seen.add(k);points.push({x,y});
  }
 }
 return p=>seen.has(`${p.x},${p.y}`);
}
test('example is an independent editable draft accepted by server and live editor validation',()=>{
 const a=createSampleCourse(),b=createSampleCourse();
 assert.equal(a.id,undefined);assert.equal(a.revision,undefined);
 assert.equal(courseEditorIssue(a),'');assert.deepEqual(validateCourse(a),a);
 assert.equal(a.tiles[16][10],COURSE_GAP_TILE);
 assert.deepEqual(a.encounters.flatMap(e=>e.waves.flat().map(n=>n.species)),['bunny','wolf','goblin','golem']);
 assert.equal(a.encounters[2].waves.length,2);
 a.tiles[0][0]=0;a.encounters[0].waves[0][0].species='golem';assert.equal(b.tiles[0][0],3);assert.equal(b.encounters[0].waves[0][0].species,'bunny');
});
test('example has a walking bypass and a gate blocking the finish until opened',()=>{
 const c=createSampleCourse(),walk=reachable(c);
 assert.ok(c.checkpoints.every(walk));assert.ok(c.encounters.every(e=>e.waves.flat().every(walk)));
 assert.equal(walk(c.finish),false);assert.equal(reachable(c,true)(c.finish),true);
 assert.equal(c.gates[0].encounter,2);
});
test('editor explains invalid markers, overlapping regions, empty waves and gates before save',()=>{
 for(const [mutate,expected] of [
  [c=>c.start=c.finish,/Start and finish/],
  [c=>c.checkpoints[0]={...c.encounters[1]},/outside its area/],
  [c=>c.encounters[2].radius=12,/fit the map/],
  [c=>c.encounters[2].waves[1]=[],/place at least one enemy/],
  [c=>c.gates[0].encounter=99,/Gate 1/],
  [c=>c.gates[0]={...c.start,encounter:2},/Gate 1/],
 ]){const c=createSampleCourse();mutate(c);assert.match(courseEditorIssue(c),expected);assert.throws(()=>validateCourse(c));}
});

// Light DOM/socket harness verifies the event paths without claiming visual/browser acceptance.
import {initCourseEditor} from '../public/course-editor.js';
function uiFixture(t){
 const ids=new Map(),noop=()=>{};
 class El{
  constructor(tag='div',id=''){this.tag=tag;this.id=id;this.children=[];this.style={};this.value='';this.textContent='';this.disabled=false;this.events={};this.open=false;if(id)ids.set(id,this);}
  set id(value){this._id=value;if(value)ids.set(value,this);}get id(){return this._id;}
  append(...items){for(const item of items){item.parentElement=this;this.children.push(item);}}
  replaceChildren(...items){this.children=[];this.append(...items);if(this.tag==='select')this.value=String(items[0]?.value??'');}
  insertAdjacentElement(pos,el){const parent=this.parentElement,i=parent.children.indexOf(this)+(pos==='afterend'?1:0);parent.children.splice(i,0,el);el.parentElement=parent;return el;}
  get previousElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)-1];}
  get nextElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)+1];}
  querySelector(sel){const name=sel.slice(1);for(const child of this.children){if(child.className===name)return child;const found=child.querySelector(sel);if(found)return found;}return null;}
  addEventListener(event,listener){(this.events[event]??=[]).push(listener);}
  dispatch(event,extra={}){const e={target:this,preventDefault:noop,...extra};this['on'+event]?.(e);for(const fn of this.events[event]||[])fn(e);}
  click(){if(!this.disabled)this.dispatch('click');}
  focus(){this.dispatch('focus');}
  setAttribute(){}showModal(){this.open=true;}close(){this.open=false;}scrollTo(){}
  matches(){return this.tag==='input';}
  getContext(){return {fillRect:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,strokeRect:noop,fillText:noop};}
  getBoundingClientRect(){return {left:0,top:0,width:Number.parseFloat(this.style.width)||320,height:Number.parseFloat(this.style.height)||320};}
  setPointerCapture(){}
 }
 const make=(parent,tag,id,value)=>{const el=new El(tag,id);if(value!==undefined)el.value=value;parent.append(el);return el;};
 const root=new El(),dialog=make(root,'dialog','courseEditor'),row=make(dialog,'div','');
 for(const id of ['courseClose','courseLoad','courseNew','courseSave','coursePreview','courseDelete','courseRevision'])make(row,'button',id);
 make(row,'select','coursePicker');make(row,'input','courseSize','64');make(row,'input','courseName');
 const grid=make(dialog,'div',''),aside=make(grid,'aside',''),mapCol=make(grid,'div','');
 for(const [tag,id,value] of [['select','courseMode','paint'],['select','courseTile','0'],['select','courseBrush','1'],['input','courseRadius','4'],['select','courseSpecies','bunny'],['select','courseEncounter'],['select','courseWave']])make(make(aside,'label',''),tag,id,value);
 for(const id of ['courseApplyRadius','courseAddWave','courseRemoveWave','courseRemoveEncounter','courseWaveDetails'])make(aside,'button',id);
 const mapRow=make(mapCol,'div',''),zoom=make(make(mapRow,'label',''),'input','courseZoom','10');zoom.max=24;
 make(mapRow,'span','').className='courseHelp';const wrap=make(mapCol,'div','');wrap.className='courseMapWrap';wrap.clientWidth=640;
 make(wrap,'canvas','courseCanvas');make(mapCol,'p','').className='courseHelp';make(dialog,'p','courseStatus');
 const previous={document:globalThis.document,Option:globalThis.Option,window:globalThis.window,confirm:globalThis.confirm};
 globalThis.document={getElementById:id=>ids.get(id),createElement:tag=>new El(tag)};globalThis.Option=class extends El{constructor(label,value){super('option');this.textContent=label;this.value=String(value);}};
 globalThis.window={innerHeight:960};globalThis.confirm=()=>true;t.after(()=>{for(const [k,v] of Object.entries(previous))if(v===undefined)delete globalThis[k];else globalThis[k]=v;});
 const saves=new Map(),calls=[];const socket={timeout(){return this;},emit(event,data,cb){calls.push([event,structuredClone(data)]);let result={};if(event==='courseList')result=[...saves.values()].map(({id,name,revision})=>({id,name,revision}));if(event==='courseSave'){result={...structuredClone(data),id:data.id||'draft-1',revision:(data.revision||0)+1};saves.set(result.id,result);}if(event==='courseGet')result=saves.get(data.id);queueMicrotask(()=>cb(null,{ok:true,data:result}));}};
 return {get:id=>ids.get(id),saves,calls,editor:initCourseEditor(socket,noop),wait:()=>new Promise(r=>setImmediate(r))};
}
test('editor event flow: example, undo, gate reindex, saved publication, save-and-preview and picker load',async t=>{
 const f=uiFixture(t),$=f.get;f.editor.open();await f.wait();
 $('courseSample').click();assert.equal($('courseName').value,"Homeboy's First Trial");assert.equal($('coursePreview').textContent,'Save & preview');assert.equal($('courseSave').disabled,false);
 const name=$('courseName');name.focus();name.value='Changed';name.dispatch('input');$('courseUndo').click();assert.equal(name.value,"Homeboy's First Trial");$('courseRedo').click();assert.equal(name.value,'Changed');$('courseUndo').click();
 $('courseEncounter').value='0';$('courseEncounter').dispatch('change');$('courseRemoveEncounter').click();assert.equal($('courseSave').disabled,false);$('courseUndo').click();
 $('courseSave').click();await f.wait();const saved=f.saves.get('draft-1');assert.equal(saved.encounters.length,3);assert.equal(saved.gates[0].encounter,2);assert.equal($('coursePublish').disabled,false);
 $('coursePublish').click();await f.wait();assert.ok(f.calls.some(([event])=>event==='coursePublish'));$('courseUnpublish').click();await f.wait();assert.ok(f.calls.some(([event])=>event==='courseUnpublish'));
 name.focus();name.value='Edited after save';name.dispatch('input');assert.equal($('coursePublish').disabled,true);$('coursePreview').click();await f.wait();assert.equal(f.editor.isOpen(),false);assert.equal(f.saves.get('draft-1').name,'Edited after save');assert.equal(f.calls.at(-1)[0],'coursePreview');
 f.editor.open();await f.wait();$('coursePicker').value='draft-1';$('coursePicker').dispatch('change');assert.equal($('courseLoad').disabled,false);$('courseLoad').click();await f.wait();assert.equal(name.value,'Edited after save');
});
