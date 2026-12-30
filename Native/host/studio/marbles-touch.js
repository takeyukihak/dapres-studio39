import {powerLamps,compareStartup} from './marbles-power.js'
import {ScaleTake} from './marbles-capture.js'
import {MarblesSwitches,withExt,contactStrip,contactLamps} from './marbles-switches.js'
import {controls,adc,engage,getDial,remove,scan,readout,tAfter,memoryAfter} from './marbles-hidden.js'
const clock=e=>Number.isFinite(e?.timeStamp)?e.timeStamp:performance.now()
const label=['Rate','T bias','Jitter','Spread','X bias','Steps']
const selector={2:3,3:12,9:0,10:9}
function part(node,tag,cls){
 const child=(node.ownerDocument||document).createElement(tag)
 child.className=cls;node.append(child);return child
}
export function byteGauge(parent){
 const panel=part(parent,'section','marbles-byte')
 panel.hidden=true
 const title=part(panel,'div','mb-line'),left=part(title,'b',''),value=part(title,'span','')
 const ribbon=part(panel,'div','mb-byte')
 ribbon.setAttribute('aria-hidden','true')
 const bits=Array.from({length:8},()=>part(ribbon,'i',''))
 const note=part(panel,'div','mb-line'),code=part(note,'span',''),mode=part(note,'span','')
 const draw=(p,d)=>{
  panel.hidden=!d
  if(!d)return
  left.textContent=d.state===1?d.label:label[d.j];value.textContent=readout(p,d)
  code.textContent=d.label+' · '+d.code
  mode.textContent=d.state===1?'Held':d.state===2?'Returning':'Tracking'
  for(let j=0;j<8;j++)bits[j].dataset.high=String((d.code>>(7-j))&1)
 }
 draw.contacts=contactStrip(parent,part)
 return draw
}
export function attachMarbles({get,at,gauge,update,select,rack=false,canTake=()=>true}){
 const held=new Map(),grips=new Map(),ignored=new Set()
 let patch=get(),current=-1,frame=null,attached=true,watching=false
 const owns=()=>attached&&get()===patch&&patch.id==='marbles'
 let contacts=null,take=null
 const strip=gauge.contacts,lamps=contactLamps(at)
 const display=()=>{lamps(contacts);strip?.draw(patch,contacts)}
 const clocked=j=>(contacts?contacts.pressed(controls[j][1]):held.has(controls[j][1]))||!!grips.get(j)?.alt
 const show=()=>{
  if(!owns())return
  for(let j=0;j<6;j++){
   const d=getDial(patch,j)
   if(!d)continue
   const e=at(d.slot)
   e.style.setProperty(rack?'--rp-turn':'--turn',(d.raw-.5)*288+'deg')
   e.setAttribute('aria-valuetext',(d.state===1?d.label:label[j])+' · '+readout(patch,d))
  }
  const d=current>=0?getDial(patch,current):null
  gauge(patch,d?.ever?d:null)
  display()
 }
 function advance(t){
  if(!owns())return false
  if(!contacts)return pots(t)
  const changed=contacts.advance(t,releaseAll,pots)
  display()
  watch()
  return changed
 }
 function pots(t){
  if(!owns())return false
  let changed=false
  for(let j=0;j<6;j++){
   const d=getDial(patch,j)
   if(!d)continue
   if(scan(patch,d,t,clocked(j)))changed=true
   if(d.state===1){
    d.ever=true
    const key=held.get(d.key)
    if(key)key.modified=true
    if(contacts&&!grips.get(j)?.alt)contacts.modified=true
   }
  }
  return changed
 }
 function paint(){update();show()}
 function run(){
  if(frame!==null||!globalThis.requestAnimationFrame)return
  frame=requestAnimationFrame(()=>{
   frame=null
   if(!owns()||at(9).isConnected===false){clear(false);return}
   if(advance(performance.now())){paint();run()}
   else if(grips.size||contacts?.pending)run()
  })
 }
 function releaseAll(){
  let changed=false
  for(let j=0;j<6;j++){
   const d=getDial(patch,j)
   if(d?.state===1){d.unlock();changed=true}
  }
  return changed
 }
 function watch(){
  if(!watching&&(held.size||grips.size||contacts?.pending)){
   globalThis.addEventListener?.('blur',blur);watching=true
  }else if(watching&&!held.size&&!grips.size&&!contacts?.pending){
   globalThis.removeEventListener?.('blur',blur);watching=false
  }
 }
 function clear(notify=true){
  if(frame!==null)globalThis.cancelAnimationFrame?.(frame)
  frame=null
  for(const n of held.keys())ignored.add(n)
  const interrupted=take?.cancel()
  if(contacts){
   contacts=new MarblesSwitches(patch,performance.now(),take)
   display()
  }
  held.clear();grips.clear();watch()
  if((releaseAll()||interrupted)&&owns()&&notify)paint()
 }
 function blur(){clear()}
 function detach(){
  const armed=!!take
  clear(false);take?.close();take=null;contacts=null
  if(armed&&owns())queueMicrotask(()=>{if(get()===patch)update()})
 }
 function press(n,long){
  const e=patch.extras,k=selector[n]
  if(n===2||n===3)e[k]=memoryAfter(e[k],long)
  else if(n===9)e[k]=tAfter(e[k],long)
  else e[k]=(e[k]+1)%3
  paint()
 }
 strip?.open(e=>{
  if(!owns())return
  clear(false)
  if(contacts){take?.close();take=contacts=null}
  else{
   if(canTake()){
    take=new ScaleTake(patch,paint,display,rack)
    take.resetMode=()=>{contacts.mode=contacts.display=contacts.lamp=0;contacts.result='Cancelled';watch()}
   }
   contacts=new MarblesSwitches(patch,clock(e),take)
  }
  paint()
 },()=>{
  if(!owns())return
  // Emulate the X MODE setting change, without reinitializing a live take.
  powerLamps(patch,true)
  paint()
 },()=>{
  if(!owns()||held.size||grips.size||contacts?.pending||take?.stage)return
  compareStartup(patch)
  paint()
 })
 for(const n of withExt){
  const b=at(n)
  if(!b)continue
  const range=n===16||n===17||n===18
  const enabled=()=>contacts&&(n!==18||take)
  if(!range)b.style.touchAction='none'
  const down=b.onpointerdown,up=b.onpointerup,cancel=b.onpointercancel,lost=b.onlostpointercapture
  const click=b.onclick,keydown=b.onkeydown,keyup=b.onkeyup
  b.onpointerdown=e=>{
   if(range&&!enabled())return down?.(e)
   if(e.button!==0||!owns()||held.has(n))return
   ignored.delete(n)
   if(advance(clock(e))&&contacts)paint()
   if(contacts){contacts.set(n,true);run()}
   held.set(n,{start:clock(e),id:e.pointerId})
   if(e.pointerId==='key'){watch();select?.(n)}
   else{b.setPointerCapture?.(e.pointerId);watch();down?.(e)}
  }
  const end=(e,abort)=>{
   const key=held.get(n)
   if(!key||key.id!==e.pointerId)return
   if(contacts&&abort){clear();return}
   const now=clock(e),changed=advance(now)
   held.delete(n);ignored.add(n);watch()
   if(e.pointerId!=='key')up?.(e)
   if(!owns())return
   if(contacts){
    contacts.set(n,false);watch();run()
    if(changed)paint()
    return
   }
   const unlocked=releaseAll()
   if(abort||unlocked||key.modified||key.silent){paint();run();return}
   const other=n===9?10:n===10?9:null
   if(other&&held.has(other)){
    patch.extras[23]^=1;held.get(other).silent=true;paint();return
   }
   press(n,now-key.start>=2000)
  }
  b.onpointerup=e=>range&&!enabled()?up?.(e):end(e,false)
  b.onpointercancel=e=>range&&!enabled()?cancel?.(e):end(e,true)
  b.onlostpointercapture=e=>range&&!enabled()?lost?.(e):end(e,true)
  const keyEvent=e=>({button:0,pointerId:'key',timeStamp:clock(e)})
  const key=e=>enabled()&&(e.key==='Enter'||e.key===' ')
  b.onkeydown=e=>{
   if(!key(e))return keydown?.(e)
   e.preventDefault();e.stopPropagation()
   if(!e.repeat)b.onpointerdown(keyEvent(e))
  }
  b.onkeyup=e=>{
   if(!key(e))return keyup?.(e)
   e.preventDefault();e.stopPropagation();end(keyEvent(e),false)
  }
  const prevBlur=b.onblur
  b.onblur=e=>{
   if(held.get(n)?.id==='key')clear()
   prevBlur?.(e)
  }
  b.onclick=(e={})=>{
   if(ignored.delete(n)&&(e.detail!==0||e.pointerType))return
   if(!owns())return
   if(!enabled())return range?click?.(e):press(n,!!e.shiftKey)
   // Synthetic clicks (assistive technology) have no contact duration.
   if(held.size||grips.size)return
   advance(clock(e));contacts.touch=contacts.now
   contacts.release(withExt.indexOf(n),e.shiftKey?2001:1,releaseAll)
   paint();run();watch()
  }
 }
 for(const [j,[slot,key]] of controls.entries()){
  const el=at(slot)
  const {onpointerdown:down,onpointermove:move,onpointerup:up,onpointercancel:abort,ondblclick:reset}=el
  el.onpointerdown=e=>{
   if(!owns()||e.button!==0||grips.has(j))return
   const existing=getDial(patch,j)
   if(!held.has(key)&&!e.altKey&&!existing?.state){
    remove(patch,j);current=-1;gauge(patch,null)
    down?.(e);return
   }
   advance(clock(e))
   const d=engage(patch,j,clock(e))
   current=j
   grips.set(j,{pointer:e.pointerId,x:e.clientX,y:e.clientY,turn:d.raw,alt:!!e.altKey&&!held.has(key)})
   el.setPointerCapture?.(e.pointerId);select?.(slot);watch();show();run()
  }
  el.onpointermove=e=>{
   const g=grips.get(j)
   if(!g){move?.(e);return}
   if(g.pointer!==e.pointerId||!owns())return
   const d=getDial(patch,j)
   if(!d)return
   advance(clock(e))
   g.turn=Math.min(1,Math.max(0,g.turn+(g.y-e.clientY+.35*(e.clientX-g.x))/(e.shiftKey?1200:150)))
   g.x=e.clientX;g.y=e.clientY;d.raw=adc(g.turn)
   paint();run()
  }
  const end=(e,aborted)=>{
   const g=grips.get(j)
   if(!g){(aborted?abort:up)?.(e);return}
   if(g.pointer!==e.pointerId)return
   advance(clock(e));grips.delete(j);watch()
   if(g.alt)getDial(patch,j)?.unlock()
   if(owns()){paint();run()}
  }
  el.onpointerup=e=>end(e,false)
  el.onlostpointercapture=el.onpointercancel=e=>end(e,true)
  el.ondblclick=e=>{remove(patch,j);reset?.(e);show()}
 }
 return {sync(){
  if(patch!==get()||contacts&&contacts.e!==patch.extras){detach();patch=get();current=-1}
  show()
 },cancel:blur,destroy(){detach();attached=false;gauge(patch,null);strip?.close()}}
}
