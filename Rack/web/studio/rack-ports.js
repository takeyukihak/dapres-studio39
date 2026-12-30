// D’APRÈS / Patch points shared by Studio and the panel. The IDs below are
// Cable targets and sourceVolts lanes, never CAD order. The latter is stored
// separately in slot. A null slot is a host control or monitor, not a socket.
import {rackBank} from './rack-bank.js'
import {catalog} from './catalog.js'
import {face,layout} from './hw-map.js'
import {models} from './circuits.js'
import {acceptsAudio} from './patch.js'
import {active as multiActive,voices} from './yarns-state.js'
import {ringNames} from './ring-panel.js'
import {plaitsNames} from './plaits-panel.js'
import {braidsJacks} from './braids-panel.js'
import {elementsNames} from './elements-panel.js'
import {cloudsNames} from './clouds-panel.js'
import {warpsJacks} from './warps-panel.js'
import {beadsTargets} from './beads-panel.js'
import {tidesTargets,tidesOutputs} from './tides-panel.js'
import {tideJacks} from './tides2-panel.js'
import {stageTargets,stageOutputs} from './stages.js'

const names=new Map(catalog.map(([id,,,labels])=>[id,labels.split(',').slice(0,4)]))
const plates=new Map()
function sockets(panel){
 if(!plates.has(panel))plates.set(panel,layout(panel).filter(({kind})=>kind==='in'||kind==='out'))
 return plates.get(panel)
}
const cv='cv',gate='gate',audio='audio',pitch='pitch'
const labels=targets=>targets.map(([,s])=>s.replace(/^In · /,''))
// Slot arrays use processor order. For instance on Plaits, V/oct follows
// Model in the ADC stream but is the eighth socket on the panel.
const banks={
 plaits:['plaits',plaitsNames,[19,26,21,23,20,22,24,25],[cv,pitch,cv,cv,cv,cv,gate,cv]],
 braids:['braids',braidsJacks,[13,14,15,16,17],[gate,pitch,cv,cv,cv],e=>!e[18]],
 elements:['elements',elementsNames,[16,17,24,25,26,27,40,41,42,43,44,45,46,47,48,49],[pitch,cv,gate,cv,audio,audio],e=>!!e[28]],
 clouds:['clouds',cloudsNames,[16,17,18,19,20,21,22,23,24,25],[gate,gate,cv,cv,pitch,cv,audio,audio],e=>e[5]!==1],
 beads:['beads',labels(beadsTargets),[22,23,24,25,26,27,29,30,31,32],[cv,cv,cv,cv,pitch,cv,audio,audio,gate,gate],e=>!!e[16]],
 warps:['warps',warpsJacks,[9,10,11,12,13,14],[pitch,cv,cv,cv,audio,audio],e=>!e[2]],
 tides:['tides',labels(tidesTargets),[20,15,16,19,18,13,12,14,17],[gate,gate,gate,cv,cv,cv,cv,cv,pitch],e=>!!e[10]],
 tides2:['tides2',tideJacks,[18,19,20,21,22,23,28,29],[cv,cv,pitch,cv,cv,cv,gate,gate],e=>e[5]!==1],
 stages:['stage',labels(stageTargets),[34,35,36,37,38,39,28,29,30,31,32,33],Array(6).fill(gate),e=>!!e[0]],
 rings:['ring',ringNames.map(n=>n+' CV'),[16,17,18,19,20],[]]
}
// Analog panel keys already identify the circuit model I/O bank. Looking up
// those keys keeps both hardware revisions of Ripples, Shades and Veils in
// step with face(p), including the missing second input on original Ripples.
const analogTypes={
 blades:[[audio,audio,pitch,pitch],[audio,audio,audio]],
 ripples:[[audio,audio,pitch],[audio,audio,audio,audio]],
 shelves:[[audio],Array(7).fill(audio)],
 ears:[[audio],[audio,cv,gate]],
 kinks:[[cv,cv,cv,cv,gate],[cv,cv,cv,cv,cv,audio,cv]]
}
function analogPorts(p,panel,input,output){
 const [ins=[],outs=[]]=analogTypes[p.id]||[]
 for(const {kind,slot,key,name} of panel){
  const i=Number(key.slice(kind.length))
  if(kind==='in')input('jack:'+i,name,slot,ins[i])
  else output(i,name,slot,outs[i]||cv)
 }
}
// Mirrors Multi::GetCvGate and GetAudioSource. The four CV jacks are also
// DAC audio sockets when an oscillator is assigned to a physical voice.
function midiPorts(y,output){
 const {layout:l,global:g,parts}=y,n=voices[l],drums=l===8,control=l===9
 const clock=n<4||drums||g[6]
 for(let i=0;i<4;i++){
  const voice=n===1?(i===3?0:-1):n===2?i-2:i
  const part=l===10?+(voice===3):l===1||l===2?voice:0
  const osc=voice>=0&&!drums&&!control&&parts[part]?.settings[31]
  const kind=osc?audio:drums?gate:control||i>=n?cv:pitch
  const name=osc?'Audio':drums?'Trigger':control?'Aux':i<n?'Pitch':n===1&&i===1?'Velocity':'Aux'
  const pulse=drums||n===1&&i===1
  const label=i>=2&&clock?(i===2?'Clock':g[5]?'Reset':'Run'):(pulse?'Trigger':'Gate')+' '+(i+1)
  output(i,'CV '+(i+1)+' · '+name,12+i*4,kind)
  output(i+4,label,13+i*4,gate)
 }
}
function peaksKind(p,i){
 const fn=p.peaks?.enabled?p.peaks.channels[i].fn:3+(p.mode+i)%4
 return fn===7||fn===8?gate:fn<3||fn===9||fn===10?cv:audio
}
function noJack(id,kind,inactive){
 if(inactive&&kind==='in')return 'Select the firmware signal path to patch individual inputs.'
 if(id==='yarns')return 'MIDI DIN is reserved for MIDI data. Use Studio gate and V/oct for voltage control.'
 if(id==='frames')return 'Direct gains bypasses the frame position control.'
 return 'No independent '+(kind==='in'?'input':'output')+' is available for this jack.'
}
export function rackPorts(p){
 const id=p?.id,inputs=[],outputs=[],unavailable=[]
 if(!names.has(id))return {inputs,outputs,unavailable}
 const e=p.extras||[],panel=id==='inflection'?[]:sockets(face(p)),used=new Set()
 function push(bank,id,label,slot,type){
  if(slot!==null)used.add(slot)
  bank.push({id:String(id),label,slot,type})
 }
 const input=(id,label,slot=null,type=cv)=>push(inputs,id,label,slot,type)
 const output=(id,label,slot=null,type=audio)=>push(outputs,id,label,slot,type)
 const monitor=()=>output(0,'Monitor')
 const channels=(names,slots,kind=audio,first=0)=>names.forEach((name,i)=>output(i+first,name,slots[i],Array.isArray(kind)?kind[i]:kind))
 const bank=banks[id],inactive=!!bank?.[4]&&!bank[4](e)
 if(bank&&!inactive){
  const [prefix,labels,slots,types]=bank
  labels.forEach((name,i)=>input(prefix+':'+i,name,slots[i],types[i]))
 }
 rackBank[id]?.ports(p,input,output)
 if(models[id])analogPorts(p,panel,input,output)
 else switch(id){
  case 'inflection':
   input('strum','Reset',null,gate)
   channels(['Left','Right','Curve','Gate','Trigger','V/oct'],[null,null,null,null,null,null],[audio,audio,cv,gate,gate,pitch])
   break
  case 'plaits':monitor();channels(['Out','Aux'],[27,28],audio,1);break
  case 'braids':monitor();output(1,'Out',18);break
  case 'elements':monitor();channels(['Aux · L','Main · R'],[38,39],audio,1);break
  case 'clouds':monitor();channels(['Out L','Out R'],[26,27],audio,1);break
  case 'beads':monitor();output(1,'Out L',33);output(2,e[13]?'Gate':'Out R',34,e[13]?gate:audio);break
  case 'warps':monitor();channels(['Main','Aux'],[15,16],audio,1);break
  case 'peaks':output(0,'Out 1',16,peaksKind(p,0));output(1,'Out 2',17,peaksKind(p,1));break
  case 'grids':channels(['Kick','Snare','Hat','Aux I','Aux II','Aux III'],[19,20,21,24,25,26],gate);break
  case 'branches':channels(['I A','II A','I B','II B'],[5,12,7,14],gate);break
  case 'edges':monitor();channels(['Out I','Out II','Out III','Out IV'],[7,14,21,27],audio,1);break
  case 'stages':output(0,'Monitor',null,cv);channels(stageOutputs.slice(1),[46,47,48,49,50,51],cv,1);break
  case 'frames':channels(['Out I','Out II','Out III','Out IV','Frame step'],[24,25,26,27,28],[cv,cv,cv,cv,gate]);output(5,'Mix',23,audio);break
  case 'streams':monitor();channels(['Out I','Out II'],[26,27],audio,1);break
  case 'yarns':if(multiActive(p))midiPorts(p.yarns,output);else monitor();break
  case 'tides':channels(tidesOutputs,[21,22,23,24],[gate,gate,cv,cv]);break
  case 'tides2':{
   const wave=e[7]?cv:audio
   if(p.mode===2)channels(['Out 1 · Shaped','Out 2 · Slope','Out 3 · EOA','Out 4 · EOR'],[30,31,32,33],[wave,wave,gate,gate])
   else channels(['Out 1','Out 2','Out 3','Out 4'],[30,31,32,33],wave)
   break
  }
  case 'rings':
   input('strum','Strum',21,gate);input('pitch','V/oct',22,pitch);input('audio','Audio input',23,audio)
   monitor();channels(['Odd','Even'],[24,25],audio,1);break
  case 'marbles':channels(['X1','X2','X3','Y','T1','T2','T3'],[42,43,44,41,38,39,40],[cv,cv,cv,cv,gate,gate,gate]);break
  // Volts' host controls affect the audition only. Its cable is a fixed rail.
  case 'volts':output(0,'Fixed +5 V',null,cv);break
 }
 // The rack sends a selected lane to both sides of the Studio input. A
 // physical input always has its own target. No paired pitch+gate shortcut.
 if(id!=='rings'){
  if(id!=='inflection'&&acceptsAudio(id)&&!(inactive&&['braids','tides2'].includes(id))){
   const text=id==='marbles'?'Clock feed':id==='plaits'||id==='braids'||id==='tides2'?'Modulation feed':'Audio feed'
   input('audio',text,null,audio)
  }
  input('pitch',id==='volts'?'Monitor pitch':'Pitch',null,pitch)
 }
 names.get(id).forEach((name,i)=>input(i,id==='volts'?'Monitor · '+name:name))
 for(const {slot,kind,name} of panel){
  if(used.has(slot))continue
  const reason=id==='yarns'&&slot!==14&&slot!==22?'Enable Yarns MIDI mode to patch this jack.':noJack(id,kind,inactive)
  unavailable.push({slot,kind,label:name,reason})
 }
 const order=(a,b)=>Number(a.id)-Number(b.id)
 outputs.sort(order)
 return {inputs,outputs,unavailable}
}

// Keep rackPorts as the voltage-only enumeration for DSP tools, including
// exhaustive voltage tests. The patch editor adds typed MIDI endpoints.
export function patchPorts(p){
 const io=rackPorts(p)
 if(p.id==='edges')io.inputs.push({id:'din',slot:null,label:'MIDI notes',type:'midi'})
 if(p.id==='grids')io.inputs.push({id:'din',slot:null,label:'MIDI clock',type:'midi'})
 if(multiActive(p)){
  io.unavailable=io.unavailable.filter(t=>t.slot!==14&&t.slot!==22)
  io.inputs.unshift({id:'din',slot:14,label:'MIDI in',type:'midi'})
  io.outputs.push({id:'din',slot:22,label:'MIDI out',type:'midi'})
 }
 return io
}
