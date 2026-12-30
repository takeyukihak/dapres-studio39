// Tides 2018 normal display. See tides2/ui.cc and tides2-display-notes.txt.
import {tide2Desk,tide2PageDuty} from './tides2-calibration.js'
const palette=[0x00ff00,0xffff00,0xff0000,0]
export function tide2Index(p,slot){
 // The host orders the three menus differently from the firmware.
 if(slot===3)return 2-p.extras[7]
 if(slot===7)return (1+p.extras[0])%3
 if(slot===4)return (2+p.mode+3)%4
 return 3
}
export function tide2Color(index,accessible,ms){
 if(!accessible||index===1||index===3)return palette[index]
 if(index===2)return (ms&15)===0?palette[2]:0
 const u=(ms>>5)&31,triangle=u<16?u:31-u
 return (ms&15)<4+(triangle>>2)?palette[0]:0
}
// Mean PWM command over one complete, aligned 16 ms cycle. Each pair
// occupies red * 32 + green, with counts in 0..16 for each channel.
export function tide2Duty(index,accessible,ms){
 let sum=0
 const start=ms&~15
 for(let j=0;j<16;j++){
  const command=tide2Color(index,accessible,start+j)
  if(command&0xff0000)sum+=32
  if(command&0xff00)sum++
 }
 return sum
}
// Translate linear on-time to an sRGB approximation. Avoid flashing the
// raw pulses on a display that cannot resolve a 1 kHz LED driver.
const light=Array.from({length:17},(_,j)=>j?Math.round(255*(1.055*(j/16)**(1/2.4)-.055)):0)
const colors=new Map()
for(let i=0;i<4;i++)for(const on of [false,true])for(let t=0;t<512;t+=128){
 const d=tide2Duty(i,on,t)
 colors.set(d,d?'rgb('+light[d>>5]+','+light[d&31]+',0)':'#363839')
}
const menus=['Phases','Frequency','Gates','Amplitude']
const status=p=>p.tides2Display===1?'Accessible LEDs':'Standard LEDs'
export const tide2Hint=p=>status(p)+'. Press for the next output. Hold 1.2 s to toggle the Shift-at-startup display setting.'
// Studio shortcut for the power-on gesture. It leaves the running DSP
// intact. Only the explicit switch action changes the saved preference.
export function attachTides2Display(get,piece,commit,select,rack=false,parent=null){
 const output=piece(5)
 const leds=[3,7,4].map(slot=>({slot,el:piece(slot),last:-1}))
 const now=()=>Math.floor(performance.now())
 let desk,p=get(),boot=now(),timer=0,hold=0,pending=null,suppress=-1
 function cancel(){
  clearTimeout(timer);clearTimeout(hold)
  timer=hold=0;pending=null
 }
 function paint(){
  clearTimeout(timer);timer=0
  const ms=now()-boot,on=p.tides2Display===1
  const calibrating=desk?.page===2||desk?.page===3
  let animate=calibrating
  for(const led of leds){
   const i=tide2Index(p,led.slot),duty=tide2PageDuty(led.slot,desk?.page,ms)??tide2Duty(i,on,ms)
   if(on&&i===0)animate=true
   if(led.last===duty)continue
   const el=led.el,ink=colors.get(duty)
   if(rack)el.children[0].style.backgroundColor=ink
   else el.style.setProperty('--led',ink)
   el.style.opacity=duty?1:.62
   led.last=duty
  }
  if(animate&&commit){
   // The green duty changes at most once every 128 ms.
   timer=setTimeout(()=>{
    timer=0
    if(get()===p&&output.isConnected!==false)paint()
   },calibrating?256-(ms&255):128-(ms&127))
   timer.unref?.()
  }
 }
 function sync(){
  if(p!==get()){cancel();p=get();boot=now();suppress=-1}
  desk?.sync()
  const message=desk?.page?'V/oct calibration. Use the calibration desk to cancel.':tide2Hint(p)
  output.title='Output · '+menus[p.mode]+' · '+message
  output.setAttribute('aria-description',message)
  paint()
 }
 if(!commit)return {sync,cancel}
 const valid=()=>p===get()&&output.isConnected!==false
 function access(){
  if(!pending||pending.done||!valid())return
  pending.done=true;boot=now()
  if(p.tides2Display===1)delete p.tides2Display
  else p.tides2Display=1
  commit(status(p))
 }
 function begin(id){
  if(pending||!valid())return
  pending={id,at:now(),done:false}
  select?.()
  hold=setTimeout(access,1208)
 }
 function end(id,abort=false){
  if(!pending||pending.id!==id)return
  clearTimeout(hold);hold=0
  if(!abort&&now()-pending.at>=1208)access()
  const tap=!abort&&!pending.done&&valid()
  pending=null;suppress=now()+350
  if(tap){
   p.mode=(p.mode+1)%4
   commit('Output · '+menus[p.mode])
  }
 }
 output.style.touchAction='none';output.style.webkitTouchCallout='none'
 output.onpointerdown=e=>{
  if(e.button!==0||pending)return
  output.setPointerCapture(e.pointerId);begin(e.pointerId)
 }
 output.onpointerup=e=>end(e.pointerId)
 output.onlostpointercapture=output.onpointercancel=e=>end(e.pointerId,true)
 output.oncontextmenu=e=>e.preventDefault()
 const key=e=>e.key===' '||e.key==='Enter'
 output.onkeydown=e=>{
  if(!key(e))return
  e.preventDefault();e.stopPropagation()
  if(!e.repeat)begin(e.key)
 }
 output.onkeyup=e=>{
  if(!key(e))return
  e.preventDefault();e.stopPropagation();end(e.key)
 }
 const blur=output.onblur
 output.onblur=e=>{if(pending)end(pending.id,true);blur?.call(output,e)}
 output.onclick=e=>{
  if(e?.detail>0||pending||now()<suppress)return
  begin('tap');end('tap');suppress=-1
 }
 if(parent)desk=tide2Desk(parent,get,piece,commit,cancel,sync)
 return {sync,cancel(){cancel();desk?.remove()}}
}
