// The patch bay carries volts. Limiting, DC rejection and level belong to
// the audition path, after every jack has been written.
import {foldValue,gainLaw,lpNormal} from './blades-curves.js'
import {veilsSweep} from './veils-offset.js'
import {complementMask} from './complement.js'
import {mixModels} from './mix-models.js'
import {utilityModels} from './utility-models.js'
import {filterModels} from './filter-models.js'
import {shelvesModel} from './shelves-model.js'
export const models={...mixModels,...utilityModels,...filterModels,shelves:shelvesModel}
export const inputs=['Open','Left','Right','+5 V','−5 V','Gate','LFO','Noise','Sine','DC']
export function wiring(id){
 const m=models[id]
 if(!m)return null
 return {inputs:m.inputs.map(([name,from])=>{
  if(!inputs.includes(from))throw Error(id+' input '+name+' unsupported: '+from)
  return inputs.indexOf(from)
 }),trim:m.inputs.map(()=>1),dc:m.inputs.map(()=>0),
 patched:m.outputs.map((_,i)=>+(m.patched?.[i]??0)),monitor:m.monitor.slice()}
}
export function validWiring(id,w){
 const m=models[id]
 if(!m)return true
 const n=m.inputs.length,len=m.outputs.length
 const ok=(a,l,x,y,step=false)=>Array.isArray(a)&&a.length===l&&a.every(v=>Number.isFinite(v)&&v>=x&&v<=y&&(!step||Number.isInteger(v)))
 return w&&ok(w.inputs,n,0,inputs.length-1,true)&&ok(w.trim,n,-2,2)&&ok(w.dc,n,-10,10)&&ok(w.patched,len,0,1,true)&&ok(w.monitor,2,0,len-1,true)
}
const tau=2*Math.PI
const blockModels=['blinds','shades','veils','links','kinks','ears','blades','ripples','shelves']
// Keep the source lane on the render clock. A generic stereo source
// supplies its left audition signal. Logic highs are nominal +5 V.
export function sourceVolts(driver,channel,i){
 const m=driver.mem,z=driver.outPtr
 switch(driver.id){
  case 'yarns':return driver.p?.yarns?.enabled?driver.midi.read(channel,i):driver.left[i]*5
  case 'marbles':return channel>=4?(driver.gateBits[i]&(1<<(channel-4))?5:0):driver.trace[i*5+1+(channel&3)]
  case 'grids':return 5*m[z+96*(channel%3)+(channel>=3?48:0)+i]
  case 'branches':return 5*m[z+96*channel+i]
  case 'peaks':return driver.peaksTrace?driver.peaksTrace[16*i+8*channel+5]:5*m[z+192+channel*96+i]
  case 'frames':return channel===4?(driver.framesTrace?driver.framesTrace[24*i+12]:5*driver.dsp.framePulse()):driver.frameOutputs?driver.frameOutputs[(channel===5?4:channel)*48+i]:channel===5?0:5*m[z+96*channel+i]
  case 'tides':return driver.tidesOutputs[channel*48+i]
  case 'plaits':return channel===1||channel===2?m[z+96*(channel-1)+i]*5:driver.left[i]*5
  case 'tides2':return driver.slopeOutputs[channel*48+i]
  case 'stages':return channel?driver.stageOutputs[(channel-1)*48+i]:driver.stageMonitor[i]
  case 'rings':return channel?driver.ringsOutputs[(channel-1)*48+i]:driver.left[i]*5
  case 'edges':return channel===5?1.25*(m[z+i]+m[z+96+i]+m[z+192+i]+m[z+288+i]):channel?5*m[z+96*(channel-1)+i]:driver.left[i]*5
  case 'streams':return channel?5*m[z+96*(channel-1)+i]:driver.left[i]*5
  case 'braids':return channel?driver.braid.outputs[i]:driver.left[i]*5
  case 'beads':return channel?driver.beadsOutputs[(channel-1)*48+i]:driver.left[i]*5
  case 'elements':return 5*(channel===1?driver.element.left[i]:channel===2?driver.element.right[i]:driver.left[i])
  case 'warps':return channel?driver.warp.outputs[(channel-1)*48+i]:driver.left[i]*5
  case 'clouds':return 5*(channel===1?driver.cloud.left[i]:channel===2?driver.cloud.right[i]:driver.left[i])
  case 'inflection':return driver.cvOut[channel*48+i]
  case 'volts':return 5
  default:return driver.left[i]*5
 }
}
export class Circuit{
 constructor(id,info){
  const model=this.model=models[id],n=model.inputs.length,m=model.outputs.length
  this.engine=model.create()
  this.defaults=wiring(id)
  const type=blockModels.indexOf(id)
  const bank=this.bank=type>=0&&typeof nativeCircuitBank==='function'?nativeCircuitBank(type,info instanceof Float32Array):null
  this.raw=Array.from({length:m},(_,j)=>bank?bank.raw.subarray(j*48,j*48+48):new Float64Array(48))
  // Connection flags are binary and the bank only reads them.
  // Publish them directly in the native arrays alongside the raw jacks.
  this.io={input:bank?bank.input.subarray(0,n):new Float64Array(n),
   connected:bank?bank.connected.subarray(0,n):new Uint8Array(n),
   patched:bank?bank.patched.subarray(0,m):new Uint8Array(m),
   out:bank?bank.out.subarray(0,m):new Float64Array(m),info,ms:0,hit:false,gate:false,extension:0}
  // A worklet may publish a packet before the end of this 48-sample
  // block. Preserve the values the circuit actually used at each offset.
  // Standalone packets inspect intermediate samples. Rack meters read
  // the raw channels and final io.info without consulting these histories.
  this.recordHistory=true
  this.infoHistory=Array.from({length:48},()=>new Float32Array(4))
  this.inputHistory=Array.from({length:48},()=>new Float32Array(n))
  this.eqHistory=id==='shelves'?Array.from({length:48},()=>new Float64Array(10)):null
  this.jack=bank?bank.jack.subarray(0,48*n):new Float64Array(48*n)
  this.occupied=bank?bank.occupied.subarray(0,n):new Uint8Array(n)
  this.taps=new Uint8Array(m)
  this.moving=new Uint8Array(n);this.active=new Uint8Array(n);this.count=0
  this.volts=bank?bank.volts:new Float64Array(inputs.length)
  this.volts[3]=5;this.volts[4]=-5
  this.useLfo=true;this.useSine=true
  this.controlStart=model.controlStart??n
  this.constantControls=false
  this.random=73331;this.phase=0;this.slow=0
 }
 link(index,driver,channel,depth){
  if(!Number.isInteger(index)||index<0||index>=this.occupied.length)return 0
  if(driver.circuit&&!driver.circuit.raw[channel])return 0
  if(channel>=({grids:6,branches:4,peaks:2,frames:6,tides:4,plaits:3,tides2:4,stages:7,warps:3,clouds:3,rings:3,edges:6,streams:3,braids:2,beads:3,elements:3,marbles:7}[driver.id]??Infinity))return 0
  this.occupied[index]=1
  const raw=driver.circuit?.raw[channel]
  const off=48*index
  for(let i=0;i<48;i++){
   const value=raw?raw[i]:sourceVolts(driver,channel,i)
   this.jack[off+i]+=depth*value
  }
  return this.jack[off+47]
 }
 begin(p,f,ms,gate,hit,blockLocked=false){
  const w=this.w=p.wires||this.defaults,io=this.io
  // Advance phases on every sample. In the rack compute disconnected
  // virtual sources only for the last sample, preserving final readback.
  this.useLfo=this.recordHistory||w.inputs.includes(6)
  this.useSine=this.recordHistory||w.inputs.includes(8)
  this.inc=f/48000;this.lfoInc=p.bpm/2880000
  io.gate=!!gate;io.extension=p.original?0:p.v[4];this.time=ms;this.hit=hit
  // Only Instrument promises that panel controls stay fixed for the
  // entire block. A live cable always forces the full-rate path, even
  // with a zero trim. Input normals, DC and gate stay fixed within it.
  this.constantControls=blockLocked&&this.controlStart<io.connected.length
  this.count=0
  for(let k=0;k<io.connected.length;k++){
   const connected=w.inputs[k]!==0||!!this.occupied[k]
   io.connected[k]=+connected
   if(this.constantControls&&k>=this.controlStart&&connected){
    const src=w.inputs[k]
    if(this.occupied[k]||src<3||src>5&&src!==9)this.constantControls=false
   }
   // A disconnected jack is zero for the entire block, including trim sign.
   if(connected)this.active[this.count++]=k
   else io.input[k]=0*w.trim[k]
  }
  for(let k=0;k<io.patched.length;k++)io.patched[k]=w.patched[k]||this.taps[k]
 }
 // The rack consumes raw jacks, stereo audition and final readback only.
 // Stage the ten panel/jack controls once per block. Slots 10–15 carry
 // model-specific values and the strike. Patch cables address raw directly,
 // so their buffers are never replaced, even after rewiring.
 renderBank(p,il,ir,left,right){
  const {bank:b,io,w,engine}=this,c=b.control
  b.inL.set(il);b.inR.set(ir)
  b.v.set(p.v);b.e.set(p.extras)
  b.source.set(w.inputs);b.trim.set(w.trim);b.dc.set(w.dc)
  if(engine.receivers)b.receivers.set(engine.receivers)
  c[0]=p.mode;c[1]=+!!p.original;c[2]=io.extension;c[3]=this.inc;c[4]=this.lfoInc
  c[5]=w.monitor[0];c[6]=w.monitor[1];c[7]=+io.gate;c[8]=+this.constantControls
  if(p.id==='blinds')c[9]=(p.bpm||120)/(60*48000*(1<<p.extras[4]))
  c[10]=p.complement===true&&!p.original?complementMask(io.connected,io.patched):0
  c[11]=+!!this.hit
  if(p.id==='blades'){
   c[12]=foldValue(p,0);c[13]=foldValue(p,1)
  }else if(p.id==='ripples'){
   const legacy=p.mode===2
   c[12]=!p.original?gainLaw(p.extras,legacy):0;c[13]=lpNormal(legacy,c[12])
  }
  if(b.moving&&!p.original&&p.mode===0&&p.extras[11]===1){
   const from=b.status[3]?b.moving:b.offsets
   for(let j=0;j<4;j++){
    const k=p.extras[j+4]
    if(b.last[j]!==k&&b.last[j]>=0)
     c[12+j]=veilsSweep(from[j],b.last[j],k,b.target[j],10*k/(120+50*k*(1-k)))
   }
  }
  if(!b.render())throw new Error(p.id+' invalid circuit block')
  left.set(b.left);right.set(b.right)
  io.info.set(b.info)
  if(engine.gainPeak)engine.gainPeak.set(b.peaks)
  if(b.detector){
   const d=engine.detector
   d.peak=c[12];d.reservoir=c[13];d.bias=c[14];d.history.set(b.detector)
   engine.freq.set(b.freq);engine.db.set(b.db);engine.q.set(b.q)
  }
  io.ms=this.time+47/48;io.hit=false;io.hold=this.constantControls
  this.phase=b.status[0];this.slow=b.status[1];this.random=b.status[2]
  this.l=b.left[47];this.r=b.right[47]
 }
 renderRack(p,il,ir,left,right){
  if(this.bank&&!this.recordHistory&&!this.engine.contact)return this.renderBank(p,il,ir,left,right)
  const {io,w,volts:v,active,count,occupied,jack,engine,constantControls,raw,time,hit,inc,lfoInc,useSine,useLfo}=this
  const {out,input}=io,{inputs,trim,dc,monitor}=w,ml=monitor[0],mr=monitor[1]
  let {random,phase,slow}=this
  v[5]=io.gate?5:0
  // Fixed voltage normals can be read once per block. Keep the exact
  // gate, trim, clamp and jack precedence of a single-sample render.
  const moving=this.moving
  let n=0,noise=false
  for(let a=0;a<count;a++){
   const k=active[a],source=inputs[k]
   if(occupied[k]||source<3||source===6||source===7||source===8){
    moving[n++]=k
    if(source===7)noise=true
   }else input[k]=Math.min(12,Math.max(-12,(source===9?dc[k]:v[source])*trim[k]))
  }
  for(let i=0;i<48;i++){
   io.ms=time+i/48;io.hit=hit&&!i;io.hold=constantControls&&i>0
   random=(Math.imul(1664525,random)+1013904223)>>>0
   v[1]=il[i]*5;v[2]=ir[i]*5
   if(noise||i===47)v[7]=5*(random/2147483648-1)
   if(useLfo||i===47)v[6]=5*Math.sin(tau*slow)
   if(useSine||i===47)v[8]=5*Math.sin(tau*phase)
   slow+=lfoInc;phase+=inc
   if(slow>=1||slow<0)slow%=1
   if(phase>=1||phase<0)phase%=1
   for(let a=0;a<n;a++){
    const k=moving[a]
    const y=occupied[k]?jack[k*48+i]:v[inputs[k]]
    input[k]=Math.min(12,Math.max(-12,y*trim[k]))
   }
   engine.tick(p,io)
   for(let k=0;k<out.length;k++){
    const y=out[k]
    if(!Number.isFinite(y))throw new Error(p.id+' nonfinite jack '+k)
    raw[k][i]=y
   }
   left[i]=out[ml]*.2;right[i]=out[mr]*.2
  }
  this.random=random;this.phase=phase;this.slow=slow
  this.l=out[ml]*.2;this.r=out[mr]*.2
 }
 tick(p,i,l,r){
  const {io,w,volts:v}=this
  io.ms=this.time+i/48;io.hit=this.hit&&!i
  this.random=(Math.imul(1664525,this.random)+1013904223)>>>0
  v[1]=l*5;v[2]=r*5;v[5]=io.gate?5:0;if(this.useLfo||i===47)v[6]=5*Math.sin(tau*this.slow)
  v[7]=5*(this.random/2147483648-1);if(this.useSine||i===47)v[8]=5*Math.sin(tau*this.phase)
  this.slow+=this.lfoInc;this.phase+=this.inc
  if(this.slow>=1||this.slow<0)this.slow%=1
  if(this.phase>=1||this.phase<0)this.phase%=1
  for(let a=0;a<this.count;a++){
   const k=this.active[a],source=w.inputs[k]
   const raw=this.occupied[k]?this.jack[k*48+i]:source===9?w.dc[k]:v[source]
   io.input[k]=Math.min(12,Math.max(-12,raw*w.trim[k]))
  }
  io.hold=this.constantControls&&i>0
  this.engine.tick(p,io)
  if(this.recordHistory){
   this.infoHistory[i].set(io.info)
   this.inputHistory[i].set(io.input)
   if(this.eqHistory){
    const eq=this.eqHistory[i]
    eq.set(this.engine.freq)
    eq.set(this.engine.db,4)
    eq.set(this.engine.q,8)
   }
  }
  for(let k=0;k<io.out.length;k++){
   const y=io.out[k]
   if(!Number.isFinite(y))throw new Error(p.id+' nonfinite jack '+k)
   this.raw[k][i]=y
  }
  this.l=io.out[w.monitor[0]]*.2;this.r=io.out[w.monitor[1]]*.2
 }
 clear(){
  for(let k=0;k<this.occupied.length;k++)if(this.occupied[k]){
   this.occupied[k]=0;this.jack.fill(0,k*48,(k+1)*48)
  }
 }
}
