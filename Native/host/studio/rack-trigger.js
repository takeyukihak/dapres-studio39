// D’APRÈS / Peaks and Branches patch adapters. Signals are signed volts
// after the rack has summed every cable, including any cancelling pair.
import {branchesBus} from './branches-panel.js'
import {peaksBus} from './peaks.js'

export function triggerPorts(p,input,output){
 if(p.id==='peaks'){
  input('peaks:0','Trig 1',12,'gate')
  input('peaks:1','Trig 2',15,'gate')
 }else if(p.id==='branches'){
  input('branches:0','Gate I',3,'gate')
  input('branches:1','Probability I',4,'cv')
  input('branches:2','Gate II',10,'gate')
  input('branches:3','Probability II',11,'cv')
 }
}

function state(s){
 return s.triggerRack??={
  pins:[null,null,null,null],mask:0
 }
}
export function triggerSend(s,num,bus){
 const r=state(s)
 return ()=>{r.pins[num]=bus;r.mask|=1<<num}
}
export function triggerPrepare(s){
 if(s.id==='branches'||s.id==='peaks')state(s).mask=0
}

export function triggerApply(s){
 const r=s.triggerRack
 if(!r)return
 if(s.id==='branches'){
  for(let k=0;k<4;k++)if(r.mask&(1<<k))branchesBus(s,k,r.pins[k])
  return
 }
 for(let j=0;j<2;j++)if(r.mask&(1<<j))peaksBus(s,j,r.pins[j])
}
export function triggerRestore(){}
