import {validateOverworld} from './lib/alpha-data.js';
import {COURSE_LIMITS,validateCourse,readCourseStore} from './lib/courses.js';
import {emptyTrialStore,readTrialStore,publishTrial,recordTrial,trialRankings,makeTrial,tileWithin,courseCompleted,publicTrial,MAX_TRIAL_MS} from './lib/trials.js';
import express from 'express';
import {LEADERBOARD_METRICS,buildLeaderboard,publicLeaderboard} from './lib/leaderboards.js';
import {initAchievements,recordAchievementKill,refreshAchievements,publicAchievements} from './lib/achievements.js';
import {initAdventure,receiveAdventure,recordAdventure,claimAdventure,claimChapterBonus,trackAdventure,publicAdventure} from './lib/adventure.js';
import {randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(scryptCallback);
import http from 'node:http';
import { Server } from 'socket.io';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const io = new Server(server);
const SIZE = 256;
const SEED = 847291;
const dataDir = process.env.PRISMA_DATA_DIR || path.join(root, 'data', 'prisma');
const file = path.join(dataDir, 'world.json');
const accountsFile=path.join(dataDir,'accounts.json');
const sessionsFile=path.join(dataDir,'sessions.json');
const SESSION_MS=7*24*60*60*1000;
const COOKIE='prisma_session';
const secureCookies=process.env.NODE_ENV==='production'||process.env.RENDER==='true';
const VERSION='0.3.0';
const releaseCommit=/^[0-9a-f]{40}$/.test(process.env.RENDER_GIT_COMMIT||'')?process.env.RENDER_GIT_COMMIT:null;
function loadJson(filename,fallback){try{return JSON.parse(fs.readFileSync(filename,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;return fallback;}}
function saveJson(filename,value){fs.mkdirSync(dataDir,{recursive:true});const tmp=filename+'.tmp';fs.writeFileSync(tmp,JSON.stringify(value,null,2),{mode:0o600});fs.renameSync(tmp,filename);}
let accounts=loadJson(accountsFile,{});
let sessions=loadJson(sessionsFile,{});
const usernameOk=u=>typeof u==='string'&&/^[a-zA-Z0-9_]{3,20}$/.test(u);
const passwordOk=p=>typeof p==='string'&&p.length>=10&&p.length<=128;
const normalized=u=>u.toLowerCase();
const uniqueName=(name,except)=>!Object.values(accounts).some(a=>a.id!==except&&normalized(a.username)===normalized(name));
const digest=t=>createHash('sha256').update(t).digest('hex');
async function hashPassword(password){const salt=randomBytes(16).toString('hex');const key=await scrypt(password,salt,64);return salt+':'+key.toString('hex');}
async function checkPassword(password,stored){try{const [salt,hex]=stored.split(':');const expected=Buffer.from(hex,'hex');if(expected.length!==64)return false;const actual=await scrypt(password,salt,64);return timingSafeEqual(expected,actual);}catch{return false;}}
function parseCookie(header){const item=(header||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));return item?item.slice(COOKIE.length+1):null;}
function sessionAccount(req){const token=parseCookie(req.headers.cookie);if(!token)return null;const key=digest(token),record=Object.hasOwn(sessions,key)?sessions[key]:null;if(!record||record.expires<=Date.now())return null;return Object.hasOwn(accounts,record.accountId)?accounts[record.accountId]:null;}
function cookie(token,maxAge){return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secureCookies?'; Secure':''}`;}
function makeSession(res,id){const token=randomBytes(32).toString('hex');sessions[digest(token)]={accountId:id,expires:Date.now()+SESSION_MS};saveJson(sessionsFile,sessions);res.setHeader('Set-Cookie',cookie(token,SESSION_MS/1000));}
function publicAccount(a){return {id:a.id,username:a.username,role:a.role};}
const attemptLog=new Map();
function rateLimit(req,res,next){const ip=req.ip||req.socket.remoteAddress||'unknown';const now=Date.now();const v=attemptLog.get(ip)||{start:now,count:0};if(now-v.start>15*60*1000){v.start=now;v.count=0;}v.count++;attemptLog.set(ip,v);if(v.count>30)return res.status(429).json({error:'Too many attempts. Try again later.'});next();}
setInterval(()=>{const now=Date.now();let changed=false;for(const [key,value] of Object.entries(sessions)){if(value.expires<=now){delete sessions[key];changed=true;}}if(changed)saveJson(sessionsFile,sessions);for(const [ip,v] of attemptLog)if(now-v.start>15*60*1000)attemptLog.delete(ip);},60*60*1000).unref();
app.use(express.json({limit:'4kb'}));
function allowedOrigin(origin,host,fetchSite){if(fetchSite==='cross-site')return false;if(!origin)return true;try{const url=new URL(origin);return ['http:','https:'].includes(url.protocol)&&url.host===host;}catch{return false;}}
function sameOrigin(req,res,next){if(!allowedOrigin(req.get('origin'),req.get('host'),req.get('sec-fetch-site')))return res.status(403).json({error:'Invalid origin'});next();}
app.post('/api/register',sameOrigin,rateLimit,async(req,res)=>{try{const {username,password}=req.body||{};if(!usernameOk(username))return res.status(400).json({error:'Username must be 3–20 letters, numbers or underscores.'});if(!passwordOk(password))return res.status(400).json({error:'Password must be 10–128 characters.'});if(!uniqueName(username))return res.status(409).json({error:'Username already taken.'});const id=randomUUID();const passwordHash=await hashPassword(password);if(!uniqueName(username))return res.status(409).json({error:'Username already taken.'});const role='player';accounts[id]={id,username,passwordHash,role};saveJson(accountsFile,accounts);makeSession(res,id);res.json({account:publicAccount(accounts[id])});}catch(e){console.error('Registration error',e);res.status(500).json({error:'Registration failed.'});}});
app.post('/api/login',sameOrigin,rateLimit,async(req,res)=>{const {username,password}=req.body||{};if(!usernameOk(username)||typeof password!=='string'||password.length>128)return res.status(401).json({error:'Invalid username or password.'});const account=Object.values(accounts).find(a=>normalized(a.username)===normalized(username));if(!account||!await checkPassword(password,account.passwordHash))return res.status(401).json({error:'Invalid username or password.'});makeSession(res,account.id);res.json({account:publicAccount(account)});});
app.get('/api/me',(req,res)=>{const a=sessionAccount(req);if(!a)return res.status(401).json({error:'Not signed in.'});res.json({account:publicAccount(a)});});
app.post('/api/logout',sameOrigin,(req,res)=>{const token=parseCookie(req.headers.cookie);if(token){delete sessions[digest(token)];saveJson(sessionsFile,sessions);for(const p of connectedPlayers.values())if(parseCookie(p.socket.request.headers.cookie)===token)p.socket.disconnect(true);}res.setHeader('Set-Cookie',cookie('',0));res.json({ok:true});});
app.post('/api/username',sameOrigin,rateLimit,(req,res)=>{const a=sessionAccount(req);if(!a)return res.status(401).json({error:'Not signed in.'});const username=req.body?.username;if(!usernameOk(username))return res.status(400).json({error:'Username must be 3–20 letters, numbers or underscores.'});if(!uniqueName(username,a.id))return res.status(409).json({error:'Username already taken.'});a.username=username;saveJson(accountsFile,accounts);for(const player of connectedPlayers.values())if(player.accountId===a.id)player.username=username;res.json({account:publicAccount(a)});});
// Administrative roles are enforced on the server, never by the browser.
function requireAdmin(req,res,next){const account=sessionAccount(req);if(!account)return res.status(401).json({error:'Not signed in.'});if(account.role!=='admin')return res.status(403).json({error:'Administrator access required.'});req.adminAccount=account;next();}
app.get('/api/admin/accounts',requireAdmin,(_req,res)=>{const onlineIds=new Set(Array.from(connectedPlayers.values(),p=>p.accountId));res.setHeader('Cache-Control','no-store');res.json({accounts:Object.values(accounts).map(a=>({...publicAccount(a),online:onlineIds.has(a.id)})).sort((a,b)=>a.username.localeCompare(b.username))});});
app.post('/api/admin/role',sameOrigin,rateLimit,requireAdmin,(req,res)=>{
 const {accountId,role}=req.body||{};
 if(typeof accountId!=='string'||!['player','editor'].includes(role))return res.status(400).json({error:'Invalid account or role.'});
 const target=Object.hasOwn(accounts,accountId)?accounts[accountId]:null;
 if(!target)return res.status(404).json({error:'Account not found.'});
 if(target.role==='admin')return res.status(403).json({error:'Administrator roles cannot be changed here.'});
 target.role=role;
 saveJson(accountsFile,accounts);
 res.json({account:publicAccount(target)});
});
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
function hash(x,y,seed=SEED) {let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,1442695041); n=Math.imul(n^(n>>>13),1274126177); return ((n^(n>>>16))>>>0)/4294967295;}
function smooth(t){return t*t*(3-2*t)}
function noise(x,y,scale){const a=Math.floor(x/scale),b=Math.floor(y/scale),u=smooth(x/scale-a),v=smooth(y/scale-b);const m=(i,j)=>hash(i,j);return (m(a,b)*(1-u)+m(a+1,b)*u)*(1-v)+(m(a,b+1)*(1-u)+m(a+1,b+1)*u)*v;}
function generate(){const tiles=[];for(let y=0;y<SIZE;y++){const row=[];for(let x=0;x<SIZE;x++){const elevation=noise(x,y,48)*0.65+noise(x,y,15)*0.25+noise(x,y,5)*0.1;const trees=noise(x+900,y-300,25);let t=elevation<0.36?2:elevation>0.71?3:trees>0.57&&hash(x,y,4)>0.83?4:hash(x,y,9)>0.9?1:0;const dx=x-SIZE/2,dy=y-SIZE/2;if(dx*dx+dy*dy<100)t=0;row.push(t);}tiles.push(row);}return {size:SIZE,seed:SEED,tiles};}
let world;
if(fs.existsSync(file)){world=validateOverworld(JSON.parse(fs.readFileSync(file,'utf8')));console.log('Loaded persistent world');}
else{world=generate();fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(world));console.log('Generated world once and saved it');}
app.use(express.static(path.join(root,'public')));
app.get('/api/world',(req,res)=>res.json(world));
app.get('/healthz', (_req,res)=>res.json({status:'ok',game:'prisma',version:VERSION,commit:releaseCommit}));
// World edits are authoritative, permission-checked, and persisted on disk.
let worldSaveTimer=null;
function queueWorldSave(){if(worldSaveTimer!==null)return;worldSaveTimer=setTimeout(()=>{worldSaveTimer=null;saveJson(file,world);},350);}
process.on('SIGINT',()=>{if(worldSaveTimer!==null)saveJson(file,world);process.exit(0);});
process.on('SIGTERM',()=>{if(worldSaveTimer!==null)saveJson(file,world);process.exit(0);});
const players = new Map();
const connectedPlayers=new Map();
const charactersFile=path.join(dataDir,'characters-v2.json');
const characters=loadJson(charactersFile,{});
if(!characters||typeof characters!=='object'||Array.isArray(characters))throw new Error('Invalid character save; restore from backup before starting.');
const defaultCharacter=()=>({gold:0,mastery:0,damageLevel:0,healthLevel:0,speedLevel:0});
const stats=c=>({damage:10+c.damageLevel,maxHp:100+10*c.healthLevel,cooldownMs:Math.max(600,1500-50*c.speedLevel)});
const costs=c=>({health:50*(c.healthLevel+1)});
// XP is stored in hundredths to preserve exact actual-damage credit.
const ABILITY_UPGRADES={
 magic_bolt:{damage:{label:'Damage',gain:0.50},cooldown:{label:'Cooldown',gain:0.30},range:{label:'Range',gain:0.50},speed:{label:'Projectile speed',gain:0.50}},
 cleave:{damage:{label:'Damage',gain:0.50},cooldown:{label:'Cooldown',gain:0.30},range:{label:'Reach',gain:0.50},arc:{label:'Arc width',gain:0.50}},
 dash:{range:{label:'Distance',gain:0.50},cooldown:{label:'Cooldown',gain:0.30},speed:{label:'Movement speed',gain:0.50}},
 stone_slam:{damage:{label:'Damage',gain:0.50},cooldown:{label:'Cooldown',gain:0.30},range:{label:'Radius',gain:0.50}}
};
const round2=n=>Math.round(n*100)/100;
const totalXpUnits=level=>2500*level*(level+3);
function masteryLevel(xp){let l=Math.max(0,Math.floor((Math.sqrt(9+xp/625)-3)/2));while(totalXpUnits(l+1)<=xp)l++;while(totalXpUnits(l)>xp)l--;return l;}
function initAbilityMastery(c){
 if(!Object.hasOwn(c,'abilityMastery'))c.abilityMastery={};
 const m=c.abilityMastery;if(!m||typeof m!=='object'||Array.isArray(m))throw Error('Invalid ability mastery save; restore backup.');
 for(const [id,defs] of Object.entries(ABILITY_UPGRADES)){
  if(!Object.hasOwn(m,id))m[id]={xpUnits:0,ranks:{}};
  const a=m[id];if(!a||!Number.isSafeInteger(a.xpUnits)||a.xpUnits<0||!a.ranks||typeof a.ranks!=='object'||Array.isArray(a.ranks))throw Error('Invalid ability mastery record; restore backup.');
  let spent=0;for(const key of Object.keys(defs)){if(!Object.hasOwn(a.ranks,key))a.ranks[key]=0;const rank=a.ranks[key];if(!Number.isSafeInteger(rank)||rank<0)throw Error('Invalid ability rank; restore backup.');spent+=rank;}
  if(spent>masteryLevel(a.xpUnits))throw Error('Ability mastery ranks exceed earned points; restore backup.');
 }
}
// Shared per-category five-second cache. No sorting in the simulation loop.
const leaderboardCache=new Map();
function getLeaderboard(metric,viewerId,now=Date.now()){
 if(typeof metric!=='string'||!Object.hasOwn(LEADERBOARD_METRICS,metric))return null;
 let entry=leaderboardCache.get(metric);
 if(!entry||now-entry.at>=5000){
  entry={at:now,snapshot:buildLeaderboard(accounts,characters,metric,masteryLevel)};
  leaderboardCache.set(metric,entry);
 }
 return publicLeaderboard(entry.snapshot,viewerId,entry.at);
}
app.get('/api/leaderboards',(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 const account=sessionAccount(req);if(!account)return res.status(401).json({error:'Not signed in.'});
 const result=getLeaderboard(req.query.metric??'kills',account.id);
 if(!result)return res.status(400).json({error:'Unknown leaderboard category.'});
 res.json(result);
});
function masterySummary(c,id){const a=c.abilityMastery[id],level=masteryLevel(a.xpUnits);return {level,xp:(a.xpUnits-totalXpUnits(level))/100,nextXp:(totalXpUnits(level+1)-totalXpUnits(level))/100,points:level-Object.keys(ABILITY_UPGRADES[id]).reduce((n,k)=>n+a.ranks[k],0),ranks:{...a.ranks}};}
function boost(c,id,key){return ABILITY_UPGRADES[id][key].gain*(1-Math.exp(-c.abilityMastery[id].ranks[key]/20));}
function awardAbilityXp(p,id,amount){if(!p||!Object.hasOwn(ABILITY_UPGRADES,id)||!Number.isFinite(amount)||amount<=0)return false;const a=p.character.abilityMastery[id];const added=Math.round(amount*100);if(!Number.isSafeInteger(a.xpUnits+added)||added<=0)return false;a.xpUnits+=added;return true;}

function saveCharacters(){fs.mkdirSync(path.dirname(charactersFile),{recursive:true});const temp=charactersFile+'.tmp';fs.writeFileSync(temp,JSON.stringify(characters,null,2));fs.renameSync(temp,charactersFile);}
function publicCharacter(p){return {gold:p.character.gold,mastery:p.character.mastery,healthLevel:p.character.healthLevel,maxHp:stats(p.character).maxHp,costs:costs(p.character),abilities:abilitySlots(p),loadout:[...p.character.loadout],adventure:publicAdventure(p.character),achievements:publicAchievements(p.character,masteryLevel)};}
// Typed anchors are independent of terrain; wildlife anchors can reuse this geometry.
const anchorFile=path.join(dataDir,'spawn-anchors.json');
const defaultAnchor={id:'player-spawn',kind:'player',x:SIZE/2,y:SIZE/2,radius:0,swapRadius:10};
const anchors=loadJson(anchorFile,{player:defaultAnchor});
function validAnchor(a){return a&&a.id==='player-spawn'&&a.kind==='player'&&Number.isInteger(a.x)&&Number.isInteger(a.y)&&a.x>=0&&a.y>=0&&a.x<SIZE&&a.y<SIZE&&Number.isInteger(a.radius)&&a.radius>=0&&a.radius<=32&&Number.isInteger(a.swapRadius)&&a.swapRadius>=Math.max(1,a.radius)&&a.swapRadius<=64;}
if(!anchors||!validAnchor(anchors.player))throw Error('Invalid player spawn anchor; restore backup.');
function anchorCenter(a){return {x:(a.x+.5)*32,y:(a.y+.5)*32};}
function insideSwap(p){const a=anchors.player,c=anchorCenter(a);return Math.hypot(p.x-c.x,p.y-c.y)<=a.swapRadius*32;}
function anchorCandidates(a,ctx=overworld){const candidates=[];for(let dy=-a.radius;dy<=a.radius;dy++)for(let dx=-a.radius;dx<=a.radius;dx++){if(dx*dx+dy*dy>a.radius*a.radius)continue;const x=(a.x+dx+.5)*32,y=(a.y+dy+.5)*32;if(validPosition(x,y,ctx)&&ctx.world.tiles[a.y+dy]?.[a.x+dx]!==2)candidates.push({x,y});}return candidates;}
function spawnPosition(){const choices=anchorCandidates(anchors.player);if(!choices.length)throw Error('Player spawn anchor has no valid land; restore or repair terrain.');return choices[Math.floor(Math.random()*choices.length)];}
function spawnZone(){const a=anchors.player;return {...anchorCenter(a),radius:a.swapRadius*32};}
function canManageAnchors(p){return inOverworld(p)&&['admin','editor'].includes(accounts[p.accountId]?.role);}
// The prototype Guide is derived from the persistent spawn anchor, not a combat target.
const GUIDE_RANGE=96;
let guide=null,trialKeeper=null;
function chooseGuide(){
 const center=anchorCenter(anchors.player),choices=anchorCandidates(anchors.player);
 const base=choices.reduce((best,v)=>!best||npcDistance(v,center)<npcDistance(best,center)?v:best,null);
 if(!base)return null;
 for(const [dx,dy] of [[0,-2],[2,0],[0,2],[-2,0],[0,-1],[1,0],[0,1],[-1,0],[0,0]]){
  const x=base.x+dx*TILE,y=base.y+dy*TILE;
  if(validPosition(x,y)&&world.tiles[Math.floor(y/TILE)]?.[Math.floor(x/TILE)]!==2&&clearPath(base.x,base.y,x,y))return {id:'guide',name:'The Guide',x,y,range:GUIDE_RANGE};
 }
 return null;
}
function chooseTrialKeeper(){
 const base=anchorCenter(anchors.player),choices=anchorCandidates(anchors.player);
 const spawn=choices.reduce((best,v)=>!best||npcDistance(v,base)<npcDistance(best,base)?v:best,null);
 if(!spawn)return null;
 for(const [dx,dy] of [[0,2],[-2,0],[2,0],[0,-2],[1,1],[-1,1],[0,0]]){
  const x=spawn.x+dx*TILE,y=spawn.y+dy*TILE;
  if(validPosition(x,y)&&world.tiles[Math.floor(y/TILE)]?.[Math.floor(x/TILE)]!==2&&clearPath(spawn.x,spawn.y,x,y)&&(!guide||npcDistance({x,y},guide)>=48))return {id:'trial-keeper',name:'Trial Keeper',x,y,range:GUIDE_RANGE};
 }
 return null;
}
function updateGuide(){const next=chooseGuide();if(guide?.x!==next?.x||guide?.y!==next?.y){guide=next;io.to(overworld.room).emit('guide',guide);}const keeper=chooseTrialKeeper();if(trialKeeper?.x!==keeper?.x||trialKeeper?.y!==keeper?.y){trialKeeper=keeper;io.to(overworld.room).emit('trialKeeper',trialKeeper);}}
function canSpeakTrialKeeper(p){return inOverworld(p)&&p.hp>0&&!!trialKeeper&&npcDistance(p,trialKeeper)<=GUIDE_RANGE&&clearPath(p.x,p.y,trialKeeper.x,trialKeeper.y);}
function canSpeakGuide(p,id){return inOverworld(p)&&p.hp>0&&!!guide&&id===guide.id&&npcDistance(p,guide)<=GUIDE_RANGE&&clearPath(p.x,p.y,guide.x,guide.y);}
function grantGuideBook(p,id){
 if(!canSpeakGuide(p,id)||!receiveAdventure(p.character))return false;
 sendProgress(p);return true;
}
function broadcastAnchor(){updateGuide();io.to(overworld.room).emit('spawnZone',spawnZone());for(const p of players.values())if(canManageAnchors(p))io.to(p.id).emit('playerAnchor',anchors.player);}

const DUMMY_MASTERY=15;

const projectiles=[];
const combatEvents=[];

function combatEvent(type,x,y,amount=0,target='',ctx=overworld){ctx.combatEvents.push({id:ctx.nextCombatEvent++,type,x,y,amount,target});if(ctx.combatEvents.length>80)ctx.combatEvents.shift();}
const dummies=[{id:'dummy-1',x:(SIZE/2+5.5)*32,y:(SIZE/2+0.5)*32,hp:100},{id:'dummy-2',x:(SIZE/2+3.5)*32,y:(SIZE/2+4.5)*32,hp:100}];
// NPC anchor configuration persists; individual animals are transient runtime entities.
const NPC_SPECIES=Object.freeze({
 bunny:{name:'Bunny',behavior:'flee',hp:30,mastery:15,awareness:640,hopMin:64,hopMax:128,hopMs:250,intervalMs:1000},
 wolf:{name:'Wolf',behavior:'hostile',attack:'bite',hp:100,mastery:40,awareness:320,speed:128,range:48,damage:12,windupMs:400,cooldownMs:2000,leash:640},
 goblin:{name:'Goblin',behavior:'hostile',attack:'ranged',hp:80,mastery:45,awareness:384,speed:112,minRange:128,range:256,projectileRange:384,projectileSpeed:384,damage:15,windupMs:600,cooldownMs:2500,leash:640},
 golem:{name:'Stone Golem',behavior:'hostile',attack:'slam',hp:220,mastery:90,awareness:320,speed:64,range:80,slamRadius:128,damage:30,windupMs:1200,cooldownMs:4000,recoveryMs:1000,boltResistance:0.75,leash:640}
});
const MAX_NPC_ANCHORS=20,MAX_WILDLIFE=300;
function validNpcAnchor(a){return !!a&&typeof a.id==='string'&&/^npc-[a-f0-9-]{36}$/.test(a.id)&&a.kind==='npc'&&Object.hasOwn(NPC_SPECIES,a.species)&&Number.isInteger(a.x)&&Number.isInteger(a.y)&&a.x>=0&&a.y>=0&&a.x<SIZE&&a.y<SIZE&&Number.isInteger(a.radius)&&a.radius>=1&&a.radius<=48&&Number.isInteger(a.population)&&a.population>=1&&a.population<=50&&Number.isInteger(a.respawnMs)&&a.respawnMs>=1000&&a.respawnMs<=300000;}
function validNpcAnchors(list){return Array.isArray(list)&&list.length<=MAX_NPC_ANCHORS&&list.every(validNpcAnchor)&&new Set(list.map(a=>a.id)).size===list.length&&list.reduce((n,a)=>n+a.population,0)<=MAX_WILDLIFE;}
if(!Object.hasOwn(anchors,'npc'))anchors.npc=[];
if(!validNpcAnchors(anchors.npc))throw Error('Invalid NPC anchors; restore backup.');
const wildlife=new Map(),habitats=new Map();

function npcList(ctx=overworld){return [...ctx.dummies,...ctx.wildlife.values()];}
function npcPositionValid(x,y,ctx=overworld){return validPosition(x,y,ctx)&&ctx.world.tiles[Math.floor(y/32)]?.[Math.floor(x/32)]!==2;}
function hopPathValid(x,y,tx,ty,ctx=overworld){const n=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/4));for(let i=1;i<=n;i++)if(!npcPositionValid(x+(tx-x)*i/n,y+(ty-y)*i/n,ctx))return false;return true;}
function chooseHop(n,nearby,rng=Math.random,ctx=overworld){
 if(!nearby.length)return null;
 const def=NPC_SPECIES[n.species],cx=nearby.reduce((v,p)=>v+p.x,0)/nearby.length,cy=nearby.reduce((v,p)=>v+p.y,0)/nearby.length;
 const dx=n.x-cx,dy=n.y-cy,base=Math.hypot(dx,dy)<.001?rng()*Math.PI*2:Math.atan2(dy,dx);
 for(let i=0;i<12;i++){const angle=base+(rng()-.5)*Math.PI/2,dist=def.hopMin+rng()*(def.hopMax-def.hopMin),x=n.x+Math.cos(angle)*dist,y=n.y+Math.sin(angle)*dist;if(hopPathValid(n.x,n.y,x,y,ctx))return {x,y,angle};}
 return null;
}
// Hostile behaviors use server-owned targets and attack state; attack types dispatch separately.
function npcDistance(a,b){return Math.hypot(a.x-b.x,a.y-b.y);}
function hostileTargetValid(n,p,def){return !!p&&p.hp>0&&npcDistance(n,p)<=def.leash&&Math.hypot(p.x-n.homeX,p.y-n.homeY)<=def.leash;}
function acquireTarget(n,def,ctx=overworld){
 let best=null,distance=def.awareness;
 for(const p of ctx.players.values()){const d=npcDistance(n,p);if(d<=distance&&hostileTargetValid(n,p,def)&&clearPath(n.x,n.y,p.x,p.y,ctx)){best=p;distance=d;}}
 return best;
}
function moveNpcToward(n,x,y,distance,allowed=()=>true,ctx=overworld){
 const dx=x-n.x,dy=y-n.y,len=Math.hypot(dx,dy);if(len<.01)return false;
 const step=Math.min(distance,len),angle=Math.atan2(dy,dx);
 // Local steering, not full pathfinding. Try direct movement, then small detours.
 for(const offset of [0,Math.PI/6,-Math.PI/6,Math.PI/3,-Math.PI/3,Math.PI/2,-Math.PI/2]){
  const a=angle+offset,tx=n.x+Math.cos(a)*step,ty=n.y+Math.sin(a)*step;
  if(allowed(tx,ty)&&hopPathValid(n.x,n.y,tx,ty,ctx)){n.x=tx;n.y=ty;n.angle=a;return true;}
 }
 return false;
}
function returnHostile(n,now){n.state='return';n.targetId=null;n.attackUntil=0;n.returnSince=now;}
function resetHostile(n){n.state='idle';n.targetId=null;n.attackUntil=0;n.returnSince=0;n.hp=n.maxHp;}
function resolveNpcAttack(n,p,def,now,ctx=overworld){
 if(def.attack==='bite'){
  // The locked target must still be in range and in the fixed attack arc at impact.
  const dx=p.x-n.x,dy=p.y-n.y,d=Math.hypot(dx,dy);
  if(d<=def.range&&(d===0||(dx*Math.cos(n.attackAngle)+dy*Math.sin(n.attackAngle))/d>=Math.cos(Math.PI/3))&&clearPath(n.x,n.y,p.x,p.y,ctx)){
   p.lastCombat={id:n.id,at:now};damageTarget(null,p,def.damage,false,null,ctx);
  }
  ctx.combatEvents.push({id:ctx.nextCombatEvent++,type:'npcBite',x:n.x,y:n.y,angle:n.attackAngle,range:def.range,halfAngle:Math.PI/3});if(ctx.combatEvents.length>80)ctx.combatEvents.shift();
 }else if(def.attack==='ranged'){
  // Fire along the telegraphed heading, not the target's updated position.
  const vx=Math.cos(n.attackAngle),vy=Math.sin(n.attackAngle);
  ctx.projectiles.push({id:ctx.nextProjectile++,kind:'npc',owner:n.id,x:n.x,y:n.y,vx:vx*def.projectileSpeed,vy:vy*def.projectileSpeed,distance:0,damage:def.damage,range:def.projectileRange});
 }else if(def.attack==='slam'){
  // Snapshot eligible players at impact, before any death and respawn moves them.
  const victims=[...ctx.players.values()].filter(other=>other.hp>0&&npcDistance(n,other)<=def.slamRadius&&clearPath(n.x,n.y,other.x,other.y,ctx));
  ctx.combatEvents.push({id:ctx.nextCombatEvent++,type:'npcSlam',x:n.x,y:n.y,range:def.slamRadius});if(ctx.combatEvents.length>80)ctx.combatEvents.shift();
  for(const other of victims){other.lastCombat={id:n.id,at:now};damageTarget(null,other,def.damage,false,null,ctx);}
 }
}
function advanceHostile(n,def,now,dt,ctx=overworld){
 if(n.state==='return'){
  if(npcDistance(n,{x:n.homeX,y:n.homeY})<=4){resetHostile(n);return;}
  moveNpcToward(n,n.homeX,n.homeY,def.speed*dt,undefined,ctx);
  // If terrain edits or obstacles prevent return, reset only to a valid home point.
  if(now-n.returnSince>=10000){if(npcPositionValid(n.homeX,n.homeY,ctx)){n.x=n.homeX;n.y=n.homeY;resetHostile(n);}else{const a=ctx.anchors.npc.find(a=>a.id===n.anchorId),choices=a?anchorCandidates(a,ctx):[];if(choices.length){const pos=choices[0];n.x=n.homeX=pos.x;n.y=n.homeY=pos.y;resetHostile(n);}else n.returnSince=now;}}
  return;
 }
 let p=ctx.players.get(n.targetId);
 if(n.state==='windup'){
  if(!hostileTargetValid(n,p,def)){returnHostile(n,now);return;}
  if(now<n.attackUntil)return;
  resolveNpcAttack(n,p,def,now,ctx);n.attackUntil=0;n.nextAttack=now+def.cooldownMs;
  if(def.attack==='slam'){if(n.state!=='return'){n.state='recovery';n.recoveryUntil=now+def.recoveryMs;}}
  else n.state='chase';
  return;
 }
 if(n.targetId&&!hostileTargetValid(n,p,def)){returnHostile(n,now);return;}
 if(n.state==='recovery'){
  if(now<n.recoveryUntil)return;
  n.state='chase';n.lastPursuit=now;
 }
 if(!p){p=acquireTarget(n,def,ctx);if(!p){n.state='idle';return;}n.targetId=p.id;n.lastPursuit=now;}
 if(Math.hypot(n.x-n.homeX,n.y-n.homeY)>def.leash){returnHostile(n,now);return;}
 const d=npcDistance(n,p),visible=clearPath(n.x,n.y,p.x,p.y,ctx);
 if(def.attack==='ranged'&&d<def.minRange){
  // Retreat using the same terrain steering, but never step outside the home leash.
  const angle=d>0?Math.atan2(n.y-p.y,n.x-p.x):n.angle+Math.PI;
  const step=Math.min(def.speed*dt,def.minRange-d+0.1);
  n.state='retreat';
  moveNpcToward(n,n.x+Math.cos(angle)*step,n.y+Math.sin(angle)*step,step,
   (x,y)=>Math.hypot(x-n.homeX,y-n.homeY)<=def.leash&&Math.hypot(x-p.x,y-p.y)>d,ctx);
  n.angle=Math.atan2(p.y-n.y,p.x-n.x);n.lastPursuit=now;
  return;
 }
 if(d<=def.range&&visible){
  n.angle=Math.atan2(p.y-n.y,p.x-n.x);n.lastPursuit=now;
  if(now>=n.nextAttack){n.state='windup';n.attackAngle=n.angle;n.attackUntil=now+def.windupMs;}
  else n.state='chase';
  return;
 }
 n.state='chase';
 const before=d;
 // A ranged NPC also approaches an obstructed target to regain sight.
 const step=def.attack==='ranged'?def.speed*dt:Math.min(def.speed*dt,Math.max(0,d-def.range*.8));
 moveNpcToward(n,p.x,p.y,step,def.attack==='ranged'?(x,y)=>Math.hypot(x-n.homeX,y-n.homeY)<=def.leash:undefined,ctx);
 if(npcDistance(n,p)<before-.1)n.lastPursuit=now;
 if(now-n.lastPursuit>5000)returnHostile(n,now);
}

function advanceNpc(n,now,dt,ctx=overworld){
 const species=NPC_SPECIES[n.species];if(species.behavior==='hostile'){advanceHostile(n,species,now,dt,ctx);return;}
 if(n.hop){const h=n.hop,elapsed=Math.min(h.duration,h.elapsed+dt*1000),f=elapsed/h.duration,x=h.x+(h.tx-h.x)*f,y=h.y+(h.ty-h.y)*f;if(!hopPathValid(n.x,n.y,x,y,ctx)){n.hop=null;return;}n.x=x;n.y=y;h.elapsed=elapsed;if(elapsed>=h.duration)n.hop=null;return;}
 if(now<n.nextHop)return;
 const def=NPC_SPECIES[n.species],nearby=[...ctx.players.values()].filter(p=>p.hp>0&&Math.hypot(p.x-n.x,p.y-n.y)<=def.awareness);
 if(!nearby.length){n.nextHop=now+100;return;}
 n.nextHop=now+def.intervalMs;
 const dest=chooseHop(n,nearby,undefined,ctx);if(dest){n.angle=dest.angle;n.hop={x:n.x,y:n.y,tx:dest.x,ty:dest.y,elapsed:0,duration:def.hopMs};}
}
function addHabitat(a,ctx=overworld){ctx.habitats.set(a.id,{due:Array(a.population).fill(0),retryAt:0});}
function removeHabitat(id,ctx=overworld){for(const [key,n] of ctx.wildlife)if(n.anchorId===id)ctx.wildlife.delete(key);ctx.habitats.delete(id);}
function spawnNpc(a,now,ctx=overworld){
 const candidates=anchorCandidates(a,ctx).filter(pos=>![...ctx.wildlife.values()].some(n=>Math.hypot(n.x-pos.x,n.y-pos.y)<24)&&!ctx.dummies.some(n=>n.hp>0&&Math.hypot(n.x-pos.x,n.y-pos.y)<24));
 if(!candidates.length)return false;
 const preferred=candidates.filter(pos=>![...ctx.players.values()].some(p=>Math.hypot(p.x-pos.x,p.y-pos.y)<96));
 const pool=preferred.length?preferred:candidates,pos=pool[Math.floor(Math.random()*pool.length)],def=NPC_SPECIES[a.species];
 const id='wildlife-'+(++ctx.npcSerial);ctx.wildlife.set(id,{id,anchorId:a.id,species:a.species,...pos,hp:def.hp,maxHp:def.hp,angle:Math.random()*Math.PI*2,nextHop:now+Math.random()*(def.intervalMs||1000),hop:null,homeX:pos.x,homeY:pos.y,state:'idle',targetId:null,attackUntil:0,attackAngle:0,nextAttack:0,lastPursuit:now,returnSince:0});return true;
}
function tickWildlife(now,dt,ctx=overworld){
 for(const n of ctx.wildlife.values()){if(!ctx.active)return;advanceNpc(n,now,dt,ctx);}
 for(const a of ctx.anchors.npc){
  const h=ctx.habitats.get(a.id);if(now<h.retryAt||!h.due.length)continue;
  // Limit spawn work to one animal per habitat per 100 ms.
  const index=h.due.findIndex(t=>t<=now);if(index<0)continue;
  h.retryAt=now+100;
  if(spawnNpc(a,now,ctx))h.due.splice(index,1);else h.retryAt=now+1000;
 }
}
function defeatNpc(n,now,ctx=overworld){if(!ctx.wildlife.delete(n.id))return;const a=ctx.anchors.npc.find(a=>a.id===n.anchorId),h=ctx.habitats.get(n.anchorId);if(a&&h)h.due.push(now+a.respawnMs);}
function sendNpcAnchors(socket){socket.emit('npcAnchors',anchors.npc);}
function broadcastNpcAnchors(){for(const p of players.values())if(canManageAnchors(p))io.to(p.id).emit('npcAnchors',anchors.npc);}
function commitNpcAnchors(next){saveJson(anchorFile,{...anchors,npc:next});anchors.npc=next;broadcastNpcAnchors();}
const overworld={id:'overworld',room:'world:overworld',active:true,world,players,projectiles,combatEvents,dummies,wildlife,habitats,anchors,nextCombatEvent:1,nextProjectile:1,npcSerial:0,progression:true};
const privateInstances=new Map();
function contextOf(entity){return entity?.instanceContext||overworld;}
function inOverworld(entity){return !!entity&&contextOf(entity)===overworld;}
for(const a of anchors.npc)addHabitat(a);


const STONE_WINDUP_MS=1200;
const ABILITIES=Object.freeze({
 magic_bolt:{name:'Magic Bolt',kind:'projectile',color:'#2e9cb6',range:c=>510*(1+boost(c,'magic_bolt','range')),speed:c=>650*(1+boost(c,'magic_bolt','speed')),cooldown:c=>Math.round(stats(c).cooldownMs*(1-boost(c,'magic_bolt','cooldown'))),damage:c=>round2(stats(c).damage*(1+boost(c,'magic_bolt','damage')))},
 cleave:{name:'Cleave',kind:'arc',color:'#b77b38',range:c=>80*(1+boost(c,'cleave','range')),halfAngle:c=>Math.PI/3*(1+boost(c,'cleave','arc')),cooldown:c=>Math.round(2200*(1-boost(c,'cleave','cooldown'))),damage:c=>round2(18*(1+boost(c,'cleave','damage')))},
 dash:{name:'Dash',kind:'dash',color:'#398d72',range:c=>128*(1+boost(c,'dash','range')),speed:c=>128/.18*(1+boost(c,'dash','speed')),cooldown:c=>Math.round(4500*(1-boost(c,'dash','cooldown')))},
 stone_slam:{name:'Stone Slam',kind:'slam',color:'#b9a07c',range:c=>128*(1+boost(c,'stone_slam','range')),cooldown:c=>STONE_WINDUP_MS+Math.round(4000*(1-boost(c,'stone_slam','cooldown'))),damage:c=>round2(30*(1+boost(c,'stone_slam','damage')))}
});
const STARTER_ABILITIES=['magic_bolt','cleave','dash'];
// Grant through one idempotent server-side path so a quest can call it later.
function unlockAbility(c,id){
 if(!Object.hasOwn(ABILITIES,id)||c.learnedAbilities.includes(id))return false;
 c.learnedAbilities.push(id);return true;
}
function validLoadout(c,slots){return Array.isArray(slots)&&slots.length===3&&slots.every(id=>id===null||(typeof id==='string'&&c.learnedAbilities.includes(id)&&Object.hasOwn(ABILITIES,id)))&&new Set(slots.filter(id=>id!==null)).size===slots.filter(id=>id!==null).length;}
function initLoadout(c){
 if(!Object.hasOwn(c,'learnedAbilities'))c.learnedAbilities=[...STARTER_ABILITIES];
 if(!Array.isArray(c.learnedAbilities)||c.learnedAbilities.some(id=>typeof id!=='string'||!Object.hasOwn(ABILITIES,id))||new Set(c.learnedAbilities).size!==c.learnedAbilities.length)throw Error('Invalid learned abilities save.');
 if(!Object.hasOwn(c,'loadout'))c.loadout=STARTER_ABILITIES.map(id=>c.learnedAbilities.includes(id)?id:null);
 if(!validLoadout(c,c.loadout))throw Error('Invalid equipped loadout save.');
}
function assignSlot(c,slot,id){if(!Number.isInteger(slot)||slot<0||slot>=3||(id!==null&&(!c.learnedAbilities.includes(id)||!Object.hasOwn(ABILITIES,id))))return null;const next=[...c.loadout];if(id!==null){const prev=next.indexOf(id);if(prev>=0&&prev!==slot)next[prev]=next[slot];}next[slot]=id;return validLoadout(c,next)?next:null;}

function attributeValue(c,id,key){const a=ABILITIES[id];if(key==='cooldown')return (a.cooldown(c)/1000).toFixed(3)+'s';if(key==='arc')return round2(a.halfAngle(c)*360/Math.PI)+'°';if(key==='range')return round2(a.range(c)/32)+' tiles';if(key==='speed')return round2(a.speed(c))+' units/s';return String(a.damage(c));}
function abilitySlots(p){const c=p.character;return c.learnedAbilities.map(id=>{const a=ABILITIES[id],m=masterySummary(c,id);return {id,name:a.name,color:a.color,cooldownMs:a.cooldown(c),remainingMs:Math.max(0,a.cooldown(c)-(Date.now()-(p.lastCast[id]??-Infinity))),...m,upgrades:Object.entries(ABILITY_UPGRADES[id]).map(([key,v])=>({key,label:v.label,rank:m.ranks[key],value:attributeValue(c,id,key)}))};});}
function sendProgress(p){if(!inOverworld(p))return;refreshAchievements(p.character,masteryLevel);saveCharacters();io.to(p.id).emit('character',publicCharacter(p));}
function claimQuestReward(p,id){
 if(!inOverworld(p))return null;
 const result=claimAdventure(p.character,id);
 if(result)sendProgress(p);
 return result;
}
function claimChapterReward(p,id){
 if(!inOverworld(p))return null;const result=claimChapterBonus(p.character,id);if(result)sendProgress(p);return result;
}
function setTrackedQuest(p,id){
 if(!inOverworld(p)||!trackAdventure(p.character,id))return false;
 sendProgress(p);return true;
}
function damageTarget(owner,target,damage,isNpc,abilityId,ctx=contextOf(owner||target)){
 if(!ctx.active||target.hp<=0)return;
 if(!ctx.progression&&(owner&&ctx.players.get(owner.id)!==owner||isNpc&&ctx.wildlife.get(target.id)!==target||!isNpc&&ctx.players.get(target.id)!==target))return;
 const actual=round2(Math.min(target.hp,damage));if(actual<=0)return;
 target.hp=round2(Math.max(0,target.hp-actual));
 combatEvent('hit',target.x,target.y,actual,target.id,ctx);
 if(owner){owner.lastCombat={id:target.id,at:Date.now()};if(ctx.progression){awardAbilityXp(owner,abilityId,actual);if(isNpc)recordAdventure(owner.character,'damage',abilityId,Math.round(actual*100));}if(isNpc&&target.species&&NPC_SPECIES[target.species].behavior==='hostile'&&target.state!=='return'&&!target.targetId&&hostileTargetValid(target,owner,NPC_SPECIES[target.species])){target.targetId=owner.id;target.lastPursuit=Date.now();}}
 if(!isNpc&&owner)target.lastCombat={id:owner.id,at:Date.now()};
 if(target.hp===0){
  combatEvent('death',target.x,target.y,0,target.id,ctx);
  if(isNpc){
   const reward=target.species?NPC_SPECIES[target.species].mastery:DUMMY_MASTERY;
   if(owner&&ctx.progression){
    owner.character.mastery+=reward;
    if(target.species){recordAdventure(owner.character,'kill',target.species,1);recordAchievementKill(owner.character,target.species);}
    const unlocked=target.species==='golem'&&unlockAbility(owner.character,'stone_slam');
    io.to(owner.id).emit('notice',unlocked?`Stone Slam rune discovered! +${reward} General Mastery. Equip at spawn (P).`:`NPC defeated! +${reward} General Mastery`);
   }
   if(target.species)defeatNpc(target,Date.now(),ctx);else setTimeout(()=>{target.hp=100;},2500);
  }else if(!ctx.progression){exitPrivateInstance(target,'Defeated — trial failed.');return;}else{target.hp=stats(target.character).maxHp;Object.assign(target,spawnPosition());target.input={x:0,y:0};target.dash=null;target.slamCast=null;target.lastCombat=null;target.lifeId=(target.lifeId||0)+1;for(const n of ctx.wildlife.values())if(n.targetId===target.id)returnHostile(n,Date.now());io.to(target.id).emit('notice','Defeated! Respawned at player spawn.');}
 }
 if(owner)sendProgress(owner);
}
function hitNpcWithProjectile(a,n,now,ctx=overworld){
 const owner=ctx.players.get(a.owner),def=NPC_SPECIES[n.species];
 if(a.abilityId!=='magic_bolt'||!def?.boltResistance){damageTarget(owner,n,a.damage,true,a.abilityId,ctx);return;}
 // Use the shooter's position at impact and the full slam danger radius.
 const close=owner&&owner.hp>0&&npcDistance(n,owner)<=def.slamRadius;
 if(!close){
  combatEvent('resist',n.x,n.y,0,n.id,ctx);
  damageTarget(owner,n,round2(a.damage*(1-def.boltResistance)),true,a.abilityId,ctx);
  return;
 }
 // Full damage still lands; one non-homing reflected bolt travels toward the caster.
 // It cannot hit other players/NPCs, earn mastery, or reflect again.
 const dx=owner.x-a.x,dy=owner.y-a.y,len=Math.hypot(dx,dy),speed=Math.hypot(a.vx,a.vy);
 const vx=len>0?dx/len*speed:-a.vx,vy=len>0?dy/len*speed:-a.vy;
 ctx.projectiles.push({id:ctx.nextProjectile++,kind:'reflected',owner:n.id,targetId:owner.id,targetLife:owner.lifeId||0,x:a.x,y:a.y,vx,vy,distance:0,damage:a.damage,range:a.range});
 combatEvent('reflect',n.x,n.y,0,n.id,ctx);
 damageTarget(owner,n,a.damage,true,a.abilityId,ctx);
}
function clearPath(x,y,tx,ty,ctx=overworld){const n=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/8));for(let i=1;i<=n;i++)if(blocked(x+(tx-x)*i/n,y+(ty-y)*i/n,ctx,true))return false;return true;}
function liveCombatTarget(p,ctx=contextOf(p)){const v=p.lastCombat;if(!v||Date.now()-v.at>8000)return null;const t=ctx.wildlife.get(v.id)||ctx.dummies.find(d=>d.id===v.id)||ctx.players.get(v.id);return t&&t!==p&&t.hp>0?t:null;}
function executeAbility(p,id,angle,ctx=contextOf(p)){
 const a=ABILITIES[id],c=p.character,vx=Math.cos(angle),vy=Math.sin(angle),range=a.range(c);
 if(a.kind==='projectile'){const speed=a.speed(c);ctx.projectiles.push({id:ctx.nextProjectile++,abilityId:id,owner:p.id,x:p.x+vx*20,y:p.y+vy*20,vx:vx*speed,vy:vy*speed,distance:0,damage:a.damage(c),range});}
 else if(a.kind==='arc'){
  const halfAngle=a.halfAngle(c);
  ctx.combatEvents.push({id:ctx.nextCombatEvent++,type:'cleave',x:p.x,y:p.y,angle,range,halfAngle});
  const inArc=t=>{const dx=t.x-p.x,dy=t.y-p.y,d=Math.hypot(dx,dy);return d<=range&&(d===0||(dx*vx+dy*vy)/d>=Math.cos(halfAngle))&&clearPath(p.x,p.y,t.x,t.y,ctx);};
  for(const d of npcList(ctx))if(inArc(d))damageTarget(p,d,a.damage(c),true,id,ctx);
  for(const other of ctx.players.values())if(ctx.progression&&other!==p&&inArc(other))damageTarget(p,other,a.damage(c),false,id,ctx);
 }else if(a.kind==='slam'){
  // Rooted, vulnerable windup. Snapshot the radius and damage at activation.
  p.slamCast={until:Date.now()+STONE_WINDUP_MS,range,damage:a.damage(c)};
 }else if(a.kind==='dash'){
  const target=liveCombatTarget(p,ctx);
  // Only course gaps can be crossed. Plan a safe landing before allowing a dash over a gap.
  const distance=ctx.course?safeDashDistance(p.x,p.y,vx,vy,range,ctx):range;
  p.dash={vx,vy,remaining:distance,speed:a.speed(c),startX:p.x,startY:p.y,lastSafeX:p.x,lastSafeY:p.y,targetId:target?.id,startDistance:target?Math.hypot(p.x-target.x,p.y-target.y):Infinity,startVisible:target?clearPath(p.x,p.y,target.x,target.y,ctx):false};
 }
}
function advanceSlam(p,now,ctx=contextOf(p)){
 const cast=p.slamCast;if(!cast)return false;
 if(now<cast.until)return true;
 p.slamCast=null;
 // Determine impact targets before death/respawn can change their positions.
 const inRange=t=>t.hp>0&&npcDistance(p,t)<=cast.range&&clearPath(p.x,p.y,t.x,t.y,ctx);
 const npcs=npcList(ctx).filter(inRange),victims=[...ctx.players.values()].filter(t=>ctx.progression&&t!==p&&inRange(t));
 ctx.combatEvents.push({id:ctx.nextCombatEvent++,type:'playerSlam',x:p.x,y:p.y,range:cast.range});if(ctx.combatEvents.length>80)ctx.combatEvents.shift();
 for(const n of npcs)damageTarget(p,n,cast.damage,true,'stone_slam',ctx);
 for(const t of victims)damageTarget(p,t,cast.damage,false,'stone_slam',ctx);
 return true;
}
function tryCastAbility(p,v,now=Date.now()){
 if(!p||!v||!Number.isInteger(v.slot)||v.slot<0||v.slot>=3||p.hp<=0||p.dash||p.slamCast)return null;
 if(contextOf(p).trial&&now<contextOf(p).trial.startsAt)return null;
 const angle=v.angle;if(!Number.isFinite(angle)||Math.abs(angle)>100000)return null;
 const id=p.character.loadout[v.slot];if(id===null||!p.character.learnedAbilities.includes(id)||!Object.hasOwn(ABILITIES,id))return null;
 const a=ABILITIES[id],cooldownMs=a.cooldown(p.character);
 if(now-(p.lastCast[id]??-Infinity)<cooldownMs)return null;
 p.lastCast[id]=now;p.angle=angle;executeAbility(p,id,angle);
 return {slot:v.slot,id,cooldownMs};
}
function canSwapLoadout(p){return inOverworld(p)&&insideSwap(p)&&!p.dash&&!p.slamCast;}
function changeRuneLoadout(p,slot,id){
 if(!canSwapLoadout(p))return false;
 const next=assignSlot(p.character,slot,id);if(!next)return false;
 if(next.every((value,i)=>value===p.character.loadout[i]))return true;
 p.character.loadout=next;recordAdventure(p.character,'loadout_change','runes',1);sendProgress(p);return true;
}
function finishDash(p,d,ctx=contextOf(p)){
 p.dash=null;
 if(ctx.course&&!validPosition(p.x,p.y,ctx)&&Number.isFinite(d.lastSafeX)){p.x=d.lastSafeX;p.y=d.lastSafeY;}
 const t=liveCombatTarget(p,ctx);if(!t||t.id!==d.targetId)return;
 const moved=Math.hypot(p.x-d.startX,p.y-d.startY),endDistance=Math.hypot(p.x-t.x,p.y-t.y);
 const near=(d.startVisible&&d.startDistance<=192)||(endDistance<=192&&clearPath(p.x,p.y,t.x,t.y,ctx));
 if(ctx.progression&&moved>=64&&near&&Math.abs(endDistance-d.startDistance)>=32&&awardAbilityXp(p,'dash',10)){
  if(ctx.wildlife.has(t.id)||ctx.dummies.some(n=>n.id===t.id))recordAdventure(p.character,'effective_dash','dash',1);
  sendProgress(p);
 }
}
function advanceDash(p,dt,ctx=contextOf(p)){const d=p.dash;if(!d)return false;const distance=Math.min(d.remaining,d.speed*dt),n=Math.max(1,Math.ceil(distance/4));for(let i=0;i<n;i++){const x=p.x+d.vx*distance/n,y=p.y+d.vy*distance/n;if(!validPosition(x,y,ctx,!!ctx.course)){finishDash(p,d,ctx);return true;}p.x=x;p.y=y;if(ctx.course&&validPosition(x,y,ctx)){d.lastSafeX=x;d.lastSafeY=y;}}d.remaining-=distance;if(d.remaining<=0.001)finishDash(p,d,ctx);return true;}

const SPEED = 185;
const TILE=32;
function blocked(x,y,ctx=overworld,allowGap=false){
 const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE);
 if(tx<0||ty<0||tx>=ctx.world.size||ty>=ctx.world.size)return true;
 const tile=ctx.world.tiles[ty][tx],gate=ctx.gateMap?.get(tx+','+ty);
 return [3,4].includes(tile)||(!allowGap&&tile===5)||(gate!==undefined&&!ctx.trial?.encounters[gate]?.done);
}
function validPosition(x,y,ctx=overworld,allowGap=false){const r=10;return !blocked(x-r,y-r,ctx,allowGap)&&!blocked(x+r,y-r,ctx,allowGap)&&!blocked(x-r,y+r,ctx,allowGap)&&!blocked(x+r,y+r,ctx,allowGap);}
function safeDashDistance(x,y,vx,vy,range,ctx){
 const n=Math.max(1,Math.ceil(range/2));let last=0;
 for(let i=1;i<=n;i++){const d=range*i/n,tx=x+vx*d,ty=y+vy*d;if(!validPosition(tx,ty,ctx,true))break;if(validPosition(tx,ty,ctx))last=d;}
 return last;
}
function moveAxis(p,axis,delta,ctx=contextOf(p)){const next=clamp(p[axis]+delta,12,ctx.world.size*TILE-12);const x=axis==='x'?next:p.x,y=axis==='y'?next:p.y;if(validPosition(x,y,ctx))p[axis]=next;}
const courseFile=path.join(dataDir,'trial-courses.json');
let courses=readCourseStore(loadJson(courseFile,{}));
const trialFile=path.join(dataDir,'trial-ranked.json');
let trialStore=readTrialStore(loadJson(trialFile,emptyTrialStore()));
function persistTrialStore(next){saveJson(trialFile,next);trialStore=next;}
function publishCourse(p,id,revision){
 const course=getCourse(p,id);if(course.revision!==revision)throw Error('Course changed; reopen it before publishing.');
 persistTrialStore(publishTrial(trialStore,course));return {id:course.id,revision:course.revision,name:course.name};
}
function unpublishCourse(p,id,revision){
 const course=getCourse(p,id);if(course.revision!==revision)throw Error('Course changed; reopen it.');
 const published={...trialStore.published};delete published[id];persistTrialStore({...trialStore,published});return true;
}
function publicTrialMenu(p){
 return Object.values(trialStore.published).map(c=>({id:c.id,name:c.name,revision:c.revision,rankings:trialRankings(trialStore,c,accounts,p.accountId)}));
}
function courseList(p){
 if(!canManageAnchors(p))throw Error('Creative Editor permission required.');
 return Object.values(courses).map(({id,name,revision,size})=>({id,name,revision,size,publishedRevision:trialStore.published[id]?.revision??null}));
}
function getCourse(p,id){
 if(!canManageAnchors(p))throw Error('Creative Editor permission required.');
 if(typeof id!=='string'||!Object.hasOwn(courses,id))throw Error('Course not found.');
 return structuredClone(courses[id]);
}
function saveCourse(p,input){
 if(!canManageAnchors(p))throw Error('Creative Editor permission required.');
 const content=validateCourse(input);
 const existing=input.id?getCourse(p,input.id):null;
 if(existing&&input.revision!==existing.revision)throw Error('Course changed since loading. Reopen it before saving.');
 if(!existing&&Object.keys(courses).length>=COURSE_LIMITS.maxCourses)throw Error('Course limit reached.');
 const id=existing?.id||'course-'+randomUUID(),revision=(existing?.revision||0)+1;if(!Number.isSafeInteger(revision))throw Error('Course revision limit reached.');
 const saved={...content,id,revision},next={...courses,[id]:saved};
 saveJson(courseFile,next);courses=next;return structuredClone(saved);
}
function deleteCourse(p,id,revision){
 const old=getCourse(p,id);if(old.revision!==revision)throw Error('Course changed since loading.');if(trialStore.published[id])throw Error('Unpublish this course before deleting its draft.');
 const next={...courses};delete next[id];saveJson(courseFile,next);courses=next;return true;
}
const MAX_PRIVATE_PREVIEWS=16;
function previewTemplate(){
 const size=64,tiles=Array.from({length:size},()=>Array(size).fill(0));
 for(let i=0;i<size;i++){tiles[0][i]=tiles[size-1][i]=tiles[i][0]=tiles[i][size-1]=3;}
 // Placeholder wall and water to exercise private collision and map rendering.
 for(let y=24;y<=40;y++)if(y<31||y>33)tiles[y][30]=3;
 for(let y=35;y<44;y++)for(let x=18;x<22;x++)tiles[y][x]=2;
 return {size,tiles};
}
function createPrivateContext(template){
 if(!template||!Number.isInteger(template.size)||template.size<8||template.size>128||!Array.isArray(template.tiles)||template.tiles.length!==template.size||!template.tiles.every(row=>Array.isArray(row)&&row.length===template.size&&row.every(t=>Number.isInteger(t)&&t>=0&&t<=5)))throw Error('Invalid private map.');
 const id='preview-'+randomUUID();
 return {id,room:'world:'+id,active:true,world:structuredClone(template),players:new Map(),projectiles:[],combatEvents:[],dummies:[],wildlife:new Map(),habitats:new Map(),anchors:{npc:[]},nextCombatEvent:1,nextProjectile:1,npcSerial:0,progression:false};
}
function canEnterPrivate(p,now=Date.now()){
 return inOverworld(p)&&p.hp>0&&!p.dash&&!p.slamCast&&(!p.lastCombat||now-p.lastCombat.at>8000)&&
 !projectiles.some(a=>a.owner===p.id||a.targetId===p.id)&&![...wildlife.values()].some(n=>n.targetId===p.id)&&privateInstances.size<MAX_PRIVATE_PREVIEWS;
}
function canEnterPreview(p,now=Date.now()){return canManageAnchors(p)&&canEnterPrivate(p,now);}
function sendInstanceSnapshot(p,ctx){
 const socket=p.socket;if(!socket)return;
 socket.emit('worldSnapshot',{...ctx.world,instanceId:ctx.id,course:ctx.course?{name:ctx.course.name,start:ctx.course.start,finish:ctx.course.finish,checkpoints:ctx.course.checkpoints||[],gates:ctx.course.gates||[],encounters:ctx.course.encounters.map(({kind,x,y,radius})=>({kind,x,y,radius}))}:null});
 socket.emit('guide',ctx.progression?guide:null);socket.emit('trialKeeper',ctx.progression?trialKeeper:null);
 socket.emit('spawnZone',ctx.progression?spawnZone():null);
 if(ctx.progression&&canManageAnchors(p)){socket.emit('playerAnchor',anchors.player);sendNpcAnchors(socket);}
 socket.emit('character',publicCharacter(p));
}
function enterPrivatePreview(p,now=Date.now(),course=null){
 if(!canEnterPreview(p,now))return null;
 return enterPrivateContext(p,now,course,false);
}
function enterCourseTrial(p,now,course,ranked){
 if(!canEnterPrivate(p,now)||(!ranked&&!canManageAnchors(p)))return null;
 if(ranked&&!canSpeakTrialKeeper(p))return null;
 return enterPrivateContext(p,now,course,true,ranked);
}
function enterPrivateContext(p,now,course,fullTrial=false,ranked=false){
 const ctx=createPrivateContext(course?{size:course.size,tiles:course.tiles}:previewTemplate());
 if(course)ctx.course=structuredClone(course);
 if(fullTrial){
  ctx.trial=makeTrial(ctx.course,ranked,now);
  ctx.gateMap=new Map(ctx.course.gates.map(g=>[g.x+','+g.y,g.encounter]));
 }
 // Fixed prototype encounters are independent copies. No habitats/respawn loop in preview.
 for(const [species,x,y] of fullTrial?[]:course?course.encounters.flatMap(e=>e.waves[0].map(n=>[n.species,n.x,n.y])):[['bunny',14,32],['wolf',23,32],['goblin',39,32],['golem',52,32]]){
  if(!spawnNpc({id:'preview-'+species,species,x,y,radius:0},now,ctx))return null;
 }
 p.returnState={x:p.x,y:p.y,hp:p.hp,angle:p.angle,character:p.character,lastCast:{...p.lastCast},lifeId:p.lifeId||0};
 p.character=structuredClone(p.character);p.hp=stats(p.character).maxHp;p.x=(course?course.start.x+.5:8.5)*TILE;p.y=(course?course.start.y+.5:32.5)*TILE;p.angle=0;p.lastCast={};p.input={x:0,y:0};p.dash=null;p.slamCast=null;p.lastCombat=null;p.lifeId=(p.lifeId||0)+1;
 players.delete(p.id);p.instanceContext=ctx;ctx.players.set(p.id,p);privateInstances.set(ctx.id,ctx);
 if(p.socket){p.socket.leave(overworld.room);p.socket.join(ctx.room);sendInstanceSnapshot(p,ctx);p.socket.emit('notice',fullTrial?(ranked?'Ranked trial — ready!':'Practice trial — no ranked record.'):(course?'Course preview — first wave only; no timer or ranking.':'Private trial preview — no progression or ranking.'));}
 return ctx;
}
function advanceCourseObjectives(ctx,now){
 const t=ctx.trial,p=ctx.players.values().next().value;if(!t||!p||!ctx.active||now<t.startsAt)return;
 if(now-t.startsAt>MAX_TRIAL_MS){exitPrivateInstance(p,'Trial expired — no ranked record.');return;}
 ctx.course.checkpoints.forEach((point,i)=>{if(tileWithin(p.x,p.y,point))t.checkpoints[i]=true;});
 for(let i=0;i<ctx.course.encounters.length;i++){
  const e=ctx.course.encounters[i],state=t.encounters[i],anchorId='trial-encounter-'+i;
  if(state.done)continue;
  if(state.wave<0&&tileWithin(p.x,p.y,e,e.radius)){state.wave=0;state.pending=[...e.waves[0]];}
  if(state.wave<0)continue;
  if(!state.pending.length&&![...ctx.wildlife.values()].some(n=>n.anchorId===anchorId)){
   if(state.wave+1>=e.waves.length){state.done=true;continue;}
   state.wave++;state.pending=[...e.waves[state.wave]];
  }
  state.pending=state.pending.filter(n=>!spawnNpc({id:anchorId,species:n.species,x:n.x,y:n.y,radius:0},now,ctx));
 }
 if(!p.dash&&tileWithin(p.x,p.y,ctx.course.finish)&&courseCompleted(t))finishCourseTrial(p,ctx,now);
}
function finishCourseTrial(p,ctx,now){
 if(!ctx.active||!ctx.trial||ctx.trial.result||now<ctx.trial.startsAt||now-ctx.trial.startsAt>MAX_TRIAL_MS||p.dash||!courseCompleted(ctx.trial)||!tileWithin(p.x,p.y,ctx.course.finish)||ctx.players.get(p.id)!==p)return false;
 const course=ctx.course,t=ctx.trial,ms=Math.max(1,Math.round(now-t.startsAt));let result={name:course.name,id:course.id,revision:course.revision,ms,ranked:t.ranked,saved:false};
 t.result=true;
 if(t.ranked)try{
  const record=recordTrial(trialStore,course,p.accountId,ms);if(record.store!==trialStore)persistTrialStore(record.store);
  result={...result,saved:true,best:record.best,previous:record.previous,newBest:record.newBest,rankings:trialRankings(trialStore,course,accounts,p.accountId)};
 }catch(e){console.error('Trial result save failed',e);result.error='Completion could not be saved. Please report this issue.';}
 exitPrivateInstance(p,'Trial complete!');
 p.socket?.emit('trialResult',result);return true;
}
function discardPrivateInstance(p){
 const ctx=contextOf(p);if(ctx===overworld)return null;
 const saved=p.returnState;ctx.active=false;ctx.players.delete(p.id);privateInstances.delete(ctx.id);
 p.instanceContext=null;p.returnState=null;
 if(p.socket)p.socket.leave(ctx.room);
 return saved;
}
function exitPrivateInstance(p,message='Left private trial preview.'){
 const saved=discardPrivateInstance(p);if(!saved)return false;
 Object.assign(p,saved);if(!validPosition(p.x,p.y,overworld))Object.assign(p,spawnPosition());
 p.lifeId=saved.lifeId+2;p.input={x:0,y:0};p.dash=null;p.slamCast=null;p.lastCombat=null;players.set(p.id,p);
 if(p.socket){p.socket.join(overworld.room);sendInstanceSnapshot(p,overworld);p.socket.emit('notice',message);}
 return true;
}
// Only one connected runtime per account. Replacement requires explicit consent
// from another authenticated socket for the same account.
function releaseConnection(p){
 if(!p||connectedPlayers.get(p.id)!==p)return;
 if(!inOverworld(p))discardPrivateInstance(p);
 else if(players.get(p.id)===p)players.delete(p.id);
 connectedPlayers.delete(p.id);
}
function replaceConnection(other){
 other.socket.emit('sessionReplaced');
 other.socket.disconnect(true);
 // The disconnect callback normally performs this cleanup synchronously.
 releaseConnection(other);
}
io.use((socket,next)=>{const h=socket.request.headers;if(!allowedOrigin(h.origin,h.host,h['sec-fetch-site']))return next(new Error('Invalid origin.'));const account=sessionAccount(socket.request);if(!account)return next(new Error('Please sign in.'));socket.data.accountId=account.id;next();});
io.on('connection',socket=>{
 let p=null;
 let lastEdit=0;
 // Revocation/expiry must also apply to already-authenticated live sockets.
 socket.use((_packet,next)=>{if(sessionAccount(socket.request)?.id!==socket.data.accountId){socket.disconnect(true);return;}next();});
 socket.on('join',v=>{
  if(p)return;
  const account=sessionAccount(socket.request);
  if(!account||account.id!==socket.data.accountId){socket.emit('notice','Please sign in again.');socket.disconnect(true);return;}
  const accountId=account.id;
  const other=[...connectedPlayers.values()].find(other=>other.accountId===accountId);
  if(other){if(v?.replace!==true){socket.emit('accountInUse');return;}replaceConnection(other);}
  const existing=Object.hasOwn(characters,accountId);
  const saved=characters[accountId]||defaultCharacter();
  const character={...defaultCharacter(),...saved};
  for(const k of ['gold','mastery','damageLevel','healthLevel','speedLevel']){
   if(!Number.isSafeInteger(character[k])||character[k]<0)character[k]=0;
  }
  // Legacy records lack mastery. Persist both balances together to prevent repeat conversion.
  if(!Object.hasOwn(saved,'mastery')){character.mastery=character.gold;character.gold=0;}
  initAbilityMastery(character);initLoadout(character);initAdventure(character,existing);initAchievements(character);refreshAchievements(character,masteryLevel);
  const st=stats(character);
  p={id:socket.id,accountId,username:account.username,character,...spawnPosition(),angle:0,color:`hsl(${Math.floor(Math.random()*360)} 75% 58%)`,hp:st.maxHp,lastCast:{},dash:null,slamCast:null,lastCombat:null,input:{x:0,y:0}};
  characters[accountId]=character;
  saveCharacters();
  players.set(socket.id,p);connectedPlayers.set(socket.id,p);p.socket=socket;socket.join(overworld.room);
  socket.emit('worldSnapshot',{...world,instanceId:overworld.id});
  socket.emit('guide',guide);socket.emit('trialKeeper',trialKeeper);
  socket.emit('spawnZone',spawnZone());if(canManageAnchors(p)){socket.emit('playerAnchor',anchors.player);sendNpcAnchors(socket);}
   socket.emit('welcome',{id:socket.id,character:publicCharacter(p),abilities:abilitySlots(p),account:publicAccount(account)});
 });
 // All authoring mutations are explicit, editor-only, and revision-checked.
 let lastCourseWrite=-Infinity;
 const courseRequest=(fn,write=false)=>(v,ack)=>{
  if(typeof ack!=='function')return;
  try{if(write){if(Date.now()-lastCourseWrite<500)throw Error('Please wait before saving again.');lastCourseWrite=Date.now();}
   ack({ok:true,data:fn(v||{})});
  }catch(e){ack({ok:false,error:e.message});}
 };
 socket.on('courseList',courseRequest(()=>courseList(p)));
 socket.on('courseGet',courseRequest(v=>getCourse(p,v.id)));
 socket.on('courseSave',courseRequest(v=>saveCourse(p,v),true));
 socket.on('courseDelete',courseRequest(v=>deleteCourse(p,v.id,v.revision),true));
 socket.on('coursePublish',courseRequest(v=>publishCourse(p,v.id,v.revision),true));
 socket.on('courseUnpublish',courseRequest(v=>unpublishCourse(p,v.id,v.revision),true));
 socket.on('trialMenu',courseRequest(()=>{if(!canSpeakTrialKeeper(p))throw Error('Move closer to the Trial Keeper.');return publicTrialMenu(p);}));
 socket.on('trialStart',courseRequest(v=>{
  const course=typeof v.id==='string'&&Object.hasOwn(trialStore.published,v.id)?trialStore.published[v.id]:null;
  if(!course||course.revision!==v.revision)throw Error('Course changed or is not published; reopen the Trial Keeper.');
  if(!enterCourseTrial(p,Date.now(),course,true))throw Error('Move closer to the Trial Keeper and wait until out of combat.');
  return true;
 }));
 socket.on('trialRestart',courseRequest(()=>{
  const old=contextOf(p);if(!p||!old.trial)throw Error('No trial in progress.');
  const course=old.course,ranked=old.trial.ranked;exitPrivateInstance(p,'Restarting trial.');
  if(ranked&&trialStore.published[course.id]?.revision!==course.revision)throw Error('Course changed; speak to the Trial Keeper.');
  if(!enterCourseTrial(p,Date.now(),course,ranked))throw Error('Trial unavailable.');return true;
 }));
 socket.on('coursePreview',courseRequest(v=>{
  const course=getCourse(p,v.id);if(course.revision!==v.revision)throw Error('Course changed; reopen it before previewing.');
  if(!enterCourseTrial(p,Date.now(),course,false))throw Error('Preview unavailable. Wait until out of combat.');
  return true;
 }));
 socket.on('enterTrialPreview',()=>{if(!enterPrivatePreview(p))socket.emit('notice','Preview unavailable. Editor permission and no recent combat are required.');});
 socket.on('exitTrialPreview',()=>{if(p)exitPrivateInstance(p,'Trial abandoned — no ranked record.');});
 socket.on('editTile',v=>{
  if(!inOverworld(p)||!v||typeof v!=='object')return;
  const account=accounts[p.accountId];
  if(!account||!['admin','editor'].includes(account.role)){socket.emit('notice','Creative Editor permission required.');return;}
  const {x,y,tile}=v;
  if(!Number.isInteger(x)||!Number.isInteger(y)||!Number.isInteger(tile)||x<0||y<0||x>=SIZE||y>=SIZE||tile<0||tile>4)return;
  const now=Date.now();if(now-lastEdit<65)return;lastEdit=now;
  if(world.tiles[y][x]===tile)return;
  const oldTile=world.tiles[y][x];world.tiles[y][x]=tile;
  const a=anchors.player;if(Math.abs(x-a.x)<=a.radius&&Math.abs(y-a.y)<=a.radius&&!anchorCandidates(a).length){world.tiles[y][x]=oldTile;socket.emit('notice','Cannot block the last valid player spawn tile.');return;}
  queueWorldSave();
  io.to(overworld.room).emit('tileChanged',{x,y,tile});
  if(!guide||!trialKeeper||Math.hypot((x+.5)*TILE-guide.x,(y+.5)*TILE-guide.y)<=TILE*4||Math.hypot((x+.5)*TILE-trialKeeper.x,(y+.5)*TILE-trialKeeper.y)<=TILE*4)updateGuide();
 });
 socket.on('input',v=>{if(!p||!v||typeof v!=='object'||contextOf(p).trial&&Date.now()<contextOf(p).trial.startsAt)return;const x=Number(v.x),y=Number(v.y),a=Number(v.angle);if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(a))return;p.input={x:clamp(x,-1,1),y:clamp(y,-1,1)};p.angle=a;});
 socket.on('castAbility',v=>{
  const cast=tryCastAbility(p,v);if(cast)socket.emit('abilityCast',cast);
 });
 socket.on('speakGuide',v=>{
  if(!canSpeakGuide(p,v?.id)){if(p)socket.emit('notice','Move closer to the Guide to speak.');return;}
  socket.emit('guideDialogue',{id:guide.id,owned:p.character.adventure.owned});
 });
 socket.on('receiveBook',v=>{
  if(!grantGuideBook(p,v?.id)){if(p)socket.emit('guideError','Move closer to the Guide and try again. If you already own the book, open it from the HUD.');return;}
  socket.emit('bookReceived');
 });
 socket.on('claimQuest',v=>{
  if(!p)return;
  const result=claimQuestReward(p,v?.id);
  if(!result){socket.emit('notice','Quest reward is not available.');return;}
  socket.emit('notice',result.title+' completed! +'+result.reward+' General Mastery');
 });
 socket.on('claimChapterBonus',v=>{
  const result=claimChapterReward(p,v?.id);if(!result){if(p)socket.emit('notice','Chapter reward is not available.');return;}
  socket.emit('notice',result.title+' bonus claimed! +'+result.reward+' General Mastery');
 });
 socket.on('trackQuest',v=>{
  if(v)setTrackedQuest(p,v.id);
 });
 socket.on('equipAbility',v=>{
  if(!v||!canSwapLoadout(p)){socket.emit('notice','Rune swaps require the spawn ring and no active cast or dash.');return;}
  const result=changeRuneLoadout(p,v.slot,v.id);if(!result){socket.emit('notice','Invalid ability assignment.');return;}
 });
 socket.on('getPlayerAnchor',()=>{if(canManageAnchors(p)){socket.emit('playerAnchor',anchors.player);sendNpcAnchors(socket);}});
 socket.on('setNpcAnchor',v=>{
  if(!canManageAnchors(p)){socket.emit('notice','Creative Editor permission required.');return;}
  if(!v||typeof v!=='object')return;
  const old=v.id===null?null:anchors.npc.find(a=>a.id===v.id);
  if(v.id!==null&&!old){socket.emit('notice','Unknown NPC anchor.');return;}
  const next={id:old?.id||'npc-'+randomUUID(),kind:'npc',species:v.species??old?.species??'bunny',x:v.x,y:v.y,radius:v.radius,population:v.population,respawnMs:v.respawnMs};
  const list=old?anchors.npc.map(a=>a.id===old.id?next:a):[...anchors.npc,next];
  if(!validNpcAnchors(list)||!anchorCandidates(next).length){socket.emit('notice','Invalid NPC anchor, no valid land, or population limit exceeded.');return;}
  commitNpcAnchors(list);
  if(old){removeHabitat(old.id);}addHabitat(next);
  socket.emit('notice','NPC anchor saved; habitat repopulating.');
 });
 socket.on('deleteNpcAnchor',v=>{
  if(!canManageAnchors(p)){socket.emit('notice','Creative Editor permission required.');return;}
  const a=anchors.npc.find(a=>a.id===v?.id);if(!a)return;
  commitNpcAnchors(anchors.npc.filter(n=>n.id!==a.id));removeHabitat(a.id);socket.emit('notice','NPC anchor removed.');
 });
 socket.on('setPlayerAnchor',v=>{
  if(!canManageAnchors(p)){socket.emit('notice','Creative Editor permission required.');return;}
  const next={id:'player-spawn',kind:'player',x:v?.x,y:v?.y,radius:v?.radius,swapRadius:v?.swapRadius};
  if(!validAnchor(next)||!anchorCandidates(next).length){socket.emit('notice','Invalid spawn anchor: choose valid land and radius settings.');return;}
  const updated={...anchors,player:next};saveJson(anchorFile,updated);anchors.player=next;broadcastAnchor();socket.emit('notice','Player spawn anchor saved.');
 });
 socket.on('upgrade',v=>{
  if(!inOverworld(p)||v?.stat!=='health')return;
  const c=p.character,price=costs(c).health;
  if(c.mastery<price||c.healthLevel>=18){socket.emit('notice',c.healthLevel>=18?'Upgrade cap reached.':'Not enough General Mastery.');return;}
  c.mastery-=price;c.healthLevel++;p.hp+=10;sendProgress(p);
 });
 socket.on('upgradeAbility',v=>{
  if(!inOverworld(p)||!v||typeof v.id!=='string'||typeof v.key!=='string'||!p.character.learnedAbilities.includes(v.id)||!Object.hasOwn(ABILITY_UPGRADES,v.id)||!Object.hasOwn(ABILITY_UPGRADES[v.id],v.key))return;
  const c=p.character;if(masterySummary(c,v.id).points<1){socket.emit('notice','Not enough Ability Mastery points.');return;}
  c.abilityMastery[v.id].ranks[v.key]++;sendProgress(p);
 });
 socket.on('disconnect',()=>{releaseConnection(p);p=null;});
});
function tickContext(ctx,now,dt){if(ctx.trial&&now<ctx.trial.startsAt){for(const p of ctx.players.values())p.input={x:0,y:0};emitContextState(ctx,now);return;}for(const p of ctx.players.values()){if(advanceSlam(p,now,ctx)||advanceDash(p,dt,ctx))continue;let {x,y}=p.input;const length=Math.hypot(x,y);if(length>1){x/=length;y/=length;}const tile=ctx.world.tiles[Math.floor(p.y/TILE)]?.[Math.floor(p.x/TILE)];const speed=SPEED*(tile===2?0.45:1);moveAxis(p,'x',x*speed*dt,ctx);moveAxis(p,'y',y*speed*dt,ctx);}tickWildlife(now,dt,ctx);if(!ctx.active)return;const targets=npcList(ctx);for(let i=ctx.projectiles.length-1;i>=0;i--){
 if(!ctx.active)break;const a=ctx.projectiles[i];
 const reflected=a.kind==='reflected',hostile=a.kind==='npc'||reflected;
 if(reflected){
  const target=ctx.players.get(a.targetId);if(!target||target.hp<=0||(target.lifeId||0)!==a.targetLife){ctx.projectiles.splice(i,1);continue;}
 }else if(hostile){
  const source=ctx.wildlife.get(a.owner);
  if(!source||source.state==='return'){ctx.projectiles.splice(i,1);continue;}
 }
 let hit=false;
 const speed=Math.hypot(a.vx,a.vy),travel=hostile?Math.min(speed*dt,Math.max(0,a.range-a.distance)):speed*dt;
 const steps=Math.max(1,Math.ceil(travel/8));
 for(let j=0;j<steps&&!hit;j++){
  if(hostile){a.x+=a.vx/speed*travel/steps;a.y+=a.vy/speed*travel/steps;}else{a.x+=a.vx*dt/steps;a.y+=a.vy*dt/steps;}a.distance+=travel/steps;
  if(blocked(a.x,a.y,ctx,true)){hit=true;break;}
  if(reflected){
   const target=ctx.players.get(a.targetId);
   if(target&&target.hp>0&&Math.hypot(a.x-target.x,a.y-target.y)<16){target.lastCombat={id:a.owner,at:now};damageTarget(null,target,a.damage,false,null,ctx);hit=true;}
   continue;
  }
  if(hostile){
   // NPC shots cannot harm wildlife or award player mastery. First player hit absorbs the shot.
   for(const other of ctx.players.values()){if(other.hp>0&&Math.hypot(a.x-other.x,a.y-other.y)<16){other.lastCombat={id:a.owner,at:now};damageTarget(null,other,a.damage,false,null,ctx);hit=true;break;}}
   continue;
  }
  for(const d of targets){if(d.hp>0&&Math.hypot(a.x-d.x,a.y-d.y)<18){hitNpcWithProjectile(a,d,now,ctx);hit=true;break;}}
  if(hit)break;
  for(const other of ctx.players.values()){if(ctx.progression&&other.id!==a.owner&&Math.hypot(a.x-other.x,a.y-other.y)<16){damageTarget(ctx.players.get(a.owner),other,a.damage,false,a.abilityId,ctx);hit=true;break;}}
 }
 if(hit||a.distance>=a.range-(hostile?1e-8:0))ctx.projectiles.splice(i,1);
}
if(ctx.active&&ctx.trial)advanceCourseObjectives(ctx,now);
 if(ctx.active)emitContextState(ctx,now);
}
function emitContextState(ctx,now){io.to(ctx.room).emit('state',{instanceId:ctx.id,trial:publicTrial(ctx,now),players:Array.from(ctx.players.values(),({id,username,x,y,angle,color,hp,character,slamCast})=>({id,username,x,y,angle,color,hp,maxHp:stats(character).maxHp,slamWindup:slamCast?{range:slamCast.range,remainingMs:Math.max(0,slamCast.until-now)}:null})),projectiles:ctx.projectiles,dummies:ctx.dummies,wildlife:[...ctx.wildlife.values()].map(({id,species,x,y,hp,maxHp,angle,hop,state,attackAngle,attackUntil})=>({id,species,x,y,hp,maxHp,angle,hopping:!!hop,state,attackAngle,windupRemainingMs:state==='windup'?Math.max(0,attackUntil-now):0})),combatEvents:ctx.combatEvents.splice(0)});}
let previous=Date.now(),lastSessionCheck=0;setInterval(()=>{const now=Date.now();if(now-lastSessionCheck>=1000){lastSessionCheck=now;for(const p of connectedPlayers.values())if(sessionAccount(p.socket.request)?.id!==p.accountId)p.socket.disconnect(true);}const dt=Math.min((now-previous)/1000,0.05);previous=now;tickContext(overworld,now,dt);for(const ctx of privateInstances.values())if(ctx.active)tickContext(ctx,now,dt);},1000/30);
if(!anchorCandidates(anchors.player).length)throw Error('No valid player spawn tile; restore or repair terrain before starting.');
guide=chooseGuide();trialKeeper=chooseTrialKeeper();
const PORT=Number(process.env.PORT)||3000;server.listen(PORT,'0.0.0.0',()=>console.log(`Prisma ${VERSION} listening on port ${PORT}; save directory: ${dataDir}`));




