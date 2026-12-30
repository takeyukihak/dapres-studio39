import {gridSaveCounter} from './grid-memory.js'
// D’APRÈS. Panel behaviour after Émilie Gillet's Grids, GPL-3.0-or-later.
// The active-low latch is clocked once per ten nominal 8 kHz interrupts.
const menu=new WeakMap()
const keys=['gridCoord0','gridCoord1','gridCoord2','density0','density1','density2','bpm']
const names=['Pattern','Output','Chaos knob','Clock','Button','Hat control','Tempo']
const parameter=[6,5,7,2,3,4]
const dial=[0,1,3]
const adc=v=>255-Math.min(255,Math.max(0,Math.trunc(Math.fround(Math.fround(v)*255))))
const read=(p,i)=>i<3?p.mode&&p.extras[4]?(p.extras[5+i]-1)*8/255:p.v[dial[i]]:
 i<6?p.extras[0]?p.extras[i-2]:p.v[2]:p.bpm
const byte=(i,v)=>i===6?Math.max(0,Math.min(255,Math.ceil((v-20)*256/220))):adc(v)
export const gridSettings=p=>menu.get(p)
export const gridGuide='Hold for 0.64 s to enter settings. Move a dial by at least 33 ADC counts. Hold again to exit.'
export const holdMs=507*10/8
export class GridSwitch{
 constructor(){this.level=255;this.ticks=0}
 poll(down){
  this.level=(this.level<<1|+!down)&255
  if(this.level===254){this.ticks=0;return 1}
  if(!this.level&&++this.ticks===500)return 2
  return 0
 }
}
export class GridSettings{
 constructor(p,action){
  this.p=p;this.action=action;this.page=1
  this.values=keys.map((k,i)=>read(p,i))
  this.input=Uint8Array.from([...this.values.map((v,i)=>byte(i,v)),0])
  this.anchor=this.input.slice()
  this.dirty=0
 }
 scan(input){
  const p=this.p,e=p.extras
  for(let i=0;i<8;i++){
   const v=input[i]
   if(Math.abs(v-this.anchor[i])<=32)continue
   this.anchor[i]=v
   if(i>=6)continue
   this.page=parameter[i]
   const high=+(v<128)
   switch(i){
    case 0:p.mode=1-high;break
    case 1:e[8]=high;break
    case 2:e[9]=high;break
    case 3:e[11]=Math.min(2,(255-v)>>6);this.action('resolution');break
    case 4:e[14]=1-high;if(!high)this.action('unlock');break
    case 5:e[10]=high;break
   }
  }
 }
 write(i,value){
  this.values[i]=value;this.dirty|=1<<i
  this.input[i]=byte(i,value)
  this.scan(this.input)
 }
 leave(){
  gridSaveCounter(this.p)
  const p=this.p,e=p.extras
  for(let i=0;i<7;i++)if(this.dirty&1<<i){
   const x=this.values[i]
   if(i<3){
    if(p.mode&&e[4])e[5+i]=1+((255-this.input[i])>>3)
    else p.v[dial[i]]=x
   }else if(i<6){
    if(!e[0]){e[0]=1;e[1]=e[2]=e[3]=p.v[2]}
    e[i-2]=x
   }else p.bpm=x
  }
 }
 get mask(){
  const e=this.p.extras,n=this.page
  if(n===2)return 1|8>>e[11]
  return [0,0,0,!e[14],e[10],e[8],!this.p.mode,e[9]][n]?15:1
 }
 caption(n=this.page){
  const e=this.p.extras
  return ['','Move a dial',[4,8,24][e[11]]+' PPQN',e[14]?'Reset':'Tap tempo',e[10]?'Swing':'Chaos',
   e[8]?'Gate':'Trigger',this.p.mode?'Euclidean':'Drum map',e[9]?'Clock out':'Accents / resets'][n]
 }
}
export function gridBinding(p,k){
 const s=menu.get(p),i=keys.indexOf(k)
 if(!s||i<0)return null
 const tempo=i===6
 return {
  min:tempo?42:0,max:tempo?198:1,step:tempo?1:.001,
  read:()=>s.values[i],write:v=>s.write(i,v),
  format:v=>tempo?v+' BPM':s.caption(parameter[i])+' · '+(255-adc(v)),
  detail:(tempo?'Tempo takes effect on exit.':names[i]+' · Move more than 32 counts from the last accepted position.')+' Hold the button again to exit.'
 }
}
export function attachGridSettings(el,get,action,commit,select,rack=false){
 let press=null,job=0,until=-1
 const clock=()=>performance.now()
 function sync(){
  const p=get(),s=menu.get(p),name=s?'Settings · '+s.caption():p.extras[14]?'Reset pattern':'Tap tempo'
  if(s)s.action=action
  el.title=name+' · '+gridGuide;el.setAttribute('aria-label',name)
  el.setAttribute('aria-description',gridGuide)
  el.classList.toggle(rack?'rp-on':'on',!!s||!!press)
 }
 function scan(){
  if(!press)return
  const {p,button}=press
  if(el.isConnected===false||globalThis.document?.hidden||get()!==p){cancel();return}
  const n=Math.min(507,Math.floor((clock()-press.time)*.8))
  while(press.done<n){
   press.done++
   if(button.poll(true)!==2)continue
   const s=menu.get(p)
   if(s){s.leave();menu.delete(p)}
   else menu.set(p,new GridSettings(p,action))
   sync();commit();return
  }
  if(n<507)job=setTimeout(scan,Math.max(1,Math.ceil(holdMs-clock()+press.time)))
 }
 function begin(id){
  if(press)return
  select?.()
  const p=get(),button=new GridSwitch()
  press={button,p,id,time:clock(),done:1}
  if(button.poll(true)===1&&!menu.has(p))action('button')
  job=setTimeout(scan,Math.ceil(holdMs))
  sync()
 }
 function cancel(){
  clearTimeout(job);job=0;press=null
 }
 function release(id,abort=false){
  if(!press||press.id!==id)return
  clearTimeout(job)
  if(!abort)scan()
  cancel();until=clock()+300;sync()
 }
 el.style.touchAction='none';el.style.webkitTouchCallout='none'
 el.onpointerdown=e=>{if(e.button===0&&!press){el.setPointerCapture(e.pointerId);begin(e.pointerId)}}
 el.onpointerup=e=>release(e.pointerId)
 el.onpointercancel=el.onlostpointercapture=e=>release(e.pointerId,true)
 el.oncontextmenu=e=>e.preventDefault()
 el.onclick=e=>{
  if(e?.detail>0||press||clock()<until)return
  select?.();if(!menu.has(get()))action('button')
 }
 el.onkeydown=e=>{
  if(![' ','Enter'].includes(e.key))return
  e.preventDefault();e.stopPropagation();if(!e.repeat)begin(e.key)
 }
 el.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();release(e.key)}}
 el.onblur=()=>{if(typeof press?.id==='string')release(press.id,true)}
 return {sync,cancel}
}
