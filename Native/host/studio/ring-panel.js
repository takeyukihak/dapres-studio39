// Front panel, viewed left to right. R45 through R49 in rings_v30.brd.
// Signed virtual CV and trim. Each firmware render receives 24 samples.
import {RingScaler,frequencyNormal} from './ring-scaler.js'
import {ringEgg} from './ring-voices.js'
import {RingAcquisition} from './ring-acquisition.js'
export const ringNames=['Brightness','Frequency','Damping','Structure','Position']
export const ringDefaults=()=>({amount:[0,0,0,0,0],input:[null,null,null,null,null]})
export function validRing(r){
 return r&&Array.isArray(r.amount)&&r.amount.length===5&&r.amount.every(x=>Number.isFinite(x)&&Math.abs(x)<=1)&&Array.isArray(r.input)&&r.input.length===5&&r.input.every(x=>x===null||Number.isFinite(x)&&Math.abs(x)<=10)
}
export class RingInput{
 constructor(){
  this.scaler=new RingScaler()
  this.knobs=new Uint8Array(2)
  this.acquisition=new RingAcquisition()
  this.volts=new Float64Array(5);this.mod=new Float64Array(5)
  this.bus=new Float64Array(10);this.samples=new Float64Array(5*48)
  this.wired=this.sampled=0
 }
 // Legacy two-point callers supply one held value for each half-block.
 connect(j,a,b){
  this.wired|=1<<j
  this.bus[j]+=a;this.bus[j+5]+=b
  const start=j*48
  for(let k=0;k<24;k++){
   this.samples[start+k]+=a;this.samples[start+24+k]+=b
  }
  return b
 }
 // The caller reuses a 48-value scratch bus. Accumulate now, in volts,
 // before applying any gain or saturation. A zero sum still opens the normal.
 patch(j,bus){
  const bit=1<<j,start=j*48
  this.wired|=bit;this.sampled|=bit
  for(let k=0;k<48;k++)this.samples[start+k]+=bus[k]
  this.bus[j]=this.samples[start];this.bus[j+5]=this.samples[start+24]
 }
 clear(){
  this.samples.fill(0);this.bus.fill(0)
  this.wired=this.sampled=0
 }
 render(p,i,mirror,fire,v,m,ptr,shift=0,host=null){
  const note=shift?Math.max(12,Math.min(105,p.note+shift)):p.note
  const probe=p.extras[10]===2,s=probe?this.acquisition:this.scaler
  if(!probe)this.acquisition.active=false
  if(probe||p.extras[10]===1){
   for(let j=0;j<5;j++){
    this.volts[j]=this.wired&(1<<j)?this.bus[j+(i?5:0)]:p.ring.input[j]??(j===1?frequencyNormal:0)
   }
   if(probe){
    this.scaler.active=false
    s.scanJack(p,this.volts,this.samples,this.wired,i,host,fire)
    m[ptr+1]=s.strumMode
    m[ptr+5]=s.source
    if(s.source===2&&host)for(let j=0;j<24;j++)m[host.bufferPtr+i+j]=s.audio[j]/32768
   }else s.scan(p,this.volts,this.samples,this.sampled,i)
   this.knobs[i?1:0]=1+ringEgg(s.lp)
   if(i&&this.wired)this.clear()
   m[ptr+6]=Math.min(48,Math.max(-48,p.extras[6]+s.fm))
   m[ptr+8]=s.tonic
   // Bypass the core adapter's instantaneous structure rounding.
   m[ptr+9]=0
   m[ptr+4]=p.extras[9]?s.chord:p.extras[4]
   const q=s.patch
   if(probe){
    const total=s.tonic+p.note-36+s.note
    if(s.internalNote)m[ptr+8]=total
    return v.render(mirror?1-q[3]:q[3],q[0],q[1],q[2],total,s.fire,p.mode)
   }
   return v.render(mirror?1-q[3]:q[3],q[0],q[1],q[2],note+s.tonic-36,fire,p.mode)
  }
  s.active=false
  this.knobs[i?1:0]=0
  const depth=this.process(p.ring,i)
  m[ptr+6]=Math.min(48,Math.max(-48,p.extras[6]+depth[1]))
  const position=unit(p.v[3]+depth[4])
  return v.render(mirror?1-position:position,unit(p.v[0]+depth[3]),
   unit(p.v[1]+depth[0]),unit(p.v[2]+depth[2]),note,fire,p.mode)
 }
 process(r,i){
  for(let j=0;j<5;j++){
   const k=r?.amount[j]??0
   const u=this.wired&(1<<j)?this.bus[j+(i?5:0)]:r?.input[j]??(j===1?1/12:0)
   this.mod[j]=k*Math.abs(k)*u*(j===1?k*k*12:.2)
  }
  if(i&&this.wired)this.clear()
  return this.mod
 }
}
const unit=x=>Math.min(1,Math.max(0,x))
