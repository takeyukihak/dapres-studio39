import {ranges} from './plaits-front.js'
// Channel indices match the firmware's CvAdcChannel enumeration.
export const plaitsNames=['Model','V/oct','FM','Harmonics','Timbre','Morph','Trigger','Level']
const source='Auto|Open|DC|Left|Right|Gate|Strike|LFO|Noise'
const range=['Studio note',...ranges].join('|')
// Slot 6 belongs to the saved panel only. The worklet replaces its copy
// with the live input flag before passing controls to Voice.
export const plaitsSpecs=[
 [6,'Model buttons',0,'All 24|Two banks|All 24 · mono LEDs|Two banks · mono LEDs'],
 [26,'Pot response',1,'Direct|Firmware|Power-on|Direct · probe|Firmware · probe|Power-on · probe'],
 [23,'Frequency range',0,range],[24,'Frequency',.5],[25,'Fine tune',.5],
 [1,'Excitation',0,'Trigger|Free|Level|Trigger + level'],[2,'Level',1],
 [0,'LPG colour',.6],[3,'FM depth',0,null,-1],[4,'Timbre depth',0,null,-1],[5,'Morph depth',0,null,-1],
 ...plaitsNames.flatMap((name,j)=>[[7+j,name+' input',0,source],[15+j,name+' · DC',0,null,-10000,10000]]),
 [27,'LFO rate',.5]
]
export function plaitsVisible(p,i){
 const e=p.extras
 if(i===1)return e[13]===0||e[14]===0
 if(i===2)return e[14]===0&&e[1]>=2
 if(i>=15&&i<=22)return e[i-8]===2
 if(i===24)return !!e[23]
 if(i===25)return e[23]===10
 if(i===27)return e.slice(7,15).includes(7)
 return true
}
const signed=(v,n=2)=>(v>0?'+':'')+v.toFixed(n)
export function plaitsDisplay(p,i){
 const e=p.extras,v=e[i]
 if(i>=15&&i<=22)return signed(v*.001,3)+' V'
 if(i===25)return signed((v-.5)*14)+' st'
 if(i===24){
  const t=2*v-1
  if(e[23]===1)return (440*2**((-48.37+60*t-69)/12)).toPrecision(3)+' Hz'
  if(e[23]===10)return signed(Math.min(8,Math.floor(9*v))-4,0)+' oct'
  if(e[23]===11)return signed(t*48)+' st'
  return signed(t*7)+' st'
 }
 if(i===27)return (.025*2**(10*v)).toPrecision(3)+' Hz'
 if(i>=3&&i<=5)return signed(v*100,0)+'%'
 if(i===0||i===2)return Math.round(v*100)+'%'
 return ''
}
