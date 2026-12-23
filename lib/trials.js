// Ranked courses pin their published layout; each revision has independent records.
import {validateCourse} from './courses.js';
export const TRIAL_COUNTDOWN_MS=3000;
export const MAX_TRIAL_MS=60*60*1000;
export const emptyTrialStore=()=>({published:{},records:{}});
export const trialKey=course=>course.id+':'+course.revision;
const validId=id=>typeof id==='string'&&/^course-[0-9a-f-]{36}$/.test(id);
const validAccount=id=>typeof id==='string'&&id.length>0&&id.length<=100&&!['__proto__','constructor','prototype'].includes(id);
export function readTrialStore(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||!raw.published||typeof raw.published!=='object'||!raw.records||typeof raw.records!=='object'||Array.isArray(raw.published)||Array.isArray(raw.records))throw Error('Invalid trial records; restore backup.');
 const out=emptyTrialStore();
 for(const [id,c] of Object.entries(raw.published)){
  if(!validId(id)||c.id!==id||!Number.isSafeInteger(c.revision)||c.revision<1)throw Error('Invalid published course.');
  out.published[id]={...validateCourse(c),id,revision:c.revision};
 }
 for(const [key,entries] of Object.entries(raw.records)){
  const [id,r,...rest]=key.split(':');if(!validId(id)||rest.length||!/^\d+$/.test(r)||Number(r)<1||!Number.isSafeInteger(Number(r))||!entries||typeof entries!=='object'||Array.isArray(entries))throw Error('Invalid trial record group.');
  out.records[key]={};
  for(const [id,ms] of Object.entries(entries)){
   if(!validAccount(id)||!Number.isSafeInteger(ms)||ms<1||ms>MAX_TRIAL_MS)throw Error('Invalid completion time.');
   out.records[key][id]=ms;
  }
 }
 return out;
}
export function publishTrial(store,course){
 const snapshot={...validateCourse(course),id:course.id,revision:course.revision};
 if(!validId(snapshot.id)||!Number.isSafeInteger(snapshot.revision)||snapshot.revision<1)throw Error('Invalid course revision.');
 const previous=store.published[snapshot.id];
 if(previous&&previous.revision>snapshot.revision)throw Error('Cannot publish an older revision.');
 return {...store,published:{...store.published,[snapshot.id]:snapshot}};
}
export function recordTrial(store,course,accountId,ms){
 if(!validAccount(accountId)||!Number.isSafeInteger(ms)||ms<1||ms>MAX_TRIAL_MS)throw Error('Invalid trial time.');
 const key=trialKey(course),old=store.records[key]||{},previous=old[accountId]??null;
 if(previous!==null&&previous<=ms)return {store,newBest:false,previous,best:previous};
 const next={...store,records:{...store.records,[key]:{...old,[accountId]:ms}}};
 return {store:next,newBest:true,previous,best:ms};
}
export function trialRankings(store,course,accounts,viewerId){
 const entries=store.records[trialKey(course)]||{};
 const list=Object.entries(entries).filter(([id])=>Object.hasOwn(accounts,id)).map(([id,ms])=>({id,username:accounts[id].username,ms})).sort((a,b)=>a.ms-b.ms||a.username.localeCompare(b.username)||a.id.localeCompare(b.id));
 let rank=0,prev=null;
 const ranked=list.map((row,index)=>{if(row.ms!==prev)rank=index+1;prev=row.ms;return {...row,rank};});
 const safe=({username,ms,rank})=>({username,ms,rank});
 return {courseId:course.id,revision:course.revision,name:course.name,top:ranked.slice(0,50).map(safe),own:ranked.find(x=>x.id===viewerId)?safe(ranked.find(x=>x.id===viewerId)):null,total:ranked.length};
}
export function makeTrial(course,ranked,now){
 return {ranked,startsAt:now+TRIAL_COUNTDOWN_MS,checkpoints:course.checkpoints.map(()=>false),encounters:course.encounters.map(()=>({wave:-1,done:false})),result:null};
}
export const tileWithin=(x,y,point,radius=0)=>Math.abs(Math.floor(x/32)-point.x)<=radius&&Math.abs(Math.floor(y/32)-point.y)<=radius;
export function courseCompleted(trial){return trial.checkpoints.every(Boolean)&&trial.encounters.every(e=>e.done);}
export function publicTrial(ctx,now){
 const t=ctx.trial;if(!t)return null;
 return {ranked:t.ranked,phase:now<t.startsAt?'countdown':'running',countdownMs:Math.max(0,t.startsAt-now),elapsedMs:Math.max(0,now-t.startsAt),checkpoints:[...t.checkpoints],encounters:t.encounters.map((e,i)=>({wave:e.wave,done:e.done,waves:ctx.course.encounters[i].waves.length})),ready:courseCompleted(t)};
}
