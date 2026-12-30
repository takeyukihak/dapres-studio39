// A pointer can hold either model switch while a second pointer adjusts
// its two controls. Alt-drag is the same input for a one-button mouse.
import {startTravel,activeTravel,advanceTravel,realignTravel,forgetTravel,adcTurn,TRACK,LOCK,EDIT,CATCH} from './plaits-travel.js'
import {ranges,rangeIndex,lpgLight,rangeLight} from './plaits-front.js'
import {calDesk,chordTime} from './plaits-cal-panel.js'
const positions=[5,6,12,13],names=['Frequency','Harmonics','Timbre','Morph']
const secondary=['Fine tune','Range','LPG colour','Decay']
const group=j=>j<2?1:0
const percent=v=>(100*v).toFixed(1)+'%'
const clock=e=>Number.isFinite(e?.timeStamp)?e.timeStamp:performance.now()
const part=(parent,tag,cls)=>{
 const el=(parent.ownerDocument||document).createElement(tag)
 el.className=cls;parent.append(el);return el
}
export function travelGauge(parent){
 const block=part(parent,'section','plaits-travel')
 block.hidden=true
 const line=part(block,'div','pt-head'),label=part(line,'b',''),reading=part(line,'span','')
 const track=part(block,'div','pt-axis')
 track.setAttribute('aria-hidden','true')
 const link=part(track,'i','pt-link'),knob=part(track,'i','pt-physical'),voice=part(track,'i','pt-main')
 const legend=part(block,'div','pt-legend'),l=part(legend,'span',''),r=part(legend,'span','')
 const travel=m=>{
  block.hidden=!m
  if(!m)return
  const j=m.j,a=j?m.main:(m.main+1)*.5,b=m.raw,editing=m.state===EDIT
  label.textContent=editing?secondary[j]:names[j]
  reading.textContent=editing?(j===1?ranges[rangeIndex(m.hidden)]:j===0?((m.hidden-.5)*14).toFixed(2)+' st':percent(m.hidden)):['Tracking','Hold','Edit','Catch'][m.state]
  link.style.left=percent(Math.min(a,b));link.style.width=percent(Math.abs(b-a))
  knob.style.left=percent(b);voice.style.left=percent(a)
  l.textContent='Dial '+percent(b);r.textContent='Main '+percent(a)
 }
 const calibration=part(parent,'section','plaits-calibration')
 calibration.hidden=true
 travel.calibration=calibration
 return travel
}
export function attachTravel({get,at,update,gauge,select,rack=false,buttons,now=()=>performance.now()}){
 const keys=[null,null],moves=[null,null,null,null],suppress=[false,false]
 let patch=get(),frame=null,focus=-1,removed=false,lastLayer='normal',watching=false
 const el=j=>at(positions[j])
 const cal=gauge?.calibration&&calDesk(gauge.calibration,get,update,now,at,rack)
 const own=()=>!removed&&patch===get()&&patch.id==='plaits'
 function mark(){
  if(!own())return
  let layer='normal'
  for(let j=0;j<4;j++){
   const m=activeTravel(patch,j)
   if(!m)continue
   if(m.state===EDIT)layer=group(j)?'pitch':'lpg'
   const target=el(j)
   target.style.setProperty(rack?'--rp-turn':'--turn',(m.raw-.5)*288+'deg')
   const lead=names[j]+' · Dial '+percent(m.raw)+' · Main '+percent(j?m.main:(m.main+1)*.5)
   target.setAttribute('aria-valuetext',lead+(m.state===EDIT?' · '+secondary[j]+' '+(j===1?ranges[rangeIndex(m.hidden)]:percent(m.hidden)):''))
  }
  if(rack&&(layer!=='normal'||lastLayer!=='normal')){
   const tri=(Math.floor(now()/16)&31)
   ;[4,7,8,9,10,11,14,15].forEach((slot,i)=>{
    const lamp=at(slot)?.children[0]
    if(!lamp)return
    const e=patch.extras
    const level=layer==='lpg'?lpgLight(i,e[0],patch.v[3]):rangeLight(i,e[23]-1,tri<16?tri:31-tri)
    lamp.style.backgroundColor=layer==='normal'?'':level?'#efbd31':'#29292c'
    lamp.style.opacity=layer==='normal'?'':String(level||1)
   })
  }
  lastLayer=layer
  gauge(focus<0?null:activeTravel(patch,focus))
 }
 function cancelFrame(){if(frame!==null)globalThis.cancelAnimationFrame?.(frame);frame=null}
 function advance(t){
  let changed=false
  for(let j=0;j<4;j++){
   const m=activeTravel(patch,j)
   if(!m)continue
   const prior=m.state
   if(advanceTravel(patch,m,t))changed=true
   if(prior===LOCK&&m.state===EDIT&&keys[group(j)])keys[group(j)].edited=true
  }
  return changed
 }
 function schedule(){
  if(frame===null&&globalThis.requestAnimationFrame)
   frame=requestAnimationFrame(()=>{
    frame=null
    if(!own()||el(0).isConnected===false){cancel(false);return}
    if(advance(now())){update();mark();schedule()}
    else if(moves.some(Boolean))schedule()
   })
 }
 function finish(i,t,abort){
  const owner=keys[i]
  if(!owner)return
  advance(t)
  let editing=owner.edited
  for(let j=0;j<4;j++){
   if(group(j)!==i)continue
   const m=activeTravel(patch,j)
   if(!m)continue
   if(m.state===EDIT)editing=true
   if(m.state===LOCK||m.state===EDIT)m.unlock()
  }
  if(editing||abort){
   suppress[i]=true
   if(buttons)buttons.blocked[i]=true
  }
  keys[i]=null
  if(owner.used&&own()){update();mark();schedule()}
 }
 function unwatch(){
  if(!watching)return
  watching=false;globalThis.removeEventListener?.('blur',cancel)
 }
 function watch(){
  if(watching)return
  watching=true;globalThis.addEventListener?.('blur',cancel)
 }
 function cancel(notify=true){
  cal?.cancel(notify===false)
  unwatch();cancelFrame()
  // Do not publish from a detached or replaced panel.
  if(!removed){
   for(let i=0;i<2;i++){
    if(!keys[i])continue
    if(buttons){buttons.down[i]=null;buttons.blocked[i]=true}
    suppress[i]=true
   }
   for(let j=0;j<4;j++){
    const m=activeTravel(patch,j)
    if(m&&(m.state===LOCK||m.state===EDIT))m.unlock()
   }
  }
  keys.fill(null);moves.fill(null)
  if(notify&&own()&&el(0).isConnected!==false){mark();if(wasBusy){wasBusy=false;update()}}
 }
 let wasBusy=false
 const finishWatch=()=>{if(!keys.some(Boolean)&&!moves.some(Boolean)){unwatch();wasBusy=false}}
 for(let i=0;i<2;i++){
  const b=at(i+2)
  b.style.touchAction='none'
  const {onpointerdown:down,onpointerup:up,onpointercancel:cancelled,onclick:click}=b
  b.onpointerdown=e=>{
   if(e.button!==0||keys[i]||!own())return
   suppress[i]=false
   keys[i]={pointer:e.pointerId,used:false,edited:false,start:clock(e),reading:cal?.active()}
   b.setPointerCapture?.(e.pointerId)
   if(cal?.active()){
    if(keys[1-i]?.reading)keys[i].skip=true
    suppress[i]=true;watch();return
   }
   if(buttons)buttons.deferChord=!!cal?.armed()
   if(keys[1-i]){
    suppress[0]=suppress[1]=true
    realignTravel(patch)
    if(cal?.armed()){
     // A completed single-button long press owns its alternate page.
     if(!keys[1-i].edited&&clock(e)-keys[1-i].start<chordTime)cal.press(clock(e))
    }else if(rack){patch.extras[6]^=1;update()}
   }
   watch();down?.(e)
  }
  const end=(e,abort)=>{
   if(!keys[i]||keys[i].pointer!==e.pointerId)return
   const t=clock(e)
   if(keys[i].reading){
    const duration=t-keys[i].start,skip=keys[i].skip
    keys[i]=null
    if(!abort&&!skip&&duration>=7&&own())cal.fire()
    finishWatch();return
   }
   const toggle=cal?.release(t,abort)
   finish(i,t,abort)
   if(toggle&&own()){patch.extras[6]^=1;update()}
   if(abort)cancelled?.(e);else up?.(e)
   finishWatch()
  }
  b.onpointerup=e=>end(e,false)
  b.onpointercancel=b.onlostpointercapture=e=>end(e,true)
  b.onclick=(e={})=>{
   if(suppress[i]&&(e.detail!==0||e.pointerType)){
    suppress[i]=false
    if(buttons)buttons.blocked[i]=false
    return
   }
   if(!own())return
   if(cal?.active()){cal.fire();return}
   realignTravel(patch);focus=-1;gauge(null)
   if(rack&&e.shiftKey){patch.extras[6]^=1;update();return}
   click?.(e)
  }
 }
 for(let j=0;j<4;j++){
  const button=group(j),target=el(j)
  const {onpointerdown:down,onpointermove:move,onpointerup:up,onpointercancel:abort,ondblclick:reset}=target
  target.onpointerdown=e=>{
   if(!own()||e.button!==0||moves[j])return
   const key=keys[button]
   if(key&&keys[1-button])return
   const existing=activeTravel(patch,j)
   if(!key&&!e.altKey&&(!existing||existing.state===TRACK)){
    if(existing)forgetTravel(patch,j)
    focus=-1;gauge(null);down?.(e);return
   }
   const m=startTravel(patch,j,clock(e))
   if(key||e.altKey)m.lock()
   if(key)key.used=true
   moves[j]={pointer:e.pointerId,x:e.clientX,y:e.clientY,dial:m.raw,alt:!key&&!!e.altKey}
   focus=j;wasBusy=true;watch();target.setPointerCapture(e.pointerId)
   select?.(positions[j]);update();mark();schedule()
  }
  target.onpointermove=e=>{
   const grip=moves[j]
   if(!grip){move?.(e);return}
   if(!own()||grip.pointer!==e.pointerId)return
   const m=activeTravel(patch,j)
   if(!m)return
   advance(clock(e))
   const delta=(grip.y-e.clientY+.35*(e.clientX-grip.x))/(e.shiftKey?1200:150)
   grip.dial=Math.min(1,Math.max(0,grip.dial+delta))
   grip.x=e.clientX;grip.y=e.clientY;m.raw=adcTurn(grip.dial)
   update();mark();schedule()
  }
  const finishTurn=(e,cancelled)=>{
   const grip=moves[j]
   if(!grip){(cancelled?abort:up)?.(e);return}
   if(grip.pointer!==e.pointerId)return
   moves[j]=null
   if(own()){
    advance(clock(e));const m=activeTravel(patch,j)
    if(grip.alt&&m)m.unlock()
    update();mark();schedule()
   }
   finishWatch()
  }
  target.onpointerup=e=>finishTurn(e,false)
  target.onpointercancel=target.onlostpointercapture=e=>finishTurn(e,true)
  target.ondblclick=e=>{if(own())forgetTravel(patch,j);reset?.(e);mark()}
 }
 return {layer:()=>cal?.led()||lastLayer,feed:cal?.feed,sync(){
  if(patch!==get()){cancel();patch=get();focus=-1}
  mark();cal?.sync()
 },cancel,destroy(){cancel(false);removed=true;gauge(null)}}
}
