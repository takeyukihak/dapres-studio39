import {captureShelvesLamps} from './shelves-model.js'
import {captureVoices} from './rack-voices.js'
import {captureYarnsLamps} from './yarns-lamps.js'
import {probeSample} from './probe-meter.js'
import {rackTakes} from './marbles-jacks.js'
import {edgeMidiLamps} from './edges-midi.js'
import {gridDispatch} from './grid-button.js'
import {clockLamps,captureClockLamps,lampMemory} from './panel-lamps.js'
import {captureBeadsLamps} from './beads-lamps.js'
import {captureMixLamps,mixLights} from './mix-lamps.js'
import {hasAvrLamps,avrLampMemory,captureAvrLamps} from './avr-lamps.js'
import {PortraitCapture} from './rack-portrait.js'
import {StrumCapture} from './rack-strum.js'
import {RackEngine} from './rack-engine.js'
import {Listener} from './listening.js'
import {ribbonMeters,captureRibbon} from './rack-rear.js'

// A rack meter packet spans 48 blocks. Latch even a one-sample Peaks gate
// until that packet leaves the processor. Streams and Frames report their
// firmware's own held LED state on the final sample, not a peak or average.
function captureLamps(s,a,n,b){
 if(s.id==='tides'&&b===47&&s.tidesFiltered){
  for(let i=0;i<4;i++)a[n+i]=s.tidesFiltered[188+i]
  a[n+4]=(s.tidesValue?.[47]||0)/65536;a[n+5]=1
 }
 if(b===47&&s.plaitsCalibration){
  if(s.p.extras[26]>=3)for(let j=0;j<12;j++)a[n+j]=s.plaitsCalibration[36+j]
  else a.fill(0,n,n+12)
 }
 if(s.id==='warps'&&b===47&&s.warp?.probe)a[n+11]=s.warp.probe[47*5]
 if(s.id==='warps'&&b===47&&s.warp?.pc8)for(let i=0;i<3;i++)a[n+8+i]=s.warp.pc8[47*3+i]
 if(s.id==='warps'&&b===47&&s.warp?.calibration)for(let i=0;i<8;i++)a[n+i]=s.warp.calibration[47*8+i]
 if(s.id==='clouds'&&b===47&&s.cloud){
  const q=s.cloud.active?s.cloud.bridge:s.cloud
  if(q.adc)a.set(q.adc,n)
  a[n+10]=q.adc&&!q.state[31]&&(!s.cloud.active||q.warm>=3)?1:0
  a[n+11]=q.state[2]
 }
 if(s.id==='elements'){
  if(b===47&&s.element?.panel)for(let i=0;i<16;i++)a[n+i]=s.element.panel[16+i]
 }else if(s.lampMemory){
  captureClockLamps(s,a,n,b)
  if(b===47)probeSample(s,a,n)
 }else if(s.braid?.panel){
  if(b===47){
   a.set(s.braid.panel,n)
   a[n+6]=s.braid.legacy?0:1
  }
 }else if(s.id==='yarns'){
  captureYarnsLamps(s,a,n,b)
 }else if(s.id==='beads'){
  captureBeadsLamps(s,a,n,b)
 }else if(s.avrLight){
  captureAvrLamps(s,a,n,b)
  if(s.id==='edges')edgeMidiLamps(s,a,n,b)
  if(s.id==='grids'&&b===47){a[n+4]=s.dsp.gridLock?.()||0;a[n+5]=s.avrPatch?.mask&1}
 }else if(s.id==='shelves'){
  captureShelvesLamps(s,a,n,b)
 }else if(s.circuit&&mixLights(s.id)){
  captureMixLamps(s,a,n,b)
 }else if(s.peaksTrace){
  const tr=s.peaksTrace
  let x=b?a[n]:0,y=b?a[n+1]:0
  for(let i=0;i<48*16&&!(x&&y);i+=16){
   x|=tr[i]&1;y|=tr[i+8]&1
  }
  a[n]=x;a[n+1]=y
  if(b===47){
   a[n+2]=s.info[2]
   // Extra readouts for Peaks panel settings. Existing packet width remains 16.
   const t=47*16,show=!!(s.p.peaks?.enabled&&s.p.peaks.plate)
   for(let j=0;j<2;j++){
    a[n+3+j]=show?tr[t+3+j*8]:0
    a[n+5+j]=show?tr[t+6+j*8]:0
    a[n+7+j]=show?tr[t+7+j*8]:0
   }
   a[n+9]=+show;a[n+10]=show?tr[t+10]:0
   // Both virtual channels enter offset calibration together.
   if(tr[t+2]<0&&tr[t+2]===tr[t+10]){
    a[n+11]=-tr[t+2];a[n+12]=tr[t+6];a[n+13]=tr[t+7];a[n+14]=tr[t+14];a[n+15]=tr[t+15]
   }else a[n+11]=a[n+12]=a[n+13]=a[n+14]=a[n+15]=0
  }
 }else if(b===47){
  if(s.ribbon){
   const bus=s.ribbon.bus
   for(let i=0;i<6;i++){
    a[n+i]=bus[4+i];a[n+6+i]=s.stageOutputs[48*i+47]
    if(i===0)a[n+12]=0
    if(s.stageActive[48*i+47])a[n+12]|=1<<i
   }
   a[n+13]=bus[0];a[n+14]=bus[1]
  }else if(s.streamsLeds){
   for(let i=0;i<8;i++)a[n+i]=s.streamsLeds[47*8+i]
   const colours=s.p.extras[13]===1&&s.streamsColours
   for(let i=0;i<8;i++)a[n+8+i]=colours?colours[47*8+i]:0
  }else if(s.framesTrace){
   for(let i=4;i<12;i++)a[n+i]=s.framesTrace[47*24+i]
  }
 }
}

