// Server-only quest catalog. Stable IDs are persisted; display names can change.
// Damage progress is integer hundredths, just like Ability Mastery XP.
const chapters=[
 {id:'awakening',title:'The Awakening',quests:[
  {id:'first_hunt',title:'First Hunt',description:'Defeat 3 Bunnies.',event:'kill',key:'bunny',target:3,reward:15},
  {id:'harnessing_magic',title:'Harnessing Magic',description:'Deal 30 HP of damage to NPCs with Magic Bolt.',event:'damage',key:'magic_bolt',target:3000,scale:100,reward:15},
  {id:'close_quarters',title:'Close Quarters',description:'Deal 30 HP of damage to NPCs with Cleave.',event:'damage',key:'cleave',target:3000,scale:100,reward:15}
 ]},
 {id:'wilderness',title:'Into the Wilderness',quests:[
  {id:'into_the_wild',title:'Into the Wild',description:'Defeat a Wolf.',event:'kill',key:'wolf',target:1,reward:25},
  {id:'stronger_self',title:'A Stronger Self',description:'Upgrade your maximum health once.',state:'healthLevel',target:1,reward:15}
 ]}
];
const catalog=new Map(chapters.flatMap(ch=>ch.quests.map(q=>[q.id,q])));
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function initAdventure(c,existing=true){
 if(!Object.hasOwn(c,'adventure'))c.adventure={version:1,owned:existing,quests:{},tracked:null};
 const a=c.adventure;
 if(!isRecord(a)||a.version!==1||!isRecord(a.quests)||!(a.tracked===null||typeof a.tracked==='string'))throw Error('Invalid Adventure Book save.');
 if(!Object.hasOwn(a,'owned'))a.owned=true; // Legacy books are grandfathered.
 if(typeof a.owned!=='boolean')throw Error('Invalid book ownership.');
 for(const q of catalog.values()){
  if(!Object.hasOwn(a.quests,q.id))a.quests[q.id]={progress:0,claimed:false};
  const r=a.quests[q.id];if(!isRecord(r)||!Number.isSafeInteger(r.progress)||r.progress<0||typeof r.claimed!=='boolean')throw Error('Invalid quest progress save: '+q.id);
 }
 if(a.tracked!==null&&(!catalog.has(a.tracked)||!isAvailable(c,a.tracked)||a.quests[a.tracked].claimed))a.tracked=null;
}
export function receiveAdventure(c){if(c.adventure.owned)return false;c.adventure.owned=true;return true;}
function chapterIndex(c){return chapters.findIndex(ch=>ch.quests.some(q=>!c.adventure.quests[q.id].claimed));}
function isAvailable(c,id){if(!c.adventure.owned)return false;const i=chapterIndex(c);return i>=0&&chapters[i].quests.some(q=>q.id===id);}
function progressOf(c,q){
 const r=c.adventure.quests[q.id];
 if(r.claimed)return q.target;
 const durable=q.state==='healthLevel'&&Number.isSafeInteger(c.healthLevel)?c.healthLevel:0;
 return Math.min(q.target,Math.max(r.progress,durable));
}
export function recordAdventure(c,event,key,amount){
 if(!c.adventure.owned)return false;
 if(!Number.isSafeInteger(amount)||amount<=0)return false;
 const i=chapterIndex(c);if(i<0)return false;
 let changed=false;
 for(const q of chapters[i].quests){
  const r=c.adventure.quests[q.id];
  if(!r.claimed&&q.event===event&&q.key===key&&r.progress<q.target){
   r.progress+=Math.min(amount,q.target-r.progress);changed=true;
  }
 }
 return changed;
}
export function claimAdventure(c,id){
 if(typeof id!=='string'||!catalog.has(id)||!isAvailable(c,id))return null;
 const q=catalog.get(id),r=c.adventure.quests[id];
 if(r.claimed||progressOf(c,q)<q.target||!Number.isSafeInteger(c.mastery+q.reward))return null;
 // Reward and claim flag are saved together in the existing character record.
 r.progress=q.target;r.claimed=true;c.mastery+=q.reward;
 if(c.adventure.tracked===id)c.adventure.tracked=null;
 return {title:q.title,reward:q.reward};
}
export function trackAdventure(c,id){
 if(id!==null&&(typeof id!=='string'||!catalog.has(id)||!isAvailable(c,id)||c.adventure.quests[id].claimed))return false;
 c.adventure.tracked=id;return true;
}
export function publicAdventure(c){
 if(!c.adventure.owned)return {owned:false,tracked:null,complete:false,chapters:[]};
 const active=chapterIndex(c);
 return {owned:true,tracked:c.adventure.tracked,complete:active===-1,chapters:chapters.map((ch,i)=>{
  const locked=active!==-1&&i>active;
  return {id:ch.id,title:ch.title,locked,quests:ch.quests.map(q=>{
   const r=c.adventure.quests[q.id],progress=locked?0:progressOf(c,q),scale=q.scale||1;
   return {id:q.id,title:q.title,description:q.description,progress:progress/scale,target:q.target/scale,reward:q.reward,status:locked?'locked':r.claimed?'claimed':progress>=q.target?'ready':'active'};
  })};
 })};
}
