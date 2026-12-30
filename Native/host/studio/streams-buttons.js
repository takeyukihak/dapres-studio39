// Streams switch events, after debounce. Adapted from Émilie Gillet's
// streams/ui.cc (MIT). Held contacts and display state remain per plate.
import {streamsNames,streamsPair} from './streams.js'
import {streamInk,streamLorenz,streamsColourPacket} from './streams-colours.js'

const states=new WeakMap()
const longTime=1000
const stamp=e=>Math.floor(e?.timeStamp>0?e.timeStamp:performance.now())
export function streamsLinked(p){
 return p.extras[0]?p.extras[0]>=2:p.mode<4||p.mode>=14
}
const firmware=p=>p.extras[13]===1
const meters=['Excite','VCA CV','Audio in','Output / GR']
function stopMeter(s){
 if(s.timer!=null)clearTimeout(s.timer)
 s.timer=null;s.mode=false;s.touch=null;s.pots=null
}
function state(p){
 if(!states.has(p))states.set(p,{down:[null,null],show:0,meter:p.extras[7],secret:0,firmware:firmware(p)})
 const s=states.get(p)
 if(s.meter!==p.extras[7]||s.firmware!==firmware(p)){
  stopMeter(s);s.secret=0;s.live=false;s.tag=null;s.meter=p.extras[7];s.firmware=firmware(p);s.show=0
 }
 return s
}
// Keep a separate nonzero counter for each actual set_function call.
// A cloned settings block may be posted repeatedly by either host. Replaying
// an unchanged counter must never reinitialize a running processor again.
function setFunctions(p,mask){
 if(!firmware(p)||!mask)return ''
 let tag=p.extras[14]>>>0
 for(let j=0;j<2;j++)if(mask&(1<<j)){
  const shift=12*j
  const value=((tag>>>shift)&4095)%4095+1
  tag=(tag&~(4095<<shift))|(value<<shift)
 }
 p.extras[14]=tag
 const code=streamsPair(p)[mask===2?1:0]
 const part=code===3||code===7?'detector':'function'
 return ' · '+(mask===1?'I':mask===2?'II':'I + II')+' '+part+' reset'
}
function reveal(p,i){
 const s=state(p),linked=streamsLinked(p)
 stopMeter(s)
 s.show|=linked?3:1<<i
 // A short release from live meters only reveals the function, but
 // Ui::Link still initializes the channel opposite the pressed button.
 return 'Firmware · '+(linked?'Linked':i?'II':'I')+' · '+streamsNames[streamsPair(p)[i]]+
  setFunctions(p,linked?2>>i:0)+' · Tap again to advance.'
}
// OnSwitchReleased encodes both Monitor and long I as 2.
// A mismatch discards the whole prefix, even if the new code is 0.
function handshake(s,code){
 s.secret=(s.secret&3)===code?s.secret+1:0
 if(s.secret!==16)return false
 s.secret=0
 return true
}
function releaseButton(p,i,long,notify,click,e){
 const s=state(p)
 if(s.firmware&&handshake(s,i|(long?2:0))){
  const linked=streamsLinked(p)
  convert(p)
  p.extras[0]=linked?(p.extras[0]||2):1
  p.extras[1]=p.extras[2]=9
  notify('Firmware · Lorenz'+setFunctions(p,3)+' · Meter restores levels.')
  return
 }
 if(long||s.show&(1<<i))notify(releaseMode(p,i,long))
 else if(s.firmware)notify(reveal(p,i))
 else click?.(e)
}
function meterTimer(p,s,el,get,notify){
 if(!s.mode)return
 if(s.timer!=null)clearTimeout(s.timer)
 s.timer=setTimeout(()=>{
  if(!state(p).mode)return
  stopMeter(s)
  if(el.isConnected!==false&&p===get()&&p.id==='streams'&&firmware(p))notify('Firmware · Live levels')
 },1001)
}
function displayMeter(el,get,notify){
 const p=get(),s=state(p)
 if(s.show){
  s.show=0;notify('Firmware · Live levels');return
 }
 if(s.mode)p.extras[7]=s.meter=(s.meter+1)%4
 s.mode=true
 s.touch=()=>meterTimer(p,s,el,get,notify)
 s.pots=Array.from({length:4},(_,i)=>potCode(p.v[i]))
 s.touch()
 notify('Firmware · Meter · '+meters[s.meter]+' · Tap again to advance.')
}
function convert(p){
 // Retain actual knob positions in the legacy linked compressor.
 if(!p.extras[0]&&p.mode<4){
  const [threshold,amount,attack,release]=p.v
  p.v[0]=attack;p.v[1]=threshold;p.v[2]=release;p.v[3]=amount
 }
}
export function streamsLink(p,first){
 const pair=streamsPair(p),link=!streamsLinked(p),s=state(p)
 convert(p)
 p.extras[0]=link?first+2:1
 for(let i=0;i<2;i++)p.extras[1+i]=pair[link?first:i]
 stopMeter(s);s.show=3
 if(firmware(p))return 'Firmware · '+(link?(first?'Link II':'Link I'):'Split')+
  ' · '+streamsNames[pair[first]]+setFunctions(p,link?2>>first:0)+' · Meter restores levels.'
 return (link?(first?'Link II':'Link I'):'Split')+' · '+streamsNames[pair[first]]+' · Meter returns to levels.'
}
function releaseMode(p,i,long){
 const pair=streamsPair(p),linked=streamsLinked(p),s=state(p),code=pair[i]
 const alternate=code>=4&&code<9
 const f=code<8?code%4:code===8?4:5
 const next=long?(alternate?0:4)+(f>3?0:f):alternate?4+(f+1)%5:f>=3?0:f+1
 convert(p)
 p.extras[0]=linked?(p.extras[0]||i+2):1
 for(let k=0;k<2;k++)p.extras[1+k]=linked||i===k?next:pair[k]
 stopMeter(s);s.show|=linked?3:1<<i
 if(firmware(p)){
  const mask=(linked?2>>i:0)|(!long||f>3?1<<i:0)
  return 'Firmware · '+(linked?'Linked':i?'II':'I')+' · '+streamsNames[next]+setFunctions(p,mask)+' · Meter restores levels.'
 }
 return (linked?'Linked':i?'II':'I')+' · '+streamsNames[next]+' · Meter returns to levels.'
}
// Signed compatibility API. The colour renderer below also handles the
// two simultaneous die values that a signed scalar cannot represent.
export function streamsLamp(p,j,ms=Math.floor(performance.now())){
 if(!states.has(p))return null
 const s=state(p),i=j&1
 if(s.mode)return ((i*4+(j>>1))>>1)===s.meter?-1:0
 if(!(s.show&(1<<i)))return null
 const code=streamsPair(p)[i]
 if(code===9)return null
 if(code!==8&&code%4!==(j>>1))return 0
 let level=255
 if(streamsLinked(p)){
  const phase=((ms>>1)+i*128)&255,t=phase<128?phase:255-phase
  const value=((t*224)>>7)+32
  level=(value*value)>>8
 }
 return (code>=4?-level:level)/255
}
// Ui::Poll tests 256 left-aligned counts (16 raw ADC counts). Also
// watch the knob itself, so a stopped editor can extend the preview.
const potCode=x=>Math.min(4095,Math.max(0,Math.floor(Math.fround(x)*4096)))
export function streamsDisplay(p,a,n=0,settingsOnly=false){
 if(!firmware(p)){
  if(states.has(p))state(p)
  return null
 }
 const s=state(p)
 if(!settingsOnly){
  s.live=streamsColourPacket(a,n)
  if(s.live){
   const data=s.packet??=new Uint32Array(8)
   for(let i=0;i<8;i++)data[i]=a[n+i]
   const tag=data[2]>>>16
   if(s.tag!=null&&s.tag!==tag)s.touch?.()
   s.tag=tag
  }
 }
 if(s.pots){
  let active=false
  for(let i=0;i<4;i++){
   const k=potCode(p.v[i])
   if(Math.abs(k-s.pots[i])>=16){s.pots[i]=k;active=true}
  }
  if(active)s.touch()
 }
 return s
}
// j is the CAD socket offset in interleaved order I, II. The packet
// is in firmware order, four LEDs of I followed by four of II.
export function streamsCommand(p,j,s){
 if(!s)return null
 const a=s.live?s.packet:null,side=j&1,k=j>>1,b=side*4
 const selection=streamsLamp(p,j,a?2*(a[3]>>>16):undefined)
 if(selection!=null)return selection<0?Math.round(-selection*255)<<8:Math.round(selection*255)
 if(!a)return null
 if(s.show&(1<<side)){
  // Wait for an actual Lorenz measurement after a function change.
  if(((a[6]>>>(16+4*side))&15)!==9)return 0
  return streamLorenz(a[b]>>>16,a[b+1]>>>16,k)
 }
 return a[b+k]&65535
}
export function streamsInk(p,j,s){
 const word=streamsCommand(p,j,s)
 return word==null?null:streamInk(word)
}
export function attachStreamsButton(el,key,get,notify){
 if(key==='e7'){
  const click=el.onclick,down=el.onpointerdown,kd=el.onkeydown,up=el.onpointerup,ku=el.onkeyup
  let contact=null
  const press=id=>{
   if(contact&&contact.p===get())return
   contact={id,p:get()}
   displayMeter(el,get,notify)
  }
  const end=id=>{
   const c=contact
   if(!c||c.id!==id)return
   contact=null
   if(c.p!==get()||!firmware(c.p))return
   const s=state(c.p)
   handshake(s,2)
   meterTimer(c.p,s,el,get,notify)
  }
  for(const event of ['onpointercancel','onlostpointercapture','onblur']){
   const previous=el[event]
   el[event]=e=>{
    previous?.(e)
    if(event==='onblur'?typeof contact?.id==='string':contact?.id===e?.pointerId)contact=null
   }
  }
  el.onpointerup=e=>{up?.(e);end(e.pointerId)}
  el.onkeyup=e=>{ku?.(e);end(e.key)}
  el.onpointerdown=e=>{
   down?.(e)
   if(e.button===0&&firmware(get())){el.setPointerCapture(e.pointerId);press(e.pointerId)}
  }
  el.onkeydown=e=>{
   if(!firmware(get())||![' ','Enter'].includes(e.key))return kd?.(e)
   e.preventDefault();e.stopPropagation()
   if(!e.repeat)press(e.key)
  }
  el.onclick=e=>{
   const s=state(get())
   if(s.firmware){
    if(!contact&&!(e?.detail>0||e?.pointerId>=0)){press('click');end('click')}
    return
   }
   if(!s.show)return click?.(e)
   s.show=0
   notify('Meter · Live levels')
  }
  return
 }
 if(!/^streamFn[01]$/.test(key))return
 const i=+key.at(-1),down=el.onpointerdown,click=el.onclick,
  kd=el.onkeydown,ku=el.onkeyup,blur=el.onblur
 let held=null
 const fresh=t=>t&&t.el.isConnected!==false&&!t.el.closest?.('[hidden]')?.hidden&&t.p===t.get()&&t.p.id==='streams'&&t.firmware===firmware(t.p)
 function clear(t){
  if(!t)return
  clearTimeout(t.timer)
  if(t.s.down[t.i]===t)t.s.down[t.i]=null
  t.spent=true
 }
 function longer(t){
  if(t.spent)return
  clear(t)
  if(fresh(t))releaseButton(t.p,t.i,true,t.notify)
 }
 function start(id,e){
  if(held&&fresh(held))return
  clear(held)
  const p=get(),s=state(p),at=stamp(e),other=s.down[1-i]
  s.touch?.()
  clear(s.down[i])
  held={p,s,el,i,id,get,notify,at,spent:false,firmware:firmware(p)}
  s.down[i]=held
  if(other&&!fresh(other))clear(other)
  if(other&&!other.spent&&at-other.at>longTime)longer(other)
  if(other&&!other.spent){
   // When both contacts arrive in one poll, MODE_1 is dequeued first
   // and sees MODE_2's timestamp. The other channel is then II.
   const first=e.timeStamp>0&&other.at===at?1:other.i
   clear(other);clear(held)
   notify(streamsLink(p,first))
  }else{
   const t=held
   t.timer=setTimeout(()=>longer(t),longTime+1)
  }
 }
 function end(id,e,cancel=false){
  const t=held
  if(!t||id!==t.id)return
  held=null
  if(t.spent||cancel||!fresh(t)){clear(t);return}
  clear(t)
  const long=stamp(e)-t.at+1>=longTime
  releaseButton(t.p,i,long,notify,click,e)
 }
 el.style.touchAction='none'
 el.setAttribute('aria-keyshortcuts','Shift+Space')
 el.onpointerdown=e=>{
  if(e.button!==0||held&&fresh(held))return
  down?.(e)
  el.setPointerCapture(e.pointerId)
  start(e.pointerId,e)
 }
 el.onpointerup=e=>end(e.pointerId,e)
 el.onpointercancel=el.onlostpointercapture=e=>end(e.pointerId,e,true)
 const activation=e=>e.key===' '||e.key==='Enter'
 el.onkeydown=e=>{
  if(!activation(e))return kd?.(e)
  e.preventDefault();e.stopPropagation()
  if(e.repeat)return
  if(e.shiftKey&&e.key===' '&&!held){
   const p=get()
   if(!state(p).down[1-i]){notify(streamsLink(p,i));return}
  }
  start(e.key,e)
 }
 el.onkeyup=e=>{
  if(!activation(e))return ku?.(e)
  e.preventDefault();e.stopPropagation();end(e.key,e)
 }
 el.onblur=e=>{
  // Focus moves to the second button on a real two-finger gesture.
  if(typeof held?.id==='string')end(held.id,e,true)
  blur?.(e)
 }
 el.onclick=e=>{
  if(held||e?.detail>0||e?.pointerId>=0)return
  releaseButton(get(),i,false,notify,click,e)
 }
}
