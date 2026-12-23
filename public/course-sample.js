// A fresh, editable draft that demonstrates course tools without touching a saved map.
export const COURSE_GAP_TILE=5;
export function createSampleCourse(){
 const size=32;
 const tiles=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>x===0||y===0||x===size-1||y===size-1?3:0));
 // Two routes across the central ridge: a one-tile Dash gap or a longer walk.
 for(let y=1;y<size-1;y++)tiles[y][10]=y>=15&&y<=17?COURSE_GAP_TILE:y>=25&&y<=27?1:3;
 const h=(y,a,b)=>{for(let x=a;x<=b;x++)if(tiles[y][x]===0)tiles[y][x]=1;};
 const v=(x,a,b)=>{for(let y=a;y<=b;y++)if(tiles[y][x]===0)tiles[y][x]=1;};
 h(16,2,29);v(8,16,26);h(26,8,13);v(13,16,26);
 v(15,9,16);h(12,15,19);v(19,12,16);
 // Finish corridor is sealed by a gate linked to the final arena.
 for(let y=1;y<size-1;y++)tiles[y][28]=y===16?1:3;
 // Visual landmarks in safe, unoccupied spaces, not walls across the route.
 for(const [x,y] of [[3,5],[4,5],[4,6],[7,29],[20,5],[21,5],[28,28],[29,28],[29,29]])tiles[y][x]=4;
 for(const [x,y] of [[20,21],[26,21],[20,11],[26,11]])tiles[y][x]=3;
 return {name:"Homeboy's First Trial",size,tiles,start:{x:2,y:16},finish:{x:29,y:16},checkpoints:[{x:12,y:16},{x:18,y:12}],gates:[{x:28,y:16,encounter:2}],encounters:[
  {kind:'single',x:6,y:16,radius:2,waves:[[{species:'bunny',x:6,y:16}]]},
  {kind:'single',x:15,y:9,radius:2,waves:[[{species:'wolf',x:15,y:9}]]},
  {kind:'arena',x:23,y:16,radius:4,waves:[[{species:'goblin',x:23,y:15}],[{species:'golem',x:23,y:17}]]}
 ]};
}
