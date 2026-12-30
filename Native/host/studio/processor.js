import {Firmware} from './firmware.js'
import {TidesPlotTrace} from './tides-plot.js'
import {EarsContact} from './ears-contact.js'
import {recordShelves} from './shelves-detector.js'
import {edgeAction,edgeStatus} from './edges-capture.js'
import {recordYarnsLamps} from './yarns-lamps.js'
import {gridDispatch} from './grid-button.js'
import {beadsBackup} from './beads-backup.js'
import {periodFor} from './marbles-panel.js'
import {newMapPacket,newRingPacket,recordMap,recordRings} from './map-samples.js'
import {flowNames,FlowTrace} from './flow-trace.js'
import {avrNames,AvrTrace} from './avr-trace.js'
import {beadsSnapshot} from './beads-panel.js'
import {recordBeadsLamps} from './beads-lamps.js'
import {MidiTrace} from './yarns-run.js'
import {active as multiActive} from './yarns-state.js'
import {lengthOf} from './marbles-length.js'
import {Instrument} from './engine.js'
import {Listener} from './listening.js'
import {Cable} from './patch.js'
function mapFrame(s,events,k,channel){
 const sample=(s.ms-1)*48+k
 let count=0
 while(count<events.length&&events[count][0]<=sample)count++
 let n=0
 while(n<s.gateChanges.length&&s.gateChanges[n][0]<=sample)n++
 return {sample,clockDetection:s.marblesClock?.trace.slice(8*k,8*k+8),gates:s.gateChanges.splice(0,n),gateBits:s.gateBits[k],yrange:s.p.extras[19],loop:lengthOf(s.p),range:s.p.extras[8],period:s.p.extras[24]===1?periodFor(s.p):(s.p.extras[22]?2880000:1440000)/s.p.bpm/[.25,1,4][s.p.extras[10]],events:events.splice(0,count),volts:s.trace.subarray(k*5+1,k*5+5),channel}
}
class Studio extends AudioWorkletProcessor{
 constructor({processorOptions:{firmwares,p,mod,driver,patch,ears}}){
 super()
 this.s=new Instrument(p,mod);this.index=48;this.live=true;this.gain=0;this.volume=.5;this.velocity=1
 if(firmwares)this.s.firmware=new Firmware(firmwares)
 this.listener=new Listener()
 if(driver){this.cable=new Cable(driver,this.s);this.patch=patch}
 if(p.id==='ears'){
  this.ears=this.s.circuit.engine.contact=new EarsContact()
  if(ears)for(const e of ears)this.ears.event(e)
 }
 this.singleMap=p.id==='marbles'?newMapPacket():null
 this.pinnedMap=this.cable?.driver.id==='marbles'?newMapPacket():null
 this.ringJacks=p.id==='rings'?newRingPacket():null
 this.inputScope=this.cable?.driver.midi?new MidiTrace():null
 this.midiScope=this.s.midi?new MidiTrace():null
 this.flow=flowNames[p.id]?new FlowTrace(p.id):null
 this.shelves=p.id==='shelves'?new Float32Array(68):null
 this.avr=avrNames[p.id]?new AvrTrace(p.id):null
 this.jackData=this.s.circuit?new Float32Array(1024*this.s.circuit.raw.length):null
 this.probeLane=-1;this.probe=null;this.probeCount=0
 this.beads=p.id==='beads'?new Float32Array(2048):null
 this.stages=p.id==='stages'?{jacks:new Float32Array(6144),gates:new Uint8Array(1024),active:new Uint8Array(1024),groups:new Int8Array(6)}:null
 this.tidesV=p.id==='tides'?new Float32Array(4096):null
 this.tidesPlot=this.tidesV?new TidesPlotTrace(this.s.dsp.tidesPlotPeriod?.()||0):null
 this.plaits=p.id==='plaits'?{phase:0,bank:new Float32Array(56),state:new Float32Array(86*24),jacks:new Float32Array(2048)}:null
 this.slackContact=0;this.strikes=[];this.pos=0;this.a=new Float32Array(1024);this.b=new Float32Array(1024);this.stats=new Float32Array(128)
 this.port.onmessage=({data:d})=>{
  const resync=(s,p)=>{if(p&&s?.midi&&(multiActive(s.p)!==multiActive(p)||s.p.yarns?.layout!==p.yarns?.layout||(!p.yarns?.handoff&&s.p.yarns?.external!==p.yarns?.external)||
   p.yarns?.parts.some((a,j)=>a.mode!==s.p.yarns?.parts[j].mode||
    [0,1,2,3,4,16].some(i=>a.settings[i]!==s.p.yarns?.parts[j].settings[i]))))s.midi.clear()}
  resync(this.s,d.p);resync(this.cable?.driver,d.driver)
  if(d.midi||d.midiReset){
   const target=multiActive(this.s.p)?this.s:this.cable?.driver
   if(target?.midi){
    if(d.midiReset)target.midi.clear()
    if(d.midi)target.midi.event(d.midi)
   }
  }
  if(d.bank&&this.s.cloud){
   const {id,action,bytes}=d.bank
   const s=this.s,p=s.p
   let reply={id,ok:false}
   if(action==='save'){
    const data=s.cloud.save()
    if(data)reply={id,ok:true,bytes:data,quality:s.cloud.state[1],mode:s.cloud.state[0]}
   }else if(action==='load'){
    const player=!p.original&&Number.isInteger(d.bank.player)?d.bank.player:p.mode
    const state=s.cloud.load(bytes,player)
    if(state){
     this.index=48;this.pos=0;this.gain=0;this.listener.reset()
     reply={id,ok:true,...state,model:p.extras[5]}
    }
   }
   this.port.postMessage({bank:reply})
   return
  }
  if(d.edgesRecord&&this.s.id==='edges'){
   this.port.postMessage({edgesAck:edgeAction(this.s,d.edgesRecord)});return
  }
  if(d.beadsBank&&this.s.id==='beads'){
   const r=beadsBackup(this.s,d.beadsBank,this.patch)
   if(r.ok&&r.action==='load'){this.index=48;this.pos=0;this.gain=0;this.listener.reset()}
   this.port.postMessage({beadsBank:r},r.bytes?[r.bytes.buffer]:[]);return
  }
  if(d.yRecordStep&&multiActive(this.s.p)){
   const {frame,part,tie}=d.yRecordStep
   if(Number.isFinite(frame)&&Number.isInteger(part)&&part>=0&&part<4)
    this.s.midi.event([frame,0x100,part,+!!tie])
  }
  if(d.yRecord&&multiActive(this.s.p)){
   const m=this.s.midi,v=this.s.dsp,{part,on}=d.yRecord
   const ok=!!m.prev&&v.yarnsRecord(part,+on)===1
   const reply={part,on,ok}
   if(ok&&!on){
    reply.length=v.yarnsRecorded(part)
    reply.steps=Array.from(m.page)
    // Explicitly reapply the editor buffer on an empty take.
    m.seqSize[part]=-1;m.prev=null
   }
   this.port.postMessage({yTake:reply})
  }
  if(Number.isInteger(d.probeLane)){
   const j=d.probeLane,rings=this.s.id==='rings'&&(j===7||j===8)
   const map=(this.s.id==='marbles'||this.cable?.driver.id==='marbles')&&j>=0&&j<7
   this.probeLane=j
   // A partly rendered 48-sample block may belong to the old jack.
   this.probeCount=rings?this.index-48:0
   this.probe=rings||map?new Float32Array(1024):null
   this.s.ringTap=rings?new Float32Array(48):null
   this.s.evenTap=j===8
  }
  if(d.dispose){this.disposed=true;return}
  if(d.ears&&this.ears)this.ears.event(d.ears)
  if(d.gridButton)gridDispatch(d.sourceGrid?this.cable?.driver:this.s,d.gridButton)
  if(d.patch)this.patch=d.patch
  if(d.clockReset)(this.s.id==='marbles'?this.s:this.cable?.driver)?.dsp?.clockReset?.(d.clockReset)
  if(d.driver&&this.cable)this.cable.driver.p=d.driver
  if(d.key){
   this.s.manual=d.key.manual
   this.s.keyGate=d.key.gate
   this.velocity=d.key.manual?(d.key.gate?Math.max(.05,Math.min(1,d.key.velocity)):0):1
   if(d.key.gate)this.s.forced=true
  }
  if(d.p)this.s.p=d.p
  if(d.strike)this.s.forced=true
  if('live' in d)this.live=d.live
  if('source' in d){this.s.source=d.source;this.s.pos=0}
  if('volume' in d)this.volume=d.volume
 }
 }
 process(_,outputs){
 if(this.disposed)return false
 const [l,r]=outputs[0],s=this.s
 for(let i=0;i<l.length;i++){
 if(!this.live&&this.gain<.00001){l[i]=r[i]=0;continue}
 if(this.index===48){
  if(s.midi)s.midi.frame=currentFrame+i
  if(this.cable?.driver.midi)this.cable.driver.midi.frame=currentFrame+i
  if(this.ears)this.ears.begin()
  if(this.ringJacks)s.slackVelocity=this.velocity||1
  if(this.cable)this.cable.process(this.patch);else s.block()
  // Monitor only the receiving instrument. Tape and playback share this pair.
  this.audition=this.listener.process(s)
  if(this.ringJacks)this.slackContact=Math.max(this.slackContact,s.slackContact||0)
  this.inputBlock=!!this.cable?.driver.midi?.prev
  this.midiBlock=!!s.midi?.prev
  this.index=0
 }
 const k=this.index++
 this.gain+=.025*((this.live?this.volume*this.velocity:0)-this.gain)
 this.a[this.pos]=l[i]=this.audition.left[k]*this.gain
 this.b[this.pos]=r[i]=this.audition.right[k]*this.gain
 if(this.probe){
  const j=this.probeLane,probeSource=j>=7||s.id==='marbles'?s:this.cable.driver;this.probeCount++
  this.probe[this.pos]=j>=7?s.ringTap[k]:j<4?probeSource.trace[k*5+j+1]:(probeSource.gateBits[k]&(1<<(j-4))?5:0)
 }
 if(this.singleMap)recordMap(this.singleMap,s,k,this.pos)
 if(this.pinnedMap)recordMap(this.pinnedMap,this.cable.driver,k,this.pos)
 if(this.ringJacks)recordRings(this.ringJacks,s,k,this.pos)
 if(this.ears)this.ears.record(k,this.pos)
 if(this.flow)this.flow.record(s,k,this.pos)
 if(this.shelves)recordShelves(this.shelves,s,k,this.pos)
 if(this.avr)this.avr.record(s,k,this.pos)
 if(s.braid)s.braid.record(k,this.pos)
 if(s.element)s.element.record(k,this.pos)
 if(!this.pos||k===0||k===42){
  if(s.id==='yarns')recordYarnsLamps(s,k,this.pos)
  if(this.cable?.driver?.id==='yarns')recordYarnsLamps(this.cable.driver,k,this.pos)
 }
 if(this.beads){
  if(!this.pos||!(k%12))recordBeadsLamps(s,k,this.pos)
  this.beads[this.pos]=s.beadsOutputs[k]
  this.beads[1024+this.pos]=s.beadsOutputs[48+k]
 }
 if(s.warp)s.warp.record(k,this.pos)
 if(s.cloud)s.cloud.record(k,this.pos)
 if(this.stages){
  const data=this.stages
  let gates=0,active=0
  for(let j=0;j<6;j++){
   const u=j*48+k
   data.jacks[j*1024+this.pos]=s.stageOutputs[u]
   if(s.stageGates[u])gates|=1<<j
   if(s.stageActive[u])active|=1<<j
  }
  data.gates[this.pos]=gates;data.active[this.pos]=active
 }
 if(s.tide)s.tide.record(k,this.pos)
 if(this.tidesV)for(let j=0;j<4;j++)this.tidesV[j*1024+this.pos]=s.tidesOutputs[j*48+k]
 if(this.tidesPlot)this.tidesPlot.record(s,k)
 if(this.plaits){
  const a=s.mem,z=s.outPtr,ptr=z+288+Math.floor(k/12)*24
  this.plaits.jacks[this.pos]=a[z+k];this.plaits.jacks[1024+this.pos]=a[z+96+k]
  // One row per 12-sample engine update. Phase at packet start is
  // always 0, 4 or 8. Every 1024-sample packet touches exactly 86 rows.
  if(!this.pos||!(k%12)){
   if(!this.pos)this.plaits.phase=k%12
   this.stateOffset=this.pos?this.stateOffset+24:0
   for(let j=0;j<24;j++)this.plaits.state[this.stateOffset+j]=a[ptr+j]
  }
 }
 if(this.inputBlock)this.inputScope.record(this.cable.driver.midi,k,this.pos)
 if(this.midiScope){
  if(this.midiBlock)this.midiScope.record(s.midi,k,this.pos)
  else for(let j=0;j<8;j++)this.midiScope.jacks[1024*j+this.pos]=0
 }
 if(this.jackData)for(let j=0;j<s.circuit.raw.length;j++)this.jackData[j*1024+this.pos]=s.circuit.raw[j][k]
 if(!(this.pos%64)){
 const off=this.pos/8
 this.stats.set(s.circuit?s.circuit.infoHistory[k]:s.info,off);this.stats.set(s.levels,off+4)
 if(s.braid)for(let j=0;j<4;j++)this.stats[off+j]=s.braid.state[k*12+j]
 if(this.beads)for(let j=0;j<4;j++)this.stats[off+j]=beadsSnapshot(s,k)[32+j]
 if(s.warp)for(let j=0;j<4;j++)this.stats[off+j]=s.warp.state[k*12+j]
 if(s.tide)for(let j=0;j<4;j++)this.stats[off+j]=s.slopeOutputs[j*48+k]/5
 if(this.tidesV)for(let j=0;j<4;j++)this.stats[off+j]=s.tidesOutputs[j*48+k]
 if(this.plaits)for(let j=0;j<4;j++)this.stats[off+j]=this.plaits.state[this.stateOffset+j]
 if(s.id==='rings')this.stats[off+2]=0
 }
 if(s.id==='rings'&&s.strums[k]){this.stats[(this.pos>>6)*8+2]=1;this.strikes.push(this.pos)}
 if(s.p.firmware&&!s.p.original)this.altLevel=Math.max(this.altLevel||0,Math.abs(s.mixL[k]),Math.abs(s.mixR[k]))
 if(++this.pos===1024){
 const frame={time:currentFrame+i,rendered:(s.ms-1)*48+k,a:this.a,b:this.b,stats:this.stats,grains:s.grains,step:s.step,modulation:this.cable?.value,values:this.cable?.valuesAt(k)}
 if(s.firmware){frame.altLevel=this.altLevel||0;this.altLevel=0}
 if(this.probe&&this.probeCount>=1024){frame.probe=this.probe;frame.probeLane=this.probeLane}
 if(this.ears)frame.ears=this.ears.page
 if(this.flow)frame.flow=this.flow.f
 if(this.avr)frame.avr=this.avr.f
 if(s.braid)frame.braids=s.braid.trace
 if(s.element)frame.element=s.element.trace
 if(this.beads){
  frame.beadsHeld=s.dsp.beadsHeld?.()??0
  frame.beads=beadsSnapshot(s,k).slice()
  frame.grains=frame.beads.subarray(0,32)
  frame.beadsJacks=this.beads
  frame.beadsLamps=s.beadsLamps
  const taps=s.beadsTaps?.[Math.floor(k/12)]
  if(taps?.[20])frame.beadsTaps=taps.slice()
 }
 if(s.cloud)frame.cloud=s.cloud.trace
 if(s.warp)frame.warps=s.warp.trace
 if(this.stages){
  const data=this.stages
  data.groups.set(s.stageGroups);data.listen=s.p.stages?.listen||0
  data.count=s.p.extras[0]?6:s.p.stages?.n||6
  frame.stages=data
 }
 if(frame.values)frame.modulation=frame.values[0]
 if(this.plaits){
  // The same 12-sample update as the last audible sample of this packet.
  if(s.dsp.plaitsBankState){
   const addr=s.dsp.plaitsBankState()/4+Math.floor(k/12)*56
   for(let j=0;j<56;j++)this.plaits.bank[j]=s.mem[addr+j]
  }
  this.plaits.calibration=s.plaitsCalibration&&s.p.extras[26]>=3?s.plaitsCalibration.slice(Math.floor(k/12)*12,Math.floor(k/12)*12+12):null
  frame.plaits=this.plaits
 }
 if(this.tidesV)frame.tides=this.tidesV
 if(s.tidesValue)frame.tidesValue=s.tidesValue[k]/65536
 if(s.tidesFiltered)frame.tidesFiltered=s.tidesFiltered.slice(4*k,4*k+4)
 if(this.tidesPlot?.mode)frame.tidesPlot=this.tidesPlot
 if(s.tide)frame.tide=s.tide.trace
 if(s.id==='edges'){frame.edgesTake=edgeStatus(s);if(s.edgeCodes)frame.edgeCodes=s.edgeRead(k).slice()}
 if(s.id==='yarns')frame.yarnsLamps=s.yarnsLamps
 if(this.inputBlock)frame.driverMidi={lamps:this.cable.driver.yarnsLamps,out:this.inputScope.events,jacks:this.inputScope.jacks,state:this.inputScope.state,layout:this.cable.driver.midi.layout}
 if(this.midiScope&&this.midiBlock)frame.midi={out:this.midiScope.events,jacks:this.midiScope.jacks,state:this.midiScope.state,overflow:s.midi.skip,layout:s.midi.layout}
 if(frame.midi&&s.dsp.yarnsRecordState){
  const status=s.dsp.yarnsRecordState(k)
  if(status)frame.midi.record={part:(status>>8)-1,step:status&127,overdub:!!(status&128)}
 }
 if(this.jackData){
  frame.jack=this.jackData
  frame.jackIn=s.circuit.inputHistory[k]
  frame.mon=s.circuit.w.monitor;frame.patched=s.circuit.io.patched
  if(s.circuit.eqHistory)frame.eq=Array.from(s.circuit.eqHistory[k])
  if(this.shelves)frame.shelves=this.shelves
 }
 if(s.id==='rings'){frame.slackContact=this.slackContact;this.slackContact=0;frame.ringKnobs=s.ringInput.knobs[k<24?0:1];if(s.ringInput.acquisition?.active)frame.ringProbe=s.ringInput.acquisition.status[k<24?0:1];frame.strikes=this.strikes;this.strikes=[]}
 if(s.id==='frames'&&s.p.mode===4)frame.frameControls=s.p.v.slice(0,4)
 if(s.pulseTracks){frame.tracks=s.pulseTracks;frame.end=(s.ms-1)*48+k}
 if(s.id==='marbles')Object.assign(frame,mapFrame(s,s.events,k,1))
 if(s.marblesRecorder?.stage)frame.marblesTake=s.marblesRecorder.packet()
 if(this.cable?.driver.id==='marbles')frame.sourceMap=mapFrame(this.cable.driver,this.cable.events,k,this.patch.channel)
 if(this.singleMap)frame.samples=this.singleMap
 if(this.pinnedMap)frame.sourceMap.samples=this.pinnedMap
 if(this.ringJacks)frame.ringJacks=this.ringJacks
 if(frame.sourceMap)frame.sourceMap.trigger=this.patch.channel>=4?this.patch.channel-3:this.patch.trigger||0
 this.port.postMessage(this.listener.stamp(frame))
 if(this.inputScope)this.inputScope.events=[]
 if(this.midiScope)this.midiScope.events=[]
 this.pos=0
 }
 }
 return true
 }
}
registerProcessor('dapres-studio',Studio)
