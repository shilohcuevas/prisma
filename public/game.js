import {initTrialUI} from './trial-ui.js';
import {initCourseEditor} from './course-editor.js';
import {CONTROL_GROUPS,DEFAULT_BINDINGS,loadBindings,saveBindings,bindingConflict,actionFor,movementVector,codeLabel,centerCameraPosition} from './controls.js';
(()=>{'use strict';const canvas=document.getElementById('game'),ctx=canvas.getContext('2d'),status=document.getElementById('status');const TILE=32;let instanceId="overworld",pendingInstanceCenter=false;const inPrivatePreview=()=>instanceId!=="overworld";const exitPreviewButton=document.getElementById("exitTrialPreview");let world=null,myId=null,players=[],projectiles=[],dummies=[],primaryHeld=false,zoom=1,camera={x:0,y:0},mouse={x:0,y:0};const keys=new Set();let bindings={...DEFAULT_BINDINGS};try{bindings=loadBindings(localStorage);}catch{}let bindingCapture=null;const socket=io({autoConnect:false});let combatFx=[],seenEvents=new Set(),hitFlashUntil=0,deathFlashUntil=0;let character=null;let abilitySlots=[],learnedAbilities=[],castTimes=[],attemptTimes=[],spawnZone=null,playerAnchor=null,placingSpawn=false;let wildlife=[],npcAnchors=[],npcMode=null;let notice='',noticeUntil=0;const auth=document.getElementById('auth'),authError=document.getElementById('authError'),accountBox=document.getElementById('account'),accountName=document.getElementById('accountName');let currentAccount=null;const adminButton=document.getElementById('adminButton'),adminPanel=document.getElementById('adminPanel'),adminClose=document.getElementById('adminClose'),adminAccounts=document.getElementById('adminAccounts'),adminSummary=document.getElementById('adminSummary'),adminMessage=document.getElementById('adminMessage');let adminTimer=null,adminBusy=false;const editorBar=document.getElementById('editorBar'),editorToggle=document.getElementById('editorToggle'),editorHint=document.getElementById('editorHint');let editing=false,selectedTile=0,lastPaint=0,lastPaintKey='';
const mapPanel=document.getElementById('worldMap'),mapCanvas=document.getElementById('mapCanvas'),mini=document.getElementById('miniMap'),mapButton=document.getElementById('mapButton');
const mapCtx=mapCanvas.getContext('2d'),miniCtx=mini.getContext('2d'),mapTerrain=document.createElement('canvas'),mt=mapTerrain.getContext('2d');
let mapZoom=1,mapX=0,mapY=0,mapDrag=null,lastMapDraw=0;
const masteryPanel=document.getElementById('masteryPanel'),masteryContent=document.getElementById('masteryContent'),masteryButton=document.getElementById('masteryButton');
const adventurePanel=document.getElementById('adventurePanel'),adventureButton=document.getElementById('adventureButton'),questTracker=document.getElementById('questTracker');let adventureSignature='',achievementSignature='',bookTab='adventure';
const leaderboardOptions=[['kills','Wildlife defeats'],['ability_xp','Ability Mastery XP'],['max_health','Maximum health'],['achievements','Achievements'],['mastery','Unspent General Mastery']];
let leaderboardMetric='kills',leaderboardData=null,leaderboardLoading=false,leaderboardError='',leaderboardRequest=0;const chapterExpanded=new Map();let questToastTimer=0;const questToastQueue=[];
const guideDialog=document.getElementById('guideDialog'),guideBubble=document.getElementById('guideBubble'),onboarding=document.getElementById('onboarding');let guide=null,guideRequestUntil=0;
const hudRoot=document.getElementById('hud'),combatHud=document.getElementById('combatHud'),mapHint=document.getElementById('mapHint'),perfPanel=document.getElementById('perfPanel'),settingsPanel=document.getElementById('settingsPanel');
const hpFill=document.getElementById('hpFill'),hpText=document.getElementById('hpText'),hpTrack=hpFill.parentElement,hudName=document.getElementById('hudName'),hudMastery=document.getElementById('hudMastery'),hudGold=document.getElementById('hudGold');
const hudSlots=[0,1,2].map(i=>{const el=document.getElementById('slot'+i);return {el,key:el.querySelector('.key'),name:el.querySelector('.slotName'),symbol:el.querySelector('.symbol'),level:el.querySelector('.level'),cd:el.querySelector('.cooldown'),fill:el.querySelector('.cdFill')};});
const symbols={magic_bolt:'✦',cleave:'⚔',dash:'➤',stone_slam:'◆'};
function setText(el,value){value=String(value);if(el.textContent!==value)el.textContent=value;}
function setHudVisible(visible){hudRoot.hidden=combatHud.hidden=mapHint.hidden=!visible;if(!visible){exitPreviewButton.hidden=true;clearQuestToasts();perfPanel.hidden=true;questTracker.hidden=true;onboarding.hidden=true;guideBubble.hidden=true;}}
function refreshHud(){if(!myId||!character)return;const me=players.find(p=>p.id===myId);const max=character.maxHp||100,hp=me?.hp??max;hpFill.style.width=Math.max(0,Math.min(100,hp/max*100))+'%';hpTrack.setAttribute('aria-valuemax',String(max));hpTrack.setAttribute('aria-valuenow',String(hp));setText(hpText,Math.round(hp*100)/100+' / '+max+' HP');setText(hudName,currentAccount?.username||'Character');setText(hudMastery,character.mastery);setText(hudGold,character.gold);setText(status,players.length+' online · '+(inPrivatePreview()?(trialUI.state?.ranked?'Ranked trial':'Private preview'):inSpawnRing()?'Spawn ring':'Wilderness')+' · '+learnedAbilities.reduce((n,a)=>n+a.points,0)+' ability pts');}
function refreshSlots(now){for(let i=0;i<3;i++){const a=abilitySlots[i],v=hudSlots[i];const charging=a?.id==='stone_slam'&&players.find(p=>p.id===myId)?.slamWindup;const remaining=a?Math.max(0,a.cooldownMs-(now-(castTimes[i]??-Infinity))):0;v.el.classList.toggle('empty',!a);v.el.classList.toggle('ready',!!a&&remaining===0);v.el.style.setProperty('--slot-accent',a?.color||'#81959e');setText(v.name,a?.name||'Empty');setText(v.symbol,a?symbols[a.id]||'✦':'—');setText(v.level,a?'L'+a.level:'');setText(v.cd,charging?'Charging':a?(remaining>0?(remaining/1000).toFixed(1)+'s':'Ready'):'Unassigned');v.fill.style.width=(a?100*(1-remaining/a.cooldownMs):0)+'%';}}
function setSettings(open){if(open&&(!guideDialog.hidden||!adventurePanel.hidden||!myId||!mapPanel.hidden||!masteryPanel.hidden||!adminPanel.hidden||editing))return;settingsPanel.hidden=!open;keys.clear();primaryHeld=false;bindingCapture=null;if(open)renderControls();else document.getElementById('bindingStatus').textContent='';}
const bindingStatus=document.getElementById('bindingStatus');
function updateBindingLabels(){
 for(let i=0;i<3;i++)setText(hudSlots[i].key,codeLabel(bindings['slot'+i]));
 setText(mapHint,'World map · '+codeLabel(bindings.map));
 setText(mapButton,'Map · '+codeLabel(bindings.map));setText(masteryButton,'Character · '+codeLabel(bindings.mastery));
 setText(document.getElementById('settingsButton'),'Menu · '+codeLabel(bindings.menu));
 setText(adventureButton,'Adventure · '+codeLabel(bindings.adventure));setText(document.getElementById('adventureClose'),'Close ('+codeLabel(bindings.adventure)+')');
 setText(document.getElementById('mapClose'),'Close ('+codeLabel(bindings.map)+')');
 setText(document.getElementById('masteryClose'),'Close ('+codeLabel(bindings.mastery)+')');
 setText(document.getElementById('perfLabel'),'Performance overlay ('+codeLabel(bindings.perf)+')');
 setText(editorToggle,(editing?'Exit editor':'Editor')+' ('+codeLabel(bindings.editor)+')');
 const names=['Grass','Dirt','Water','Stone','Trees'];for(const button of document.querySelectorAll('[data-tile]'))setText(button,codeLabel(bindings['tile'+button.dataset.tile])+' '+names[Number(button.dataset.tile)]);
 if(!masteryPanel.hidden)renderMastery();updateQuestTracker();updateOnboarding();
}
function renderControls(){
 const list=document.getElementById('bindingsList');list.replaceChildren();
 for(const group of CONTROL_GROUPS){
  const heading=document.createElement('h4');heading.textContent=group.name;list.append(heading);
  for(const [id,label,, ,mouseAllowed] of group.actions){
   const row=document.createElement('div');row.className='bindingRow';
   const name=document.createElement('span');name.textContent=label;
   const button=document.createElement('button');button.type='button';button.dataset.bind=id;button.className='bindingKey';button.textContent=bindingCapture===id?'Listening…':codeLabel(bindings[id]);button.setAttribute('aria-label','Change '+label+' binding');button.setAttribute('aria-pressed',String(bindingCapture===id));
   button.onclick=()=>{if(bindingCapture===id)return;bindingCapture=id;keys.clear();primaryHeld=false;bindingStatus.textContent=mouseAllowed?'Press a key, or click this listening button with the desired mouse button. Esc cancels.':'Press a key. Esc cancels.';renderControls();document.querySelector('[data-bind="'+id+'"]').focus();};
   row.append(name,button);list.append(row);
  }
 }
}
function persistControls(){try{return saveBindings(localStorage,bindings);}catch{return false;}}
function finishBinding(code){
 const action=bindingCapture;if(!action)return;
 const conflict=bindingConflict(bindings,action,code);if(conflict){bindingStatus.textContent=conflict.error+' Choose another key, or Esc to cancel.';return;}
 bindings={...bindings,[action]:code};bindingCapture=null;keys.clear();primaryHeld=false;
 bindingStatus.textContent=persistControls()?'Binding saved.':'Binding changed for this session; browser storage unavailable.';
 updateBindingLabels();renderControls();
}
function cancelBinding(){bindingCapture=null;bindingStatus.textContent='Binding unchanged.';renderControls();}
document.getElementById('resetBindings').onclick=()=>{bindings={...DEFAULT_BINDINGS};bindingCapture=null;keys.clear();primaryHeld=false;bindingStatus.textContent=persistControls()?'Default controls restored.':'Defaults restored for this session.';updateBindingLabels();renderControls();};
document.getElementById('controlsDetails').addEventListener('toggle',()=>{if(!document.getElementById('controlsDetails').open&&bindingCapture)cancelBinding();});
addEventListener('pointerdown',e=>{
 if(settingsPanel.hidden||!bindingCapture||e.target.closest?.('[data-bind]')?.dataset.bind!==bindingCapture)return;
 const group=CONTROL_GROUPS.flatMap(g=>g.actions).find(a=>a[0]===bindingCapture);
 if(!group?.[4])return;
 e.preventDefault();e.stopImmediatePropagation();finishBinding('Mouse'+e.button);
},true);
for(const event of ['contextmenu','auxclick'])document.getElementById('bindingsList').addEventListener(event,e=>e.preventDefault());

function setPerf(value){showPerf=!!value;document.getElementById('perfToggle').checked=showPerf;perfPanel.hidden=!showPerf||!myId;try{localStorage.setItem('prisma.perf',showPerf?'1':'0');}catch{}}
document.getElementById('settingsButton').onclick=()=>setSettings(true);document.getElementById('settingsClose').onclick=()=>setSettings(false);
document.getElementById('menuRename').onclick=()=>document.getElementById('renameButton').click();
document.getElementById('menuLogout').onclick=()=>document.getElementById('logoutButton').click();
document.getElementById('perfToggle').onchange=e=>setPerf(e.target.checked);

function setAdventure(open){
 if(open&&(!guideDialog.hidden||!myId||!character?.adventure||editing||!mapPanel.hidden||!masteryPanel.hidden||!adminPanel.hidden||!settingsPanel.hidden))return;
 adventurePanel.hidden=!open;keys.clear();primaryHeld=false;if(open){renderAdventure();if(bookTab==='leaderboards')loadLeaderboard();}
}
function syncAdventure(){
 const book=character?.adventure,next=JSON.stringify(book||null);
 if(next===adventureSignature)return;
 const previous=adventureSignature?JSON.parse(adventureSignature):null;
 adventureSignature=next;updateQuestTracker();updateOnboarding();
 if(previous?.owned&&book?.owned){
  const before=new Map(previous.chapters.flatMap(ch=>ch.quests).map(q=>[q.id,q.status]));
  const ready=book.chapters.flatMap(ch=>ch.quests).filter(q=>q.status==='ready'&&before.get(q.id)==='active');
  const unlocked=book.chapters.find(ch=>!ch.locked&&previous.chapters.find(old=>old.id===ch.id)?.locked);
  if(unlocked)chapterExpanded.delete(unlocked.id);
  const finished=book.chapters.find(ch=>ch.bonus?.status==='ready'&&previous.chapters.find(old=>old.id===ch.id)?.bonus?.status==='locked');
  if(book.complete&&!previous.complete)showQuestToast('Current adventure complete','More chapters will follow as Prisma grows.');
  else if(finished)showQuestToast(finished.title+' complete',unlocked?'Next chapter unlocked: '+unlocked.title:'Chapter bonus ready to claim.');
  else if(ready.length)showQuestToast(ready.length===1?ready[0].title+' — complete':ready.length+' objectives complete','Open Adventure ('+codeLabel(bindings.adventure)+') to claim rewards.');
 }
 if(!adventurePanel.hidden&&bookTab==='adventure')renderAdventure();
}
function syncAchievements(){
 const data=character?.achievements,next=JSON.stringify(data||null);
 if(next===achievementSignature)return;
 const previous=achievementSignature?JSON.parse(achievementSignature):null;
 achievementSignature=next;
 if(previous&&data){
  const prior=new Set(previous.entries.filter(a=>a.earned).map(a=>a.id));
  const earned=data.entries.filter(a=>a.earned&&!prior.has(a.id));
  if(earned.length)showQuestToast(earned.length===1?'Achievement unlocked':'Achievements unlocked ('+earned.length+')',earned.map(a=>a.title).join(' · '));
 }
 if(!adventurePanel.hidden&&bookTab==='achievements')renderAdventure();
}
function clearQuestToasts(){
 clearTimeout(questToastTimer);questToastTimer=0;questToastQueue.length=0;document.getElementById('questToast').hidden=true;
}
function showQuestToast(title,detail){
 if(questToastQueue.length<4)questToastQueue.push({title,detail});
 if(!questToastTimer)nextQuestToast();
}
function nextQuestToast(){
 const toast=document.getElementById('questToast'),next=questToastQueue.shift();
 if(!next){toast.hidden=true;questToastTimer=0;return;}
 setText(document.getElementById('questToastTitle'),next.title);setText(document.getElementById('questToastDetail'),next.detail);
 toast.hidden=false;questToastTimer=setTimeout(nextQuestToast,4500);
}
function updateOnboarding(){
 onboarding.hidden=!myId||inPrivatePreview()||editing||character?.adventure?.owned!==false;
 if(onboarding.hidden)return;
 setText(document.getElementById('introMove'),'Move: '+['up','left','down','right'].map(k=>codeLabel(bindings[k])).join(' / '));
 setText(document.getElementById('introCenter'),'Center camera: '+codeLabel(bindings.center));
 setText(document.getElementById('introMenu'),'Menu & settings: '+codeLabel(bindings.menu));
 const me=players.find(p=>p.id===myId);
 if(!guide||!me)return;
 const dx=guide.x-me.x,dy=guide.y-me.y,d=Math.hypot(dx,dy);
 const bearing=['E','SE','S','SW','W','NW','N','NE'][((Math.round(Math.atan2(dy,dx)/(Math.PI/4))%8)+8)%8];
 setText(document.getElementById('guideDirection'),d<=guide.range?'Speak with the Guide nearby.':'Guide: '+bearing+' · '+Math.ceil(d/TILE)+' tiles (gold map marker)');
}
function closeGuide(){guideDialog.hidden=true;keys.clear();primaryHeld=false;}
function guideAvailable(){return myId&&guide&&!editing&&guideDialog.hidden&&adventurePanel.hidden&&settingsPanel.hidden&&masteryPanel.hidden&&mapPanel.hidden&&adminPanel.hidden;}
function speakGuide(){
 if(!guideAvailable()||performance.now()<guideRequestUntil)return;
 guideRequestUntil=performance.now()+500;keys.clear();primaryHeld=false;socket.emit('speakGuide',{id:guide.id});
}
guideBubble.onclick=speakGuide;
document.getElementById('guideClose').onclick=closeGuide;
document.getElementById('receiveBook').onclick=()=>{if(!guideDialog.hidden&&guide)socket.emit('receiveBook',{id:guide.id});};
socket.on('guide',g=>{guide=g;closeGuide();updateOnboarding();});
socket.on('guideDialogue',d=>{
 if(!guideAvailable()||d.id!==guide.id)return;
 setText(document.getElementById('guideWelcome'),d.owned?'Welcome back, traveler. Your journey is your own now.':'Welcome to Prisma, traveler. In this world, your strength grows through experience. Defeat creatures to earn General Mastery, and use your runes to grow their individual mastery.');
 setText(document.getElementById('guideInstructions'),(d.owned?'Your Adventure Book is always available with ':'Take this Adventure Book. It will guide your first journey. Press ')+codeLabel(bindings.adventure)+(d.owned?'.': ' whenever you need guidance. Your first adventure awaits.'));
 document.getElementById('receiveBook').hidden=d.owned;
 guideDialog.hidden=false;guideBubble.hidden=true;keys.clear();primaryHeld=false;
 document.getElementById(d.owned?'guideClose':'receiveBook').focus();
});
socket.on('guideError',msg=>{if(!guideDialog.hidden)setText(document.getElementById('guideInstructions'),msg);});
socket.on('bookReceived',()=>{closeGuide();bookTab='adventure';setAdventure(true);});
function drawGuide(){
 if(!guide||!myId){guideBubble.hidden=true;return;}
 const {x,y}=guide,sx=(x-camera.x)*zoom,sy=(y-camera.y)*zoom;
 const visible=sx>=0&&sx<=W&&sy>=0&&sy<=H;
 guideBubble.hidden=!visible||!guideAvailable()||sy<65;
 if(!visible)return;
 ctx.save();ctx.fillStyle='#b39a62';ctx.fillRect(x-12,y-9,24,21);ctx.fillStyle='#e6bf91';ctx.beginPath();ctx.arc(x,y-9,8,0,Math.PI*2);ctx.fill();ctx.fillStyle='#695234';ctx.fillRect(x+6,y-3,9,13);ctx.strokeStyle='#f1d38a';ctx.strokeRect(x+6,y-3,9,13);ctx.restore();
 if(!guideBubble.hidden){guideBubble.style.left=Math.max(75,Math.min(W-75,sx))+'px';guideBubble.style.top=(sy-16*zoom)+'px';setText(document.getElementById('guideBubbleText'),character?.adventure?.owned===false?'! Welcome, traveler!':'Speak');}
}
function updateQuestTracker(){
 const book=character?.adventure,q=book?.chapters.flatMap(c=>c.quests).find(q=>q.id===book.tracked);
 questTracker.hidden=!myId||inPrivatePreview()||editing||!q||q.status==='claimed'||q.status==='locked';
 if(questTracker.hidden)return;
 setText(document.getElementById('trackedTitle'),q.title);
 setText(document.getElementById('trackedDetail'),q.status==='ready'?'Reward ready — '+codeLabel(bindings.adventure):q.description+' '+q.progress+'/'+q.target);
 const progress=document.getElementById('trackedProgress');progress.max=q.target;progress.value=q.progress;
}
function questHint(q){
 const management=codeLabel(bindings.mastery),slotKey=id=>{const i=abilitySlots.findIndex(a=>a?.id===id);return i<0?'Equip the rune at spawn using '+management+'.':'Use '+codeLabel(bindings['slot'+i])+'.';};
 switch(q.id){
 case 'harnessing_magic':return slotKey('magic_bolt');
 case 'close_quarters':return slotKey('cleave');
 case 'stronger_self':return 'Spend General Mastery in the Character menu ('+management+').';
 case 'tactical_movement':return 'Strike a living NPC, then Dash toward or away from it while nearby. '+slotKey('dash');
 case 'goblin_encounter':return 'Move out of the path of its ranged attack.';
 case 'rune_specialization':return 'Open Character ('+management+') and spend a point earned by effective rune use.';
 case 'stone_trial':return 'Use melee attacks; Magic Bolt is resisted at range and reflected nearby.';
 case 'new_power':return 'Your first Golem defeat unlocks Stone Slam automatically.';
 case 'change_your_runes':return 'Inside the spawn ring, open Character ('+management+') and make a rune slot change.';
 default:return '';
 }
}
function renderAdventureQuests(){
 const book=character?.adventure,content=document.getElementById('adventureContent');content.replaceChildren();
 if(!book){setText(document.getElementById('adventureSummary'),'Loading…');return;}
 if(!book.owned){setText(document.getElementById('adventureSummary'),'Adventure Book not received');const bar=document.getElementById('adventureOverall');bar.max=1;bar.value=0;const message=document.createElement('p');message.className='adventureLocked';message.textContent='Speak with the Guide near the player spawn to receive your Adventure Book. You can pursue achievements without it.';content.append(message);return;}
 const quests=book.chapters.flatMap(c=>c.quests),claimed=quests.filter(q=>q.status==='claimed').length;
 const progress=document.getElementById('adventureOverall');progress.max=Math.max(1,quests.length);progress.value=claimed;
 setText(document.getElementById('adventureSummary'),claimed+' / '+quests.length+' objectives claimed'+(book.complete?' · Current adventure complete':''));
 for(const [i,ch] of book.chapters.entries()){
  const section=document.createElement('section');section.className='adventureChapter'+(ch.locked?' locked':'');
  const count=ch.quests.filter(q=>q.status==='claimed').length,done=count===ch.quests.length;
  const heading=document.createElement('button');heading.type='button';heading.className='chapterToggle';
  const title=document.createElement('strong'),meta=document.createElement('span'),body=document.createElement('div');
  title.textContent='Chapter '+(i+1)+' — '+ch.title;
  meta.textContent=ch.locked?'Locked':done?'✓ Complete':count+'/'+ch.quests.length+' claimed';
  heading.append(title,meta);section.append(heading,body);
  let expanded=chapterExpanded.get(ch.id)??(!ch.locked&&!done);
  // Ensure a newly unlocked chapter opens even if its locked heading was expanded before.
  function setExpanded(value){expanded=value;body.hidden=!value;heading.setAttribute('aria-expanded',String(value));}
  setExpanded(expanded);heading.onclick=()=>{chapterExpanded.set(ch.id,!expanded);setExpanded(!expanded);};
  if(ch.locked){const locked=document.createElement('p');locked.className='adventureLocked';locked.textContent='Claim all previous chapter quest rewards to unlock.';body.append(locked);}
  else for(const q of ch.quests){
   const row=document.createElement('article');row.className='questRow '+q.status;
   const info=document.createElement('div'),name=document.createElement('h4'),detail=document.createElement('p'),bar=document.createElement('progress');
   name.textContent=(q.status==='claimed'?'✓ ':'')+q.title;detail.textContent=q.description+' '+q.progress+' / '+q.target;
   bar.max=q.target;bar.value=q.progress;bar.setAttribute('aria-label',q.title+' progress');info.append(name,detail,bar);
   const hint=questHint(q);if(hint&&q.status==='active'){const p=document.createElement('p');p.className='questHint';p.textContent=hint;info.append(p);}
   const actions=document.createElement('div');actions.className='questActions';
   const reward=document.createElement('span');reward.className='questReward';reward.textContent='+'+q.reward+' General Mastery';actions.append(reward);
   if(q.status==='claimed'){const claimed=document.createElement('span');claimed.textContent='Claimed';actions.append(claimed);}
   else{
    if(q.status==='ready'){const claim=document.createElement('button');claim.type='button';claim.className='claimQuest';claim.textContent='Claim reward';claim.onclick=()=>socket.emit('claimQuest',{id:q.id});actions.append(claim);}
    const track=document.createElement('button');track.type='button';track.textContent=book.tracked===q.id?'Untrack':'Track';track.setAttribute('aria-pressed',String(book.tracked===q.id));track.onclick=()=>socket.emit('trackQuest',{id:book.tracked===q.id?null:q.id});actions.append(track);
   }
   row.append(info,actions);body.append(row);
  }
  if(!ch.locked&&ch.bonus){
   const bonus=document.createElement('div');bonus.className='chapterBonus';
   const label=document.createElement('span');label.textContent='Chapter bonus · +'+ch.bonus.reward+' General Mastery';bonus.append(label);
   if(ch.bonus.status==='ready'){const claim=document.createElement('button');claim.className='claimQuest';claim.type='button';claim.textContent='Claim bonus';claim.onclick=()=>socket.emit('claimChapterBonus',{id:ch.id});bonus.append(claim);}
   else{const status=document.createElement('span');status.textContent=ch.bonus.status==='claimed'?'Claimed':'Finish all objectives';bonus.append(status);}
   section.append(bonus);
  }
  content.append(section);
 }
}
function renderAchievements(){
 const data=character?.achievements,content=document.getElementById('adventureContent');content.replaceChildren();
 const bar=document.getElementById('adventureOverall');bar.max=Math.max(1,data?.total||0);bar.value=data?.earned||0;
 if(!data){setText(document.getElementById('adventureSummary'),'Loading…');return;}
 setText(document.getElementById('adventureSummary'),data.earned+' / '+data.total+' achievements earned');
 for(const item of data.entries){
  const row=document.createElement('article');row.className='achievementRow'+(item.earned?' earned':'');
  const icon=document.createElement('span');icon.className='achievementIcon';icon.setAttribute('aria-hidden','true');icon.textContent=item.earned?'✓':'◇';
  const body=document.createElement('div'),title=document.createElement('h3'),desc=document.createElement('p'),progress=document.createElement('progress');
  title.textContent=item.title;desc.textContent=item.description;progress.max=item.target;progress.value=item.progress;progress.setAttribute('aria-label',item.title+' progress');
  body.append(title,desc,progress);
  const status=document.createElement('span');status.className='achievementStatus';status.textContent=item.earned?'Earned':item.progress+' / '+item.target;
  row.append(icon,body,status);content.append(row);
 }
}
function resetLeaderboard(){
 leaderboardRequest++;leaderboardMetric='kills';leaderboardData=null;leaderboardLoading=false;leaderboardError='';
}
async function loadLeaderboard(){
 if(!myId||bookTab!=='leaderboards'||adventurePanel.hidden)return;
 if(leaderboardLoading)return;
 const metric=leaderboardMetric,request=++leaderboardRequest;
 leaderboardLoading=true;leaderboardError='';renderAdventure();
 try{
  const response=await fetch('/api/leaderboards?metric='+encodeURIComponent(metric),{cache:'no-store'});
  const result=await response.json();if(!response.ok)throw Error(result.error||'Could not load rankings.');
  if(request!==leaderboardRequest)return;
  leaderboardData=result;
 }catch(e){if(request!==leaderboardRequest)return;leaderboardError=e.message||'Could not load rankings.';}
 finally{if(request===leaderboardRequest){leaderboardLoading=false;if(!adventurePanel.hidden&&bookTab==='leaderboards')renderAdventure();}}
}
function renderLeaderboards(){
 const content=document.getElementById('adventureContent');content.replaceChildren();
 const data=leaderboardData?.metric===leaderboardMetric?leaderboardData:null;
 setText(document.getElementById('adventureSummary'),data?data.total+' ranked characters · Top 50':'Server rankings');
 const toolbar=document.createElement('div');toolbar.className='leaderboardToolbar';
 const select=document.createElement('select');select.setAttribute('aria-label','Leaderboard category');
 for(const [id,label] of leaderboardOptions){const option=document.createElement('option');option.value=id;option.textContent=label;select.append(option);}
 select.value=leaderboardMetric;select.onchange=()=>{leaderboardRequest++;leaderboardMetric=select.value;leaderboardData=null;leaderboardLoading=false;leaderboardError='';loadLeaderboard();};
 const refresh=document.createElement('button');refresh.type='button';refresh.textContent=leaderboardLoading?'Loading…':'Refresh';refresh.disabled=leaderboardLoading;refresh.onclick=loadLeaderboard;
 toolbar.append(select,refresh);content.append(toolbar);
 if(leaderboardError){const error=document.createElement('p');error.textContent=leaderboardError;error.setAttribute('role','alert');content.append(error);}
 if(!data){if(!leaderboardError){const p=document.createElement('p');p.textContent='Loading rankings…';content.append(p);}return;}
 const desc=document.createElement('p');desc.className='leaderboardDescription';desc.textContent=data.description;content.append(desc);
 const scoreFormat=new Intl.NumberFormat(undefined,{maximumFractionDigits:data.metric==='ability_xp'?2:0});
 const table=document.createElement('table');table.className='leaderboardTable';
 const head=document.createElement('thead'),header=document.createElement('tr');
 for(const text of ['Rank','Character','Score']){const th=document.createElement('th');th.scope='col';th.textContent=text;header.append(th);}
 head.append(header);table.append(head);
 const body=document.createElement('tbody');
 for(const row of data.rows){
  const tr=document.createElement('tr');if(row.isYou)tr.className='ownRank';
  for(const value of [String(row.rank),row.username+(row.isYou?' (you)':''),scoreFormat.format(row.score)]){const cell=document.createElement('td');cell.textContent=value;tr.append(cell);}
  body.append(tr);
 }
 if(!data.rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=3;td.textContent='No ranked characters yet.';tr.append(td);body.append(tr);}
 table.append(body);content.append(table);
 if(data.own&&!data.rows.some(row=>row.isYou)){
  const own=document.createElement('p');own.className='ownLeaderboard';own.textContent='Your rank: #'+data.own.rank+' · '+scoreFormat.format(data.own.score);content.append(own);
 }
 const updated=document.createElement('p');updated.className='leaderboardDescription';updated.textContent='Updated '+new Date(data.asOf).toLocaleTimeString()+' · Refreshes on request.';content.append(updated);
}
function renderAdventure(){
 const isAchievements=bookTab==='achievements',isLeaderboard=bookTab==='leaderboards';
 document.getElementById('adventureTab').setAttribute('aria-pressed',String(bookTab==='adventure'));
 document.getElementById('achievementsTab').setAttribute('aria-pressed',String(isAchievements));
 document.getElementById('leaderboardsTab').setAttribute('aria-pressed',String(isLeaderboard));
 document.getElementById('adventureOverall').hidden=isLeaderboard;
 setText(document.getElementById('bookHint'),isLeaderboard?'Compare server-wide progression, including offline characters. You remain vulnerable while reading.':isAchievements?'Long-term accomplishments. Progress is automatic, independent of chapters. Achievements are commemorative. You remain vulnerable while reading.':'Complete objectives at your own pace. Claim your rewards to unlock the next chapter. You remain vulnerable while reading.');
 if(isLeaderboard)renderLeaderboards();else if(isAchievements)renderAchievements();else renderAdventureQuests();
}
document.getElementById('adventureTab').onclick=()=>{bookTab='adventure';renderAdventure();};
document.getElementById('achievementsTab').onclick=()=>{bookTab='achievements';renderAdventure();};
document.getElementById('leaderboardsTab').onclick=()=>{bookTab='leaderboards';renderAdventure();loadLeaderboard();};
adventureButton.onclick=()=>setAdventure(adventurePanel.hidden);
document.getElementById('adventureClose').onclick=()=>setAdventure(false);
function setMastery(open){if(open)setSettings(false);if(open&&(!guideDialog.hidden||!adventurePanel.hidden||!myId||editing||!mapPanel.hidden||!adminPanel.hidden))return;masteryPanel.hidden=!open;keys.clear();primaryHeld=false;if(open)renderMastery();}
function inSpawnRing(){const p=players.find(p=>p.id===myId);return !!p&&!!spawnZone&&Math.hypot(p.x-spawnZone.x,p.y-spawnZone.y)<=spawnZone.radius;}
function syncAbilities(list){learnedAbilities=list||[];abilitySlots=(character?.loadout||[null,null,null]).map(id=>learnedAbilities.find(a=>a.id===id)||null);castTimes=abilitySlots.map(a=>a?performance.now()-a.cooldownMs+a.remainingMs:-Infinity);if(!masteryPanel.hidden)renderMastery();}
function updateSwapAccess(){const charging=!!players.find(p=>p.id===myId)?.slamWindup,allowed=inSpawnRing()&&!charging;const info=document.getElementById('swapStatus');if(info)info.textContent=inPrivatePreview()?'Private trial — rune swaps locked.':charging?'Casting — rune swaps locked.':allowed?'Inside spawn ring — rune swaps allowed.':'Outside spawn ring — rune swaps locked.';for(const select of document.querySelectorAll('[data-ability-slot]'))select.disabled=!allowed;}

function renderMastery(){
 masteryContent.replaceChildren();
 const loadout=document.createElement('section');loadout.className='masteryAbility';const heading=document.createElement('h3');heading.textContent='Equipped runes (maximum 3)';loadout.append(heading);const swap=document.createElement('p');swap.id='swapStatus';loadout.append(swap);
 for(let i=0;i<3;i++){const row=document.createElement('div');row.className='masteryRow';const label=document.createElement('label');label.textContent='Slot '+(i+1)+' · '+codeLabel(bindings['slot'+i]);const select=document.createElement('select');select.dataset.abilitySlot=String(i);select.setAttribute('aria-label',label.textContent);const empty=new Option('Empty','');select.add(empty);for(const a of learnedAbilities)select.add(new Option(a.name,a.id));select.value=abilitySlots[i]?.id||'';select.onchange=()=>{socket.emit('equipAbility',{slot:i,id:select.value||null});select.value=abilitySlots[i]?.id||'';};row.append(label,select);loadout.append(row);}
 masteryContent.append(loadout);
 for(const a of learnedAbilities){
  const section=document.createElement('section');section.className='masteryAbility';
  const title=document.createElement('h3');title.textContent=a.name+' · Level '+a.level;section.append(title);
  const info=document.createElement('p');info.textContent=a.xp+' / '+a.nextXp+' XP · '+a.points+' available point(s)';section.append(info);
  const progress=document.createElement('progress');progress.max=a.nextXp;progress.value=a.xp;progress.setAttribute('aria-label',a.name+' mastery experience');section.append(progress);
  for(const u of a.upgrades){const row=document.createElement('div');row.className='masteryRow';const label=document.createElement('span');label.textContent=u.label+' · '+u.value+' · Rank '+u.rank;const btn=document.createElement('button');btn.type='button';btn.textContent='+ 1 point';btn.disabled=inPrivatePreview()||a.points<1;btn.onclick=()=>socket.emit('upgradeAbility',{id:a.id,key:u.key});row.append(label,btn);section.append(row);}
  masteryContent.append(section);
 }
 const general=document.createElement('section');general.className='masteryAbility';const gh=document.createElement('h3');gh.textContent='Character attributes';general.append(gh);const health=document.createElement('p');health.textContent='General Mastery: '+(character?.mastery??0)+' · Max HP: '+(character?.maxHp??100);general.append(health);
 const hp=document.createElement('button');hp.type='button';hp.textContent='Upgrade health — '+(character?.costs.health??50)+' General Mastery';hp.disabled=inPrivatePreview()||!character||character.healthLevel>=18||character.mastery<character.costs.health;hp.onclick=()=>socket.emit('upgrade',{stat:'health'});general.append(hp);masteryContent.append(general);updateSwapAccess();
}
masteryButton.onclick=()=>setMastery(masteryPanel.hidden);document.getElementById('masteryClose').onclick=()=>setMastery(false);

function rebuildMap(){mapTerrain.width=mapTerrain.height=world.size;for(let y=0;y<world.size;y++)for(let x=0;x<world.size;x++){mt.fillStyle=colors[world.tiles[y][x]];mt.fillRect(x,y,1,1);}}
function setMap(open){if(open&&!guideDialog.hidden)return;if(open){setSettings(false);setMastery(false);setAdventure(false);}if(open&&(!currentAccount||!world||!adminPanel.hidden))return;mapPanel.hidden=!open;keys.clear();primaryHeld=false;mapDrag=null;if(open){mapZoom=1;mapX=mapY=0;drawMaps();}}
function drawMap(c,w,h,scale,cx,cy){c.clearRect(0,0,w,h);c.fillStyle='#101b22';c.fillRect(0,0,w,h);c.imageSmoothingEnabled=false;const ox=w/2-cx*scale,oy=h/2-cy*scale;c.drawImage(mapTerrain,ox,oy,world.size*scale,world.size*scale);if(spawnZone){c.save();c.strokeStyle='#9fe5b4';c.lineWidth=1.5;c.beginPath();c.arc(ox+spawnZone.x/TILE*scale,oy+spawnZone.y/TILE*scale,spawnZone.radius/TILE*scale,0,Math.PI*2);c.stroke();c.restore();}if(trialUI.keeper){const k=trialUI.keeper,x=ox+k.x/TILE*scale,y=oy+k.y/TILE*scale;c.fillStyle='#b7a4f0';c.strokeStyle='#30284a';c.fillRect(x-4,y-4,8,8);c.strokeRect(x-4,y-4,8,8);}if(guide){const x=ox+guide.x/TILE*scale,y=oy+guide.y/TILE*scale;c.fillStyle="#e5bd6b";c.strokeStyle="#17242d";c.beginPath();c.moveTo(x,y-5);c.lineTo(x+5,y);c.lineTo(x,y+5);c.lineTo(x-5,y);c.closePath();c.fill();c.stroke();}for(const p of players){const x=ox+p.x/TILE*scale,y=oy+p.y/TILE*scale;c.save();c.translate(x,y);c.fillStyle=p.id===myId?'#fff':'#ffb45c';c.strokeStyle='#17242d';c.lineWidth=1.5;c.beginPath();if(p.id===myId){c.rotate(p.angle);c.moveTo(7,0);c.lineTo(-4,-4);c.lineTo(-4,4);c.closePath();}else c.arc(0,0,3,0,Math.PI*2);c.fill();c.stroke();c.restore();}}
function drawMaps(){if(!world||!currentAccount||!mapTerrain.width)return;const me=players.find(p=>p.id===myId);if(me){drawMap(miniCtx,mini.width,mini.height,mini.width/64,me.x/TILE,me.y/TILE);}if(!mapPanel.hidden){const w=Math.max(1,mapCanvas.clientWidth),h=Math.max(1,mapCanvas.clientHeight);if(mapCanvas.width!==w||mapCanvas.height!==h){mapCanvas.width=w;mapCanvas.height=h;}drawMap(mapCtx,w,h,Math.min(w,h)/world.size*mapZoom,world.size/2+mapX,world.size/2+mapY);}}
mapButton.onclick=()=>setMap(mapPanel.hidden);mini.onclick=()=>setMap(true);document.getElementById('mapClose').onclick=()=>setMap(false);document.getElementById('mapReset').onclick=()=>{mapZoom=1;mapX=mapY=0;};
mapCanvas.addEventListener('wheel',e=>{e.preventDefault();mapZoom=Math.max(1,Math.min(12,mapZoom*(e.deltaY<0?1.2:1/1.2)));},{passive:false});
mapCanvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;mapDrag={x:e.clientX,y:e.clientY};mapCanvas.setPointerCapture(e.pointerId);});
mapCanvas.addEventListener('pointermove',e=>{if(!mapDrag)return;const scale=Math.min(mapCanvas.width,mapCanvas.height)/world.size*mapZoom;mapX=Math.max(-world.size/2,Math.min(world.size/2,mapX-(e.clientX-mapDrag.x)/scale));mapY=Math.max(-world.size/2,Math.min(world.size/2,mapY-(e.clientY-mapDrag.y)/scale));mapDrag={x:e.clientX,y:e.clientY};});
for(const event of ['pointerup','pointercancel','lostpointercapture'])mapCanvas.addEventListener(event,()=>mapDrag=null);
function adminFeedback(message,error=false){adminMessage.textContent=message;adminMessage.classList.toggle('error',error);}
const trialUI=initTrialUI(socket,()=>{keys.clear();primaryHeld=false;socket.emit('input',{x:0,y:0,angle:0});});
const courseEditor=initCourseEditor(socket,()=>{keys.clear();primaryHeld=false;socket.emit('input',{x:0,y:0,angle:0});});
document.getElementById('openCourseEditor').onclick=()=>{if(editing&&canEdit())courseEditor.open();};
function canEdit(){return !inPrivatePreview()&&currentAccount&&['admin','editor'].includes(currentAccount.role);}
function setEditing(value){if(value){closeGuide();setSettings(false);setAdventure(false);}setNpcMode(null);placingSpawn=false;document.getElementById('spawnPlace').classList.remove('active');if(value){setMastery(false);socket.emit('getPlayerAnchor');}editing=Boolean(value&&canEdit());editorBar.hidden=!editing;editorToggle.hidden=!canEdit();editorToggle.textContent=(editing?'Exit editor':'Editor')+' ('+codeLabel(bindings.editor)+')';keys.clear();primaryHeld=false;lastPaintKey='';updateQuestTracker();updateOnboarding();}
function closeAdmin(){adminPanel.hidden=true;keys.clear();if(adminTimer!==null){clearInterval(adminTimer);adminTimer=null;}}
async function refreshAdmin(){if(adminPanel.hidden||adminBusy)return;try{const data=await api('/api/admin/accounts');if(adminPanel.hidden)return;adminAccounts.replaceChildren();const entries=data.accounts||[];const online=entries.filter(a=>a.online).length;adminSummary.textContent=`${entries.length} registered account(s) · ${online} online · ${entries.filter(a=>a.role==='editor').length} creative editor(s)`;for(const account of entries){const row=document.createElement('div');row.className='adminRow';const info=document.createElement('div');const name=document.createElement('div');name.className='adminName';name.textContent=account.username;const meta=document.createElement('div');meta.className='adminMeta';meta.textContent=`${account.role==='admin'?'Administrator':account.role==='editor'?'Creative Editor':'Player'} · ${account.online?'Online':'Offline'}`;info.append(name,meta);row.append(info);if(account.role!=='admin'){const actions=document.createElement('div');actions.className='adminActions';const button=document.createElement('button');button.type='button';button.textContent=account.role==='editor'?'Revoke editor':'Grant editor';button.addEventListener('click',async()=>{if(adminBusy)return;const role=account.role==='editor'?'player':'editor';if(!confirm(`${role==='editor'?'Grant Creative Editor access to':'Revoke Creative Editor access from'} ${account.username}?`))return;adminBusy=true;button.disabled=true;try{await api('/api/admin/role',{accountId:account.id,role});adminFeedback(`${account.username} is now ${role==='editor'?'a Creative Editor':'a Player'}.`);}catch(e){adminFeedback(e.message,true);}finally{adminBusy=false;await refreshAdmin();}});actions.append(button);row.append(actions);}adminAccounts.append(row);}if(!entries.length)adminAccounts.textContent='No accounts found.';}catch(e){adminFeedback(e.message,true);if(/access|sign in/i.test(e.message))closeAdmin();}}
document.getElementById('enterTrialPreview').onclick=()=>{if(editing&&canEdit())socket.emit('enterTrialPreview');};exitPreviewButton.onclick=()=>{if(inPrivatePreview())socket.emit('exitTrialPreview');};editorToggle.addEventListener('click',()=>setEditing(!editing));document.querySelectorAll('[data-tile]').forEach(button=>button.addEventListener('click',()=>{selectedTile=Number(button.dataset.tile);document.querySelectorAll('[data-tile]').forEach(b=>b.classList.toggle('active',b===button));}));
adminButton.addEventListener('click',()=>{if(currentAccount?.role!=='admin')return;setMastery(false);setAdventure(false);adminPanel.hidden=false;keys.clear();primaryHeld=false;adminFeedback('');refreshAdmin();if(adminTimer!==null)clearInterval(adminTimer);adminTimer=setInterval(refreshAdmin,10000);});adminClose.addEventListener('click',closeAdmin);

