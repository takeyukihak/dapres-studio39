// Optional V/oct fixture. Pending values never reach the audio processor.
// Range and Output are the hardware Range and Shift buttons.
import {tide2Scale} from './tides2-scale.js'
export function tide2PageDuty(slot,page,ms){
 if(page!==2&&page!==3)return null
 return (slot===(page===2?3:4)&&(ms&256))?528:0
}
const volts=mv=>(mv/1000).toFixed(3)+' V'
const now=()=>Math.floor(performance.now())
export function tide2Desk(parent,get,piece,commit,stop,refresh){
 const root=parent.ownerDocument
 function make(tag,box,label=''){
  const el=root.createElement(tag);box.append(el)
  if(label)el.textContent=label
  return el
 }
 const box=make('section',parent)
 box.className='frame-desk tide2-calibration'
 box.setAttribute('aria-label','Tides II virtual V/oct calibration')
 const button=(label,fn)=>{
  const b=make('button',box,label);b.type='button';b.onclick=()=>{if(valid())fn()}
  return b
 }
 let p=get(),page=0,low=1000,high=3000,timeout=0,short=false,together=false
 const held=new Map(),win=root.defaultView
 function valid(){return p===get()&&p?.id==='tides2'&&box.isConnected!==false}
 function clear(){
  clearTimeout(timeout);timeout=0;held.clear()
  win?.removeEventListener('blur',clear)
 }
 function close(){
  clear();page=0;short=false;together=false
 }
 function show(next){
  page=next
  if(page===0)close()
  refresh()
 }
 const enter=button('Calibrate V/oct',()=>{
  stop();clear();short=false
  low=p.tides2Calibration?.[0]??1000;high=p.tides2Calibration?.[1]??3000
  show(1)
 })
 const reset=button('Reset V/oct',()=>{
  close();delete p.tides2Calibration
  commit('V/oct · nominal scale restored.');refresh()
 })
 const cancel=button('Cancel',()=>show(0))
 const info=make('span',box)
 info.className='frame-status'
 info.style.flex='1 0 100%';info.style.fontVariantNumeric='tabular-nums'
 info.setAttribute('role','status')
 const virtual=button('Simulate hold',()=>{if(page===1){clear();show(2)}})
 virtual.title='Supply the Range and Shift hold without two simultaneous touches.'
 const field=make('label',box),caption=make('b',field),slider=make('input',field)
 field.style.flex='1 0 100%'
 slider.type='range';slider.step=1
 Object.assign(slider.style,{width:'100%',margin:'6px 0',accentColor:'#0048bd'})
 slider.oninput=()=>{
  if(!valid())return
  const mv=Number(slider.value)
  if(page===2)low=mv
  if(page===3)high=mv
  short=false;paint()
 }
 function capture(){
  if(page===2)show(3)
  else if(page===3){
   short=!tide2Scale(low,high)?.ok
   show(short?3:4)
  }
 }
 const store=button('Capture',capture)
 const save=button('Apply to patch',()=>{
  if(page!==4||p.extras[5]===1||!tide2Scale(low,high)?.ok)return
  close();p.tides2Calibration=[low,high]
  commit('V/oct · calibration applied.');refresh()
 })
 const retry=button('Retake',()=>{clear();short=false;together=false;show(2)})
 function paint(){
  const legacy=p.extras[5]===1
  const saved=p.tides2Calibration
  box.hidden=legacy&&!saved
  enter.hidden=!!page||legacy
  reset.hidden=!!page||!saved
  cancel.hidden=!page;virtual.hidden=page!==1
  field.hidden=store.hidden=page!==2&&page!==3
  save.hidden=page!==4;retry.hidden=!(short||page===4||together)
  info.hidden=!page&&!saved
  if(!page){
   info.textContent=saved?(legacy?'Bypassed in Studio 11 · ':'V/oct · ')+saved.map(volts).join(' / '):''
   return
  }
  if(page===1){
   info.textContent='Virtual inputs · Hold Range and Output together for 1.21 s, or simulate the hold. Live cables stay untouched.'
   return
  }
  const q=tide2Scale(low,high)
  if(page===4){
   info.textContent=volts(low)+' / '+volts(high)+' · Scale '+q.scale.toFixed(4)+' · Offset '+q.offset.toFixed(4)+' st · '+(-.2*q.scale).toFixed(3)+' st/V'
   return
  }
  const a=page===2,which=a?'C1':'C3',mv=a?low:high
  slider.min=a?800:2800;slider.max=a?1200:3200;slider.value=mv
  caption.textContent=which+' · '+volts(mv)
  slider.setAttribute('aria-label',which+' virtual reference in millivolts')
  slider.setAttribute('aria-valuetext',volts(mv))
  store.textContent='Capture '+which
  info.textContent=short?'Rejected · Scale must be strictly between −65 and −55. Adjust C3 or retake.':
   (together?'Same scan · C1 captured at '+volts(low)+'. ':'')+'Reference '+(a?'1':'3')+' V · Filtered ADC '+(a?q.a:q.b).toFixed(6)+' · Tap a panel switch or Capture.'
 }
 function threshold(){
  const a=held.get(2),b=held.get(5)
  if(page!==1||!a||!b)return
  const first=Math.min(a.at,b.at),last=Math.max(a.at,b.at)
  // The first long event sees the other contact only after eight low
  // scans. If that event missed it, wait for the second long event.
  return (last-first<=1200?first:last)+1208
 }
 function evaluate(){
  clearTimeout(timeout);timeout=0
  const deadline=threshold()
  if(deadline==null||!valid())return
  if(now()>=deadline){
   // Two long events queued by the same Poll enter C1 then C3 in
   // one DoEvents. The isolated first reference is already settled.
   together=held.get(2).at===held.get(5).at
   show(together?3:2);return
  }
  timeout=setTimeout(evaluate,deadline-now());timeout.unref?.()
 }
 function down(slot,id){
  if(!valid()||held.has(slot))return
  held.set(slot,{at:now(),id,from:page})
  win?.addEventListener('blur',clear)
  evaluate()
 }
 function up(slot,id,cancelled){
  const x=held.get(slot)
  if(!x||x.id!==id)return
  if(cancelled||!valid()){clear();return}
  evaluate()
  held.delete(slot)
  if(!held.size)clear()
  if(x.from===page)capture()
 }
 for(const slot of [2,5,9]){
  const el=piece(slot)
  let until=-1
  const wire=(event,fn)=>{
   const old=el['on'+event]
   el['on'+event]=e=>{
    if(event==='click'&&now()<until)return
    if(!page)return old?.call(el,e)
    fn(e||{})
   }
  }
  const key=e=>e.key==='Enter'||e.key===' '
  wire('pointerdown',e=>{
   if(e.button!==0||held.has(slot))return
   el.setPointerCapture?.(e.pointerId);down(slot,e.pointerId)
  })
  wire('pointerup',e=>{until=now()+350;up(slot,e.pointerId,false)})
  for(const type of ['lostpointercapture','pointercancel'])wire(type,e=>up(slot,e.pointerId,true))
  wire('keydown',e=>{if(key(e)){e.preventDefault();e.stopPropagation();if(!e.repeat)down(slot,e.key)}})
  wire('keyup',e=>{if(key(e)){e.preventDefault();e.stopPropagation();until=now()+350;up(slot,e.key,false)}})
  wire('blur',()=>{if(typeof held.get(slot)?.id==='string')clear()})
  wire('click',e=>{if(!e.detail&&!e.pointerType&&!held.size)capture()})
  wire('contextmenu',e=>e.preventDefault())
 }
 return {
  get page(){return page},
  sync(){
   if(get()!==p){close();p=get()}
   if(!p||p.id!=='tides2'){close();box.hidden=true;return}
   if(p.extras[5]===1)close()
   paint()
  },
  remove(){close();box.hidden=true;box.remove?.()}
 }
}
