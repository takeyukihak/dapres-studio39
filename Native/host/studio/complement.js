// D’APRÈS / Aperture. GPL-3.0-or-later.
// The first four input flags are signals and the next four are CVs.
// A bit marks the OPEN CV which receives the other channel's complement.
export function complementMask(connected,patched){
 let mask=0,start=0
 for(let end=0;end<4;end++){
  if(!patched[end]&&end!==3)continue
  if(end===start+1&&connected[start]&&connected[end]){
   const a=!!connected[4+start],b=!!connected[4+end]
   if(a!==b)mask|=1<<(a?end:start)
  }
  start=end+1
 }
 return mask
}

// Only the normal is limited. A real cable retains its full voltage range.
export function complementVolts(input,patched,i){
 const other=i===0||patched[i-1]?i+1:i-1
 return 5-Math.max(0,Math.min(5,input[4+other]))
}
