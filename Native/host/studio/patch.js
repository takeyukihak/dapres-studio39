import {branchesLink} from './branches-panel.js'
import {rackBank} from './rack-bank.js'
import {beadsLink} from './beads-panel.js'
import {stageLink} from './stages.js'
import {tidesLink} from './tides-panel.js'
// A snapshot of one study drives another. Time base is one shared 48-frame block.
import {sourceVolts} from './circuits.js'
import {Instrument} from './engine.js'
export const acceptsAudio=id=>['frames','marbles','tides2','plaits','braids','elements','rings','clouds','beads','warps','streams','ears','kinks','shades','blades','shelves','ripples','veils','blinds','links'].includes(id)

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))
const lane=r=>Number.isInteger(+r.channel)&&+r.channel>=0?+r.channel:0
function cv(d,i){
 if(d.circuit)return (d.circuit.raw[i]?.[47]??0)/5
 if(d.id==='volts')return 1
 switch(d.id){
  case 'yarns':return d.p.yarns?.enabled?d.midi.read(i,47)/5:d.left[0]*3.5
  case 'edges':return i?sourceVolts(d,i,47)/5:d.left[0]*3.5
  case 'branches':return i<4?d.mem[d.outPtr+96*i]:0
  case 'grids':return i<6?d.mem[d.outPtr+96*(i%3)+(i>=3?48:0)]:0
  case 'stages':return i?sourceVolts(d,i,47)/5:d.info[0]
  case 'braids':case 'elements':case 'beads':case 'warps':case 'clouds':return i?sourceVolts(d,i,47)/5:d.left[0]*3.5
  case 'peaks':return i<2?d.info[i]:0
  case 'tides':return i<4?d.tidesOutputs[i*48+47]/5:0
  case 'plaits':return i===1||i===2?sourceVolts(d,i,47)/5:d.left[0]*3.5
  case 'frames':return i<4?d.info[i]:i===4?d.dsp.framePulse():sourceVolts(d,i,47)/5
  case 'streams':return i?sourceVolts(d,i,47)/5:d.left[0]*3.5
  case 'tides2':return i<4?d.info[i]:0
  default:return d.left[0]*3.5
 }
}

