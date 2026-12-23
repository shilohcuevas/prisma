// Durable, revisioned course definitions; no runtime state or player data.
export const COURSE_LIMITS=Object.freeze({minSize:16,maxSize:128,maxCourses:8,maxEncounters:24,maxWaves:8,maxWaveEnemies:12,maxEnemies:96,maxCheckpoints:24,maxGates:24});
export const COURSE_SPECIES=Object.freeze(['bunny','wolf','goblin','golem']);
export function validateCourse(input){
 const fail=message=>{throw Error(message);};
 const {minSize,maxSize,maxEncounters,maxWaves,maxWaveEnemies,maxEnemies}=COURSE_LIMITS;
 if(!input||typeof input!=='object')fail('Invalid course.');
 const {size,tiles,start,finish,encounters}=input;
 const name=typeof input.name==='string'?input.name.trim():'';
 if(!name||name.length>50)fail('Course name must be 1–50 characters.');
 if(!Number.isInteger(size)||size<minSize||size>maxSize)fail('Map size must be 16–128 tiles.');
 if(!Array.isArray(tiles)||tiles.length!==size||!tiles.every(r=>Array.isArray(r)&&r.length===size&&r.every(v=>Number.isInteger(v)&&v>=0&&v<=5)))fail('Invalid terrain.');
 const point=p=>!!p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<size&&p.y<size;
 const land=p=>point(p)&&[0,1].includes(tiles[p.y][p.x]);
 const same=(a,b)=>a.x===b.x&&a.y===b.y;
 if(!land(start)||!land(finish)||same(start,finish))fail('Start and finish must be distinct walkable land tiles.');
 if(!Array.isArray(encounters)||encounters.length>maxEncounters)fail('Too many encounters.');
 const inside=(p,e)=>Math.abs(p.x-e.x)<=e.radius&&Math.abs(p.y-e.y)<=e.radius;
 let total=0;const clean=[];
 for(let i=0;i<encounters.length;i++){
  const e=encounters[i],label='Encounter '+(i+1);
  if(!land(e)||!['single','arena'].includes(e.kind)||!Number.isInteger(e.radius)||e.radius<1||e.radius>12||e.x-e.radius<0||e.y-e.radius<0||e.x+e.radius>=size||e.y+e.radius>=size)fail(label+': invalid center or radius.');
  if(inside(start,e)||inside(finish,e))fail(label+': start or finish is inside the encounter area.');
  if(clean.some(other=>Math.abs(other.x-e.x)<=other.radius+e.radius&&Math.abs(other.y-e.y)<=other.radius+e.radius))fail(label+': encounter areas overlap.');
  if(!Array.isArray(e.waves)||e.waves.length<1||e.waves.length>maxWaves||(e.kind==='single'&&e.waves.length!==1))fail(label+': invalid wave count.');
  const waves=e.waves.map((wave,j)=>{
   if(!Array.isArray(wave)||!wave.length||wave.length>maxWaveEnemies||(e.kind==='single'&&wave.length!==1))fail(label+', wave '+(j+1)+': invalid enemy count.');
   const coords=new Set();return wave.map(n=>{
    if(!land(n)||!inside(n,e)||!COURSE_SPECIES.includes(n.species))fail(label+', wave '+(j+1)+': enemy must be placed on land inside its area.');
    const key=n.x+','+n.y;if(coords.has(key))fail(label+', wave '+(j+1)+': enemies cannot share a tile.');coords.add(key);
    if(++total>maxEnemies)fail('Course exceeds 96 total enemies.');
    return {x:n.x,y:n.y,species:n.species};
   });
  });
  clean.push({kind:e.kind,x:e.x,y:e.y,radius:e.radius,waves});
 }
 const occupied=[start,finish];const checkpoints=input.checkpoints??[],gates=input.gates??[];
 if(!Array.isArray(checkpoints)||checkpoints.length>COURSE_LIMITS.maxCheckpoints)fail('Too many checkpoints.');
 const cleanCheckpoints=checkpoints.map(p=>{if(!land(p)||occupied.some(q=>same(p,q))||clean.some(e=>inside(p,e)))fail('Checkpoint must be unique land outside encounters.');occupied.push(p);return {x:p.x,y:p.y};});
 if(!Array.isArray(gates)||gates.length>COURSE_LIMITS.maxGates)fail('Too many gates.');
 const cleanGates=gates.map(g=>{
  if(!land(g)||occupied.some(q=>same(g,q))||!Number.isInteger(g.encounter)||g.encounter<0||g.encounter>=clean.length||clean.some(e=>e.waves.some(w=>w.some(n=>same(n,g)))))fail('Gate must be unique land linked to an encounter and not cover an enemy.');
  occupied.push(g);return {x:g.x,y:g.y,encounter:g.encounter};
 });
 return {name,size,tiles:tiles.map(r=>[...r]),start:{x:start.x,y:start.y},finish:{x:finish.x,y:finish.y},encounters:clean,checkpoints:cleanCheckpoints,gates:cleanGates};
}
export function readCourseStore(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>COURSE_LIMITS.maxCourses)throw Error('Invalid course store.');
 const result={};
 for(const [id,course] of Object.entries(raw)){
  if(!/^course-[0-9a-f-]{36}$/.test(id)||course?.id!==id||!Number.isSafeInteger(course.revision)||course.revision<1)throw Error('Invalid stored course identity.');
  result[id]={...validateCourse(course),id,revision:course.revision};
 }
 return result;
}
