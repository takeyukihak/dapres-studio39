// Multi and Part addresses follow yarns/multi.h and yarns/part.h.
import {yarnsSpec} from './yarns-panel.js'
export const layouts=['1M · Mono','2M · Mono ×2','4M · Mono ×4','2P · Poly 2','4P · Poly 4','2> · Chain','4> · Chain','8> · Chain','4T · Triggers','4V · Voltages','3+1 · Split']
export const parts=[1,2,4,1,1,1,1,1,4,4,2]
export const voices=[1,2,4,2,4,1,2,4,4,4,4]
export const isPoly=(layout,part)=>!part&&(layout>=3&&layout<=7||layout===10)
export const active=p=>p?.id==='yarns'&&p.yarns?.enabled
const div='1|1/2|1/3|1/4|1/6|1/8|1/12|1/16|1/24|1/32|1/48|1/96'
const aux='Velocity|Mod wheel|Pressure|Breath|Pedal|Bend|Vibrato|LFO'
const spec=(address,label,value,lower,upper)=>{
 const names=typeof lower==='string'?lower.split('|'):null
 return {address,label,value,min:names?0:lower,max:names?names.length-1:upper,names}
}
export const globalSpecs=[
 spec(2,'Swing',0,0,99),spec(3,'Clock in ÷',1,1,4),spec(4,'Clock out',7,div),spec(5,'Bar duration',4,0,33),
 spec(6,'Clock override',0,'Off|On'),spec(20,'Nudge first tick',0,'Off|On'),spec(21,'Manual start',0,'Off|On')
]
export const partSpecs=[
 spec(0,'MIDI channel',0,Array.from({length:16},(_,i)=>i+1).join('|')+'|Omni'),
 spec(48,'Division',7,div),spec(49,'Gate ticks',3,1,48),
 spec(16,'Allocation',1,'Mono|Poly|Cyclic|Random|Velocity|Sorted|Unison I|Unison II|Steal recent'),
 spec(17,'Priority',0,'Last|Low|High|First'),
 spec(50,'Octaves',1,1,4),spec(51,'Direction',0,'Up|Down|Up / down|Random|As played|Chord'),spec(52,'Pattern',0,0,21),
 spec(53,'Euclid length',0,0,32),spec(54,'Fill',0,0,32),spec(55,'Rotation',0,0,32),
 spec(1,'Lowest note',0,0,127),spec(2,'Highest note',127,0,127),spec(3,'Min velocity',0,0,127),spec(4,'Max velocity',127,0,127),
 spec(5,'MIDI out',2,'Off|Thru|Generated'),spec(18,'Glide',0,0,101),spec(19,'Legato',0,'Off|Auto glide|On'),spec(20,'Bend range',2,0,24),
 spec(21,'Vibrato range',1,0,12),spec(22,'Modulation rate',50,0,109),
 spec(23,'Transpose',0,-36,36),spec(24,'Fine · 1/128 st',0,-64,64),
 spec(25,'Root',0,yarnsSpec[1][3]),spec(26,'Tuning',0,yarnsSpec[0][3]),spec(33,'Tuning factor',0,yarnsSpec[2][3]),
 spec(27,'Trigger length',2,1,99),spec(28,'Velocity scaling',0,'Off|On'),spec(29,'Trigger shape',0,'Square|Linear|Expo|Ring|Step|Burst'),
 spec(30,'Aux I',1,aux),spec(32,'Aux II',6,aux),spec(31,'Output',0,'CV|Saw|Pulse|Square|Triangle|Sine|Noise|Saw · gated|Pulse · gated|Square · gated|Triangle · gated|Sine · gated|Noise · gated')
]
export const makeValues=specs=>Object.fromEntries(specs.map(s=>[s.address,s.value]))
export function makeMulti(layout=4){
 return {enabled:true,layout,external:false,global:makeValues(globalSpecs),parts:Array.from({length:4},(_,i)=>({
  mode:0,length:8,settings:{...makeValues(partSpecs),0:layout===8?0:i,1:layout===8?36+i*2:0,2:layout===8?36+i*2:127},steps:Array.from({length:128},(_,n)=>n%2?96:128)
 }))}
}
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
const valid=(obj,specs)=>!!obj&&specs.every(({address,min,max})=>int(obj[address],min,max))
export function validMulti(y){
 if(y?.mpe!==undefined&&(!Array.isArray(y.mpe)||y.mpe.length!==5||![48,24,3,2,500].every((max,i)=>int(y.mpe[i],0,max))||y.layout!==0||y.parts?.[0]?.mode!==0))return false
 if(y?.intervals!==undefined){
  const k=y.intervals
  if(!Array.isArray(k)||k.length>7||new Set(k).size!==k.length||!k.every(n=>int(n,1,12)))return false
 }
 return y&&[undefined,1].includes(y.handoff)&&typeof y.enabled==='boolean'&&typeof y.external==='boolean'&&int(y.layout,0,10)&&valid(y.global,globalSpecs)&&
 Array.isArray(y.parts)&&y.parts.length===4&&y.parts.every(x=>x&&typeof x==='object')&&y.parts.every(({mode,length,settings:s,steps})=>
  int(mode,0,2)&&int(length,1,64)&&valid(s,partSpecs)&&s[1]<=s[2]&&s[3]<=s[4]&&
  Array.isArray(steps)&&steps.length===128&&steps.every((v,i)=>int(v,0,i%2?255:129)))
}
export function valueOf(y,j,address){
 const p=y.parts[j],v=p.settings[address],poly=isPoly(y.layout,j)
 if(address===16)return poly?v:0
 if(address===31)return v>6?v-6+128:v
 if(address===50)return p.mode===1?v:0
 if(address===51)return !poly&&v===5?0:v
 if(y.layout===8&&address===2)return p.settings[1]
 return v
}
export const noteName=n=>n===128?'Rest':n===129?'Tie':['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1)
export const shortName=n=>n===128?'–':n===129?'~':noteName(n)
export const outputLane=i=>i<4?22+i:i
