// Browser-local, physical-key bindings. Contexts permit the original Digit2
// overlap: health in gameplay, dirt terrain in the Creative Editor.
export const CONTROL_GROUPS = [
 {name:'Movement',actions:[
  ['up','Move up','KeyW'],['upAlt','Move up (alternate)','ArrowUp'],
  ['down','Move down','KeyS'],['downAlt','Move down (alternate)','ArrowDown'],
  ['left','Move left','KeyA'],['leftAlt','Move left (alternate)','ArrowLeft'],
  ['right','Move right','KeyD'],['rightAlt','Move right (alternate)','ArrowRight']
 ]},
 {name:'Combat',actions:[
  ['slot0','Rune slot 1 (hold to repeat)','Mouse0','game',true],
  ['slot1','Rune slot 2','Mouse2','game',true],
  ['slot2','Rune slot 3','ShiftLeft','game',true],
  ['health','Upgrade health','Digit2','game']
 ]},
 {name:'Camera & menus',actions:[
  ['center','Center camera','Space'],['map','World map','KeyM'],
  ['mastery','Character & mastery','KeyP'],['adventure','Adventure Book','KeyJ'],['menu','Game menu / back','Escape'],
  ['perf','Performance overlay','F3'],['editor','Creative Editor','KeyE']
 ]},
 {name:'Creative Editor',actions:[
  ['tile0','Grass','Digit1','editor'],['tile1','Dirt','Digit2','editor'],
  ['tile2','Water','Digit3','editor'],['tile3','Stone','Digit4','editor'],['tile4','Trees','Digit5','editor']
 ]}
];
const definitions=Object.fromEntries(CONTROL_GROUPS.flatMap(g=>g.actions).map(([id,label,code,context='both',mouse=false])=>[id,{label,code,context,mouse}]));
export const DEFAULT_BINDINGS=Object.freeze(Object.fromEntries(Object.entries(definitions).map(([id,d])=>[id,d.code])));
export const STORAGE_KEY='prisma.controls.v1';
const isMouse=code=>/^Mouse[012]$/.test(code);
function supported(code,action){
 if(typeof code!=='string'||!Object.hasOwn(definitions,action))return false;
 if(code==='Escape')return action==='menu';
 if(isMouse(code))return definitions[action].mouse;
 return /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Numpad[0-9]|Numpad(Add|Subtract|Multiply|Divide|Decimal)|Space|Shift(Left|Right)|F[2346789]|F10|Backquote|Minus|Equal|Bracket(Left|Right)|Backslash|Semicolon|Quote|Comma|Period|Slash)$/.test(code);
}
const overlaps=(a,b)=>a==='both'||b==='both'||a===b;
export function bindingConflict(bindings,action,code){
 if(!supported(code,action))return {error:'Choose a supported gameplay key'+(definitions[action]?.mouse?' or mouse button.':'.')};
 const other=Object.keys(definitions).find(id=>id!==action&&bindings[id]===code&&overlaps(definitions[id].context,definitions[action].context));
 return other?{error:codeLabel(code)+' is already assigned to '+definitions[other].label+'.'}:null;
}
export function loadBindings(storage){
 try{
  const saved=JSON.parse(storage.getItem(STORAGE_KEY)||'null');
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return {...DEFAULT_BINDINGS};
  const next={...DEFAULT_BINDINGS};
  for(const id of Object.keys(next))if(Object.hasOwn(saved,id)&&supported(saved[id],id))next[id]=saved[id];
  // Existing custom bindings take priority over the new book default.
  if(!Object.hasOwn(saved,'adventure')&&bindingConflict(next,'adventure',next.adventure)){
   const free=['KeyB','KeyN','KeyK','KeyL',...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ',c=>'Key'+c),...Array.from({length:10},(_,i)=>'Numpad'+i)].find(code=>!bindingConflict(next,'adventure',code));
   if(free)next.adventure=free;
  }
  // A malformed or old conflicting configuration must never disable controls.
  if(Object.entries(next).some(([id,code])=>bindingConflict(next,id,code)))return {...DEFAULT_BINDINGS};
  return next;
 }catch{return {...DEFAULT_BINDINGS};}
}
export function saveBindings(storage,bindings){try{storage.setItem(STORAGE_KEY,JSON.stringify(bindings));return true;}catch{return false;}}
export function actionFor(bindings,code,editing){
 return Object.keys(definitions).find(id=>bindings[id]===code&&(definitions[id].context==='both'||definitions[id].context===(editing?'editor':'game')))||null;
}
export function movementVector(bindings,keys){
 const held=id=>keys.has(bindings[id])||keys.has(bindings[id+'Alt']);
 return {x:Number(held('right'))-Number(held('left')),y:Number(held('down'))-Number(held('up'))};
}
export function codeLabel(code){
 const names={Mouse0:'LMB',Mouse1:'MMB',Mouse2:'RMB',Space:'Space',Escape:'Esc',ShiftLeft:'L Shift',ShiftRight:'R Shift',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Backquote:'`',Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/'};
 return names[code]||code.replace(/^Key|^Digit/,'').replace(/^Numpad/,'Num ');
}
export function centerCameraPosition(player,width,height,zoom,worldSize){
 const sw=width/zoom,sh=height/zoom;
 return {x:Math.max(0,Math.min(worldSize-sw,player.x-sw/2)),y:Math.max(0,Math.min(worldSize-sh,player.y-sh/2))};
}

