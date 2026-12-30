// D’APRÈS / Frames. Event-domain control model for stored keyframes.
// See frames-scan-notes.txt and frames/ui.cc (Ui::Poll, OnPotChanged).
// The audio-rate Frame CV and the main loop's raw Frame stay independent.
export const position=v=>Math.floor(Math.fround(Math.fround(v)*60000))
export const pot=v=>Math.min(65535,Math.floor(Math.fround(v)*65536))
export const rawFrame=v=>position(v)&65520
export const keyAt=x=>position(x/60000)===x?x/60000:(x+.25)/60000
// Match Keyframer::FindNearestKeyframe. The earlier matching neighbour
// wins where tolerance windows overlap. The comparison is strict.
export function frameNearest(rows,base){
 let i=rows.findIndex(row=>position(row[0])>=base)
 if(i<0)i=rows.length
 for(let j=Math.max(0,i-1);j<Math.min(i+2,rows.length);j++)
  if(Math.abs(position(rows[j][0])-base)<2048)return j
 return -1
}
export class FrameScan{
 constructor(p,s,at){
  // The host has a stored bank, but no physical pots on entry. Match the
  // settled initial values once, never by moving pots on row selection.
  this.raw=[...s.pots.map(w=>w&65520),rawFrame(p.v[0])]
  this.accepted=this.raw.slice()
  this.filtered=this.raw.slice()
  this.last=at;this.pending=false
  this.changes=0
  this.select(p)
  for(let i=0;i<4;i++)s.pots[i]=this.raw[i]
 }
 select(p){
  this.active=frameNearest(p.keys,this.raw[4])
  this.bank=p.keys
 }
 target(p,s){
  if(s.pin!==null)return p.keys.findIndex(k=>k[0]===s.pin)
  return this.active
 }
 move(i,word){
  const x=word&65520
  if(this.raw[i]!==x){this.raw[i]=x;this.pending=true}
 }
 duty(p,s){
  const k=this.target(p,s)
  if(k<0)return 0
  if(s.pin!==null)return 1 // Host Pin has a steady edit indication.
  const d=this.raw[4]-position(p.keys[k][0])
  return 1-Math.min(15,Math.floor(d*d/262144))/16
 }
 poll(p,s){
  // The source queues gain changes in ascending order before Frame. Gain
  // events on the selection scan still write to the previous active row.
  let mask=0,pending=false
  for(let i=0;i<5;i++){
   const f=this.filtered[i]=(31*this.filtered[i]+this.raw[i])>>5
   if(Math.abs(f-this.accepted[i])>=64){
    this.accepted[i]=f;mask|=1<<i
   }
   if(f>this.raw[i]||this.raw[i]-f>=32)pending=true
  }
  this.pending=pending
  this.changes=mask
  if(!mask)return 0
  const k=this.target(p,s)
  if(mask&15){
   const curve=s.layer==='curve',response=s.layer==='response'
   let row
   for(let i=0;i<4;i++)if(mask&(1<<i)){
    const value=s.pots[i]=this.accepted[i]
    if(curve||response)s.lastChannel=i
    if(curve)p.extras[i]=(value*6)>>16
    else if(response)p.extras[4+i]=(value>>8)/256
    else if(k>=0&&s.layer==='normal'){
     if(!row)row=p.keys[k].slice()
     row[i+1]=value/65535
    }
   }
   if(row){
    const next=p.keys.slice()
    next[k]=row
    this.bank=p.keys=next
   }
  }
  // FindNearestKeyframe sees the current raw Frame ADC, not the filtered
  // word which qualified the event, nor the CV-modulated audio address.
  if((mask&16)&&s.pin===null)this.select(p)
  return mask
 }
}
