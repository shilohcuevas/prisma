const colors=['#508b4b','#8b6744','#2877ad','#777b83','#225b31'];
const names=['Grass','Dirt','Water','Stone','Trees'];
const species=['bunny','wolf','goblin','golem'];
const initials={bunny:'B',wolf:'W',goblin:'G',golem:'S'};
const $=id=>document.getElementById(id);
export function initCourseEditor(socket,onOpen){
 const dialog=$('courseEditor'),canvas=$('courseCanvas'),ctx=canvas.getContext('2d');
 const status=$('courseStatus'),picker=$('coursePicker'),name=$('courseName'),size=$('courseSize'),mode=$('courseMode'),radius=$('courseRadius'),enemy=$('courseSpecies'),encounter=$('courseEncounter'),wave=$('courseWave');
 let draft=null,dirty=false,busy=false,selected=-1,waveIndex=0,drag=null,list=[],generation=0;
 const message=s=>status.textContent=s;
 const request=(event,data={})=>new Promise((resolve,reject)=>socket.timeout(8000).emit(event,data,(err,res)=>err?reject(Error('Server did not respond.')):res?.ok?resolve(res.data):reject(Error(res?.error||'Request failed.'))));
 function option(v,label){return new Option(label,v);}
 function updateActions(){
  const has=!!draft,e=draft?.encounters[selected];picker.disabled=busy;size.disabled=busy;$('courseApplyRadius').disabled=busy||!e;
  for(const id of ['courseSave','coursePreview','courseDelete','courseName','courseMode','courseTile','courseBrush','courseRadius','courseSpecies','courseEncounter','courseWave','courseAddWave','courseRemoveWave','courseRemoveEncounter'])$(id).disabled=busy||!has;
  $('coursePreview').disabled=busy||!draft?.id||dirty;$('courseDelete').disabled=busy||!draft?.id||dirty;
  $('courseAddWave').disabled=busy||e?.kind!=='arena'||e.waves.length>=8;
  $('courseRemoveWave').disabled=busy||!e||e.waves.length<=1;$('courseRemoveEncounter').disabled=busy||!e;
  $('courseLoad').disabled=busy||!picker.value;$('courseNew').disabled=busy;$('courseClose').disabled=busy;
  $('courseRevision').textContent=has?(draft.id?'Revision '+draft.revision:'New course')+(dirty?' · Unsaved changes':''):'No course loaded';
 }
 function setDirty(){dirty=true;updateActions();}
 function confirmDiscard(){return !dirty||confirm('Discard unsaved course changes?');}
 function setList(items){list=items;picker.replaceChildren(option('','Choose saved course…'),...list.map(c=>option(c.id,c.name+' · r'+c.revision)));picker.value=draft?.id||'';updateActions();}
 function renderSelection(){
  encounter.replaceChildren(option('-1','Select encounter…'),...(draft?.encounters||[]).map((e,i)=>option(String(i),(i+1)+'. '+(e.kind==='arena'?'Arena':'Single')+' ('+e.x+', '+e.y+')')));
  encounter.value=String(selected);const e=draft?.encounters[selected];
  wave.replaceChildren(...(e?.waves||[]).map((w,i)=>option(String(i),'Wave '+(i+1)+' · '+w.length+' enemies')));
  if(e){waveIndex=Math.max(0,Math.min(waveIndex,e.waves.length-1));wave.value=String(waveIndex);radius.value=e.radius;}
  $('courseWaveDetails').textContent=e?e.waves[waveIndex].map(n=>n.species+' ('+n.x+', '+n.y+')').join(' · ')||'No enemy tiles placed.':'Select or place an encounter.';
  updateActions();draw();
 }
 function install(c){draft=c;dirty=false;selected=-1;waveIndex=0;name.value=c.name;size.value=c.size;picker.value=c.id||'';renderSelection();}
 function draw(){
  if(!draft){canvas.width=canvas.height=1;return;}
  const step=12,n=draft.size;canvas.width=canvas.height=n*step;
  const scale=Number($('courseZoom').value);canvas.style.width=canvas.style.height=n*scale+'px';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){ctx.fillStyle=colors[draft.tiles[y][x]];ctx.fillRect(x*step,y*step,step,step);}
  ctx.strokeStyle='#0003';ctx.lineWidth=.45;ctx.beginPath();for(let i=0;i<=n;i++){ctx.moveTo(i*step,0);ctx.lineTo(i*step,n*step);ctx.moveTo(0,i*step);ctx.lineTo(n*step,i*step);}ctx.stroke();
  function marker(p,label,color){ctx.fillStyle=color;ctx.fillRect(p.x*step+1,p.y*step+1,step-2,step-2);ctx.font='bold 9px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#111';ctx.fillText(label,(p.x+.5)*step,(p.y+.5)*step);}
  draft.encounters.forEach((e,i)=>{ctx.fillStyle=i===selected?'#f2bd5550':'#f2bd5522';ctx.fillRect((e.x-e.radius)*step,(e.y-e.radius)*step,(2*e.radius+1)*step,(2*e.radius+1)*step);ctx.strokeStyle=i===selected?'#ffdc75':'#d8a75f';ctx.lineWidth=i===selected?2:1;ctx.strokeRect((e.x-e.radius)*step,(e.y-e.radius)*step,(2*e.radius+1)*step,(2*e.radius+1)*step);marker(e,String(i+1),'#ffd26e');for(const p of e.waves[i===selected?waveIndex:0]||[])marker(p,initials[p.species],'#f8ae86');});
  marker(draft.start,'S','#a5f0d1');marker(draft.finish,'F','#f5f5fa');
 }
 async function act(fn){if(busy)return;const token=generation;busy=true;updateActions();try{await fn(token);}catch(e){if(token===generation)message(e.message);}finally{if(token===generation){busy=false;updateActions();}}}
 async function refresh(token){const items=await request('courseList');if(token===generation)setList(items);}
 function open(){if(dialog.open)return;generation++;draft=null;dirty=false;selected=-1;busy=false;list=[];picker.replaceChildren(option('','Choose saved course…'));name.value='';message('Load a saved course or create a new one.');renderSelection();onOpen();dialog.showModal();act(refresh);}
 function close(force=false){if(!dialog.open)return;if(!force&&(busy||!confirmDiscard()))return;generation++;busy=false;drag=null;dialog.close();draft=null;dirty=false;}
 $('courseClose').onclick=()=>close();dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 $('courseNew').onclick=()=>{if(!confirmDiscard())return;const n=Number(size.value);if(!Number.isInteger(n)||n<16||n>128){message('Choose 16–128 tiles.');return;}const tiles=Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>x===0||y===0||x===n-1||y===n-1?3:0));install({name:'New trial',size:n,tiles,start:{x:2,y:Math.floor(n/2)},finish:{x:n-3,y:Math.floor(n/2)},encounters:[]});setDirty();message('Paint terrain and place markers. Save when ready.');};
 $('courseLoad').onclick=()=>{if(!picker.value||!confirmDiscard())return;const id=picker.value;act(async token=>{const c=await request('courseGet',{id});if(token===generation){install(c);message('Course loaded.');}});};
 $('courseSave').onclick=()=>act(async token=>{const c=await request('courseSave',draft);if(token!==generation)return;install(c);message('Saved revision '+c.revision+'.');await refresh(token);});
 $('courseDelete').onclick=()=>{if(!draft?.id||!confirm('Delete '+draft.name+'? This removes the saved course template.'))return;act(async token=>{await request('courseDelete',{id:draft.id,revision:draft.revision});if(token!==generation)return;draft=null;dirty=false;selected=-1;renderSelection();message('Course deleted.');await refresh(token);});};
 $('coursePreview').onclick=()=>act(async token=>{await request('coursePreview',{id:draft.id,revision:draft.revision});if(token===generation)close(true);});
 name.oninput=()=>{if(draft){draft.name=name.value;setDirty();}};
 $('courseZoom').oninput=draw;
 encounter.onchange=()=>{selected=Number(encounter.value);waveIndex=0;renderSelection();};
 wave.onchange=()=>{waveIndex=Number(wave.value);renderSelection();};
 $('courseAddWave').onclick=()=>{const e=draft.encounters[selected];if(e?.kind==='arena'&&e.waves.length<8){e.waves.push([]);waveIndex=e.waves.length-1;mode.value='spawn';setDirty();renderSelection();}};
 $('courseRemoveWave').onclick=()=>{const e=draft.encounters[selected];if(e?.waves.length>1&&confirm('Remove this wave?')){e.waves.splice(waveIndex,1);waveIndex=Math.max(0,waveIndex-1);setDirty();renderSelection();}};
 $('courseRemoveEncounter').onclick=()=>{if(selected>=0&&confirm('Remove selected encounter and its waves?')){draft.encounters.splice(selected,1);selected=-1;waveIndex=0;setDirty();renderSelection();}};
 $('courseApplyRadius').onclick=()=>{const e=draft?.encounters[selected],r=Number(radius.value);if(!e||!Number.isInteger(r)||r<1||r>12){message('Select an encounter and use radius 1–12.');return;}e.radius=r;setDirty();renderSelection();};
 $('courseTile').replaceChildren(...names.map((n,i)=>option(i,n)));
 enemy.replaceChildren(...species.map(n=>option(n,n[0].toUpperCase()+n.slice(1))));
 function tileAt(e){const r=canvas.getBoundingClientRect();return {x:Math.floor((e.clientX-r.left)/r.width*draft.size),y:Math.floor((e.clientY-r.top)/r.height*draft.size)};}
 const inside=p=>p.x>=0&&p.y>=0&&p.x<draft.size&&p.y<draft.size;
 function paint(p){const half=(Number($('courseBrush').value)-1)/2;for(let dy=-half;dy<=half;dy++)for(let dx=-half;dx<=half;dx++){const x=p.x+dx,y=p.y+dy;if(inside({x,y}))draft.tiles[y][x]=Number($('courseTile').value);}}
 function click(p){
  if(!inside(p))return;
  if(mode.value==='start'||mode.value==='finish'){draft[mode.value]=p;setDirty();draw();return;}
  if(mode.value==='single'||mode.value==='arena'){
   if(draft.encounters.length>=24){message('Maximum 24 encounters.');return;}const r=Number(radius.value);
   if(!Number.isInteger(r)||r<1||r>12){message('Radius must be 1–12.');return;}
   const kind=mode.value;draft.encounters.push({...p,kind,radius:r,waves:[[ {...p,species:enemy.value} ]]});selected=draft.encounters.length-1;waveIndex=0;mode.value='spawn';setDirty();renderSelection();return;
  }
  if(mode.value==='select'){selected=draft.encounters.findIndex(e=>Math.abs(p.x-e.x)<=e.radius&&Math.abs(p.y-e.y)<=e.radius);waveIndex=0;renderSelection();return;}
  if(mode.value==='spawn'){
   const e=draft.encounters[selected];if(!e){message('Select an encounter first.');return;}if(Math.abs(p.x-e.x)>e.radius||Math.abs(p.y-e.y)>e.radius){message('Place enemies within the selected encounter area.');return;}
   const w=e.waves[waveIndex],i=w.findIndex(n=>n.x===p.x&&n.y===p.y);
   if(e.kind==='single'){w.splice(0,w.length,{...p,species:enemy.value});}else if(i>=0){w.splice(i,1);}else if(w.length<12){w.push({...p,species:enemy.value});}else{message('Maximum 12 enemies per wave.');return;}
   setDirty();renderSelection();
  }
 }
 canvas.addEventListener('pointerdown',e=>{if(!draft||busy||e.button!==0)return;e.preventDefault();const p=tileAt(e);if(mode.value==='paint'){canvas.setPointerCapture(e.pointerId);drag=p;paint(p);setDirty();draw();}else click(p);});
 canvas.addEventListener('pointermove',e=>{if(!draft||busy||!drag||mode.value!=='paint')return;const p=tileAt(e),dx=p.x-drag.x,dy=p.y-drag.y,n=Math.min(256,Math.max(Math.abs(dx),Math.abs(dy)));if(!inside(p)||!n)return;for(let i=1;i<=n;i++)paint({x:Math.round(drag.x+dx*i/n),y:Math.round(drag.y+dy*i/n)});drag=p;draw();});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>drag=null);
 return {open,close,isOpen:()=>dialog.open};
}
