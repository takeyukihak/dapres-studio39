// Switch timing, mode/range counters and virtual CV calibration adapted
// from tides/ui.cc and cv_scaler.cc. Copyright 2013 Emilie Gillet (MIT).
// No device writes. Only a completed pair of measurements enters a patch.
import {exitPlotter} from './tides-plot.js'
const memory=new WeakMap()
const red='#fe021e',green='#75d689',yellow='#f5ed59'
const names=['Looping','Attack release','Attack decay']
const ranges=['High','Medium','Low']
const boot=p=>({mode:(p.mode+1)%3,range:2-p.extras[0],phase:0})
function state(p){
 if(!memory.has(p))memory.set(p,boot(p))
 const s=memory.get(p)
 const test=p.extras[10]===4
 if(!p.extras[10]||p.extras[16]||test)s.phase=0
 if(!test)s.keys=0
 if(test!==s.test){s.adc=null;s.test=test}
 if(!p.extras[10])s.adc=null
 return s
}
const middle=c=>c%4===3?1:c%4
const quant=x=>Math.min(65520,Math.max(0,x))&~15
function settled(p){
 const e=p.extras
 return [quant(65536*(1-e[5])),quant(20653+(60-p.note-60*e[12])*(128*32768/9387)),
  quant(33100-(e[11]*5+3.3/34)*(.2*65536/3.3)),+(e[2]===1||e[2]===2)]
}
export function tidesRead(p,values,at=0){
 if(!values||p.id!=='tides')return
 const s=state(p)
 if(s.test!==!!(values[at+3]&256))return
 s.adc??=new Int32Array(4)
 for(let i=0;i<4;i++)s.adc[i]=values[at+i]
}
// Only delivered audio may supply filtered values. A detached or
// suspended processor leaves no usable calibration sample behind.
export function tideStopped(p){
 if(p?.id==='tides'){const s=state(p);s.adc=null;s.keys=0}
}
export function tideClockCable(p,connected){
 if(p?.id==='tides')state(p).plug=!!connected
}
export function tideState(p){return state(p).phase}
// Capture is a volatile front-panel state. A patch on disk can never
// restart with its VCA forced open. Pass this flag only to a live renderer.
export function tideLive(p){
 if(p?.id!=='tides')return p
 const s=state(p)
 return s.test&&s.keys?{...p,tidesKeys:s.keys}:s.phase?{...p,tidesCapture:true}:p
}
export function tideReset(p){
 delete p.tidesTrim
 const s=state(p);s.phase=0;s.adc=null
}
export function tideLamp(p,slot,level=0,ms=performance.now()){
 const s=state(p),e=p.extras
 if(s.test){
  const code=(s.adc?.[3]||0)&3
  return [code?5:0,code===3?yellow:code===2?green:red]
 }
 if(e[10]&&e[16])return [5,red]
 if(s.phase)return [5,s.phase===1?yellow:green]
 if(slot===3)return [p.mode?5:0,p.mode===1?red:green]
 if(slot===4)return [level*5,level<0?red:green]
 const sync=e[10]&&(e[2]===0?(s.adc?.[3]??s.plug):e[2]!==3)
 if(sync&&(Math.floor(ms)&128))return [0,red]
 return [e[0]===1?sync?1:0:5,e[0]===0?red:green]
}
export function tideAction(p,key,duration){
 const e=p.extras,s=state(p),mode=key==='mode',held=duration>1000
 if(s.test)return 'Factory test · hold during playback to check the contact.'
 if(exitPlotter(p,key))return 'Plotter off · Generator restored'
 if(!e[10]){
  if(mode)p.mode=(p.mode+1)%3
  else e[0]=(e[0]+1)%3
  return mode?names[p.mode]:ranges[e[0]]
 }
 const raw=s.adc||settled(p)
 if(!s.adc&&e[2]===0&&s.plug)raw[3]=1
 if(s.phase===1){
  s.firstHold=held
  if(!mode){s.phase=0;return 'Calibration cancelled'}
  s.c2=raw[1];s.phase=2
  return 'C4 · Studio note 72. Press Mode to capture or Range to cancel.'
 }
 if(s.phase===2){
  s.phase=0
  if(!mode){
   if(s.firstHold&&held){e[16]=1;return 'Plotter · X/Y jacks only'}
   return 'Calibration cancelled'
  }
  const delta=raw[1]-s.c2
  const scale=delta?Math.trunc(100663296/delta):p.tidesTrim?.[2]??-9387
  // Refuse ill-conditioned pairs which would overflow the original
  // signed 32-bit multiply at full-scale ADC input.
  if(Math.abs(scale)>24000)return 'Pitch points too close. Previous calibration kept.'
  p.tidesTrim=[raw[0],(s.c2+raw[1])>>1,scale,raw[2],Math.trunc(scale*27/20)]
  return 'Virtual calibration saved · Restore in Panel'
 }
 if(mode){
  if(held&&raw[0]>=49152){
   s.phase=1
   return 'C2 · VCA fully open. Set note 48. Mode captures, Range cancels.'
  }
  if(middle(s.mode)!==(p.mode+1)%3)s.mode=(p.mode+1)%3
  s.mode=(s.mode+1)&255
  p.mode=(middle(s.mode)+2)%3
  return names[p.mode]
 }
 if(held){
  const sync=e[2]===0?raw[3]:e[2]!==3
  if(sync){s.clock=e[2]||2;e[2]=3}
  else e[2]=s.clock||2
  return e[2]===3?'Sync off':e[2]===1?'Sync · Tempo':'Sync · External'
 }
 if(middle(s.range)!==2-e[0])s.range=2-e[0]
 s.range=(s.range+1)&255;e[0]=2-middle(s.range)
 return 'Range · '+ranges[e[0]]
}
// Active-low 8-bit switch history. Each scan advances the UI clock by
// one millisecond. The firmware calls the release handler while held
// and clears the timestamp so the eventual release does not repeat it.
export class TideContact{
 constructor(){this.bits=255;this.start=0}
 scan(low,t){
  this.bits=((this.bits<<1)|+!low)&255
  if(this.bits===128)this.start=t
  if(!this.start)return
  const dt=(t-this.start)>>>0
  if((!this.bits&&dt>1000)||this.bits===127){
   this.start=0;return this.bits?dt+1:dt
  }
 }
}
export function attachTideButton(el,key,get,commit,now=()=>performance.now()){
 if(key!=='mode'&&key!=='e0')return
 const originalDown=el.onpointerdown,originalKey=el.onkeydown,originalBlur=el.onblur
 let press,alarm
 const valid=p=>p===get()&&p?.id==='tides'&&el.isConnected!==false
 const win=el.ownerDocument?.defaultView
 const reset=()=>{
  win?.removeEventListener?.('blur',reset);clearTimeout(alarm)
  const h=press;press=null
  if(h?.mask){
   const s=state(h.p)
   s.keys&=~h.mask
   if(s.test&&h.p===get())commit('Factory test · contact released')
  }
 }
 function update(up){
  const h=press
  if(!h||!valid(h.p))return reset()
  if(h.mask||h.done){if(up)reset();return}
  const time=Math.min(1008,Math.max(0,Math.floor(now()-h.at)))
  for(;h.t<time+(up?7:0);){
   const duration=h.input.scan(h.t<time,++h.t)
   if(duration){
    h.done=true
    if(up)reset()
    commit(tideAction(h.p,key,duration))
    return
   }
  }
  if(up)reset()
  else alarm=setTimeout(()=>update(false),Math.max(1,1008-time))
 }
 function down(source){
  const p=get()
  if(press||!valid(p))return
  win?.addEventListener?.('blur',reset)
  press={source,at:now(),p,t:0,input:new TideContact()}
  const s=state(p)
  if(s.test){
   press.mask=key==='mode'?1:2
   s.keys|=press.mask
   commit('Factory test · '+(key==='mode'?'Mode':'Range')+' held')
   return
  }
  alarm=setTimeout(()=>update(false),1008)
 }
 el.setAttribute('aria-description',get()?.extras?.[10]===4?'Factory test. Hold during playback to test the contact.':key==='mode'?'Hold at Level zero for virtual calibration. This opens the VCA fully.':'Hold one second to switch clock sync.')
 el.oncontextmenu=e=>e.preventDefault()
 el.style.touchAction='none'
 el.onpointerdown=e=>{
  if(e.button!==0||press)return
  originalDown?.(e);el.setPointerCapture?.(e.pointerId);down(e.pointerId)
 }
 el.onpointerup=e=>{if(press&&e.pointerId===press.source)update(true)}
 el.onpointercancel=el.onlostpointercapture=e=>{if(press&&e.pointerId===press.source)reset()}
 el.onkeydown=e=>{
  if(e.key!==' '&&e.key!=='Enter')return originalKey?.(e)
  e.preventDefault();e.stopPropagation();if(!e.repeat)down(e.key)
 }
 el.onkeyup=e=>{if(press&&press.source===e.key){e.preventDefault();e.stopPropagation();update(true)}}
 el.onblur=e=>{if(typeof press?.source==='string')reset();originalBlur?.(e)}
 el.onclick=e=>{
  if(press||e?.detail>0||e?.pointerType)return
  const p=get()
  if(valid(p))commit(tideAction(p,key,64))
 }
}

