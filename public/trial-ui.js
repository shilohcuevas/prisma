// UI only; all timing, objectives, permissions and ranked records come from server.
export const formatTime=ms=>{const cs=Math.floor(Math.max(0,ms||0)/10),m=Math.floor(cs/6000),s=Math.floor(cs/100)%60;return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0');};
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
export function initTrialUI(socket,stopMovement){
 const dialog=document.getElementById('trialPanel'),title=document.getElementById('trialTitle'),content=document.getElementById('trialContent'),error=document.getElementById('trialError'),bubble=document.getElementById('trialKeeperBubble'),hud=document.getElementById('trialHud'),timer=document.getElementById('trialTimer'),detail=document.getElementById('trialDetail'),mode=document.getElementById('trialMode'),restart=document.getElementById('trialRestart');
 let keeper=null,state=null,menu=null,busy=false,generation=0;
 const request=(event,data={})=>new Promise((resolve,reject)=>socket.timeout(6000).emit(event,data,(err,r)=>err?reject(Error('Server did not respond. Try again.')):r?.ok?resolve(r.data):reject(Error(r?.error||'Request failed.'))));
 const close=()=>{generation++;if(dialog.open)dialog.close();busy=false;error.textContent='';};
 const open=(label)=>{stopMovement();title.textContent=label;error.textContent='';if(!dialog.open)dialog.showModal();};
 const showError=e=>error.textContent=e.message||String(e);
 function rankings(data){
  const box=el('div',undefined,'trialRankings');
  box.append(el('h3','Leaderboard · revision '+data.revision),el('p',data.own?'Your best: '+formatTime(data.own.ms)+' · rank #'+data.own.rank:'No personal best yet.'));
  if(!data.top.length){box.append(el('p','No ranked finishes yet. Set the first time!'));return box;}
  const table=el('table'),head=el('thead'),row=el('tr');for(const v of ['Rank','Player','Time'])row.append(el('th',v));head.append(row);table.append(head);
  const body=el('tbody');for(const r of data.top){const tr=el('tr');tr.append(el('td','#'+r.rank),el('td',r.username),el('td',formatTime(r.ms)));body.append(tr);}table.append(body);box.append(table);return box;
 }
 function renderMenu(){
  content.replaceChildren(el('p','Race through a private course using your current runes and upgrades. Clear all encounters and checkpoints, then reach the finish. Death ends the run; no progression rewards.'));
  if(!menu?.length){content.append(el('p','No published courses yet. Ask a Creative Editor to publish a saved course.'));return;}
  const select=el('select');select.setAttribute('aria-label','Published course');for(const c of menu){const option=el('option',c.name+' · revision '+c.revision);option.value=c.id;select.append(option);}
  const start=el('button','Start ranked trial');start.type='button';const board=el('div');
  const redraw=()=>{const c=menu.find(x=>x.id===select.value);board.replaceChildren(rankings(c.rankings));};select.onchange=redraw;redraw();
  start.onclick=async()=>{if(busy)return;const c=menu.find(x=>x.id===select.value);busy=true;start.disabled=true;try{await request('trialStart',{id:c.id,revision:c.revision});close();}catch(e){showError(e);busy=false;start.disabled=false;}};
  content.append(select,start,board);
 }
 async function speak(){
  if(busy||!keeper||state||dialog.open)return;const seq=++generation;open('Trial Keeper');content.replaceChildren(el('p','Loading courses…'));busy=true;
  try{const data=await request('trialMenu');if(seq!==generation)return;menu=data;renderMenu();}catch(e){if(seq===generation)showError(e);}finally{if(seq===generation)busy=false;}
 }
 function onState(next){
  state=next||null;hud.hidden=!state;if(!state)return;
  mode.textContent=state.ranked?'Ranked trial':'Practice trial';
  timer.textContent=state.phase==='countdown'?String(Math.max(1,Math.ceil(state.countdownMs/1000))):formatTime(state.elapsedMs);
  const done=state.encounters.filter(e=>e.done).length,check=state.checkpoints.filter(Boolean).length,active=state.encounters.find(e=>!e.done&&e.wave>=0);
  detail.textContent=state.phase==='countdown'?'Get ready':state.ready?'All objectives cleared! Reach FINISH.':`Encounters ${done}/${state.encounters.length} · Checkpoints ${check}/${state.checkpoints.length}`+(active?' · Wave '+(active.wave+1)+'/'+active.waves:'');
 }
 function reset(){onState(null);keeper=null;bubble.hidden=true;close();}
 socket.on('trialKeeper',value=>{keeper=value||null;if(!keeper)bubble.hidden=true;});
 socket.on('trialResult',r=>{
  open('Trial complete');content.replaceChildren(el('p',r.name+' · revision '+r.revision),el('strong',formatTime(r.ms),'trialResultTime'));
  content.append(el('p',r.ranked?(r.error||(!r.saved?'Result not saved.':r.newBest?'New personal best!':'Your best remains '+formatTime(r.best))):'Practice complete. No ranked time recorded.'));
  if(r.rankings)content.append(rankings(r.rankings));
 });
 bubble.onclick=speak;document.getElementById('trialClose').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 restart.onclick=async()=>{if(!state||busy)return;busy=true;restart.disabled=true;try{await request('trialRestart');}catch(e){detail.textContent=e.message;}finally{busy=false;restart.disabled=false;}};
 function draw(ctx,camera,zoom,w,h,available,me){
  if(!keeper||!available||!me){bubble.hidden=true;if(!keeper||!me)return;}
  const {x,y}=keeper,sx=(x-camera.x)*zoom,sy=(y-camera.y)*zoom,visible=sx>=0&&sx<=w&&sy>=0&&sy<=h;
  bubble.hidden=!available||!visible||sy<65||!me||Math.hypot(x-me.x,y-me.y)>keeper.range;
  if(!visible)return;
  ctx.save();ctx.fillStyle='#596ba4';ctx.fillRect(x-12,y-9,24,21);ctx.fillStyle='#e6bf91';ctx.beginPath();ctx.arc(x,y-9,8,0,Math.PI*2);ctx.fill();ctx.fillStyle='#aa9be5';ctx.fillRect(x+6,y-3,9,13);ctx.strokeStyle='#d4cbff';ctx.strokeRect(x+6,y-3,9,13);ctx.restore();
  if(!bubble.hidden){bubble.style.left=Math.max(80,Math.min(w-80,sx))+'px';bubble.style.top=(sy-16*zoom)+'px';}
 }
 return {speak,close,reset,onState,draw,isOpen:()=>dialog.open,get state(){return state;},get keeper(){return keeper;}};
}
