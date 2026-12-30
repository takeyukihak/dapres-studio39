// D’APRÈS · Strum study. One optional delay on the signed sum feeding the
// STRUM jack. Preserve the receiver's Float32 rounding, before hysteresis.
// The pitch path and the module's Original / Double strike switch are separate.
export const tickCount=48,span=48*tickCount
export class StrumLine{
 constructor(){
  this.raw=new Float32Array(48)
  this.jack=new Float32Array(48)
  this.past=new Float32Array(48)
 }
 read(bus,delay){
  this.raw.set(bus)
  const out=this.jack
  if(!delay)out.set(this.raw)
  else{
   for(let j=0;j<delay;j++)out[j]=this.past[48-delay+j]
   for(let j=delay;j<48;j++)out[j]=this.raw[j-delay]
  }
  this.past.set(this.raw)
  return out
 }
}
// A snapshot is sent by the existing 48 ms meter, after playback of the
// last sample. Direct and buffered renderers use the same trace buffers.
// Column 3 is the first host edge in each half-block. Column 4 is the
// accepted strum, stamped by the existing Rings renderer. Neither denotes
// the first nonzero output. A physical probe can register at a later tick.
export const fields=['sum_v','jack_v','pitch_v','edge','strum','odd_v','even_v','delay_samples']
export class StrumCapture{
 constructor(key,token){
  this.key=key;this.token=token
  this.data=new Float32Array(span*fields.length)
  this.count=0;this.end=0
 }
 capture(s,block){
  if(!s?.strumLine||s.id!=='rings'||!s.ringsStrum){this.count=0;return}
  if(!block)this.count=0
  const a=this.data,k=this.count
  a.set(s.strumLine.raw,k)
  a.set(s.ringsStrum,span+k)
  if(s.ringsPitch)a.set(s.ringsPitch,2*span+k)
  else a.fill(NaN,2*span+k,2*span+k+48)
  const n=3*span+k
  a.fill(0,n,n+48)
  for(let h=0;h<2;h++){
   const edge=s.ringsEdges[h]
   if(edge>=0)a[n+24*h+edge]=1
  }
  a.set(s.strums,span*4+k)
  for(let j=0;j<48;j++){
   a[span*5+k+j]=s.ringsOutputs[j];a[span*6+k+j]=s.ringsOutputs[48+j]
  }
  a.fill(s.strumLag,span*7+k,span*7+k+48)
  this.count+=48;this.end=s.ms*48
 }
}
