import {createSampleCourse,COURSE_GAP_TILE} from './course-sample.js';
const colors=['#508b4b','#8b6744','#2877ad','#777b83','#225b31','#24213a'];
const names=['Grass','Dirt','Water','Stone','Trees','Dash gap'];
const species=['bunny','wolf','goblin','golem'];
const initials={bunny:'B',wolf:'W',goblin:'G',golem:'S'};
const toolsHelp={paint:'Drag across the map to paint the selected terrain. Protected markers and enemy tiles stay on land.',start:'Click an open land tile for the start marker.',finish:'Click an open land tile for the finish marker.',single:'Choose an enemy and radius, then click land to place a single encounter.',arena:'Click land to place an arena; configure its waves by selecting it.',select:'Click an encounter area to select it, or pick one from the list.',spawn:'Select an encounter and wave. Click land inside its area to place an enemy; click an existing arena enemy to remove it.',checkpoint:'Click an open land tile to add a required checkpoint; click it again to remove it.',gate:'Select an encounter, then click open land for a gate that opens when that encounter is cleared. Click a gate again to remove it.'};
const $=id=>document.getElementById(id);
const copy=v=>JSON.parse(JSON.stringify(v));
const same=(a,b)=>a?.x===b?.x&&a?.y===b?.y;
const inRegion=(p,e)=>Math.abs(p.x-e.x)<=e.radius&&Math.abs(p.y-e.y)<=e.radius;
const land=(c,p)=>!!p&&[0,1].includes(c.tiles[p.y]?.[p.x]);
function normalize(c){return {...c,checkpoints:c.checkpoints||[],gates:c.gates||[]};}
// Immediate authoring feedback; the server remains authoritative when saving/publishing.
export function courseEditorIssue(c){
 if(!c)return 'Load or create a course.';
 if(!c.name.trim()||c.name.trim().length>50)return 'Enter a course name (1–50 characters).';
 if(!land(c,c.start)||!land(c,c.finish)||same(c.start,c.finish))return 'Start and finish must be distinct walkable land tiles.';
 const marks=[c.start,c.finish,...(c.checkpoints||[])];
 if((c.checkpoints||[]).length>24)return 'There can be at most 24 checkpoints.';
 for(let i=0;i<marks.length;i++)if(!land(c,marks[i])||marks.slice(0,i).some(p=>same(p,marks[i])))return 'Checkpoints must be distinct walkable tiles, away from start and finish.';
 let total=0;
 for(let i=0;i<c.encounters.length;i++){
  const e=c.encounters[i],label='Encounter '+(i+1);
  if(!land(c,e)||!Number.isInteger(e.radius)||e.radius<1||e.radius>12||e.x-e.radius<0||e.y-e.radius<0||e.x+e.radius>=c.size||e.y+e.radius>=c.size)return label+': move the center or adjust the radius to fit the map.';
  if(marks.some(p=>inRegion(p,e)))return label+': move start, finish or checkpoints outside its area.';
  if(c.encounters.slice(0,i).some(o=>Math.abs(o.x-e.x)<=o.radius+e.radius&&Math.abs(o.y-e.y)<=o.radius+e.radius))return label+': encounter areas overlap.';
  for(let j=0;j<e.waves.length;j++){
   const w=e.waves[j];if(!w.length)return label+', wave '+(j+1)+': place at least one enemy.';
   for(let k=0;k<w.length;k++)if(!land(c,w[k])||!inRegion(w[k],e)||w.slice(0,k).some(p=>same(p,w[k])))return label+', wave '+(j+1)+': enemy tiles must be distinct land inside the area.';
   total+=w.length;
  }
 }
 if(total>96)return 'Course exceeds 96 total enemies.';
 const gates=c.gates||[];
 if(gates.length>24)return 'There can be at most 24 gates.';
 for(let i=0;i<gates.length;i++){
  const g=gates[i];
  if(!land(c,g)||!Number.isInteger(g.encounter)||!c.encounters[g.encounter]||marks.some(p=>same(p,g))||gates.slice(0,i).some(p=>same(p,g))||c.encounters.some(e=>e.waves.some(w=>w.some(p=>same(p,g)))))return 'Gate '+(i+1)+': choose distinct land outside other markers and enemies, linked to an encounter.';
 }
 return '';
}
export function initCourseEditor(socket,onOpen){
 const dialog=$('courseEditor'),canvas=$('courseCanvas'),ctx=canvas.getContext('2d');
 const status=$('courseStatus'),picker=$('coursePicker'),name=$('courseName'),size=$('courseSize'),mode=$('courseMode'),radius=$('courseRadius'),enemy=$('courseSpecies'),encounter=$('courseEncounter'),wave=$('courseWave'),zoom=$('courseZoom');
 let draft=null,dirty=false,busy=false,selected=-1,waveIndex=0,drag=null,list=[],generation=0,baseline='',undoStack=[],redoStack=[],nameEdit=false;
 const message=s=>status.textContent=s;
 const sendRequest=(event,data)=>new Promise((resolve,reject)=>socket.timeout(8000).emit(event,data,(err,res)=>err?reject(Error('Server did not respond.')):res?.ok?resolve(res.data):reject(Error(res?.error||'Request failed.'))));
 const writes=new Set(['courseSave','courseDelete','coursePublish','courseUnpublish']);
 async function request(event,data={}){const token=generation;try{return await sendRequest(event,data);}catch(e){if(writes.has(event)&&e.message==='Please wait before saving again.'){await new Promise(r=>setTimeout(r,550));if(token===generation)return sendRequest(event,data);}throw e;}}
 function option(v,label){return new Option(label,v);}
 function button(id,label,after){const b=document.createElement('button');b.id=id;b.type='button';b.textContent=label;after.insertAdjacentElement('afterend',b);return b;}
 // Extend the existing modal without replacing unrelated game markup.
 const sampleBtn=button('courseSample','Load example', $('courseNew'));
 const duplicateBtn=button('courseDuplicate','Duplicate draft', sampleBtn);
 const publishBtn=button('coursePublish','Publish saved', $('coursePreview'));
 const unpublishBtn=button('courseUnpublish','Unpublish saved', publishBtn);
 const fitBtn=button('courseFit','Fit map', zoom.parentElement);
 const undoBtn=button('courseUndo','Undo',fitBtn),redoBtn=button('courseRedo','Redo',undoBtn);
 undoBtn.title='Undo last edit (Ctrl+Z)';redoBtn.title='Redo last edit (Ctrl+Y or Ctrl+Shift+Z)';
 const help=document.createElement('p');help.className='courseHelp';mode.parentElement.insertAdjacentElement('afterend',help);
 const coord=document.createElement('span');coord.className='courseHelp';redoBtn.insertAdjacentElement('afterend',coord);
 const readiness=document.createElement('p');readiness.className='courseHelp';readiness.setAttribute('role','status');status.insertAdjacentElement('beforebegin',readiness);
 const legend=Array.from(dialog.querySelector('.courseMapWrap').previousElementSibling.children).find(el=>el!==coord&&el.className==='courseHelp');if(legend)legend.textContent='S = Start · F = Finish · C = Checkpoint · blue = Gate · striped = Dash gap · orange = Encounter';
 const bottomHelp=dialog.querySelector('.courseMapWrap').nextElementSibling;
 if(bottomHelp)bottomHelp.textContent='Build a course, save it, then preview a private unranked run. Publish a saved revision when you are ready for players to race it.';
 mode.append(option('checkpoint','Place/remove checkpoint'),option('gate','Place/remove gate'));
 zoom.min=1;zoom.step=1;name.placeholder='Give your trial a name';$('coursePreview').textContent='Preview / Save & preview';
 function updateActions(){
  const has=!!draft,e=draft?.encounters[selected],issue=courseEditorIssue(draft),published=list.find(c=>c.id===draft?.id)?.publishedRevision;picker.disabled=busy;size.disabled=busy;
  for(const id of ['courseSave','coursePreview','courseDelete','courseName','courseMode','courseTile','courseBrush','courseRadius','courseSpecies','courseEncounter','courseWave','courseAddWave','courseRemoveWave','courseRemoveEncounter'])$(id).disabled=busy||!has;
  $('courseSave').disabled=busy||!has||!dirty||!!issue;
  $('coursePreview').disabled=busy||!has||!!issue;$('coursePreview').textContent=dirty?'Save & preview':'Preview saved';
  $('courseDelete').disabled=busy||!draft?.id||dirty;
  publishBtn.disabled=busy||!draft?.id||dirty||!!issue;unpublishBtn.disabled=publishBtn.disabled||published===null;
  undoBtn.disabled=busy||!undoStack.length;redoBtn.disabled=busy||!redoStack.length;fitBtn.disabled=busy||!has;duplicateBtn.disabled=busy||!has;sampleBtn.disabled=busy;
  $('courseAddWave').disabled=busy||e?.kind!=='arena'||e.waves.length>=8;
  $('courseRemoveWave').disabled=busy||!e||e.waves.length<=1;$('courseRemoveEncounter').disabled=busy||!e;
  $('courseApplyRadius').disabled=busy||!e;
  $('courseLoad').disabled=busy||!picker.value;$('courseNew').disabled=busy;$('courseClose').disabled=busy;
  $('courseRevision').textContent=has?(draft.id?'Revision '+draft.revision:'New course')+(dirty?' · Unsaved changes':'')+(Number.isInteger(published)?' · Published r'+published:published===null?' · Unpublished':''):'No course loaded';
  help.textContent=toolsHelp[mode.value]||'';
  // Keep selected encounter and waves visible; show only terrain/brush or encounter radius/species as relevant.
  $('courseTile').parentElement.style.display=$('courseBrush').parentElement.style.display=mode.value==='paint'?'':'none';
  radius.parentElement.style.display=e||['single','arena'].includes(mode.value)?'':'none';$('courseApplyRadius').style.display=e?'':'none';
  enemy.parentElement.style.display=['single','arena','spawn'].includes(mode.value)?'':'none';
  readiness.textContent=has?(issue?'Before saving: '+issue:'Ready to '+(dirty?'save or preview.':'preview or publish.')):'Start with New course or Load example.';
  readiness.style.color=issue?'#ffd08b':'#a5f0d1';
 }
 function setDirty(){dirty=!draft?.id||JSON.stringify(draft)!==baseline;updateActions();}
 function snap(){return {course:copy(draft),selected,waveIndex};}
 function pushUndo(before=snap()){undoStack.push(before);if(undoStack.length>30)undoStack.shift();redoStack=[];}
 function restore(s){draft=s.course;selected=s.selected;waveIndex=s.waveIndex;name.value=draft.name;size.value=draft.size;nameEdit=false;setDirty();renderSelection();}
 function undo(){if(!draft||busy||!undoStack.length||drag)return;redoStack.push(snap());restore(undoStack.pop());message('Undid the last edit.');}
 function redo(){if(!draft||busy||!redoStack.length||drag)return;undoStack.push(snap());restore(redoStack.pop());message('Restored the last edit.');}
 undoBtn.onclick=undo;redoBtn.onclick=redo;
 dialog.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target.matches('input,textarea,[contenteditable]'))return;if(e.key.toLowerCase()==='z'||e.key.toLowerCase()==='y'){e.preventDefault();e.shiftKey||e.key.toLowerCase()==='y'?redo():undo();}});
 function confirmDiscard(){return !dirty||confirm('Discard unsaved course changes?');}
 function setList(items){list=items;picker.replaceChildren(option('','Choose saved course…'),...list.map(c=>option(c.id,c.name+' · r'+c.revision)));picker.value=draft?.id||'';updateActions();}
 picker.onchange=updateActions;
 function renderSelection(){
  encounter.replaceChildren(option('-1','Select encounter…'),...(draft?.encounters||[]).map((e,i)=>option(String(i),(i+1)+'. '+(e.kind==='arena'?'Arena':'Single')+' ('+e.x+', '+e.y+')')));
  encounter.value=String(selected);const e=draft?.encounters[selected];
  wave.replaceChildren(...(e?.waves||[]).map((w,i)=>option(String(i),'Wave '+(i+1)+' · '+w.length+' enemies')));
  if(e){waveIndex=Math.max(0,Math.min(waveIndex,e.waves.length-1));wave.value=String(waveIndex);radius.value=e.radius;}
  $('courseWaveDetails').textContent=e?e.waves[waveIndex].map(n=>n.species+' ('+n.x+', '+n.y+')').join(' · ')||'No enemy tiles placed.':'Select or place an encounter.';
  updateActions();draw();
 }
 function install(c){draft=normalize(c);baseline=draft.id?JSON.stringify(draft):'';dirty=!draft.id;selected=-1;waveIndex=0;undoStack=[];redoStack=[];nameEdit=false;name.value=draft.name;size.value=draft.size;picker.value=draft.id||'';renderSelection();}
 function fit(){if(!draft)return;const wrap=canvas.parentElement;const scale=Math.max(1,Math.min(Number(zoom.max),Math.floor(Math.min((wrap.clientWidth-8)/draft.size,(window.innerHeight*.59)/draft.size))));zoom.value=scale;draw();wrap.scrollTo(0,0);}
 fitBtn.onclick=fit;
 function draw(){
  if(!draft){canvas.width=canvas.height=1;canvas.style.width=canvas.style.height='1px';return;}
  const step=12,n=draft.size;if(canvas.width!==n*step||canvas.height!==n*step)canvas.width=canvas.height=n*step;
  const scale=Number(zoom.value);canvas.style.width=canvas.style.height=n*scale+'px';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const tile=draft.tiles[y][x];ctx.fillStyle=colors[tile];ctx.fillRect(x*step,y*step,step,step);
   if(tile===COURSE_GAP_TILE){ctx.strokeStyle='#a889d7';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x*step+1,y*step+step-1);ctx.lineTo(x*step+step-1,y*step+1);ctx.stroke();}
  }
  if(scale>=5){ctx.strokeStyle='#0003';ctx.lineWidth=.45;ctx.beginPath();for(let i=0;i<=n;i++){ctx.moveTo(i*step,0);ctx.lineTo(i*step,n*step);ctx.moveTo(0,i*step);ctx.lineTo(n*step,i*step);}ctx.stroke();}
  function marker(p,label,color){ctx.fillStyle=color;ctx.fillRect(p.x*step+1,p.y*step+1,step-2,step-2);ctx.font='bold 9px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#111';ctx.fillText(label,(p.x+.5)*step,(p.y+.5)*step);}
  draft.encounters.forEach((e,i)=>{ctx.fillStyle=i===selected?'#f2bd5550':'#f2bd5522';ctx.fillRect((e.x-e.radius)*step,(e.y-e.radius)*step,(2*e.radius+1)*step,(2*e.radius+1)*step);ctx.strokeStyle=i===selected?'#ffdc75':'#d8a75f';ctx.lineWidth=i===selected?2:1;ctx.strokeRect((e.x-e.radius)*step,(e.y-e.radius)*step,(2*e.radius+1)*step,(2*e.radius+1)*step);marker(e,String(i+1),'#ffd26e');for(const p of e.waves[i===selected?waveIndex:0]||[])marker(p,initials[p.species],'#f8ae86');});
  draft.gates.forEach(g=>marker(g,String(g.encounter+1),'#7ac8f7'));
  draft.checkpoints.forEach(p=>marker(p,'C','#bb99f0'));
  marker(draft.start,'S','#a5f0d1');marker(draft.finish,'F','#f5f5fa');
 }
 async function act(fn){if(busy)return;const token=generation;busy=true;updateActions();try{await fn(token);}catch(e){if(token===generation)message(e.message);}finally{if(token===generation){busy=false;updateActions();}}}
 async function refresh(token){const items=await request('courseList');if(token===generation)setList(items);}
 async function save(token){const c=await request('courseSave',draft);if(token!==generation)return false;install(c);setList([...list.filter(item=>item.id!==c.id),{...list.find(item=>item.id===c.id),id:c.id,name:c.name,revision:c.revision}]);message('Saved revision '+c.revision+'.');return true;}
 function open(){if(dialog.open)return;generation++;draft=null;dirty=false;selected=-1;busy=false;list=[];undoStack=[];redoStack=[];picker.replaceChildren(option('','Choose saved course…'));name.value='';message('Create a new course, load an example or choose a saved course.');renderSelection();onOpen();dialog.showModal();act(refresh);}
 function close(force=false){if(!dialog.open)return;if(!force&&(busy||!confirmDiscard()))return;generation++;busy=false;drag=null;dialog.close();draft=null;dirty=false;undoStack=[];redoStack=[];}
 $('courseClose').onclick=()=>close();dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 $('courseNew').onclick=()=>{if(!confirmDiscard())return;const n=Number(size.value);if(!Number.isInteger(n)||n<16||n>128){message('Choose 16–128 tiles.');return;}const tiles=Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>x===0||y===0||x===n-1||y===n-1?3:0));install({name:'New trial',size:n,tiles,start:{x:2,y:Math.floor(n/2)},finish:{x:n-3,y:Math.floor(n/2)},encounters:[]});mode.value='paint';updateActions();fit();message('Paint terrain and place markers. Save when ready.');};
 sampleBtn.onclick=()=>{if(!confirmDiscard())return;install(createSampleCourse());mode.value='paint';updateActions();fit();message('An editable example is loaded. It has not been saved or published. Try the Dash shortcut, bypass, checkpoints, all four enemy types and final gate.');};
 duplicateBtn.onclick=()=>{if(!draft)return;const c=copy(draft);delete c.id;delete c.revision;c.name=c.name.slice(0,43)+' (copy)';install(c);message('New independent draft. The original saved course is unchanged.');};
 $('courseLoad').onclick=()=>{if(!picker.value||!confirmDiscard())return;const id=picker.value;act(async token=>{const c=await request('courseGet',{id});if(token===generation){install(c);fit();message('Course loaded.');}});};
 $('courseSave').onclick=()=>act(async token=>{if(await save(token))await refresh(token);});
 $('courseDelete').onclick=()=>{if(!draft?.id||!confirm('Delete '+draft.name+'? This removes the saved course template.'))return;act(async token=>{await request('courseDelete',{id:draft.id,revision:draft.revision});if(token!==generation)return;draft=null;dirty=false;selected=-1;undoStack=[];redoStack=[];name.value='';renderSelection();message('Course deleted.');await refresh(token);});};
 $('coursePreview').onclick=()=>act(async token=>{if(dirty&&!await save(token))return;if(!draft?.id)return;await request('coursePreview',{id:draft.id,revision:draft.revision});if(token===generation)close(true);});
 publishBtn.onclick=()=>{if(!draft?.id||dirty||!confirm('Publish '+draft.name+' revision '+draft.revision+' for ranked players?'))return;act(async token=>{await request('coursePublish',{id:draft.id,revision:draft.revision});if(token===generation){message('Published revision '+draft.revision+' for ranked attempts.');await refresh(token);}});};
 unpublishBtn.onclick=()=>{if(!draft?.id||dirty||!confirm('Unpublish '+draft.name+' from ranked play?'))return;act(async token=>{await request('courseUnpublish',{id:draft.id,revision:draft.revision});if(token===generation){message('Course unpublished from ranked play.');await refresh(token);}});};
 name.onfocus=()=>nameEdit=false;name.onblur=()=>nameEdit=false;
 name.oninput=()=>{if(draft){if(!nameEdit){pushUndo();nameEdit=true;}draft.name=name.value;setDirty();}};
 zoom.oninput=draw;mode.onchange=updateActions;
 encounter.onchange=()=>{selected=Number(encounter.value);waveIndex=0;renderSelection();};
 wave.onchange=()=>{waveIndex=Number(wave.value);renderSelection();};
 $('courseAddWave').onclick=()=>{const e=draft.encounters[selected];if(e?.kind==='arena'&&e.waves.length<8){pushUndo();e.waves.push([]);waveIndex=e.waves.length-1;mode.value='spawn';setDirty();renderSelection();message('Place at least one enemy in the new wave.');}};
 $('courseRemoveWave').onclick=()=>{const e=draft.encounters[selected];if(e?.waves.length>1&&confirm('Remove this wave?')){pushUndo();e.waves.splice(waveIndex,1);waveIndex=Math.max(0,waveIndex-1);setDirty();renderSelection();}};
 $('courseRemoveEncounter').onclick=()=>{if(selected>=0&&confirm('Remove selected encounter, its waves and any linked gates?')){pushUndo();draft.encounters.splice(selected,1);draft.gates=draft.gates.filter(g=>g.encounter!==selected).map(g=>({...g,encounter:g.encounter>selected?g.encounter-1:g.encounter}));selected=-1;waveIndex=0;setDirty();renderSelection();}};
 function areaIssue(e,ignore=-1){if(!land(draft,e)||e.x-e.radius<0||e.y-e.radius<0||e.x+e.radius>=draft.size||e.y+e.radius>=draft.size)return 'Choose a land center with enough room for this radius.';if([draft.start,draft.finish,...draft.checkpoints].some(p=>inRegion(p,e)))return 'Keep start, finish and checkpoints outside encounter areas.';if(draft.encounters.some((o,i)=>i!==ignore&&Math.abs(o.x-e.x)<=o.radius+e.radius&&Math.abs(o.y-e.y)<=o.radius+e.radius))return 'Encounter areas cannot overlap.';if(e.waves?.some(w=>w.some(p=>!inRegion(p,e))))return 'The new radius must contain all enemies.';return '';}
 $('courseApplyRadius').onclick=()=>{const e=draft?.encounters[selected],r=Number(radius.value);if(!e||!Number.isInteger(r)||r<1||r>12){message('Select an encounter and use radius 1–12.');return;}const issue=areaIssue({...e,radius:r},selected);if(issue){message(issue);return;}pushUndo();e.radius=r;setDirty();renderSelection();};
 $('courseTile').replaceChildren(...names.map((n,i)=>option(i,n)));
 enemy.replaceChildren(...species.map(n=>option(n,n[0].toUpperCase()+n.slice(1))));
 function tileAt(e){const r=canvas.getBoundingClientRect();return {x:Math.floor((e.clientX-r.left)/r.width*draft.size),y:Math.floor((e.clientY-r.top)/r.height*draft.size)};}
 const inside=p=>p.x>=0&&p.y>=0&&p.x<draft.size&&p.y<draft.size;
 const protectedPoint=p=>[draft.start,draft.finish,...draft.checkpoints,...draft.gates,...draft.encounters].some(q=>same(p,q))||draft.encounters.some(e=>e.waves.some(w=>w.some(q=>same(p,q))));
 function paint(p){const half=(Number($('courseBrush').value)-1)/2,tile=Number($('courseTile').value);let changed=false;for(let dy=-half;dy<=half;dy++)for(let dx=-half;dx<=half;dx++){const x=p.x+dx,y=p.y+dy;if(!inside({x,y})||draft.tiles[y][x]===tile)continue;if(tile>1&&protectedPoint({x,y})){message('Protected marker/enemy tiles stay on walkable land.');continue;}draft.tiles[y][x]=tile;changed=true;}return changed;}
 function markerIssue(p,ignore){if(!land(draft,p))return 'Choose a grass or dirt tile.';if([draft.start,draft.finish].some((q,i)=>ignore!==(i===0?'start':'finish')&&same(q,p))||draft.checkpoints.some(q=>same(q,p))||draft.gates.some(q=>same(q,p)))return 'Choose an unoccupied marker tile.';if(draft.encounters.some(e=>inRegion(p,e)))return 'Place markers outside encounter areas.';return '';}
 function click(p){
  if(!inside(p))return;
  if(mode.value==='start'||mode.value==='finish'){const issue=markerIssue(p,mode.value);if(issue){message(issue);return;}if(same(draft[mode.value],p))return;pushUndo();draft[mode.value]=p;setDirty();draw();return;}
  if(mode.value==='checkpoint'){const i=draft.checkpoints.findIndex(q=>same(q,p));if(i>=0){pushUndo();draft.checkpoints.splice(i,1);}else{const issue=markerIssue(p);if(issue){message(issue);return;}if(draft.checkpoints.length>=24){message('Maximum 24 checkpoints.');return;}pushUndo();draft.checkpoints.push(p);}setDirty();draw();return;}
  if(mode.value==='gate'){const i=draft.gates.findIndex(q=>same(q,p));if(i>=0){pushUndo();draft.gates.splice(i,1);}else{if(!draft.encounters[selected]){message('Select an encounter before placing its gate.');return;}if(!land(draft,p)||protectedPoint(p)){message('Choose an unoccupied walkable tile for the gate.');return;}if(draft.gates.length>=24){message('Maximum 24 gates.');return;}pushUndo();draft.gates.push({...p,encounter:selected});}setDirty();draw();return;}
  if(mode.value==='single'||mode.value==='arena'){
   if(draft.encounters.length>=24){message('Maximum 24 encounters.');return;}const r=Number(radius.value);
   if(!Number.isInteger(r)||r<1||r>12){message('Radius must be 1–12.');return;}
   const e={...p,kind:mode.value,radius:r,waves:[[ {...p,species:enemy.value} ]]};const issue=areaIssue(e);if(issue||draft.gates.some(q=>same(q,p))){message(issue||'Choose a tile without a gate.');return;}
   pushUndo();draft.encounters.push(e);selected=draft.encounters.length-1;waveIndex=0;mode.value='spawn';setDirty();renderSelection();return;
  }
  if(mode.value==='select'){selected=draft.encounters.findIndex(e=>inRegion(p,e));waveIndex=0;renderSelection();return;}
  if(mode.value==='spawn'){
   const e=draft.encounters[selected];if(!e){message('Select an encounter first.');return;}if(!inRegion(p,e)||!land(draft,p)||draft.gates.some(g=>same(g,p))){message('Place enemies on unoccupied land within the selected encounter area.');return;}
   const w=e.waves[waveIndex],i=w.findIndex(n=>same(n,p));if(e.kind!=='single'&&i<0&&w.length>=12){message('Maximum 12 enemies per wave.');return;}pushUndo();
   if(e.kind==='single'){w.splice(0,w.length,{...p,species:enemy.value});}else if(i>=0){w.splice(i,1);}else w.push({...p,species:enemy.value});
   setDirty();renderSelection();
  }
 }
 function strokeChanged(changed){if(!changed)return;if(!drag.changed){pushUndo(drag.before);drag.changed=true;}setDirty();draw();}
 canvas.addEventListener('pointerdown',e=>{if(!draft||busy||e.button!==0)return;e.preventDefault();const p=tileAt(e);if(!inside(p))return;if(mode.value==='paint'){canvas.setPointerCapture(e.pointerId);drag={last:p,before:snap(),changed:false};strokeChanged(paint(p));}else click(p);});
 canvas.addEventListener('pointermove',e=>{if(!draft||busy)return;const p=tileAt(e);coord.textContent=inside(p)?'Tile '+p.x+', '+p.y+' · '+names[draft.tiles[p.y][p.x]]:'';if(!drag||mode.value!=='paint')return;const dx=p.x-drag.last.x,dy=p.y-drag.last.y,n=Math.min(256,Math.max(Math.abs(dx),Math.abs(dy)));if(!inside(p)||!n)return;let changed=false;for(let i=1;i<=n;i++)changed=paint({x:Math.round(drag.last.x+dx*i/n),y:Math.round(drag.last.y+dy*i/n)})||changed;drag.last=p;strokeChanged(changed);});
 canvas.addEventListener('pointerleave',()=>coord.textContent='');
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>drag=null);
 return {open,close,isOpen:()=>dialog.open};
}
