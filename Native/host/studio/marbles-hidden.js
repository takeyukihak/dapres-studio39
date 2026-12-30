// Adapted from Émilie Gillet's Marbles, MIT. See ../DSP-notices.txt.
// marbles/cv_reader_channel.h and Ui::UpdateHiddenParameters in ui.cc.
// Switch dispatch and ADC timelines are separate. This host bridge only
// models the pot branch. Rack and Studio keep their existing CV routing.
import {divider,rateFor,panelLabel} from './marbles-panel.js'
const f=Math.fround
const bounded=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
const maps=new WeakMap()
export const controls=[
 // CAD, switch, secondary, name, physical range, offset, hysteresis
 [7,10,26,'Y divider',120,-60,.001],
 [14,9,5,'Pulse width',1.05,-.025,0],
 [19,9,6,'Width variation',1,0,0],
 [8,10,16,'Y spread',1,0,.01],
 [15,10,17,'Y bias',1,0,.02],
 [20,10,18,'Y steps',1,0,.02]
]
export const adc=v=>Math.round(bounded(v)*4095)/4096
export const tAfter=(v,long)=>long?(v<3?v+3:v):v>=3?v-3:(v+1)%3
export const memoryAfter=(v,long)=>v===2?0:long?2:v===1?0:1
export class MarblesDial{
 constructor(j,a,b=0){
  const [slot,key,field,label,mul,add,hysteresis]=controls[j]
  Object.assign(this,{j,key,slot,field,label})
  this.h=f(hysteresis)
  this.scale=f(f(mul)+2*this.h);this.offset=f(f(add)-this.h)
  this.filtered=this.stored=this.previous=this.last=this.raw=f(bounded(f(f(a-this.offset)/this.scale)))
  this.main=this.hold=f(a);this.code=b;this.state=0
 }
 tick(pressed){
  this.filtered=f(this.filtered+f(f(.01)*f(this.raw-this.filtered)))
  const v=this.filtered,delta=f(v-this.previous)
  if(!this.state)this.previous=this.stored=v
  else if(this.state===2&&Math.abs(delta)>f(.01)){
   const ratio=delta>0?
    f(f(f(1.001)-this.stored)/f(f(1.001)-this.previous)):
    f(f(f(.001)+this.stored)/f(f(.001)+this.previous))
   this.stored=bounded(f(this.stored+f(bounded(ratio,f(.1),10)*delta)))
   if(Math.abs(f(this.stored-v))<f(.01))this.state=0
   this.previous=v
  }
  const input=f(f(this.stored*this.scale)+this.offset)
  const error=f(input-this.hold)
  if(error>this.h)this.hold=f(input-this.h)
  else if(error<-this.h)this.hold=f(input+this.h)
  this.main=this.j===0?bounded(this.hold,-120,120):bounded(this.hold)
  if(Math.abs(f(v-this.last))>=f(.008)){
   this.last=v
   if(pressed){
    this.code=Math.trunc(f(v*255))
    this.state=1
    return true
   }
  }
  return false
 }
 unlock(){
  if(this.state===1){this.previous=this.filtered;this.state=2}
 }
}
function primary(p,j){
 return j===0?rateFor(p):j===1?p.v[0]:j===2?p.extras[7]:j===3?p.v[1]:p.extras[j-3]
}
function storeMain(p,j,v){
 if(j===0){
  if(p.extras[24])p.extras[25]=bounded((v+60)/120)
  else p.bpm=bounded(Math.round((p.extras[22]?120:60)*2**(v/12)),42,198)
 }else if(j===1)p.v[0]=v
 else if(j===2)p.extras[7]=v
 else if(j===3)p.v[1]=v
 else p.extras[j-3]=v
}
const fieldOf=(p,j)=>!j&&!p.extras[24]?11:controls[j][2]
export const onPanel=p=>p.id==='marbles'
export function getDial(p,j){
 const d=maps.get(p)?.[j]
 if(!d)return
 if(d.law!==p.extras[24]||primary(p,j)!==d.expected||p.extras[fieldOf(p,j)]!==d.secondary){
  maps.get(p)[j]=null;return
 }
 return d
}
export function engage(p,j,ms){
 if(!maps.has(p))maps.set(p,new Array(6).fill(null))
 const old=getDial(p,j)
 if(old)return old
 const main=primary(p,j),secondary=p.extras[fieldOf(p,j)]
 const d=new MarblesDial(j,main,Math.trunc(f(f(secondary)*(p.extras[24]?255:256))))
 Object.assign(d,{law:p.extras[24],expected:main,secondary,time:Math.floor(ms*6.4)})
 maps.get(p)[j]=d
 return d
}
export function scan(p,d,ms,pressed){
 if(getDial(p,d.j)!==d)return false
 const end=Math.floor(ms*6.4)
 if(end<=d.time)return false
 let n=Math.min(16384,end-d.time),event=false
 d.time=end
 const last=d.filtered,old=d.state
 while(n-->0){
  const before=d.filtered
  if(d.tick(pressed))event=true
  if(before===d.filtered)break
 }
 if(last===d.filtered&&d.state===old&&!event)return false
 const j=d.j
 storeMain(p,j,d.main)
 d.expected=primary(p,j)
 if(event){
  // A point inside each 8-bit bin survives round trips through Panel
  // and its byte conversion, including small fractional values.
  const u=Math.min(1,(d.code+.5)/255)
  const v=d.law?u:!j?divider(u):d.code/256
  p.extras[fieldOf(p,j)]=d.secondary=v
 }
 return true
}
export function remove(p,j){const t=maps.get(p);if(t)t[j]=null}
export function readout(p,d){
 if(d.state===1){
  if(!d.j)return d.law?panelLabel(26,d.secondary):'÷ '+p.extras[11]
  return d.code+' / 256'
 }
 return d.j?(100*d.main).toFixed(1)+'%':d.law?panelLabel(25,p.extras[25]):p.bpm+' bpm'
}