async function api(url,body){const r=await fetch(url,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',...(body===undefined?{}:{body:JSON.stringify(body)})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Request failed');return d;}
function showAccount(account){keys.clear();primaryHeld=false;currentAccount=account;accountName.textContent=account.username;auth.hidden=true;accountBox.hidden=false;mini.hidden=false;setEditing(false);adminButton.hidden=account.role!=='admin';if(account.role!=='admin')closeAdmin();if(!socket.connected)socket.connect();}
function showLogin(){trialUI.reset();courseEditor.close(true);instanceId='overworld';pendingInstanceCenter=false;closeGuide();guide=null;guideRequestUntil=0;setAdventure(false);adventureSignature='';achievementSignature='';bookTab='adventure';resetLeaderboard();chapterExpanded.clear();clearQuestToasts();setSettings(false);setHudVisible(false);npcAnchors=[];wildlife=[];playerAnchor=null;spawnZone=null;setMastery(false);setMap(false);mini.hidden=true;keys.clear();primaryHeld=false;currentAccount=null;myId=null;character=null;players=[];socket.disconnect();auth.hidden=false;accountBox.hidden=true;setEditing(false);adminButton.hidden=true;closeAdmin();}
document.getElementById('authForm').addEventListener('submit',async e=>{e.preventDefault();authError.textContent='';try{const d=await api('/api/login',{username:document.getElementById('username').value,password:document.getElementById('password').value});showAccount(d.account);}catch(e){authError.textContent=e.message;}});
document.getElementById('registerButton').addEventListener('click',async()=>{authError.textContent='';try{const d=await api('/api/register',{username:document.getElementById('username').value,password:document.getElementById('password').value});showAccount(d.account);}catch(e){authError.textContent=e.message;}});
document.getElementById('renameButton').addEventListener('click',async()=>{const username=prompt('New username (3–20 letters, numbers, underscores):',currentAccount?.username||'');if(username===null)return;try{const d=await api('/api/username',{username});showAccount(d.account);}catch(e){alert(e.message);}});
document.getElementById('logoutButton').addEventListener('click',async()=>{try{await api('/api/logout',{});}catch(e){alert(e.message);}showLogin();});
api('/api/me').then(d=>showAccount(d.account)).catch(()=>showLogin());
socket.on('connect',()=>socket.emit('join'));
socket.on('accountInUse',()=>{if(confirm('This account is already connected. Continue in this tab and disconnect the previous session?'))socket.emit('join',{replace:true});else{showLogin();authError.textContent='The other session is still active. Sign in again to try later.';}});
socket.on('sessionReplaced',()=>{showLogin();authError.textContent='Your account was opened in another tab. Sign in to play here again.';});socket.on('connect_error',e=>{status.textContent=e.message;if(e.message.includes('sign in'))showLogin();});socket.on('disconnect',reason=>{if(reason==='io server disconnect'&&currentAccount){showLogin();authError.textContent='Your game session ended. Sign in to reconnect.';return;}trialUI.reset();courseEditor.close(true);instanceId='overworld';pendingInstanceCenter=true;closeGuide();guide=null;guideRequestUntil=0;myId=null;setAdventure(false);adventureSignature='';achievementSignature='';bookTab='adventure';resetLeaderboard();chapterExpanded.clear();clearQuestToasts();setSettings(false);setMastery(false);setHudVisible(false);});
socket.on('character',c=>{character=c;syncAbilities(c.abilities);refreshHud();syncAdventure();syncAchievements();});
socket.on('spawnZone',z=>{spawnZone=z;if(!masteryPanel.hidden)updateSwapAccess();});
socket.on('playerAnchor',a=>{playerAnchor=a;document.getElementById('spawnRadius').value=a.radius;document.getElementById('swapRadius').value=a.swapRadius;document.getElementById('spawnLocation').textContent='Current spawn: '+a.x+', '+a.y;});
const spawnPlace=document.getElementById('spawnPlace');
spawnPlace.onclick=()=>{if(!editing||!canEdit())return;setNpcMode(null);placingSpawn=!placingSpawn;spawnPlace.classList.toggle('active',placingSpawn);};
function sendAnchor(x,y){socket.emit('setPlayerAnchor',{x,y,radius:Number(document.getElementById('spawnRadius').value),swapRadius:Number(document.getElementById('swapRadius').value)});}
document.getElementById('spawnSave').onclick=()=>{if(editing&&canEdit()&&playerAnchor)sendAnchor(playerAnchor.x,playerAnchor.y);};
const npcSpecies=document.getElementById('npcSpecies'),npcNames={bunny:'Bunny',wolf:'Wolf',goblin:'Goblin',golem:'Stone Golem'};
const npcSelect=document.getElementById('npcSelect'),npcRadius=document.getElementById('npcRadius'),npcPopulation=document.getElementById('npcPopulation'),npcRespawn=document.getElementById('npcRespawn');
function setNpcMode(mode){npcMode=mode;document.getElementById('npcAdd').classList.toggle('active',mode==='add');document.getElementById('npcMove').classList.toggle('active',mode==='move');}
function selectedNpc(){return npcAnchors.find(a=>a.id===npcSelect.value);}
function syncNpcFields(){const a=selectedNpc();if(a){npcSpecies.value=a.species;npcRadius.value=a.radius;npcPopulation.value=a.population;npcRespawn.value=a.respawnMs/1000;}for(const id of ['npcMove','npcSave','npcDelete'])document.getElementById(id).disabled=!a;}
socket.on('npcAnchors',list=>{const prev=npcSelect.value;npcAnchors=list;npcSelect.replaceChildren(new Option('Select habitat',''));for(const a of list)npcSelect.add(new Option((npcNames[a.species]||a.species)+' ('+a.x+', '+a.y+') · '+a.population,a.id));npcSelect.value=list.some(a=>a.id===prev)?prev:(list.at(-1)?.id||'');syncNpcFields();});
npcSelect.onchange=()=>{setNpcMode(null);syncNpcFields();};
function beginNpc(mode){if(!editing||!canEdit())return;placingSpawn=false;spawnPlace.classList.remove('active');setNpcMode(npcMode===mode?null:mode);}
document.getElementById('npcAdd').onclick=()=>beginNpc('add');
document.getElementById('npcMove').onclick=()=>{if(selectedNpc())beginNpc('move');};
function sendNpc(id,x,y){socket.emit('setNpcAnchor',{id,x,y,species:npcSpecies.value,radius:Number(npcRadius.value),population:Number(npcPopulation.value),respawnMs:Number(npcRespawn.value)*1000});}
document.getElementById('npcSave').onclick=()=>{const a=selectedNpc();if(editing&&canEdit()&&a)sendNpc(a.id,a.x,a.y);};
document.getElementById('npcDelete').onclick=()=>{const a=selectedNpc();if(editing&&canEdit()&&a&&confirm('Delete this NPC habitat and its creatures?'))socket.emit('deleteNpcAnchor',{id:a.id});};

