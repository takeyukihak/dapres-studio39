// Plaits control mirror for the silent desk. On playback these snapshots
// seed the original PotController, which continues at audio callback rate.
// Adapted from plaits/pot_controller.h, Émilie Gillet, MIT, DSP-notices.txt.
import {rangeIndex,rangeCentre} from './plaits-front.js'
const f=Math.fround,clip=(v,min=0,max=1)=>Math.max(min,Math.min(max,v))
export const adcTurn=v=>Math.round(clip(v)*4095)/4096
export const TRACK=0,LOCK=1,EDIT=2,CATCH=3
const pots=new WeakMap(),cache=new WeakMap()
let token=0
const main=(p,j)=>j===0?p.extras[24]:p.v[j-1]
const hidden=(p,j)=>j===0?p.extras[25]:j===1?p.extras[23]:j===2?p.extras[0]:p.v[3]
export class Travel{
 constructor(j,normal,secondary){
  this.j=j;this.state=TRACK;this.was=0;this.stored=0
  this.value=this.previous=this.raw=f(normal)
  this.main=j?f(normal):f(f(normal)*2-1)
  this.hidden=f(secondary)
 }
 lock(){
  if(this.state===LOCK||this.state===EDIT)return
  this.was=+(this.state===CATCH);this.state=LOCK
 }
 unlock(){this.state=this.state===EDIT||this.was?CATCH:TRACK}
 realign(){this.state=TRACK}
 tick(ui){
  const k=f(this.j<2?.005:.01)
  this.value=f(this.value+f(k*f(this.raw-this.value)))
  const v=this.value
  if(this.state===TRACK)this.main=this.j?v:f(2*v-1)
  if(!ui)return
  const delta=f(v-this.previous)
  switch(this.state){
   case TRACK:this.previous=v;break
   case LOCK:
    if(Math.abs(delta)<=f(.03))break
    this.stored=this.previous
    this.state=EDIT
    // fall through to the first secondary write
   case EDIT:
    this.hidden=this.previous=v;break
   case CATCH:
    if(Math.abs(delta)>f(.005)){
     const skew=delta>0?
      f(f(f(1.001)-this.stored)/f(f(1.001)-this.previous)):
      f(f(f(.001)+this.stored)/f(f(.001)+this.previous))
     this.stored=clip(f(this.stored+f(clip(skew,f(.1),10)*delta)))
     if(Math.abs(f(this.stored-v))<f(.005))this.state=TRACK
     this.previous=v
     this.main=this.j?this.stored:f(2*this.stored-1)
    }
  }
 }
 ms(){this.tick(false);this.tick(true);this.tick(false);this.tick(false)}
 args(){return [this.state,this.raw,this.value,this.previous,this.stored,this.main,this.hidden,this.was]}
}
function valid(p,j,m){
 return main(p,j)===m.a&&hidden(p,j)===m.b
}
export function activeTravel(p,j){
 const table=pots.get(p),m=table?.[j]
 if(m&&!valid(p,j,m)){table[j]=null;return null}
 return m
}
export function startTravel(p,j,now){
 let table=pots.get(p)
 if(!table){table=new Array(4).fill(null);pots.set(p,table)}
 let m=activeTravel(p,j)
 if(m){advanceTravel(p,m,now);return m}
 const a=main(p,j),b=hidden(p,j)
 m=new Travel(j,a,j===1?(b?rangeCentre(b-1):0):b)
 m.stamp=Math.floor(now);m.a=a;m.b=b
 table[j]=m
 return m
}
export function advanceTravel(p,m,now){
 if(activeTravel(p,m.j)!==m)return false
 const deadline=Math.floor(now)
 if(deadline<=m.stamp)return false
 // The slowest one-pole reaches a float32 fixed point before this
 // bound, including the decay to subnormals. A background tab need not
 // replay hours of identical control values.
 let n=Math.min(8192,deadline-m.stamp)
 m.stamp=deadline
 const begin=m.value,old=m.state
 while(n-->0){
  const before=m.value,was=m.state
  m.ms()
  if(before===m.value&&m.state===was)break
 }
 if(begin===m.value&&old===m.state)return false
 const j=m.j
 if(m.state===EDIT){
  if(j===1)p.extras[23]=1+rangeIndex(m.hidden)
  else if(j===3)p.v[3]=m.hidden
  else p.extras[j===2?0:25]=m.hidden
 }else if(m.state!==LOCK){
  if(j)p.v[j-1]=m.main
  else p.extras[24]=(m.main+1)*.5
 }
 m.a=main(p,j);m.b=hidden(p,j)
 return true
}
export function forgetTravel(p,j){
 const t=pots.get(p)
 if(!t)return
 if(j==null)pots.delete(p)
 else t[j]=null
}
export function realignTravel(p){
 const t=pots.get(p)
 if(!t)return
 for(let j=0;j<4;j++){
  const m=activeTravel(p,j)
  if(!m)continue
  if(j)p.v[j-1]=m.raw
  else p.extras[24]=m.raw
 }
 pots.delete(p)
}
// A patch contains durable effective parameters only. The transient
// controller state is attached to the live message, never a preset.
import {meterPatch} from './plaits-cal.js'
export function livePlaits(p){
 return meterPatch(travelState(p),p)
}
function travelState(p){
 if(p?.id!=='plaits'||!pots.has(p))return p
 const values=[0,1,2,3].map(j=>activeTravel(p,j)?.args()||null)
 if(!values.some(Boolean)){cache.delete(p);return p}
 const prev=cache.get(p)
 if(prev&&values.every((a,i)=>a?a.every((n,k)=>n===prev.values[i]?.[k]):!prev.values[i]))
  return {...p,plaitsTravel:prev}
 const data={revision:++token,values}
 cache.set(p,data)
 return {...p,plaitsTravel:data}
}
