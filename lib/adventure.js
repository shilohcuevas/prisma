// Server-only quest catalog. Stable IDs are persisted; display names can change.
// Damage progress is integer hundredths, just like Ability Mastery XP.
const chapters=[
 {id:'awakening',title:'The Awakening',bonus:20,quests:[
  {id:'first_hunt',title:'First Hunt',description:'Defeat 3 Bunnies.',event:'kill',key:'bunny',target:3,reward:15},
  {id:'harnessing_magic',title:'Harnessing Magic',description:'Deal 30 HP of damage to NPCs with Magic Bolt.',event:'damage',key:'magic_bolt',target:3000,scale:100,reward:15},
  {id:'close_quarters',title:'Close Quarters',description:'Deal 30 HP of damage to NPCs with Cleave.',event:'damage',key:'cleave',target:3000,scale:100,reward:15}
 ]},
 {id:'wilderness',title:'Into the Wilderness',bonus:25,quests:[
  {id:'into_the_wild',title:'Into the Wild',description:'Defeat a Wolf.',event:'kill',key:'wolf',target:1,reward:25},
  {id:'stronger_self',title:'A Stronger Self',description:'Upgrade your maximum health once.',state:'healthLevel',target:1,reward:15}
 ]},
 {id:'art_of_combat',title:'The Art of Combat',bonus:35,quests:[
  {id:'tactical_movement',title:'Tactical Movement',description:'Earn Dash mastery in NPC combat 3 times.',event:'effective_dash',key:'dash',target:3,reward:20},
  {id:'goblin_encounter',title:'Goblin Encounter',description:'Defeat 3 Goblins.',event:'kill',key:'goblin',target:3,reward:35},
  {id:'rune_specialization',title:'Rune Specialization',description:'Spend an Ability Mastery point.',state:'spentRank',target:1,reward:25}
 ]},
 {id:'power_of_runes',title:'The Power of Runes',bonus:50,quests:[
  {id:'stone_trial',title:'The Stone Trial',description:'Defeat a Stone Golem.',event:'kill',key:'golem',target:1,reward:45},
  {id:'new_power',title:'A New Power',description:'Discover an additional rune.',state:'additionalRune',target:1,reward:20},
  {id:'change_your_runes',title:'Change Your Runes',description:'Change your equipped rune loadout at the spawn ring.',event:'loadout_change',key:'runes',target:1,reward:20}
 ]},
 {id:'worthy_adversary',title:'A Worthy Adversary',bonus:75,quests:[
  {id:'wolf_hunter',title:'Wolf Hunter',description:'Defeat 5 Wolves.',event:'kill',key:'wolf',target:5,reward:35},
  {id:'goblin_hunter',title:'Goblin Hunter',description:'Defeat 5 Goblins.',event:'kill',key:'goblin',target:5,reward:50},
  {id:'golem_hunter',title:'Golem Hunter',description:'Defeat 3 Stone Golems.',event:'kill',key:'golem',target:3,reward:60}
 ]}
];
const chapterCatalog=new Map(chapters.map(ch=>[ch.id,ch]));
const catalog=new Map(chapters.flatMap(ch=>ch.quests.map(q=>[q.id,q])));
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function initAdventure(c,existing=true){
 if(!Object.hasOwn(c,'adventure'))c.adventure={version:1,owned:existing,quests:{},tracked:null};
 const a=c.adventure;
 if(!isRecord(a)||a.version!==1||!isRecord(a.quests)||!(a.tracked===null||typeof a.tracked==='string'))throw Error('Invalid Adventure Book save.');
 if(!Object.hasOwn(a,'owned'))a.owned=true; // Legacy books are grandfathered.
 if(typeof a.owned!=='boolean')throw Error('Invalid book ownership.');
 if(!Object.hasOwn(a,'bonuses'))a.bonuses={};
 if(!isRecord(a.bonuses))throw Error('Invalid chapter bonus save.');
 for(const ch of chapters){if(!Object.hasOwn(a.bonuses,ch.id))a.bonuses[ch.id]=false;if(typeof a.bonuses[ch.id]!=='boolean')throw Error('Invalid chapter bonus flag.');}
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
 let durable=0;
 if(q.state==='healthLevel'&&Number.isSafeInteger(c.healthLevel))durable=c.healthLevel;
 if(q.state==='spentRank')durable=Object.values(c.abilityMastery||{}).some(a=>Object.values(a.ranks||{}).some(rank=>Number.isSafeInteger(rank)&&rank>0))?1:0;
 if(q.state==='additionalRune')durable=(c.learnedAbilities||[]).some(id=>!['magic_bolt','cleave','dash'].includes(id))?1:0;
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
function chapterDone(c,ch){return ch.quests.every(q=>c.adventure.quests[q.id].claimed);}
export function claimChapterBonus(c,id){
 if(!c.adventure.owned||typeof id!=='string'||!chapterCatalog.has(id))return null;
 const ch=chapterCatalog.get(id);
 if(c.adventure.bonuses[id]||!chapterDone(c,ch)||!Number.isSafeInteger(c.mastery+ch.bonus))return null;
 c.adventure.bonuses[id]=true;c.mastery+=ch.bonus;return {title:ch.title,reward:ch.bonus};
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
  return {id:ch.id,title:ch.title,locked,bonus:{reward:ch.bonus,status:c.adventure.bonuses[ch.id]?'claimed':chapterDone(c,ch)?'ready':'locked'},quests:ch.quests.map(q=>{
   const r=c.adventure.quests[q.id],progress=locked?0:progressOf(c,q),scale=q.scale||1;
   return {id:q.id,title:q.title,description:q.description,progress:progress/scale,target:q.target/scale,reward:q.reward,status:locked?'locked':r.claimed?'claimed':progress>=q.target?'ready':'active'};
  })};
 })};
}
