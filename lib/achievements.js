// Long-term milestones are independent of the Adventure Book and its chapters.
// Combat counts begin when this feature is installed; saved mastery/runes are verifiable.
const SPECIES=['bunny','wolf','goblin','golem'];
const catalog=[
 {id:'seasoned_hunter',title:'Seasoned Hunter',description:'Defeat 100 wildlife NPCs (training dummies excluded).',target:100,kind:'kills',key:'total'},
 {id:'wolf_hunter_achievement',title:'Wolf Hunter',description:'Defeat 100 Wolves.',target:100,kind:'kills',key:'wolf'},
 {id:'golem_slayer',title:'Golem Slayer',description:'Defeat 100 Stone Golems.',target:100,kind:'kills',key:'golem'},
 {id:'dedicated_practitioner',title:'Dedicated Practitioner',description:'Reach Level 10 in any Ability Mastery.',target:10,kind:'level'},
 {id:'rune_collector',title:'Rune Collector',description:'Discover 4 unique runes (including starter runes).',target:4,kind:'runes'}
];
const isRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const safeCount=v=>Number.isSafeInteger(v)&&v>=0;
export function initAchievements(c){
 if(!Object.hasOwn(c,'achievements'))c.achievements={version:1,kills:{},earned:{}};
 const a=c.achievements;
 if(!isRecord(a)||a.version!==1||!isRecord(a.kills)||!isRecord(a.earned))throw Error('Invalid achievements save.');
 for(const key of ['total',...SPECIES]){
  if(!Object.hasOwn(a.kills,key))a.kills[key]=0;
  if(!safeCount(a.kills[key]))throw Error('Invalid achievement kill count: '+key);
 }
 for(const item of catalog){
  if(!Object.hasOwn(a.earned,item.id))a.earned[item.id]=false;
  if(typeof a.earned[item.id]!=='boolean')throw Error('Invalid earned achievement: '+item.id);
 }
}
export function recordAchievementKill(c,species){
 if(!SPECIES.includes(species))return false;
 const kills=c.achievements.kills;
 kills.total=Math.min(Number.MAX_SAFE_INTEGER,kills.total+1);
 kills[species]=Math.min(Number.MAX_SAFE_INTEGER,kills[species]+1);
 return true;
}
function progress(c,item,levelForXp){
 if(c.achievements.earned[item.id])return item.target;
 let value=0;
 if(item.kind==='kills')value=c.achievements.kills[item.key];
 else if(item.kind==='level')value=Math.max(0,...(c.learnedAbilities||[]).map(id=>levelForXp(c.abilityMastery[id].xpUnits)));
 else if(item.kind==='runes')value=new Set(c.learnedAbilities||[]).size;
 return Math.min(item.target,value);
}
// A permanent earned flag is recorded before the same atomic character save.
export function refreshAchievements(c,levelForXp){
 const newly=[];
 for(const item of catalog){
  if(!c.achievements.earned[item.id]&&progress(c,item,levelForXp)>=item.target){
   c.achievements.earned[item.id]=true;newly.push(item.id);
  }
 }
 return newly;
}
export function publicAchievements(c,levelForXp){
 const entries=catalog.map(item=>({id:item.id,title:item.title,description:item.description,target:item.target,
  progress:progress(c,item,levelForXp),earned:c.achievements.earned[item.id]}));
 return {entries,earned:entries.filter(item=>item.earned).length,total:entries.length};
}