// All panels subscribe to one audio clock. Cable edits are committed together
// at a 48-sample boundary. A view change never reaches the audio processor.
// Shared verbatim by direct AudioWorklet playback and the look-ahead
// worker. The latter supplies only a message port, never a second clock.
export const makeRackProcessor=Base=>class RackWorklet extends Base{
 constructor(){
  super()
  this.graph=new RackEngine();this.mods={};this.pending=null;this.index=48
  this.listener=new Listener()
  this.portrait=null;this.renderFrame=0
  this.gain=0;this.volume=.4;this.master=null;this.frames=0;this.peak=0
  this.edgeActions=new Map()
  this.gridActions=new Map();this.queue=new Set();this.scope=null
  this.port.onmessage=({data:d})=>{
   if(d.portrait)this.portrait=d.portrait.x?new PortraitCapture(d.portrait):null
   if(d.study)this.study=d.study.key?new StrumCapture(d.study.key,d.study.token):null
   if(d.modules)Object.assign(this.mods,d.modules)
   if(d.rack){
    // Several edits can land before a single block renders. Retain
    // pending gestures only for the same instrument in the same slot.
    if(this.queue.size||this.gridActions.size||this.edgeActions.size){
     const keep=key=>{
      const id=this.pending?this.pending.rack.nodes.find(n=>n.key===key)?.p.id:this.graph.nodes.get(key)?.id
      return id&&d.rack.nodes.some(n=>n.key===key&&n.p.id===id)
     }
     for(const key of this.queue)if(!keep(key))this.queue.delete(key)
     for(const key of this.gridActions.keys())if(!keep(key))this.gridActions.delete(key)
     for(const key of this.edgeActions.keys())if(!keep(key))this.edgeActions.delete(key)
    }
    this.pending=d
    if(d.actions)for(const action of d.actions)this.enqueue(action)
   }
   this.enqueue(d)
   if(d.listen)this.master=d.listen
   if(Number.isFinite(d.volume))this.volume=Math.min(1,Math.max(0,d.volume))
  }
 }
 enqueue(d){
  if(d.edgeCommand)this.edgeActions.set(d.key,d.edgeCommand)
  if(d.gridButton)this.gridActions.set(d.key,d.gridButton)
  if(d.strike)this.queue.add(d.strike)
 }
 update(){
  const {rack,serial}=this.pending;this.pending=null
  try{
   const stable=this.sources&&this.master===rack.listen&&this.graph.sameTopology(rack.nodes,rack.edges)&&
    rack.nodes.every((n,i)=>this.sources[i]===this.graph.nodes.get(n.key))&&
    rack.edges.every((e,i)=>this.traces[i]?.id===e.id)
   this.graph.update(rack.nodes,rack.edges,this.mods)
   this.master=rack.listen;this.version=serial
   if(!stable){
    this.frames=0;this.peak=0;this.scope=this.directMeters?null:new Float32Array(192*rack.nodes.length)
    this.values=new Float32Array(rack.edges.length*2)
    this.voices=rack.nodes.some(n=>n.p.id==='yarns')?new Float32Array(8*rack.nodes.length):null
    this.lamps=new Float32Array(16*rack.nodes.length)
    this.edgeCodes=rack.nodes.some(n=>n.p.id==='edges')?new Int16Array(24*rack.nodes.length):null
    this.contours=rack.nodes.some(n=>n.rear!==undefined)?new Float32Array(288*rack.nodes.length):null
    this.ribbonGates=this.contours?ribbonMeters(rack.nodes.length):null
   }
   this.sources=rack.nodes.map(n=>this.graph.nodes.get(n.key))
   this.marblesArmed=rack.nodes.some(n=>n.p.marblesTake?.stage)
   // Only this meter path consumes full blocks. Offline callers can still
   // inspect intermediate circuit samples through RackEngine directly.
   for(const s of this.sources)if(s.circuit)s.circuit.recordHistory=false
   if(!stable)for(const s of this.sources){
    if(clockLamps(s.id))s.lampMemory??=lampMemory()
    if(hasAvrLamps(s.id))s.avrLight??=avrLampMemory()
   }
   if(!stable){
    // Cable amounts can change between blocks. Keep one unscaled peak
    // per physical sample buffer. Current and delayed taps of the same
    // outlet refer to distinct buffers. MIDI has its own event counter.
    const byBuffer=new Map()
    this.traces=this.graph.edges.map(e=>{
     const tap=this.graph.routes.get(e.id)
     if(!tap.midi){
      if(!byBuffer.has(tap.samples))byBuffer.set(tap.samples,{at:-1,peak:0})
      tap.meter=byBuffer.get(tap.samples)
     }
     return tap
    })
   }
   this.port.postMessage({serial,delayed:Array.from(this.graph.delayed)})
  }catch(e){
   this.edgeActions.clear();this.gridActions.clear();this.queue.clear()
   this.port.postMessage({error:e.message||'Could not wire the rack.'})
  }
 }
 next(){
  if(this.pending)this.update()
  const rack=this.graph
  if(this.edgeActions.size){
   for(const [key,action] of this.edgeActions){
    const s=rack.nodes.get(key)
    if(s?.id==='edges'&&s.dinPlug)s.dsp.edgesCommand(action)
   }
   this.edgeActions.clear()
  }
  if(this.gridActions.size){
   for(const [key,event] of this.gridActions)gridDispatch(rack.nodes.get(key),event)
   this.gridActions.clear()
  }
  if(this.queue.size){for(const key of this.queue)rack.strike(key);this.queue.clear()}
  rack.block()
  this.sink=rack.nodes.get(this.master)
  // Neither graph taps nor downstream inputs may read the listening filters.
  this.audition=this.listener.process(this.sink)
  if(!this.sources)return
  const step=this.frames%24,b=this.frames%48
  this.renderFrame+=48
  if(this.portrait)this.portrait.append(rack,b,this.renderFrame)
  if(this.study)this.study.capture(rack.nodes.get(this.study.key),b)
  for(let i=0;i<this.sources.length;i++){
   const s=this.sources[i],a=s.left
   if(s.sleeping||s.railOnly)continue
   captureLamps(s,this.lamps,i*16,b)
   if(b===47&&s.edgeCodes)this.edgeCodes.set(s.edgeRead(47),i*24)
   if(s.ribbon)for(let k=0;k<6;k++)this.contours[i*288+k*48+b]=s.stageOutputs[k*48+47]
   if(s.ribbon&&b===47)captureRibbon(s,this.ribbonGates,i)
   if(s.id==='yarns'&&b===47)captureVoices(s,this.voices,i*8)
   if(this.scope)for(let t=0;t<8;t++)this.scope[i*192+step*8+t]=a[t*6]
  }
  for(let j=0;j<this.traces.length;j++){
   const tap=this.traces[j]
   if(tap.sleeping)continue
   if(tap.midi){
    this.values[j*2]=tap.last
    this.values[j*2+1]=tap.dropped?-tap.dropped:this.values[j*2+1]+tap.count
    continue
   }
   const {samples,meter,amount}=tap
   if(meter.at!==this.renderFrame){
    let high=0
    for(let k=0;k<48;k++)high=Math.max(high,Math.abs(samples[k]))
    meter.at=this.renderFrame;meter.peak=high
   }
   this.values[j*2]=samples[47]*amount
   this.values[j*2+1]=Math.max(this.values[j*2+1],meter.peak*Math.abs(amount))
  }
  this.frames++
 }
 process(_,outputs){
  const [a,b]=outputs[0]
  // Work in spans ending at the next engine or device boundary. Keep
  // the smoothing recursion, clipping and pre-clip peak sample-exact.
  let offset=0
  while(offset<a.length){
   if(this.index===48){this.next();this.index=0}
   const end=Math.min(a.length,offset+48-this.index),s=this.audition,volume=this.volume
   let i=this.index,gain=this.gain,peak=this.peak
   for(;offset<end;offset++,i++){
    gain+=.003*(volume-gain)
    const l=(s?.left[i]||0)*gain,r=(s?.right[i]||0)*gain
    a[offset]=Math.min(1,Math.max(-1,l));b[offset]=Math.min(1,Math.max(-1,r))
    peak=Math.max(peak,Math.abs(l),Math.abs(r))
   }
   this.index=i;this.gain=gain;this.peak=peak
  if(this.index===48&&this.sources&&this.frames%48===0){
   const meter={serial:this.version,values:this.values,contours:this.contours,scope:this.scope,voices:this.voices,lamps:this.lamps,peak:this.peak}
   if(this.sink?.id==='beads'&&this.sink.beadsFrames?.[0]?.[33]===2)meter.voiceKey=this.master
   if(this.edgeCodes)meter.edgeCodes=this.edgeCodes
   if(this.marblesArmed)rackTakes(this.sources,meter)
   if(this.ribbonGates)meter.ribbonGates=this.ribbonGates
   if(this.portrait?.packet.count)meter.portrait=this.portrait.packet
   if(this.study?.count)meter.study=this.study
   if(typeof currentFrame==='number')meter.audibleFrame=currentFrame+offset-1
   this.port.postMessage(this.listener.stamp(meter))
   this.peak=0;this.values.fill(0)
  }
  }
  return true
 }
}
