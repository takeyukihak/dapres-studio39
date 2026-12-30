// D’APRÈS · A virtual contact plate at the Ears piezo input, in volts.
// The first three partials follow the original Studio audition. The modal
// weights, friction and pressure law are a playable model, not measurements.
const unit=x=>Math.max(0,Math.min(1,x))
const base=[1,2.41,4.17,6.62,9.13,13.72]
const mx=[1,2,1,3,2,4],my=[1,1,2,2,3,3]
const strength=[3.3,2.04,1.46,.99,.81,.72]
const step=base.map(x=>2*Math.PI*417*x/48000)
const cos=step.map(Math.cos),sin=step.map(Math.sin)
export class EarsContact{
 constructor(){
  this.raw=new Float32Array(48)
  this.hits=new Float32Array(48)
  this.page=new Float32Array(2048)
  this.x=new Float64Array(base.length)
  this.y=new Float64Array(base.length)
  this.shape=new Float64Array(base.length)
  this.decay=new Float64Array(base.length)
  this.last=-1
  this.seed=31711
  this.bumps=new Float32Array(2048)
  this.reset()
 }
 reset(){
  this.x.fill(0);this.y.fill(0)
  this.bumps.fill(0);this.tip=0
  this.friction=this.pending=this.lp=0
  this.active=false
 }
 event(e){
  if(e?.kind==='stop'){this.reset();return}
  if(e?.kind!=='tap'&&!(e?.kind==='rub'&&this.active))return
  if(!Number.isFinite(e.x)||!Number.isFinite(e.y)||!Number.isFinite(e.force))return
  const x=(.09+.82*unit(e.x))*Math.PI,y=(.08+.84*unit(e.y))*Math.PI
  const a=unit(e.force),tap=e.kind==='tap'
  if(tap){
   this.active=true
   this.pending=Math.max(a,this.pending)
  }else{
   this.friction=Math.max(this.friction,a)
   if(this.pending<=0)this.pending=-a
   // Pointer events report a segment after the fact. Replay ridge entries
   // over its measured duration, limited to the next 32 milliseconds.
   if(Array.isArray(e.ridges)&&Number.isFinite(e.duration)){
    const frames=Math.max(1,Math.min(1536,Math.round(48*e.duration)))
    for(let j=0;j<e.ridges.length&&j<128;j++){
     if(!Number.isFinite(e.ridges[j]))continue
     const at=(this.tip+Math.round(unit(e.ridges[j])*(frames-1)))&2047
     this.bumps[at]=Math.min(.75,this.bumps[at]+.26*a)
    }
   }
  }
  for(let j=0;j<base.length;j++){
   const mode=strength[j]*Math.sin(mx[j]*x)*Math.sin(my[j]*y)
   this.shape[j]=mode*(.48+.12*j)
   // A positive pad response at the contact point, with softer hits
   // coupling less energy into the short-wavelength modes.
   if(tap){
    const pickup=mode/strength[j]+.055*Math.sin(mx[j]*1.17)*Math.sin(my[j]*1.29)
    this.x[j]=Math.max(-8,Math.min(8,this.x[j]+mode*pickup*a*(1-(1-a)*j*.14)))
   }
  }
 }
 begin(){this.raw.fill(0);this.hits.fill(0);this.i=0}
 sample(e){
  if(e[6]!==this.last){
   this.last=e[6]
   const d=1/(48000*(.007+.19*this.last*this.last))
   for(let j=0;j<base.length;j++)this.decay[j]=Math.exp(-d*(1+.3*j))
  }
  let slip=this.bumps[this.tip]
  this.bumps[this.tip]=0
  this.tip=(this.tip+1)&2047
  if(this.friction>1e-6){
   this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0
   const noise=this.seed/2147483648-1
   this.lp+=.46*(noise-this.lp)
   slip+=.098*this.friction*this.lp
   this.friction*=.9989
  }
  let v=0
  for(let j=0;j<base.length;j++){
   const a=this.x[j]+slip*this.shape[j],b=this.y[j],k=this.decay[j]
   v+=a
   this.x[j]=k*(a*cos[j]-b*sin[j])
   this.y[j]=k*(a*sin[j]+b*cos[j])
  }
  // Bound stacked hits. Keep the envelope follower and gate downstream.
  const volts=Math.max(-12,Math.min(12,e[5]*v))
  this.hits[this.i]=this.pending
  this.pending=0
  this.raw[this.i++]=volts
  return volts
 }
 record(k,pos){
  this.page[pos]=this.raw[k]
  this.page[pos+1024]=this.hits[k]
 }
}
