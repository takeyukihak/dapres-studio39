import {catalog,settings,modulePath} from './studio/catalog.js'
import {Instrument} from './studio/engine.js'
import {banks,candidates,choose,Firmware} from './studio/firmware.js'
import {options,initial} from './studio/variations.js'
globalThis.WebAssembly={Instance:class{constructor(key){this.exports=makeUnit(key)}}}
const n=productIndex,row=catalog[n-1],p=settings(row),id=p.id,path=modulePath(id),s=new Instrument(p,path?(id==='marbles'?'core':id):null)
const bus=new Float32Array(sharedIO),ctl=bus.subarray(192),keys=candidates[id]||[]
const fx=[5,6,12,13,19,20,21,22,23,24,25,26,27].includes(n)
if(fx){s.feed={left:bus.subarray(0,48),right:bus.subarray(48,96)};s.feedGain=1}
if(id==="branches"){s.manual=true;s.keyGate=false;s.forced=false;s.block()}
if(keys.length)s.firmware=new Firmware(keys.map(k=>[k,'alt'+k]))
// Auto is a live return to the study default, including after automation.
// Keep one immutable reference, separate from the mutable per-program values.
const studyDefaults=initial().values
// Duet: preserve the browser's per-mode Pulse shaper defaults. Start each
// Turing lane at divide-by-one so a single key can advance the register.
// The host opts in via ctl[61] for new instances and marked states only.
const duetAuto=id==='peaks'?new Float32Array(8):null
let last=-1
const choices=[...row[5].split('|').map((name,i)=>({name,mode:i}))]
const added=[]
for(const k of keys)banks[k].modes.forEach((name,i)=>(["bribe","superstage","restrung","renaissance","padbangers","dub"].includes(k)?added:choices).push({name,key:k,mode:i}))
for(const [i,name] of (options[id]||[]).entries())choices.push({name,study:i+1,mode:p.mode})
choices.push(...added)
globalThis.step=function(){
 const ix=ctl[0],r=choices[ix]
 if(last!==ix){
  delete p.study;delete p.firmware
  if(r.key){
   choose(p,r.key,r.mode)
   if(r.key==='peaks'){
    duetAuto.set(p.firmware.values)
    if(r.mode===19)duetAuto[3]=duetAuto[7]=0
   }
  }
  else {p.mode=r.mode;if(r.study){p.study=initial();p.study.program=r.study}}
  last=ix
 }
 for(let i=0;i<5;i++)p.v[i]=ctl[i+1]
 p.note=ctl[6];p.bpm=ctl[7];p.freeze=!!ctl[8]
 s.manual=!!ctl[9];s.keyGate=!!ctl[10];s.forced=!!ctl[11]
 if(r.key){
  const b=banks[r.key]
  const defaults=r.key==='peaks'&&ctl[61]===1?duetAuto:b.defaults
  for(let i=0;i<b.defaults.length;i++){
   let v=ctl[12+i];p.firmware.values[i]=v<0?defaults[i]:b.limits[i]?Math.round(v*b.limits[i]):v
  }
 }else if(r.study)for(let i=0;i<6;i++)p.study.values[i]=ctl[12+i]<0?studyDefaults[i]:ctl[12+i]
 s.block()
 // Read the circuit after the exact 48 samples it describes. The seven
 // spare slots do not feed any control or share storage with the output.
 if(ctl[47]===1){
  for(let i=0;i<4;i++)ctl[40+i]=s.info[i]
  if(id==='grids'){
   ctl[40]=0;ctl[41]=-1;ctl[42]=0;ctl[43]=-1
   const a=s.gridState
   for(let j=0;j<48;j++)if(a[j+48]&8){ctl[40]=a[j];ctl[43]=a[j+96]&31}
  }else if(id==='frames'&&r.key){
   for(let j=0;j<4;j++)ctl[40+j]=s.frameOutputs[47+48*j]
  }
  for(let i=0;i<3;i++)ctl[44+i]=id==='marbles'?s.voltages[i]:0
 }
 if(id==='yarns'&&ctl[60]===1&&ix<6){
  for(let i=0;i<48;i++)bus[96+i]=bus[144+i]=.48*s.mem[s.outPtr+i]
 }else if(id==='frames'&&r.key){
  // Four modulation outputs drive two stereo VCA pairs in the insert.
  const v=s.frameOutputs
  for(let i=0;i<48;i++){
   bus[96+i]=bus[i]*Math.min(1,Math.abs(v[i]+v[i+96])*.1)
   bus[144+i]=bus[48+i]*Math.min(1,Math.abs(v[48+i]+v[144+i])*.1)
  }
 }else{bus.set(s.left,96);bus.set(s.right,144)}
}
