// Preserve the original Studio file format, including every continuous
// position between steps. Only the first step needs an extra flag. Slot
// 21 is unused in the Marbles firmware adapter.
export function lengthOf(p){
 const dial=p.v[3]
 return dial===0&&p.extras?.[21]===1?1:2+Math.round(14*dial)
}
export function setLength(p,n){
 const count=Math.min(16,Math.max(1,Math.round(n)))
 p.v[3]=count===1?0:(count-2)/14
 p.extras[21]=+(count===1)
}

// Run lengths of Émilie Gillet's loop_length[] in marbles/marbles.cc.
// The original HysteresisQuantizer2 uses 75 equally wide ADC bins.
// Numbers between adjacent hardware lengths are Studio-only choices.
const bins=[],centres=[]
for(const [length,width] of [[1,1],[2,11],[3,11],[4,12],[5,4],[6,12],[7,2],[8,9],[10,3],[12,7],[14,2],[16,1]]){
 centres[length]=(bins.length+width/2)/75
 for(let k=0;k<width;k++)bins.push(length)
}
for(const n of [9,11,13,15])centres[n]=(centres[n-1]+centres[n+1])/2

export function knobPosition(n){
 return centres[Math.min(16,Math.max(1,Math.round(n)))]
}

// A single argument reads the nominal table. During a gesture, supply
// the previous physical detent to retain its quarter-bin hysteresis.
// The prior bin within a plateau can only affect transitions inside it,
// so the plateau centre suffices. A Studio-only length has no prior bin.
export function knobLength(t,previousLength){
 let x=Math.min(1,Math.max(0,t))*bins.length
 const prior=centres[previousLength]
 if(prior!==undefined&&bins[Math.floor(prior*bins.length)]===previousLength){
  x=Math.fround(Math.fround(t)*bins.length)
  x+=x>prior*bins.length?-.25:.25
 }
 return bins[Math.min(bins.length-1,Math.max(0,Math.floor(x)))]
}
