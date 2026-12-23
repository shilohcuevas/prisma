// Read-only server-side ranking of persistent characters, including offline players.
import {initAchievements,refreshAchievements,publicAchievements} from './achievements.js';
export const LEADERBOARD_METRICS=Object.freeze({
 kills:{label:'Wildlife defeats',description:'Recorded lifetime wildlife defeats since achievement tracking began.'},
 ability_xp:{label:'Ability Mastery XP',description:'Combined effective-use XP across all learned runes.'},
 max_health:{label:'Maximum health',description:'Permanent maximum HP, not current health.'},
 achievements:{label:'Achievements',description:'Number of verified achievements earned.'},
 mastery:{label:'Unspent General Mastery',description:'Current spendable balance, not lifetime mastery earned.'}
});
const safe=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const validRecord=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function scoreFor(c,metric,levelForXp){
 if(metric==='kills')return safe(c.achievements?.kills?.total);
 if(metric==='mastery')return safe(c.mastery); // not inferred from legacy gold
 if(metric==='max_health')return 100+10*Math.min(Math.floor((Number.MAX_SAFE_INTEGER-100)/10),safe(c.healthLevel));
 if(metric==='ability_xp'){
  let total=0;
  for(const id of new Set(c.learnedAbilities||['magic_bolt','cleave','dash'])){
   total=Math.min(Number.MAX_SAFE_INTEGER,total+safe(c.abilityMastery?.[id]?.xpUnits));
  }
  return total; // integer hundredths, exact tie comparison
 }
 if(metric==='achievements'){
  // Evaluate durable milestones on a private copy for offline pre-achievement saves.
  const learned=Array.isArray(c.learnedAbilities)?c.learnedAbilities:['magic_bolt','cleave','dash'];
  const copy={learnedAbilities:learned,abilityMastery:Object.fromEntries(learned.map(id=>[id,{xpUnits:safe(c.abilityMastery?.[id]?.xpUnits)}]))};
  if(Object.hasOwn(c,'achievements'))copy.achievements=structuredClone(c.achievements);
  initAchievements(copy);refreshAchievements(copy,levelForXp);
  return publicAchievements(copy,levelForXp).earned;
 }
 throw Error('Unknown ranking category');
}
export function buildLeaderboard(accounts,characters,metric,levelForXp){
 if(typeof metric!=='string'||!Object.hasOwn(LEADERBOARD_METRICS,metric))return null;
 const ranked=[];
 for(const [id,a] of Object.entries(accounts)){
  if(!validRecord(a)||typeof a.username!=='string'||!Object.hasOwn(characters,id)||!validRecord(characters[id]))continue;
  try{
   const score=scoreFor(characters[id],metric,levelForXp);
   if(Number.isSafeInteger(score)&&score>=0)ranked.push({id,username:a.username,score});
  }catch{/* a malformed saved record is not eligible for this category */}
 }
 ranked.sort((a,b)=>b.score-a.score||a.username.toLowerCase().localeCompare(b.username.toLowerCase())||a.id.localeCompare(b.id));
 const byId=new Map();let lastScore=NaN,lastRank=0;
 ranked.forEach((row,i)=>{if(row.score!==lastScore){lastScore=row.score;lastRank=i+1;}row.rank=lastRank;byId.set(row.id,row);});
 return {metric,ranked,byId};
}
export function publicLeaderboard(snapshot,viewerId,asOf,limit=50){
 const display=row=>({rank:row.rank,username:row.username,score:snapshot.metric==='ability_xp'?row.score/100:row.score,isYou:row.id===viewerId});
 return {metric:snapshot.metric,...LEADERBOARD_METRICS[snapshot.metric],total:snapshot.ranked.length,asOf,
  rows:snapshot.ranked.slice(0,limit).map(display),own:snapshot.byId.has(viewerId)?display(snapshot.byId.get(viewerId)):null};
}
