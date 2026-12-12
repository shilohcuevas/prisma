import express from 'express';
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
const secureCookies=process.env.NODE_ENV==='production';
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
function sessionAccount(req){const token=parseCookie(req.headers.cookie);if(!token)return null;const record=sessions[digest(token)];if(!record||record.expires<=Date.now())return null;return accounts[record.accountId]||null;}
function cookie(token,maxAge){return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secureCookies?'; Secure':''}`;}
function makeSession(res,id){const token=randomBytes(32).toString('hex');sessions[digest(token)]={accountId:id,expires:Date.now()+SESSION_MS};saveJson(sessionsFile,sessions);res.setHeader('Set-Cookie',cookie(token,SESSION_MS/1000));}
function publicAccount(a){return {id:a.id,username:a.username,role:a.role};}
const attemptLog=new Map();
function rateLimit(req,res,next){const ip=req.ip||req.socket.remoteAddress||'unknown';const now=Date.now();const v=attemptLog.get(ip)||{start:now,count:0};if(now-v.start>15*60*1000){v.start=now;v.count=0;}v.count++;attemptLog.set(ip,v);if(v.count>30)return res.status(429).json({error:'Too many attempts. Try again later.'});next();}
setInterval(()=>{const now=Date.now();let changed=false;for(const [key,value] of Object.entries(sessions)){if(value.expires<=now){delete sessions[key];changed=true;}}if(changed)saveJson(sessionsFile,sessions);for(const [ip,v] of attemptLog)if(now-v.start>15*60*1000)attemptLog.delete(ip);},60*60*1000).unref();
app.use(express.json({limit:'4kb'}));
function sameOrigin(req,res,next){const origin=req.get('origin');if(origin){try{if(new URL(origin).host!==req.get('host'))return res.status(403).json({error:'Invalid origin'});}catch{return res.status(403).json({error:'Invalid origin'});}}else if(req.get('sec-fetch-site')==='cross-site')return res.status(403).json({error:'Invalid request'});next();}
app.post('/api/register',sameOrigin,rateLimit,async(req,res)=>{try{const {username,password}=req.body||{};if(!usernameOk(username))return res.status(400).json({error:'Username must be 3–20 letters, numbers or underscores.'});if(!passwordOk(password))return res.status(400).json({error:'Password must be 10–128 characters.'});if(!uniqueName(username))return res.status(409).json({error:'Username already taken.'});const id=randomUUID();const passwordHash=await hashPassword(password);if(!uniqueName(username))return res.status(409).json({error:'Username already taken.'});const role='player';accounts[id]={id,username,passwordHash,role};saveJson(accountsFile,accounts);makeSession(res,id);res.json({account:publicAccount(accounts[id])});}catch(e){console.error('Registration error',e);res.status(500).json({error:'Registration failed.'});}});
app.post('/api/login',sameOrigin,rateLimit,async(req,res)=>{const {username,password}=req.body||{};if(!usernameOk(username)||typeof password!=='string'||password.length>128)return res.status(401).json({error:'Invalid username or password.'});const account=Object.values(accounts).find(a=>normalized(a.username)===normalized(username));if(!account||!await checkPassword(password,account.passwordHash))return res.status(401).json({error:'Invalid username or password.'});makeSession(res,account.id);res.json({account:publicAccount(account)});});
app.get('/api/me',(req,res)=>{const a=sessionAccount(req);if(!a)return res.status(401).json({error:'Not signed in.'});res.json({account:publicAccount(a)});});
app.post('/api/logout',sameOrigin,(req,res)=>{const token=parseCookie(req.headers.cookie);if(token){delete sessions[digest(token)];saveJson(sessionsFile,sessions);}res.setHeader('Set-Cookie',cookie('',0));res.json({ok:true});});
app.post('/api/username',sameOrigin,rateLimit,(req,res)=>{const a=sessionAccount(req);if(!a)return res.status(401).json({error:'Not signed in.'});const username=req.body?.username;if(!usernameOk(username))return res.status(400).json({error:'Username must be 3–20 letters, numbers or underscores.'});if(!uniqueName(username,a.id))return res.status(409).json({error:'Username already taken.'});a.username=username;saveJson(accountsFile,accounts);for(const player of players.values())if(player.accountId===a.id)player.username=username;res.json({account:publicAccount(a)});});
// Administrative roles are enforced on the server, never by the browser.
function requireAdmin(req,res,next){const account=sessionAccount(req);if(!account)return res.status(401).json({error:'Not signed in.'});if(account.role!=='admin')return res.status(403).json({error:'Administrator access required.'});req.adminAccount=account;next();}
app.get('/api/admin/accounts',requireAdmin,(_req,res)=>{const onlineIds=new Set(Array.from(players.values(),p=>p.accountId));res.setHeader('Cache-Control','no-store');res.json({accounts:Object.values(accounts).map(a=>({...publicAccount(a),online:onlineIds.has(a.id)})).sort((a,b)=>a.username.localeCompare(b.username))});});
app.post('/api/admin/role',sameOrigin,rateLimit,requireAdmin,(req,res)=>{
 const {accountId,role}=req.body||{};
 if(typeof accountId!=='string'||!['player','editor'].includes(role))return res.status(400).json({error:'Invalid account or role.'});
 const target=accounts[accountId];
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
if(fs.existsSync(file)){world=JSON.parse(fs.readFileSync(file,'utf8'));console.log('Loaded persistent world');}
else{world=generate();fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(world));console.log('Generated world once and saved it');}
app.use(express.static(path.join(root,'public')));
app.get('/api/world',(req,res)=>res.json(world));
app.get('/healthz', (_req,res)=>res.json({status:'ok',game:'prisma',version:'0.2.0'}));
// World edits are authoritative, permission-checked, and persisted on disk.
let worldSaveTimer=null;
function queueWorldSave(){if(worldSaveTimer!==null)return;worldSaveTimer=setTimeout(()=>{worldSaveTimer=null;saveJson(file,world);},350);}
process.on('SIGINT',()=>{if(worldSaveTimer!==null)saveJson(file,world);process.exit(0);});
process.on('SIGTERM',()=>{if(worldSaveTimer!==null)saveJson(file,world);process.exit(0);});
const players = new Map();
const charactersFile=path.join(dataDir,'characters-v2.json');
const characters=loadJson(charactersFile,{});
if(!characters||typeof characters!=='object'||Array.isArray(characters))throw new Error('Invalid character save; restore from backup before starting.');
const defaultCharacter=()=>({gold:0,mastery:0,damageLevel:0,healthLevel:0,speedLevel:0});
const stats=c=>({damage:10+c.damageLevel,maxHp:100+10*c.healthLevel,cooldownMs:Math.max(600,1500-50*c.speedLevel)});
const costs=c=>({damage:50*(c.damageLevel+1),health:50*(c.healthLevel+1),speed:50*(c.speedLevel+1)});
function saveCharacters(){fs.mkdirSync(path.dirname(charactersFile),{recursive:true});const temp=charactersFile+'.tmp';fs.writeFileSync(temp,JSON.stringify(characters,null,2));fs.renameSync(temp,charactersFile);}
function publicCharacter(p){return {gold:p.character.gold,mastery:p.character.mastery,damageLevel:p.character.damageLevel,healthLevel:p.character.healthLevel,speedLevel:p.character.speedLevel,...stats(p.character),costs:costs(p.character)};}
const SPAWN_X=(SIZE/2+0.5)*32,SPAWN_Y=(SIZE/2+0.5)*32;
const DUMMY_MASTERY=15;

const projectiles=[];
const combatEvents=[];
let nextCombatEvent=1;
function combatEvent(type,x,y,amount=0,target=''){combatEvents.push({id:nextCombatEvent++,type,x,y,amount,target});if(combatEvents.length>80)combatEvents.shift();}
const dummies=[{id:'dummy-1',x:(SIZE/2+5.5)*32,y:(SIZE/2+0.5)*32,hp:100},{id:'dummy-2',x:(SIZE/2+3.5)*32,y:(SIZE/2+4.5)*32,hp:100}];
let nextProjectile=1;
const ABILITIES=Object.freeze({
 magic_bolt:{name:'Magic Bolt',kind:'projectile',range:510,speed:650,color:'#2e9cb6',cooldown:c=>stats(c).cooldownMs,damage:c=>stats(c).damage},
 cleave:{name:'Cleave',kind:'arc',range:80,halfAngle:Math.PI/3,color:'#b77b38',cooldown:()=>2200,damage:()=>18},
 dash:{name:'Dash',kind:'dash',range:128,duration:180,color:'#398d72',cooldown:()=>4500}
});
const TEST_LOADOUT=['magic_bolt','cleave','dash'];
function abilitySlots(p){return TEST_LOADOUT.map(id=>{const a=ABILITIES[id];return {id,name:a.name,color:a.color,cooldownMs:a.cooldown(p.character),remainingMs:Math.max(0,a.cooldown(p.character)-(Date.now()-(p.lastCast[id]??-Infinity)))};});}
function damageTarget(owner,target,damage,isNpc){
 if(target.hp<=0)return;
 target.hp=Math.max(0,target.hp-damage);
 combatEvent('hit',target.x,target.y,damage,target.id);
 if(target.hp!==0)return;
 combatEvent('death',target.x,target.y,0,target.id);
 if(isNpc){
  if(owner){owner.character.mastery+=DUMMY_MASTERY;saveCharacters();io.to(owner.id).emit('character',publicCharacter(owner));io.to(owner.id).emit('notice',`NPC defeated! +${DUMMY_MASTERY} General Mastery`);}
  setTimeout(()=>{target.hp=100;},2500);
 }else{target.hp=stats(target.character).maxHp;target.x=SPAWN_X;target.y=SPAWN_Y;target.dash=null;io.to(target.id).emit('notice','Defeated! Respawned in town.');}
}
function clearPath(x,y,tx,ty){const n=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/8));for(let i=1;i<=n;i++)if(blocked(x+(tx-x)*i/n,y+(ty-y)*i/n))return false;return true;}
function executeAbility(p,id,angle){
 const a=ABILITIES[id],vx=Math.cos(angle),vy=Math.sin(angle);
 if(a.kind==='projectile'){projectiles.push({id:nextProjectile++,abilityId:id,owner:p.id,x:p.x+vx*20,y:p.y+vy*20,vx:vx*a.speed,vy:vy*a.speed,distance:0,damage:a.damage(p.character),range:a.range});}
 else if(a.kind==='arc'){
  combatEvents.push({id:nextCombatEvent++,type:'cleave',x:p.x,y:p.y,angle,range:a.range,halfAngle:a.halfAngle});
  const inArc=t=>{const dx=t.x-p.x,dy=t.y-p.y,d=Math.hypot(dx,dy);return d<=a.range&&(d===0||(dx*vx+dy*vy)/d>=Math.cos(a.halfAngle))&&clearPath(p.x,p.y,t.x,t.y);};
  for(const d of dummies)if(inArc(d))damageTarget(p,d,a.damage(p.character),true);
  for(const other of players.values())if(other!==p&&inArc(other))damageTarget(p,other,a.damage(p.character),false);
 }else if(a.kind==='dash'){p.dash={vx,vy,remaining:a.range,speed:a.range/(a.duration/1000)};}
}
function advanceDash(p,dt){const d=p.dash;if(!d)return false;const distance=Math.min(d.remaining,d.speed*dt),n=Math.max(1,Math.ceil(distance/4));for(let i=0;i<n;i++){const x=p.x+d.vx*distance/n,y=p.y+d.vy*distance/n;if(!validPosition(x,y)){p.dash=null;return true;}p.x=x;p.y=y;}d.remaining-=distance;if(d.remaining<=0.001)p.dash=null;return true;}

const SPEED = 185;
const TILE=32;
function blocked(x,y){const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE);return tx<0||ty<0||tx>=SIZE||ty>=SIZE||[3,4].includes(world.tiles[ty][tx]);}
function validPosition(x,y){const r=10;return !blocked(x-r,y-r)&&!blocked(x+r,y-r)&&!blocked(x-r,y+r)&&!blocked(x+r,y+r);}
function moveAxis(p,axis,delta){const next=clamp(p[axis]+delta,12,SIZE*TILE-12);const x=axis==='x'?next:p.x,y=axis==='y'?next:p.y;if(validPosition(x,y))p[axis]=next;}
io.use((socket,next)=>{const account=sessionAccount(socket.request);if(!account)return next(new Error('Please sign in.'));socket.data.accountId=account.id;next();});
io.on('connection',socket=>{
 let p=null;
 let lastEdit=0;
 socket.on('join',()=>{
  if(p)return;
  const account=accounts[socket.data.accountId];
  if(!account){socket.disconnect(true);return;}
  const accountId=account.id;
  for(const other of players.values())if(other.accountId===accountId){socket.emit('notice','Account already online in another tab.');socket.disconnect(true);return;}
  const saved=characters[accountId]||defaultCharacter();
  const character={...defaultCharacter(),...saved};
  for(const k of ['gold','mastery','damageLevel','healthLevel','speedLevel']){
   if(!Number.isSafeInteger(character[k])||character[k]<0)character[k]=0;
  }
  // Legacy records lack mastery. Persist both balances together to prevent repeat conversion.
  if(!Object.hasOwn(saved,'mastery')){character.mastery=character.gold;character.gold=0;}
  const st=stats(character);
  p={id:socket.id,accountId,username:account.username,character,x:SPAWN_X,y:SPAWN_Y,angle:0,color:`hsl(${Math.floor(Math.random()*360)} 75% 58%)`,hp:st.maxHp,lastCast:{},dash:null,input:{x:0,y:0}};
  characters[accountId]=character;
  saveCharacters();
  players.set(socket.id,p);
  socket.emit('worldSnapshot',world);
   socket.emit('welcome',{id:socket.id,character:publicCharacter(p),abilities:abilitySlots(p),account:publicAccount(account)});
 });
 socket.on('editTile',v=>{
  if(!p||!v||typeof v!=='object')return;
  const account=accounts[p.accountId];
  if(!account||!['admin','editor'].includes(account.role)){socket.emit('notice','Creative Editor permission required.');return;}
  const {x,y,tile}=v;
  if(!Number.isInteger(x)||!Number.isInteger(y)||!Number.isInteger(tile)||x<0||y<0||x>=SIZE||y>=SIZE||tile<0||tile>4)return;
  const now=Date.now();if(now-lastEdit<65)return;lastEdit=now;
  if(world.tiles[y][x]===tile)return;
  world.tiles[y][x]=tile;
  queueWorldSave();
  io.emit('tileChanged',{x,y,tile});
 });
 socket.on('input',v=>{if(!p||!v||typeof v!=='object')return;const x=Number(v.x),y=Number(v.y),a=Number(v.angle);if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(a))return;p.input={x:clamp(x,-1,1),y:clamp(y,-1,1)};p.angle=a;});
 socket.on('castAbility',v=>{
  if(!p||!v||!Number.isInteger(v.slot)||v.slot<0||v.slot>=TEST_LOADOUT.length||p.hp<=0)return;
  const angle=v.angle;if(!Number.isFinite(angle)||Math.abs(angle)>100000)return;
  const id=TEST_LOADOUT[v.slot],a=ABILITIES[id],now=Date.now();
  if(now-(p.lastCast[id]??-Infinity)<a.cooldown(p.character)||p.dash)return;
  p.lastCast[id]=now;p.angle=angle;
  executeAbility(p,id,angle);
  socket.emit('abilityCast',{slot:v.slot,cooldownMs:a.cooldown(p.character)});
 });
 socket.on('upgrade',v=>{
  if(!p||!['damage','health','speed'].includes(v?.stat))return;
  const c=p.character,price=costs(c)[v.stat];
  const key={damage:'damageLevel',health:'healthLevel',speed:'speedLevel'}[v.stat];
  if(c.mastery<price||c[key]>=18){socket.emit('notice',c[key]>=18?'Upgrade cap reached.':'Not enough General Mastery.');return;}
  c.mastery-=price;c[key]++;
  if(v.stat==='health')p.hp+=10;
  saveCharacters();socket.emit('character',publicCharacter(p));
 });
 socket.on('disconnect',()=>{if(p)players.delete(socket.id);});
});
let previous=Date.now();setInterval(()=>{const now=Date.now(),dt=Math.min((now-previous)/1000,0.05);previous=now;for(const p of players.values()){if(advanceDash(p,dt))continue;let {x,y}=p.input;const length=Math.hypot(x,y);if(length>1){x/=length;y/=length;}const tile=world.tiles[Math.floor(p.y/TILE)]?.[Math.floor(p.x/TILE)];const speed=SPEED*(tile===2?0.45:1);moveAxis(p,'x',x*speed*dt);moveAxis(p,'y',y*speed*dt);}for(let i=projectiles.length-1;i>=0;i--){
 const a=projectiles[i];
 let hit=false;
 const steps=Math.max(1,Math.ceil(Math.hypot(a.vx,a.vy)*dt/8));
 for(let j=0;j<steps&&!hit;j++){
  a.x+=a.vx*dt/steps;a.y+=a.vy*dt/steps;a.distance+=Math.hypot(a.vx,a.vy)*dt/steps;
  if(blocked(a.x,a.y)){hit=true;break;}
  for(const d of dummies){if(d.hp>0&&Math.hypot(a.x-d.x,a.y-d.y)<18){damageTarget(players.get(a.owner),d,a.damage,true);hit=true;break;}}
  if(hit)break;
  for(const other of players.values()){if(other.id!==a.owner&&Math.hypot(a.x-other.x,a.y-other.y)<16){damageTarget(players.get(a.owner),other,a.damage,false);hit=true;break;}}
 }
 if(hit||a.distance>=a.range)projectiles.splice(i,1);
}
io.emit('state',{players:Array.from(players.values(),({id,username,x,y,angle,color,hp,character})=>({id,username,x,y,angle,color,hp,maxHp:stats(character).maxHp})),projectiles,dummies,combatEvents:combatEvents.splice(0)});},1000/30);
const PORT=Number(process.env.PORT)||3000;server.listen(PORT,'0.0.0.0',()=>console.log(`Prisma 0.2.0 listening on port ${PORT}; save directory: ${dataDir}`));