// One primary patch plus up to three {channel, target, amount} control routes.
// Index 4 is pitch. Signed contributions to a shared destination are summed
// before clipping, so the result is independent of the order of the controls.
const pitch=4
export class Cable{
 constructor(driver,host){
  this.driver=new Instrument(driver.p,driver.mod);this.host=host
  if((this.driver.id==='marbles'||this.driver.p.yarns?.enabled)&&host.id==='rings')host.forced=false
  this.yMask=0;this.ySelected=-1
  this.bus=new Float32Array(48)
  if(host.ringInput){
   this.ringBus=new Float64Array(48)
   this.ringPins=Array.from({length:3},()=>new Float64Array(48))
   this.ringF32=[new Float32Array(48),new Float32Array(48)]
   this.ringFeed={left:this.ringPins[2],right:this.ringPins[2]}
  }
  this.portFrames=new Float32Array(4*48);this.portMask=0
  this.instant=new Float64Array(4)
  this.events=[];this.voltage=0;this.value=0
  this.values=new Float64Array(4)
  this.targets=new Int8Array(4)
  if(['grids','edges','peaks','frames','streams','marbles'].includes(host.id)){
   this.fastBank=rackBank[host.id]
   this.fast=new Map()
   // Include Frame CV here even in Direct, to keep a saved cord when returning to Manual.
   this.fastBank.ports(host.id==='frames'?{...host.p,mode:1}:host.p,t=>{const n=+t.split(':')[1],b=new Float64Array(48);this.fast.set(t,{b,send:this.fastBank.send(host,n,b),active:false})},()=>{})
  }
  this.offset=new Float64Array(5)
  this.base=new Float64Array(4)
 }
 // A 1024-frame packet ends 16, 32 or 48 samples into a control block.
 // Keep individual cable voltages at that same sample, even on summed ports.
 valuesAt(k){
  if(!this.portMask)return this.values
  for(let j=0;j<4;j++)this.instant[j]=this.portMask&(1<<j)?this.portFrames[48*j+k]:this.values[j]
  return this.instant
 }
 process(patch){
  this.portMask=0
  let plugs=0
  const {driver:d,host:s,values,targets,offset,base}=this
  const p=s.p,notes=d.id==='marbles',primary=lane(patch)
  const count=1+Math.min(3,Array.isArray(patch.routes)?patch.routes.length:0)
  if(d.circuit){
   d.circuit.taps.fill(0)
   for(let j=0;j<count;j++){
    const r=j?patch.routes[j-1]:patch
    if(r&&r.target!=='audio')d.circuit.taps[lane(r)]=1
   }
  }
  if(d.id==='frames'){
   d.frameTaps=0
   for(let j=0;j<count;j++){
    const r=j?patch.routes[j-1]:patch
    if(r&&r.target!=='audio'&&lane(r)<4)d.frameTaps|=1<<lane(r)
   }
  }
  if(this.ringPins){
   s.ringsPitch=s.ringsStrum=null
   // A patched gate owns the first onset, even with a silent cable.
   if(!s.ms){
    if(patch.target==='ring:5'||patch.routes?.some(r=>r?.target==='ring:5'))s.forced=false
    else if(/^ring:[0-7]$/.test(patch.target))s.forced=true
   }
  }
  d.block()
  const midi=d.id==='yarns'&&d.p.yarns?.enabled
  let latched=47
  if(midi){
   const paired=patch.target==='pulse',jack=primary%4
   let mask=this.yMask
   for(let sample=0;sample<48;sample++){
    let next=0
    for(let h=0;h<4;h++)if(d.midi.read(h+4,sample)>2.5)next|=1<<h
    if(paired&&(next&~mask)&1<<jack){
     s.forced=true;latched=sample
     if(s.id==='rings'||s.id==='tides2'||s.id==='clouds'||s.id==='braids'||s.id==='elements')s.pendingOffset=sample
    }
    mask=next
   }
   this.yMask=mask
   if(paired)s.beat=Math.min(s.beat,.98)
  }
  if(notes){
   const bit=primary<4?1<<primary:0
   let gate=false,at=0
   for(let j=0;j<d.events.length;j++){
    const row=d.events[j]
    // Muted events stay in the map. Only their selected pulse is suppressed.
    if((row[1]&bit)&&!(row[6]&bit)){gate=true;at=row[0]%48}
    this.events.push(row)
   }
   if(this.events.length>512)this.events.splice(0,this.events.length-512)
   d.events.length=0
   this.voltage=d.voltages[primary]??1
   if(patch.target==='pulse'){
    if(patch.trigger>0&&patch.trigger<=3)gate=d.positions[primary]>=0&&!!(d.gateRises&(1<<(patch.trigger-1)))&&!(d.muted&bit)
    if(gate){s.forced=true;if(s.id==='rings'||s.id==='tides2'||s.id==='clouds'||s.id==='braids'||s.id==='elements')s.pendingOffset=patch.trigger?d.gatePlaces[patch.trigger-1]:at}
    s.beat=Math.min(s.beat,.98)
   }
  }
  values.fill(0);targets.fill(-1);offset.fill(0)
  const note=p.note,excite=p.extras[5],clocks=p.extras[20]
  s.feed=null
  if(this.fast){
   this.fastBank.prepare(s)
   for(const pin of this.fast.values())pin.active=false
  }
  for(let j=0;j<count;j++){
   const route=j?patch.routes[j-1]:patch
   if(!route)continue
   const target=route.target,i=lane(route)
   const depth=Number.isFinite(+route.amount)?clamp(+route.amount,-100,100)/100:0
   if(!j&&target==='audio'){
    s.feed=d;s.feedGain=depth
    if(s.id==='rings')p.extras[5]=2
    if(s.id==='marbles'&&!clocks)p.extras[20]=3
    values[0]=d.levels[0]*depth
    continue
   }
   if(s.circuit&&typeof target==='string'&&target.startsWith('jack:')){
    values[j]=s.circuit.link(Number(target.slice(5)),d,i,depth)
    continue
   }
   if(s.id==='branches'&&/^branches:[0-3]$/.test(target)){
    values[j]=branchesLink(s,target,d,i,depth,sourceVolts,this.portFrames,j*48)
    this.portMask|=1<<j;continue
   }
   if(this.fast?.has(target)){
    const t=this.fast.get(target),raw=d.circuit?.raw[i]
    if(!t.active){t.b.fill(0);t.send();t.active=true}
    for(let k=0;k<48;k++){
     const v=raw?raw[k]:sourceVolts(d,i,k),a=Number.isFinite(v)?v*depth:0
     this.portFrames[j*48+k]=a;t.b[k]+=a
    }
    this.portMask|=1<<j;values[j]=this.portFrames[j*48+47];continue
   }
   if(s.id==='tides'&&/^tides:[0-8]$/.test(target)){
    values[j]=tidesLink(s,target,d,i,depth,sourceVolts)
    this.portMask|=1<<j
    for(let k=0;k<48;k++){
     const volts=d.circuit?d.circuit.raw[i]?.[k]:sourceVolts(d,i,k)
     this.portFrames[j*48+k]=Number.isFinite(volts)?depth*volts:0
    }
    continue
   }
   if(s.id==='stages'&&/^stage:(?:[0-9]|1[01])$/.test(target)){
    values[j]=stageLink(s,target,d,i,depth,sourceVolts,this.portFrames,j*48)
    this.portMask|=1<<j;continue
   }
   if(s.id==='beads'&&/^beads:[0-9]$/.test(target)){
    values[j]=beadsLink(s,target,d,i,depth,sourceVolts,this.portFrames,j*48)
    this.portMask|=1<<j;continue
   }
   if(s.braid&&/^braids:[0-4]$/.test(target)||s.element&&/^elements:(?:[0-9]|1[0-5])$/.test(target)||s.warp&&/^warps:[0-5]$/.test(target)||s.cloud&&/^clouds:[0-9]$/.test(target)||s.tide&&/^tides2:[0-7]$/.test(target)||s.pins&&/^plaits:[0-7]$/.test(target)){
    const port=Number(target.split(':')[1]),raw=d.circuit?.raw[i],bus=this.bus
    for(let k=0;k<48;k++){
     const v=d.circuit?(raw?.[k]??0):sourceVolts(d,i,k)
     bus[k]=Number.isFinite(v)?v*depth:0
    }
    if(s.braid)s.braid.patch(port,bus)
    else if(s.element)s.element.patch(port,bus)
    else if(s.cloud)s.cloud.patch(port,bus)
    else if(s.warp)s.warp.patch(port,bus)
    else if(s.tide)s.tide.patch(port,bus)
    else{
     const offset=port*48
     if(s.pinMask&(1<<port))for(let k=0;k<48;k++)s.pins[k+offset]+=bus[k]
     else s.pins.set(bus,offset)
     s.pinMask|=1<<port
    }
    this.portMask|=1<<j;this.portFrames.set(bus,48*j);values[j]=bus[47];continue
   }
   if(s.ringInput&&/^ring:[0-7]$/.test(target)){
    const a=d.circuit?.raw[i],bus=this.ringBus
    for(let k=0;k<48;k++){
     const value=d.circuit?a?.[k]:sourceVolts(d,i,k)
     bus[k]=Number.isFinite(value)?value*depth:0
    }
    const pin=+target[5]
    if(pin<5)s.ringInput.patch(pin,bus)
    else{
     const mask=1<<pin,x=this.ringPins[pin-5]
     if(!(plugs&mask))x.set(bus)
     else for(let k=0;k<48;k++)x[k]+=bus[k]
     plugs|=mask
    }
    this.portMask|=1<<j;this.portFrames.set(bus,48*j)
    values[j]=bus[pin>=5||p.extras[10]>=1?47:24]
    continue
   }
   const tune=target==='pitch'||(!j&&target==='pulse')
   if(!tune&&(typeof target!=='number'&&typeof target!=='string'||target===''))continue
   const k=tune?pitch:+target
   if(!tune&&(!Number.isInteger(k)||k<0||k>3))continue
   if(midi&&!j&&target==='pulse'){
    // Zero volts is MIDI 36. Studio pitch 52 is the neutral transpose.
    offset[pitch]+=12*depth*d.midi.read(i%4,latched)-16
    targets[0]=pitch
    continue
   }
   const volts=notes?(i>=4?(d.gateBits[47]&(1<<(i-4))?5:0):(d.voltages[i]??1)-1):0
   const signal=clamp(notes?volts*.5:cv(d,i),-1,1)
   offset[k]+=tune?12*depth*(notes?volts:d.id==='yarns'&&d.p.yarns?.enabled?d.midi.read(i,47):d.circuit?(d.circuit.raw[i]?.[47]??0):d.id==='volts'?5:signal):signal*depth*.5
   targets[j]=k
  }
  for(let k=0;k<4;k++){
   base[k]=p.v[k]
   if(offset[k])p.v[k]=clamp(base[k]+offset[k],0,1)
  }
  if(offset[pitch])p.note=clamp(note+offset[pitch],12,105)
  try{
   if(plugs&32){s.ringsStrum=this.ringF32[0];s.ringsStrum.set(this.ringPins[0])}
   if(plugs&64){s.ringsPitch=this.ringF32[1];s.ringsPitch.set(this.ringPins[1])}
   if(plugs&128){s.feed=this.ringFeed;s.feedGain=.2;p.extras[5]=2}
   if(this.fast)this.fastBank.apply(s)
   s.block()
   for(let j=0;j<count;j++){
    const k=targets[j]
    if(k>=0)values[j]=k===pitch?p.note:p.v[k]
   }
   this.value=values[0]
  }finally{
   if(this.fast)this.fastBank.restore(s)
   p.note=note
   for(let k=0;k<4;k++)p.v[k]=base[k]
   p.extras[5]=excite
   if(s.id==='marbles')p.extras[20]=clocks
  }
 }
}
