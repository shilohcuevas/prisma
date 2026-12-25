import * as alphaData from '../lib/alpha-data.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {randomBytes, randomUUID, scrypt, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';
import * as courses from '../lib/courses.js';
import * as trials from '../lib/trials.js';
import * as adventure from '../lib/adventure.js';
import * as achievements from '../lib/achievements.js';
import * as leaderboards from '../lib/leaderboards.js';

// Execute the actual server simulation with isolated saves, a controllable clock,
// and mocked network transport. Browser/input acceptance remains a separate test.
const source=fs.readFileSync(new URL('../server.js',import.meta.url),'utf8');
export function fixture(t,{capture=false}={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prisma-combat-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const tiles=Array.from({length:256},()=>Array(256).fill(0));
 fs.writeFileSync(path.join(dir,'world.json'),JSON.stringify({size:256,tiles}));
 let clock=10000;const intervals=[];
 class Clock extends Date{static now(){return clock;}}
 const app={use(){},get(){},post(){}};
 const emitted=[],ioHandlers={};let middleware;const io={on(event,fn){ioHandlers[event]=fn;},use(fn){middleware=fn;},emit(){},to(room){return {emit(event,data){if(capture)emitted.push({room,event,data:structuredClone(data)});}};}};
 const context=vm.createContext({...alphaData,...courses,...trials,...adventure,...achievements,...leaderboards,structuredClone,URL,console:{log(){}},fs,path,fileURLToPath,randomBytes,randomUUID,scryptCallback:scrypt,promisify,timingSafeEqual,createHash,
  express:Object.assign(()=>app,{static(){},json(){}}),http:{createServer(){return {listen(){}};}},Server:class{constructor(){return io;}},
  process:{env:{PRISMA_DATA_DIR:dir},on(){}},Date:Clock,setInterval(fn){intervals.push(fn);return {unref(){}};},setTimeout(){},clearTimeout(){}});
 vm.runInContext(source.replace(/^import .*;$/gm,'').replace('import.meta.url',JSON.stringify(new URL('../server.js',import.meta.url).href))+
  '\n globalThis.sim={publishCourse,unpublishCourse,publicTrialMenu,enterCourseTrial,advanceCourseObjectives,finishCourseTrial,safeDashDistance,advanceDash,trialKeeper,canSpeakTrialKeeper,sessions,digest,courseList,getCourse,saveCourse,deleteCourse,overworld,privateInstances,connectedPlayers,createPrivateContext,previewTemplate,enterPrivatePreview,exitPrivateInstance,discardPrivateInstance,canEnterPreview,contextOf,validPosition,accounts,getLeaderboard,players,wildlife,projectiles,world,NPC_SPECIES,advanceHostile,resolveNpcAttack,damageTarget,executeAbility,initAbilityMastery,initLoadout,masteryLevel,sendProgress,validNpcAnchor,removeHabitat,anchors,addHabitat,liveCombatTarget,combatEvents,hitNpcWithProjectile,characters,ABILITIES,assignSlot,unlockAbility,tryCastAbility,canSwapLoadout,claimQuestReward,claimChapterReward,changeRuneLoadout,finishDash,setTrackedQuest,publicCharacter,chooseGuide,canSpeakGuide,grantGuideBook,updateGuide,npcList};',context);
 const sim=context.sim;
 function player(id,x,y){
  const character={gold:0,mastery:0,damageLevel:0,healthLevel:0,speedLevel:0};sim.initAbilityMastery(character);sim.initLoadout(character);adventure.initAdventure(character);achievements.initAchievements(character);achievements.refreshAchievements(character,sim.masteryLevel);
  const p={id,x,y,hp:100,character,input:{x:0,y:0},lastCast:{},lastCombat:null,dash:null};sim.players.set(id,p);sim.characters[id]=character;return p;
 }
 let fixtureNpcId=0;
 function npc(species='goblin',x=4000,y=4000){
  const def=sim.NPC_SPECIES[species],n={id:'fixture-npc-'+(++fixtureNpcId),anchorId:'habitat',species,x,y,homeX:x,homeY:y,hp:def.hp,maxHp:def.hp,angle:0,state:'idle',targetId:null,attackUntil:0,attackAngle:0,nextAttack:0,lastPursuit:clock,returnSince:0};sim.wildlife.set(n.id,n);return n;
 }
 function step(ms=33){clock+=ms;intervals.at(-1)();}
 function run(ms){for(let elapsed=0;elapsed<ms;elapsed+=33)step();}
 function connect(id,accountId,role='player',headers={}){
  sim.accounts[accountId] ||= {id:accountId,username:accountId,role};
  const token='test-'+id;sim.sessions[sim.digest(token)]={accountId,expires:clock+60000};
  const handlers={},events=[],rooms=new Set([id]);let active=true,packetMiddleware;
  const socket={id,data:{},request:{headers:{cookie:'prisma_session='+token,...headers}},events,rooms,
   on(event,fn){handlers[event]=fn;},use(fn){packetMiddleware=fn;},emit(event,data){events.push({event,data});},
   join(r){rooms.add(r);},leave(r){rooms.delete(r);},
   disconnect(){if(!active)return;active=false;rooms.clear();handlers.disconnect?.('server namespace disconnect');},
   receive(event,data){if(active)packetMiddleware([event,data],()=>handlers[event]?.(data));},
   lateDisconnect(){handlers.disconnect?.('transport close');},
   revoke(){delete sim.sessions[sim.digest(token)];},
   get active(){return active;}
  };
  middleware(socket,error=>{if(error)throw error;ioHandlers.connection(socket);});
  return socket;
 }
 return {...sim,connect,readTrialStore:()=>JSON.parse(fs.readFileSync(path.join(dir,'trial-ranked.json'),'utf8')),readCourses:()=>JSON.parse(fs.readFileSync(path.join(dir,'trial-courses.json'),'utf8')),emitted,player,npc,step,run,now:()=>clock,readCharacters:()=>JSON.parse(fs.readFileSync(path.join(dir,'characters-v2.json'),'utf8'))};
}