socket.on('notice',msg=>{notice=msg;noticeUntil=performance.now()+3200;});const colors=['#508b4b','#8b6744','#2877ad','#777b83','#225b31','#172235'];let W=innerWidth,H=innerHeight,dpr=1;
function resize(){W=innerWidth;H=innerHeight;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);canvas.style.width=W+'px';canvas.style.height=H+'px';ctx.setTransform(dpr,0,0,dpr,0,0);}addEventListener('resize',resize);resize();
fetch('/api/world').then(r=>r.json()).then(data=>{if(world)return;world=data;rebuildMap();camera.x=world.size*TILE/2-W/(2*zoom);camera.y=world.size*TILE/2-H/(2*zoom);}).catch(()=>status.textContent='Could not load world');socket.on('worldSnapshot',data=>{const next=data.instanceId||'overworld';if(next!==instanceId){trialUI.reset();courseEditor.close(true);instanceId=next;players=[];projectiles=[];dummies=[];wildlife=[];combatFx=[];seenEvents.clear();guide=null;spawnZone=null;playerAnchor=null;npcAnchors=[];hitFlashUntil=deathFlashUntil=0;keys.clear();primaryHeld=false;attemptTimes=[];closeGuide();setAdventure(false);setSettings(false);setMastery(false);setMap(false);setEditing(false);pendingInstanceCenter=true;}world=data;terrainChunks.clear();rebuildMap();exitPreviewButton.hidden=!inPrivatePreview();});socket.on('welcome',d=>{myId=d.id;character=d.character;syncAbilities(d.abilities||d.character.abilities);attemptTimes=[];seenEvents.clear();combatFx=[];setHudVisible(true);setPerf(showPerf);refreshHud();refreshSlots(performance.now());syncAdventure();syncAchievements();});socket.on('state',d=>{if((d.instanceId||'overworld')!==instanceId)return;trialUI.onState(d.trial);exitPreviewButton.textContent=d.trial?.ranked?'Abandon trial':'Leave preview';players=d.players;if(pendingInstanceCenter&&players.some(p=>p.id===myId)){recenterCamera();pendingInstanceCenter=false;}projectiles=d.projectiles;dummies=d.dummies;wildlife=d.wildlife||[];if(!masteryPanel.hidden)updateSwapAccess();for(const ev of d.combatEvents||[]){if(seenEvents.has(ev.id))continue;seenEvents.add(ev.id);combatFx.push({...ev,born:performance.now()});if(ev.target===myId){hitFlashUntil=performance.now()+220;if(ev.type==='death')deathFlashUntil=performance.now()+800;}}if(seenEvents.size>500)seenEvents.clear();refreshHud();updateOnboarding()});
function recenterCamera(){
 const me=players.find(p=>p.id===myId);if(!me||!world)return;
 Object.assign(camera,centerCameraPosition(me,W,H,zoom,world.size*TILE));
}
function menuBack(){
 if(!guideDialog.hidden)closeGuide();
 else if(!adventurePanel.hidden)setAdventure(false);
 else if(!settingsPanel.hidden)setSettings(false);
 else if(!masteryPanel.hidden)setMastery(false);
 else if(!mapPanel.hidden)setMap(false);
 else if(!adminPanel.hidden)closeAdmin();
 else if(editing)setEditing(false);
 else setSettings(true);
}
addEventListener('keydown', e => {
 if(courseEditor.isOpen()||trialUI.isOpen())return;
 if(!settingsPanel.hidden&&bindingCapture){
  e.preventDefault();e.stopImmediatePropagation();
  if(e.repeat)return;
  if(e.code==='Escape'){cancelBinding();return;}
  if(e.ctrlKey||e.altKey||e.metaKey){bindingStatus.textContent='Use a single key without Ctrl, Alt or Meta.';return;}
  finishBinding(e.code);return;
 }
 if(e.code==='Escape'&&myId&&(!guideDialog.hidden||!adventurePanel.hidden||!settingsPanel.hidden||!masteryPanel.hidden||!mapPanel.hidden||!adminPanel.hidden||editing)){if(!e.repeat)menuBack();e.preventDefault();return;}
 const target=e.target;
 if(target instanceof HTMLElement&&(target.matches('input, textarea, select')||target.isContentEditable)){
  keys.clear();primaryHeld=false;return;
 }
 if(!currentAccount||!myId||e.ctrlKey||e.altKey||e.metaKey)return;
 const action=actionFor(bindings,e.code,editing);
 // Escape stays an unconditional back/close key even when the menu is rebound.
 if(e.code==='Escape'||action==='menu'){if(!e.repeat)menuBack();e.preventDefault();return;}
 if(action==='perf'){if(!e.repeat)setPerf(!showPerf);e.preventDefault();return;}
 if(!guideDialog.hidden||!settingsPanel.hidden)return;
 if(action==='adventure'&&!e.repeat){setAdventure(adventurePanel.hidden);e.preventDefault();return;}
 if(!adventurePanel.hidden)return;
 if(action==='mastery'&&!e.repeat&&mapPanel.hidden&&adminPanel.hidden&&!editing){setMastery(masteryPanel.hidden);e.preventDefault();return;}
 if(!masteryPanel.hidden)return;
 if(action==='map'&&!e.repeat&&adminPanel.hidden){setMap(mapPanel.hidden);e.preventDefault();return;}
 if(!mapPanel.hidden||!adminPanel.hidden)return;
 if(action==='editor'){if(!e.repeat&&canEdit())setEditing(!editing);e.preventDefault();return;}
 if(action==='center'){if(!e.repeat)recenterCamera();e.preventDefault();return;}
 if(editing&&action?.startsWith('tile')){if(!e.repeat){selectedTile=Number(action.slice(4));document.querySelectorAll('[data-tile]').forEach(b=>b.classList.toggle('active',Number(b.dataset.tile)===selectedTile));}e.preventDefault();return;}
 if(!editing&&action?.startsWith('slot')){
  if(!e.repeat){const slot=Number(action.slice(4));if(slot===0)primaryHeld=true;castAbility(slot);}
  e.preventDefault();return;
 }
 if(action==='health'){if(!e.repeat)socket.emit('upgrade',{stat:'health'});e.preventDefault();return;}
 if(['up','upAlt','down','downAlt','left','leftAlt','right','rightAlt'].includes(action)){keys.add(e.code);e.preventDefault();}
});
addEventListener('keyup',e=>{keys.delete(e.code);if(!editing&&e.code===bindings.slot0)primaryHeld=false;});
addEventListener('blur',()=>{keys.clear();primaryHeld=false;});
document.addEventListener('focusin',e=>{if(e.target.matches?.('input, textarea, select, [contenteditable=true]')){keys.clear();primaryHeld=false;}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();primaryHeld=false;}});
function gamePointerDown(e){
 mouse.x=e.clientX;mouse.y=e.clientY;
 if(!myId||trialUI.isOpen()||!guideDialog.hidden||!adventurePanel.hidden||!settingsPanel.hidden||!masteryPanel.hidden||!mapPanel.hidden||!adminPanel.hidden)return;
 if(editing){
  if(e.button!==0)return;
  if(npcMode){primaryHeld=false;const a=selectedNpc(),id=npcMode==='add'?null:a?.id;if(id!==undefined)sendNpc(id,Math.floor((camera.x+mouse.x/zoom)/TILE),Math.floor((camera.y+mouse.y/zoom)/TILE));setNpcMode(null);return;}
  if(placingSpawn){primaryHeld=false;sendAnchor(Math.floor((camera.x+mouse.x/zoom)/TILE),Math.floor((camera.y+mouse.y/zoom)/TILE));placingSpawn=false;spawnPlace.classList.remove('active');return;}
  primaryHeld=true;paintTile();return;
 }
 if(e.button===0&&trialUI.keeper&&Math.abs(camera.x+mouse.x/zoom-trialUI.keeper.x)<=19&&Math.abs(camera.y+mouse.y/zoom-trialUI.keeper.y)<=19){e.preventDefault();trialUI.speak();return;}
 if(e.button===0&&guide&&Math.abs(camera.x+mouse.x/zoom-guide.x)<=19&&Math.abs(camera.y+mouse.y/zoom-guide.y)<=19){e.preventDefault();speakGuide();return;}
 const action=actionFor(bindings,'Mouse'+e.button,false);
 if(action?.startsWith('slot')){e.preventDefault();const slot=Number(action.slice(4));if(slot===0)primaryHeld=true;castAbility(slot);}
}
canvas.addEventListener('mousedown',gamePointerDown);canvas.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')gamePointerDown(e);});
addEventListener('mouseup',e=>{if(editing?e.button===0:'Mouse'+e.button===bindings.slot0)primaryHeld=false;});
addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')primaryHeld=false;});
addEventListener('pointercancel',()=>{primaryHeld=false;});
canvas.addEventListener('pointermove',e=>{mouse.x=e.clientX;mouse.y=e.clientY;if(editing&&primaryHeld)paintTile();});
updateBindingLabels();
function paintTile(){if(!editing||!myId||!world||!adminPanel.hidden)return;const x=Math.floor((camera.x+mouse.x/zoom)/TILE),y=Math.floor((camera.y+mouse.y/zoom)/TILE);if(x<0||y<0||x>=world.size||y>=world.size)return;const key=x+','+y+','+selectedTile;const now=performance.now();if(key===lastPaintKey||now-lastPaint<75)return;lastPaint=now;lastPaintKey=key;socket.emit('editTile',{x,y,tile:selectedTile});}
socket.on('tileChanged',({x,y,tile})=>{if(!world||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=world.size||y>=world.size||!Number.isInteger(tile)||tile<0||tile>4)return;world.tiles[y][x]=tile;mt.fillStyle=colors[tile];mt.fillRect(x,y,1,1);terrainChunks.delete(Math.floor(x/CHUNK_TILES)+','+Math.floor(y/CHUNK_TILES));if(editing)lastPaintKey='';});function castAbility(slot){const a=abilitySlots[slot];if(!a||editing||trialUI.isOpen()||!guideDialog.hidden||!adventurePanel.hidden||!settingsPanel.hidden||!masteryPanel.hidden||!adminPanel.hidden||!mapPanel.hidden||!myId||!world||performance.now()-(castTimes[slot]??-Infinity)<a.cooldownMs||performance.now()-(attemptTimes[slot]??-Infinity)<100)return;const me=players.find(p=>p.id===myId);if(!me||me.slamWindup)return;const angle=Math.atan2(camera.y+mouse.y/zoom-me.y,camera.x+mouse.x/zoom-me.x);socket.emit('castAbility',{slot,angle});attemptTimes[slot]=performance.now();}
socket.on('abilityCast',d=>{if(abilitySlots[d.slot]?.id===d.id){abilitySlots[d.slot].cooldownMs=d.cooldownMs;castTimes[d.slot]=performance.now();}});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{e.preventDefault();const old=zoom;zoom=Math.max(.6,Math.min(2.3,zoom*(e.deltaY<0?1.1:1/1.1)));const wx=camera.x+e.clientX/old,wy=camera.y+e.clientY/old;camera.x=wx-e.clientX/zoom;camera.y=wy-e.clientY/zoom;},{passive:false});
function update(){if(courseEditor.isOpen()||trialUI.isOpen()||!guideDialog.hidden||!adventurePanel.hidden||!mapPanel.hidden||!masteryPanel.hidden||!settingsPanel.hidden||!adminPanel.hidden){if(myId)socket.emit("input",{x:0,y:0,angle:players.find(p=>p.id===myId)?.angle||0});return;}if(primaryHeld){if(editing)paintTile();else castAbility(0);}if(!world||!myId)return;const me=players.find(p=>p.id===myId);if(!me)return;const {x,y}=movementVector(bindings,keys);const angle=Math.atan2(camera.y+mouse.y/zoom-me.y,camera.x+mouse.x/zoom-me.x);socket.emit('input',{x,y,angle});const sw=W/zoom,sh=H/zoom;const sx=me.x-camera.x,sy=me.y-camera.y;const left=sw*.25,right=sw*.75,top=sh*.25,bottom=sh*.75;if(sx<left)camera.x=me.x-left;if(sx>right)camera.x=me.x-right;if(sy<top)camera.y=me.y-top;if(sy>bottom)camera.y=me.y-bottom;camera.x=Math.max(0,Math.min(world.size*TILE-sw,camera.x));camera.y=Math.max(0,Math.min(world.size*TILE-sh,camera.y));}
// Static terrain is cached in small chunks; actors and combat remain dynamic.
const CHUNK_TILES=16,CHUNK_PX=CHUNK_TILES*TILE,MAX_CACHED_CHUNKS=48;
const terrainChunks=new Map();let renderedChunks=0,drawMs=0,measuredFps=0,frameSamples=0,lastFpsSample=performance.now(),showPerf=false;try{showPerf=localStorage.getItem('prisma.perf')==='1';}catch{}
function getTerrainChunk(cx,cy){
 const key=cx+','+cy;
 if(terrainChunks.has(key)){const existing=terrainChunks.get(key);terrainChunks.delete(key);terrainChunks.set(key,existing);return existing;}
 const off=document.createElement('canvas');off.width=CHUNK_PX;off.height=CHUNK_PX;
 const c=off.getContext('2d',{alpha:false});
 for(let iy=0;iy<CHUNK_TILES;iy++)for(let ix=0;ix<CHUNK_TILES;ix++){
  const x=cx*CHUNK_TILES+ix,y=cy*CHUNK_TILES+iy;
  if(y>=world.size||x>=world.size)continue;
  const t=world.tiles[y][x],px=ix*TILE,py=iy*TILE;
  c.fillStyle=colors[t];c.fillRect(px,py,TILE+0.3,TILE+0.3);if(t===5){c.strokeStyle='#9682ce';c.lineWidth=2;c.beginPath();c.moveTo(px+3,py+TILE-3);c.lineTo(px+TILE-3,py+3);c.stroke();}
  if(t===4){c.fillStyle='#163d25';c.beginPath();c.arc(px+16,py+16,13,0,Math.PI*2);c.fill();}
  else if(t===3){c.fillStyle='#9fa2a7';c.fillRect(px+7,py+7,18,18);}
 }
 terrainChunks.set(key,off);
 if(terrainChunks.size>MAX_CACHED_CHUNKS)terrainChunks.delete(terrainChunks.keys().next().value);
 return off;
}
function drawTerrain(){
 const sw=W/zoom,sh=H/zoom;
 const x0=Math.max(0,Math.floor(camera.x/CHUNK_PX)),y0=Math.max(0,Math.floor(camera.y/CHUNK_PX));
 const x1=Math.min(Math.ceil(world.size/CHUNK_TILES),Math.ceil((camera.x+sw)/CHUNK_PX));
 const y1=Math.min(Math.ceil(world.size/CHUNK_TILES),Math.ceil((camera.y+sh)/CHUNK_PX));
 renderedChunks=0;
 for(let cy=y0;cy<y1;cy++)for(let cx=x0;cx<x1;cx++){
  ctx.drawImage(getTerrainChunk(cx,cy),cx*CHUNK_PX,cy*CHUNK_PX);renderedChunks++;
 }
}
function drawCourseMarkers(){
 const course=world?.course;if(!course)return;
 ctx.save();ctx.lineWidth=2/zoom;ctx.font=(14/zoom)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 for(const [p,label,color] of [[course.start,'START','#92e5bf'],[course.finish,'FINISH','#f5dc83']]){
  const x=(p.x+.5)*TILE,y=(p.y+.5)*TILE;ctx.strokeStyle=color;ctx.strokeRect(x-14,y-14,28,28);ctx.fillStyle=color;ctx.fillText(label,x,y-23/zoom);
 }
 for(const [i,e] of course.encounters.entries()){const progress=trialUI.state?.encounters[i];ctx.strokeStyle=progress?.done?'#75e3ae99':'#e7ae6899';ctx.strokeRect((e.x-e.radius)*TILE,(e.y-e.radius)*TILE,(2*e.radius+1)*TILE,(2*e.radius+1)*TILE);ctx.fillStyle=ctx.strokeStyle;ctx.fillText(progress?.done?'CLEARED':e.kind==='arena'?'ARENA '+(i+1):'ENCOUNTER '+(i+1),(e.x+.5)*TILE,(e.y-e.radius)*TILE-4);}
 for(const [i,p] of (course.checkpoints||[]).entries()){const x=(p.x+.5)*TILE,y=(p.y+.5)*TILE;ctx.strokeStyle=trialUI.state?.checkpoints[i]?'#8ce2a1':'#a6d9ff';ctx.strokeRect(x-12,y-12,24,24);ctx.fillStyle=ctx.strokeStyle;ctx.fillText(trialUI.state?.checkpoints[i]?'✓':'CP '+(i+1),x,y-18/zoom);}
 for(const g of (course.gates||[])){if(trialUI.state?.encounters[g.encounter]?.done)continue;ctx.fillStyle='#b98752';ctx.fillRect(g.x*TILE+3,g.y*TILE+3,TILE-6,TILE-6);ctx.strokeStyle='#ffe4a3';ctx.strokeRect(g.x*TILE+3,g.y*TILE+3,TILE-6,TILE-6);}
 ctx.restore();
}
function draw(){ctx.clearRect(0,0,W,H);if(!world){ctx.fillStyle='white';ctx.fillText('Loading world…',W/2-50,H/2);return;}ctx.save();ctx.scale(zoom,zoom);ctx.translate(-camera.x,-camera.y);drawTerrain();drawCourseMarkers();if(spawnZone){ctx.save();ctx.strokeStyle='#9fe5b4';ctx.lineWidth=2/zoom;ctx.setLineDash([10/zoom,6/zoom]);ctx.beginPath();ctx.arc(spawnZone.x,spawnZone.y,spawnZone.radius,0,Math.PI*2);ctx.stroke();ctx.restore();}if(editing&&canEdit()&&playerAnchor){const x=(playerAnchor.x+.5)*TILE,y=(playerAnchor.y+.5)*TILE;ctx.save();ctx.fillStyle='#a65bdb';ctx.fillRect(x-14,y-14,28,28);ctx.strokeStyle='#fff';ctx.strokeRect(x-14,y-14,28,28);ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText('PLAYER SPAWN',x,y-22);if(playerAnchor.radius){ctx.strokeStyle='#c88dff';ctx.beginPath();ctx.arc(x,y,playerAnchor.radius*TILE,0,Math.PI*2);ctx.stroke();}ctx.restore();}if(editing&&canEdit()){for(const a of npcAnchors){const x=(a.x+.5)*TILE,y=(a.y+.5)*TILE;ctx.save();ctx.strokeStyle=a.id===npcSelect.value?'#ffe4a3':'#f5b66c';ctx.lineWidth=2/zoom;ctx.setLineDash([7/zoom,5/zoom]);ctx.beginPath();ctx.arc(x,y,a.radius*TILE,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#e69b4b';ctx.fillRect(x-13,y-13,26,26);ctx.strokeRect(x-13,y-13,26,26);ctx.fillStyle='#fff';ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillText((npcNames[a.species]||a.species).toUpperCase()+' · '+a.population,x,y-20);ctx.restore();}}
drawGuide();trialUI.draw(ctx,camera,zoom,W,H,!!myId&&!editing&&!trialUI.isOpen()&&guideDialog.hidden&&adventurePanel.hidden&&settingsPanel.hidden&&masteryPanel.hidden&&mapPanel.hidden&&adminPanel.hidden,players.find(p=>p.id===myId));
for(const n of wildlife){const margin=n.species==='goblin'&&n.state==='windup'?384:n.species==='golem'?132:45;if(n.x<camera.x-margin||n.y<camera.y-margin||n.x>camera.x+W/zoom+margin||n.y>camera.y+H/zoom+margin)continue;if(n.species==='golem'){ctx.save();ctx.strokeStyle=n.state==='windup'?'#ff876c':'#e2b68580';ctx.lineWidth=n.state==='windup'?2.5:1;ctx.setLineDash(n.state==='windup'?[]:[7,7]);ctx.beginPath();ctx.arc(n.x,n.y,128,0,Math.PI*2);if(n.state==='windup'){ctx.fillStyle='#f85b4140';ctx.fill();}ctx.stroke();if(n.state==='windup'){ctx.setLineDash([]);ctx.strokeStyle='#ffc29e';ctx.beginPath();ctx.arc(n.x,n.y,128,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-Math.min(1,n.windupRemainingMs/1200)));ctx.stroke();}ctx.restore();}ctx.save();ctx.translate(n.x,n.y);ctx.rotate(n.angle);if(n.species==='wolf'){ctx.fillStyle='#919ca3';ctx.beginPath();ctx.ellipse(-4,0,15,8,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#6e7881';ctx.beginPath();ctx.moveTo(-16,-3);ctx.lineTo(-28,-8);ctx.lineTo(-21,3);ctx.closePath();ctx.fill();ctx.fillStyle='#b7c1c7';ctx.beginPath();ctx.moveTo(5,-7);ctx.lineTo(7,-13);ctx.lineTo(12,-7);ctx.lineTo(17,-11);ctx.lineTo(18,-5);ctx.lineTo(25,0);ctx.lineTo(17,6);ctx.lineTo(5,7);ctx.closePath();ctx.fill();ctx.fillStyle='#222';ctx.beginPath();ctx.arc(17,-3,1.5,0,Math.PI*2);ctx.arc(17,3,1.5,0,Math.PI*2);ctx.arc(24,0,2,0,Math.PI*2);ctx.fill();}else if(n.species==='golem'){ctx.fillStyle='#6e746b';ctx.fillRect(-12,-15,25,30);ctx.fillStyle='#9b9e90';ctx.fillRect(-9,-10,23,20);ctx.fillStyle='#777d76';ctx.fillRect(-8,-21,16,8);ctx.fillRect(-8,13,16,8);ctx.fillStyle='#bcbcaf';ctx.fillRect(8,-8,11,16);ctx.fillStyle='#ffad58';ctx.fillRect(15,-5,3,3);ctx.fillRect(15,2,3,3);}else if(n.species==='goblin'){ctx.fillStyle='#537e43';ctx.fillRect(-10,-10,20,20);ctx.fillStyle='#a0c86b';ctx.beginPath();ctx.arc(5,0,9,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(2,-7);ctx.lineTo(-5,-15);ctx.lineTo(10,-8);ctx.moveTo(2,7);ctx.lineTo(-5,15);ctx.lineTo(10,8);ctx.fill();ctx.strokeStyle='#653e29';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(12,-11);ctx.quadraticCurveTo(24,0,12,11);ctx.stroke();}else{ctx.fillStyle='#e7dfcd';ctx.beginPath();ctx.ellipse(-3,0,10,7,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f7eee1';ctx.beginPath();ctx.arc(6,0,6,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(1,-4,8,2.5,-.25,0,Math.PI*2);ctx.ellipse(1,4,8,2.5,.25,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(-13,0,3.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#39332e';ctx.beginPath();ctx.arc(9,-2,1.2,0,Math.PI*2);ctx.arc(9,2,1.2,0,Math.PI*2);ctx.fill();}ctx.restore();if(n.species==='wolf'&&n.state==='windup'){ctx.save();ctx.fillStyle='#ff72534d';ctx.strokeStyle='#ffad82';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(n.x,n.y);ctx.arc(n.x,n.y,48,n.attackAngle-Math.PI/3,n.attackAngle+Math.PI/3);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}if(n.species==='goblin'&&n.state==='windup'){ctx.save();ctx.translate(n.x,n.y);ctx.rotate(n.attackAngle);ctx.fillStyle='#ffb05b28';ctx.fillRect(0,-8,384,16);ctx.strokeStyle='#ffc06a';ctx.lineWidth=1.5;ctx.setLineDash([9,5]);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(384,0);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#ffb05b';ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.stroke();ctx.restore();}ctx.fillStyle='#222';ctx.fillRect(n.x-15,n.y-23,30,4);ctx.fillStyle='#6fe37e';ctx.fillRect(n.x-15,n.y-23,30*n.hp/n.maxHp,4);ctx.fillStyle='#fff';ctx.font='10px system-ui';ctx.textAlign='center';ctx.fillText((npcNames[n.species]||n.species)+' '+n.hp+'/'+n.maxHp,n.x,n.y-27);}
for(const d of dummies){ctx.fillStyle=d.hp>0?'#e55c55':'#555';ctx.fillRect(d.x-14,d.y-14,28,28);ctx.fillStyle='#222';ctx.fillRect(d.x-18,d.y-25,36,5);ctx.fillStyle='#6fe37e';ctx.fillRect(d.x-18,d.y-25,36*d.hp/100,5);ctx.font='10px system-ui';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText(d.hp>0?`${d.hp}/100`:'RESPAWNING',d.x,d.y-30);}
for(const a of projectiles){ctx.save();ctx.translate(a.x,a.y);ctx.rotate(Math.atan2(a.vy,a.vx));ctx.shadowColor=a.kind==='reflected'?'#ec83ff':a.kind==='npc'?'#ff9a45':'#6ae7ff';ctx.shadowBlur=16;ctx.fillStyle=a.kind==='reflected'?'#e49afc':a.kind==='npc'?'#ffad56':'#64dfff';ctx.beginPath();ctx.ellipse(0,0,13,5,0,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle=a.kind==='reflected'?'#ffe7ff':a.kind==='npc'?'#fff0c4':'#e7ffff';ctx.beginPath();ctx.ellipse(3,0,6,2.5,0,0,Math.PI*2);ctx.fill();ctx.restore();}
for(const p of players){if(p.slamWindup){const r=p.slamWindup.range;ctx.save();ctx.fillStyle=p.id===myId?'#e6bc7540':'#f6a86238';ctx.strokeStyle='#f4cf8d';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.strokeStyle='#fff0b1';ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x,p.y,r,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-Math.min(1,p.slamWindup.remainingMs/1200)));ctx.stroke();ctx.restore();}ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.fillStyle=p.color;ctx.fillRect(-11,-11,22,22);ctx.fillStyle='#ffffff';ctx.fillRect(5,-3,13,6);ctx.restore();ctx.fillStyle='#202020';ctx.fillRect(p.x-14,p.y-22,28,4);ctx.fillStyle='#66e38b';ctx.fillRect(p.x-14,p.y-22,28*(p.hp??100)/(p.maxHp??100),4);ctx.textAlign='center';ctx.font='11px system-ui';ctx.fillStyle='#fff';ctx.fillText(p.id===myId?'YOU':p.username||`Player ${p.id.slice(0,4)}`,p.x,p.y-31);}const nowFx=performance.now();combatFx=combatFx.filter(e=>nowFx-e.born<850);for(const e of combatFx){const age=(nowFx-e.born)/850;ctx.save();ctx.globalAlpha=Math.max(0,1-age);if(e.type==='cleave'||e.type==='npcBite'){ctx.globalAlpha=Math.max(0,1-age*3)*0.65;ctx.fillStyle=e.type==='npcBite'?'#ff755b':'#ffd18b';ctx.beginPath();ctx.moveTo(e.x,e.y);ctx.arc(e.x,e.y,e.range,e.angle-e.halfAngle,e.angle+e.halfAngle);ctx.closePath();ctx.fill();}else if(e.type==='npcSlam'||e.type==='playerSlam'){ctx.globalAlpha=Math.max(0,1-age*2)*.7;ctx.strokeStyle=e.type==='playerSlam'?'#ffe2a3':'#ff865b';ctx.lineWidth=5*(1-age)+1;ctx.beginPath();ctx.arc(e.x,e.y,e.range,0,Math.PI*2);ctx.stroke();}else if(e.type==='resist'||e.type==='reflect'){ctx.textAlign='center';ctx.font='bold 12px system-ui';ctx.fillStyle=e.type==='resist'?'#ffd4a0':'#f3b3ff';ctx.fillText(e.type==='resist'?'RESISTED':'REFLECTED',e.x,e.y-49-age*17);}else if(e.type==='hit'){ctx.textAlign='center';ctx.font='bold 17px system-ui';ctx.fillStyle='#fff0a8';ctx.fillText('-'+e.amount,e.x,e.y-34-age*30);ctx.strokeStyle='#fff0a8';ctx.lineWidth=2;ctx.beginPath();ctx.arc(e.x,e.y,16+age*24,0,Math.PI*2);ctx.stroke();}else{ctx.strokeStyle='#ff7b75';ctx.lineWidth=4*(1-age)+1;ctx.beginPath();ctx.arc(e.x,e.y,12+age*42,0,Math.PI*2);ctx.stroke();}ctx.restore();}ctx.restore();if(editing&&world){const tx=Math.floor((camera.x+mouse.x/zoom)/TILE),ty=Math.floor((camera.y+mouse.y/zoom)/TILE);if(tx>=0&&ty>=0&&tx<world.size&&ty<world.size){ctx.save();ctx.strokeStyle='#ffed80';ctx.lineWidth=2;ctx.strokeRect((tx*TILE-camera.x)*zoom,(ty*TILE-camera.y)*zoom,TILE*zoom,TILE*zoom);ctx.restore();}}if(performance.now()<hitFlashUntil){ctx.fillStyle='rgba(255,65,65,0.13)';ctx.fillRect(0,0,W,H);}if(performance.now()<deathFlashUntil){ctx.textAlign='center';ctx.font='bold 28px system-ui';ctx.fillStyle='#ffe3e3';ctx.fillText('DEFEATED — RESPAWNED',W/2,H/2-75);}if(performance.now()<noticeUntil){ctx.textAlign='center';ctx.font='bold 16px system-ui';ctx.fillStyle='#fff';ctx.fillText(notice,W/2,45);}}

let last=0;function frame(t){if(t-last>15){update();const begin=performance.now();draw();if(t-lastMapDraw>=100){drawMaps();if(myId){refreshSlots(t);if(showPerf)setText(perfPanel,'FPS '+measuredFps+' · Draw '+drawMs.toFixed(1)+'ms\nZoom '+zoom.toFixed(2)+' · Chunks '+renderedChunks);}lastMapDraw=t;}drawMs=performance.now()-begin;last=t;frameSamples++;if(t-lastFpsSample>=1000){measuredFps=Math.round(frameSamples*1000/(t-lastFpsSample));frameSamples=0;lastFpsSample=t;}}requestAnimationFrame(frame);}requestAnimationFrame(frame);})();





