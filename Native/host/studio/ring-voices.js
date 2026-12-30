// Rings ui.cc (Ui::Poll, OnSwitchReleased) and cv_scaler.h (easter_egg).
// The saved index order predates access to the three-voice setting.
import {RingScaler} from './ring-scaler.js'
const voices=[1,2,4,3],short=[1,2,0,2]
// One turn of the Resonator switch. FM and the other historic presets
// keep their numeric slot and remain available on the Engine selector.
export function stepResonator(mode,direction=1){
 const cycle=[0,1,2,12],index=cycle.indexOf(mode)
 if(index>=0)return cycle[(index+4+direction)%4]
 return (mode+direction+12)%12
}
export const ringVoiceHint='Tap for 1, 2 or 4 voices. Hold for 3 seconds for 3 voices. Tap again for 4.'
const snapshots=new WeakMap()
const guides=new WeakMap()
export function ringWatch(p,fn){
 if(fn)guides.set(p,fn)
 else guides.delete(p)
}
export function ringCapture(p){
 const a=snapshots.get(p)
 if(a&&a.path===p.extras[10]&&performance.now()-a.at<200)return a.value===2
 return null
}
export function ringEgg(a){
 return a[6]<Math.fround(.1)&&a[7]>Math.fround(.9)&&a[8]<Math.fround(.1)&&
  a[10]>Math.fround(.9)&&a[9]>Math.fround(.4)&&a[9]<Math.fround(.6)&&
  a[13]<-1&&a[11]>1&&a[14]<-1&&a[12]>1&&a[15]<-1
}
// 0 is a legacy or Direct packet. 1 and 2 encode false and true.
export function ringKnobs(p,value,stamp){
 if(!p.extras[10]||!value){snapshots.delete(p);guides.get(p)?.();return}
 const prev=snapshots.get(p)
 if(prev?.stamp===stamp&&value===prev.value)return
 snapshots.set(p,{value,stamp,at:performance.now(),path:p.extras[10]})
 guides.get(p)?.()
}
export function ringAtRest(p){
 // No live sensor stream. Use the settled panel controls. The comparison
 // precedes CV modulation and depends only on the ten physical pots.
 const q=p.extras[10]?p:{...p,extras:p.extras.slice()}
 if(!p.extras[10])q.extras[8]=p.note
 const s=new RingScaler()
 s.scan(q,[0,0,0,0,0])
 return s
}
export function ringSettled(p){return ringAtRest(p).lp}
function hidden(p){
 return ringCapture(p)??ringEgg(ringSettled(p))
}
export function ringVoiceEvent(p,data,egg=undefined){
 if(p.mode!==12&&data>=3000&&(egg??hidden(p))){
  p.mode+=p.mode>=6?-6:6
  return p.mode>=6?'String synthesizer':'Resonator'
 }
 p.extras[0]=data>=3000?3:short[p.extras[0]]
 const n=voices[p.extras[0]]
 return n+(n===1?' voice':' voices')
}
export const ringModelHint='Tap for the next primary model or to leave an alternate. Hold 3 seconds to switch pairs. The ten-pot setting changes banks instead.'
export const ringModelNames=['Modal','Sympathetic','String','FM','Chord','Reverb',
 'String · Formant','String · Chorus','String · Reverb','String · Formant II','String · Ensemble','String · Reverb II','Slack']
export function ringNext(m,long,egg=false){
 if(m===12)return 0
 if(long&&egg)return m>=6?m-6:m+6
 const model=m%6
 return m-model+(model>=3?model-3:long?model+3:(model+1)%3)
}
export function ringModelEvent(p,data,egg=undefined){
 const long=data>=3000
 p.mode=p.extras[14]===1?ringNext(p.mode,long,long&&(egg??hidden(p))):stepResonator(p.mode)
 return ringModelNames[p.mode]
}
export function attachRingModel(el,get,notify){
 const original={}
 const events=['pointerdown','pointerup','pointercancel','lostpointercapture','blur','keydown','keyup','click']
 for(const k of events)original[k]=el['on'+k]
 const cancelHold=attachRingVoice(el,get,notify,true)
 // Studio preserves the original click handlers, including assistive clicks.
 for(const k of events){
  const firmware=el['on'+k]
  el['on'+k]=e=>{
   if(get()?.extras?.[14]===1)return firmware?.call(el,e)
   cancelHold()
   original[k]?.call(el,e)
  }
 }
}
// One scan per millisecond. Seven low scans establish 0x80 at scan 6.
// A continued hold triggers after 3000 (strictly greater). A release
// yields duration + 1 once the switch history reaches 0x7f.
const heldAt=3007
const activeKey=e=>e.key==='Enter'||e.key===' '
export function attachRingVoice(el,get,notify,model=false){
 const action=model?ringModelEvent:ringVoiceEvent
 const win=el.ownerDocument?.defaultView
 const original={}
 for(const key of ['pointerdown','pointerup','pointercancel','lostpointercapture','blur','keydown','keyup'])original[key]=el['on'+key]
 if(!model)el.setAttribute('aria-description',ringVoiceHint)
 let hold=null
 function cancel(){
  if(!hold)return
  clearTimeout(hold.timer);hold=null
  win?.removeEventListener('blur',cancel)
 }
 function dispatch(h,up){
  if(hold!==h)return
  if(h.p!==get()||el.isConnected===false||h.fired||model&&h.p.extras[14]!==1)return cancel()
  const elapsed=Math.max(0,Math.floor(performance.now()-h.start))
  // The right switch is opt-in. Its history needs seven low samples
  // before just_pressed() can latch. A standalone click has no timeline.
  if(model&&up&&elapsed<7)return cancel()
  if(!up&&elapsed<heldAt){
   h.timer=setTimeout(()=>dispatch(h,false),heldAt-elapsed)
   return
  }
  // A long press has fired, but this contact still owns the switch
  // until release, lost capture or blur.
  if(up)cancel()
  else h.fired=true
  notify(action(h.p,up?elapsed+1:3001))
 }
 function down(id){
  const p=get()
  if(hold||p?.id!=='rings')return
  const h=hold={id,p,start:performance.now()}
  win?.addEventListener('blur',cancel)
  h.timer=setTimeout(()=>dispatch(h,false),heldAt)
 }
 el.onpointerdown=e=>{
  if(e.button!==0||hold)return
  original.pointerdown?.call(el,e)
  el.setPointerCapture?.(e.pointerId)
  down(e.pointerId)
 }
 el.onpointerup=e=>{
  original.pointerup?.call(el,e)
  if(hold&&hold.id===e.pointerId)dispatch(hold,true)
 }
 for(const key of ['pointercancel','lostpointercapture'])el['on'+key]=e=>{
  if(hold&&hold.id===e.pointerId)cancel()
  original[key]?.call(el,e)
 }
 el.onblur=e=>{if(typeof hold?.id==='string')cancel();original.blur?.call(el,e)}
 el.onkeydown=e=>{
  if(!activeKey(e))return original.keydown?.call(el,e)
  e.preventDefault();e.stopPropagation()
  if(!e.repeat)down(e.key)
 }
 el.onkeyup=e=>{
  if(!activeKey(e))return original.keyup?.call(el,e)
  e.preventDefault();e.stopPropagation()
  if(hold&&hold.id===e.key)dispatch(hold,true)
 }
 el.onclick=e=>{
  // Pointer releases are handled above. Two fingers can each generate
  // a click on the same button, in either order. An assistive click
  // with no pointer sequence still means one short press.
  if(hold||e?.detail||e?.pointerType||el.isConnected===false)return
  if(get()?.id==='rings')notify(action(get(),1))
 }
 return cancel
}
