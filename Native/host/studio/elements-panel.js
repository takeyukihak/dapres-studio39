// Slots 0 to 10 are unchanged. The three timbre knobs are absolute at the
// original Exciter setting (.48). Exciter movement offsets the entire group.
export const elementsNames=['V/oct','FM','Gate','Strength','Blow in','Strike in','Bow timbre','Flow','Blow timbre','Mallet','Strike timbre','Damping','Geometry','Position','Brightness','Space']
import {inputAge} from './elements-adc.js'
const sources='Auto|Open|DC|Left|Right|Gate|Strike|LFO|Noise'
export const elementsSpec=[
 [28,'Control response',1,'Studio 13|Firmware|Power-on|Firmware · ADC scan|Power-on · ADC scan'],
 [29,'Instrument seed',0,null,0,65535],
 [62,'Bypass',0,'Off|On'],[63,'Play switch',0,'Gate jack only|Add Studio gate'],
 [0,'Resonator',0,'Modal|String|Strings|Ominous|Ominous · Studio 10'],
 [1,'Position',.37],[2,'Space',.28],[3,'Strike type',.45],[4,'Blow type',.4],
 [5,'Envelope',1],[6,'Signature',0],[7,'Strength',.86],
 [8,'Bow level',.7],[9,'Blow level',.75],[10,'Strike level',.9],
 [11,'Bow timbre',.48],[12,'Blow timbre',.48],[13,'Strike timbre',.48],
 [14,'Fine tune',0,null,-1],
 [26,'Modulation source',1,'Off|Sine LFO|Gate|Left|Right|Split L/R|+5 V'],
 [27,'LFO rate',.5],
 [15,'FM depth',0,null,-1],
 [16,'Bow timbre CV',0,null,-1],[17,'Flow CV',0,null,-1],
 [18,'Blow timbre CV',0,null,-1],[19,'Mallet CV',0,null,-1],
 [20,'Strike timbre CV',0,null,-1],[21,'Damping CV',0,null,-1],
 [22,'Geometry CV',0,null,-1],[23,'Position CV',0,null,-1],
 [24,'Brightness CV',0,null,-1],[25,'Space CV',0,null,-1],
 ...elementsNames.flatMap((name,j)=>[[30+j,name+' source',0,sources],[46+j,name+' · DC',0,null,-10000,10000]])
]

export function elementsVisible(p,i){
 const e=p.extras
 if(!e[28])return i<=28
 if(i===6)return !e[29]
 if(i===7)return !e[33]
 if(i===27)return e[26]===1||e.slice(30,46).includes(7)
 if(i>=46&&i<=61)return e[i-16]===2
 return true
}
export function elementsDisplay(p,i){
 const v=p.extras[i]
 if(p.extras[28]>=3){
  if(i===28)return '13 CV · 2 kHz'
  if(i>=30&&i<=45)return inputAge(i-30)
 }
 if(i>=46&&i<=61)return (v>0?'+':'')+(v*.001).toFixed(3)+' V'
 if(i===27)return (2**(v*8-4)).toPrecision(3)+' Hz'
 if(i===29&&!v)return 'Manual'
 if(i===14)return (v>0?'+':'')+(v*Math.abs(v)*2).toFixed(2)+' st'
 return ''
}
