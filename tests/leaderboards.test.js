import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildLeaderboard,publicLeaderboard} from '../lib/leaderboards.js';
import {fixture} from './combat-fixture.js';
const levelForXp=xp=>Math.max(0,Math.floor((Math.sqrt(9+xp/625)-3)/2));
const character=(kills=0,extra={})=>({mastery:10,healthLevel:0,learnedAbilities:['magic_bolt','cleave','dash'],abilityMastery:{magic_bolt:{xpUnits:100},cleave:{xpUnits:200},dash:{xpUnits:300}},achievements:{version:1,kills:{total:kills},earned:{}},...extra});
test('server ranks descending with shared competition ranks and alphabetical ties',()=>{
 const accounts={a:{username:'Zeta'},b:{username:'Alpha'},c:{username:'Beta'},d:{username:'NoCharacter'}};
 const characters={a:character(20),b:character(20),c:character(2),orphan:character(900)};
 const s=buildLeaderboard(accounts,characters,'kills',levelForXp),r=publicLeaderboard(s,'a',1000);
 assert.deepEqual(r.rows.map(v=>[v.rank,v.username,v.score,v.isYou]),[[1,'Alpha',20,false],[1,'Zeta',20,true],[3,'Beta',2,false]]);
 assert.equal(r.total,3);assert.equal(r.own.username,'Zeta');
 for(const row of r.rows)assert.deepEqual(Object.keys(row),['rank','username','score','isYou']);
});
test('top 50 limit and own rank outside the returned rows',()=>{
 const a={},c={};for(let i=1;i<=60;i++){a[i]={username:'User'+i};c[i]=character(61-i);}
 const r=publicLeaderboard(buildLeaderboard(a,c,'kills',levelForXp),'60',0);
 assert.equal(r.rows.length,50);assert.equal(r.total,60);assert.equal(r.own.rank,60);
 assert.equal(r.rows.some(v=>v.isYou),false);
});
test('XP ranks exact hundredths, sums learned runes only, and health uses permanent level',()=>{
 const a={a:{username:'A'},b:{username:'B'}},c={a:character(0,{healthLevel:2}),b:character(0,{healthLevel:1})};
 c.a.abilityMastery.magic_bolt.xpUnits=101;c.a.abilityMastery.stone_slam={xpUnits:99999};
 const xp=publicLeaderboard(buildLeaderboard(a,c,'ability_xp',levelForXp),'b',0);
 assert.equal(xp.rows[0].score,6.01);assert.equal(xp.rows[1].score,6);
 const hp=publicLeaderboard(buildLeaderboard(a,c,'max_health',levelForXp),'b',0);
 assert.equal(hp.rows[0].score,120);assert.equal(hp.rows[1].score,110);
});
test('offline legacy achievements computed without mutating saved record; no legacy gold conversion',()=>{
 const a={a:{username:'Legacy'}},c={a:{gold:500,learnedAbilities:['magic_bolt','cleave','dash','stone_slam'],abilityMastery:{magic_bolt:{xpUnits:325000}}}};
 const before=JSON.stringify(c);
 assert.equal(publicLeaderboard(buildLeaderboard(a,c,'achievements',levelForXp),'a',0).own.score,2);
 assert.equal(publicLeaderboard(buildLeaderboard(a,c,'mastery',levelForXp),'a',0).own.score,0);
 assert.equal(JSON.stringify(c),before);
});
test('invalid categories and corrupt records cannot inject score or filter parameters',()=>{
 const a={a:{username:'A'},b:{username:'B'}},c={a:character(-10),b:null};
 assert.equal(buildLeaderboard(a,c,'__proto__',levelForXp),null);assert.equal(buildLeaderboard(a,c,{},levelForXp),null);
 const r=publicLeaderboard(buildLeaderboard(a,c,'kills',levelForXp),'b',0);
 assert.equal(r.total,1);assert.equal(r.rows[0].score,0);assert.equal(r.own,null);
});
test('server cache is per category, expires after five seconds, and honors renamed offline accounts',t=>{
 const f=fixture(t),p=f.player('p',4000,4000);
 f.accounts.p={id:'p',username:'Original'};f.accounts.offline={id:'offline',username:'Offline'};f.characters.offline=character(5);
 assert.equal(f.getLeaderboard('kills','p',1000).rows[0].username,'Offline');
 f.damageTarget(p,f.npc('wolf'),1000,true,'cleave');f.accounts.p.username='Renamed';
 assert.equal(f.getLeaderboard('kills','p',2000).own.score,0);
 assert.equal(f.getLeaderboard('mastery','p',2000).own.score,40);
 const fresh=f.getLeaderboard('kills','p',6000);assert.equal(fresh.own.score,1);assert.equal(fresh.own.username,'Renamed');
 assert.equal(fresh.rows[0].username,'Offline');assert.equal(f.getLeaderboard('bogus','p',6000),null);
});
