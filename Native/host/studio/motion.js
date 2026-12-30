// D’APRÈS / software listening position. GPL-3.0-or-later.
// One tick per millisecond of sound. Host callbacks and paint rates can vary.
export const interval=20, maxPoints=601, home=Object.freeze({angle:0,distance:1.4,track:Object.freeze([])})
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const wrap=x=>x>180?x-360:x< -180?x+360:x
const validPoint=(a,d)=>Number.isFinite(a)&&Math.abs(a)<=180&&Number.isFinite(d)&&d>=.5&&d<=6
export function validPosition(x){
 if(!x||!validPoint(x.angle,x.distance)||!Array.isArray(x.track))return false
 const t=x.track
 if(t.length%2||t.length===2||t.length>maxPoints*2)return false
 for(let i=0;i<t.length;i+=2)if(!validPoint(t[i],t[i+1]))return false
 return true
}
function same(a,b){
 if(a===b)return true
 if(a.length!==b.length)return false
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false
 return true
}
export class Motion{
 constructor(){this.reset()}
 reset(){
  this.track=home.track
  this.angle=0;this.distance=1.4;this.phase=0;this.time=0
 }
 tick(position){
  const p=position||home
  const t=p.track||home.track
  if(!same(this.track,t))this.time=0
  this.track=t
  if(t.length<4){
   this.angle=p.angle;this.distance=p.distance;this.phase=0
   return this
  }
  // Start on the point where the finger lifted. Travel back through the take.
  const end=(t.length/2-1)*interval, stamp=Math.abs(this.time-end)
  this.time=(this.time+1)%(2*end)
  this.phase=stamp/end
  const i=Math.min(t.length-4,2*Math.floor(stamp/interval)),u=stamp/interval-i/2
  this.angle=wrap(t[i]+wrap(t[i+2]-t[i])*u)
  this.distance=t[i+1]+(t[i+3]-t[i+1])*u
  return this
 }
}
// Timestamped points are resampled for the patch. Preserve the actual pauses
// between events, including a stationary finger before release.
export function resample(events){
 const end=events.at(-1).ms
 if(end<interval||events.length<2)return []
 const last=Math.min(maxPoints-1,Math.round(end/interval))
 const result=[]
 let j=1
 for(let i=0;i<=last;i++){
  const ms=i*end/last
  while(j<events.length-1&&events[j].ms<=ms)j++
  const a=events[j-1],b=events[j]
  const u=b.ms===a.ms?1:clamp((ms-a.ms)/(b.ms-a.ms),0,1)
  const angle=wrap(a.angle+wrap(b.angle-a.angle)*u)
  const distance=a.distance+(b.distance-a.distance)*u
  result.push(Math.round(angle*100)/100,Math.round(distance*1000)/1000)
 }
 return result
}