const desks=new WeakMap()
export function tideDesk(root,p,commit){
 if(!root)return
 if(p?.id==='tides')state(p)
 root.hidden=p?.id!=='tides'||!p.extras[10]
 if(root.hidden){desks.delete(root);root.replaceChildren();return}
 let desk=desks.get(root)
 if(!desk||desk.p!==p){
  root.replaceChildren()
  const add=(tag,text)=>{
   const el=document.createElement(tag)
   if(tag==='button')el.type='button'
   el.textContent=text;root.append(el);return el
  }
  const mode=add('button','Mode'),range=add('button','Range'),restore=add('button','Restore calibration')
  const caption=add('output','')
  caption.setAttribute('aria-live','polite')
  desk={p,mode,range,restore,caption}
  desks.set(root,desk)
  function update(message){
   commit(message);tideDesk(root,p,commit)
   if(p.extras[10]!==4)caption.textContent=message
  }
  for(const [button,key] of [[mode,'mode'],[range,'e0']]){
   attachTideButton(button,key,()=>desks.get(root)?.p,update)
  }
  restore.onclick=()=>{tideReset(p);update('Factory coefficients restored')}
 }
 const e=p.extras,phase=state(p).phase
 if(e[10]===4){
  desk.restore.hidden=true
  desk.mode.textContent='Hold Mode';desk.range.textContent='Hold Range'
  for(const el of [desk.mode,desk.range])el.setAttribute('aria-description','Factory test. Hold during playback to test the contact.')
  desk.caption.textContent='Factory test · Full-scale jacks. Stereo muted. Set Trigger to Open and Clock to Free to isolate the switches. Select another signal path to leave.'
  return
 }
 desk.mode.setAttribute('aria-description','Hold at Level zero for virtual calibration. This opens the VCA fully.')
 desk.range.setAttribute('aria-description','Hold one second to switch clock sync.')
 desk.restore.hidden=!phase&&!p.tidesTrim
 desk.mode.textContent=phase?'Capture C'+phase*2:'Mode · '+names[p.mode]
 desk.range.textContent=phase?'Cancel':'Range · '+ranges[e[0]]
 desk.caption.textContent=e[16]?'Press either button to leave Plotter.':phase?'C'+phase*2+' · Studio note '+(phase===1?48:72)+'. Unpatch V/oct and FM. Set both offsets to zero.':'Hold Range for sync. Hold Mode at Level zero to calibrate. This opens the VCA fully.'
}
