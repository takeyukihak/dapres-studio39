// Timed input adapter for Branches. The state transitions follow
// branches/branches.cc (Émilie Gillet, GPL-3.0-or-later). No EEPROM writes.
// At nominal 8 MHz, Timer 1 with a /1024 prescaler advances every 128 µs.
const threshold=6250
export const timer=ms=>Math.floor(ms*125/16)&65535
export class ModeContact{
 constructor(i){this.i=i;this.down=false;this.consumed=false}
 poll(p,closed,now){
  const before=this.down
  this.down=closed
  if(!before&&closed){this.t0=now;this.consumed=false}
  if(!before||this.consumed)return
  const ticks=(now-this.t0)&65535,i=this.i
  if(ticks>=threshold){
   this.consumed=true
   p.extras[i]=+!p.extras[i]
   return 'Latch'
  }
  if(!closed&&ticks>=64){
   p.mode^=1<<i
   return 'Toggle'
  }
 }
}
const roman=i=>i?'II':'I'
const describe=(p,i)=>((p.mode>>i)&1?'Toggle':'Direct')+' · '+(p.extras[i]?'Latched':'Gate')
const hint='Tap for Toggle. Hold 800 ms for Latch.'
export function attachBranchButton(el,key,get,change,now=()=>performance.now()){
 if(!/^toggle[01]$/.test(key))return
 const i=+key.at(-1),contact=new ModeContact(i)
 let session,alarm
 const previous={down:el.onpointerdown,blur:el.onblur,key:el.onkeydown}
 const win=el.ownerDocument?.defaultView
 function end(){
  win?.removeEventListener?.('blur',end)
  clearTimeout(alarm);session=null;contact.down=false
  el.classList.remove('branch-held')
 }
 function scan(down){
  if(!session)return
  const {p,start,at}=session
  if(get()!==p||el.isConnected===false){end();return}
  // If the event loop stalls for an entire counter cycle, reconstruct
  // the held scan at its first threshold before reading the release.
  const elapsed=Math.max(0,now()-start)
  const action=elapsed>=800?contact.poll(p,down,(at+threshold)&65535):contact.poll(p,down,timer(start+elapsed))
  if(!down)end()
  else if(!action)alarm=setTimeout(()=>scan(true),Math.max(1,Math.ceil(800-elapsed)))
  if(action)change('Mode '+roman(i)+' · '+describe(p,i))
 }
 function begin(source){
  const p=get()
  if(session||p?.id!=='branches')return
  const start=now(),at=timer(start)
  win?.addEventListener?.('blur',end)
  session={p,start,at,source}
  contact.poll(p,true,at)
  el.classList.add('branch-held')
  alarm=setTimeout(()=>scan(true),800)
 }
 el.setAttribute('aria-description',hint)
 el.style.touchAction='none'
 el.oncontextmenu=e=>e.preventDefault()
 el.onpointerdown=e=>{
  if(e.button!==0||session)return
  previous.down?.(e)
  el.setPointerCapture?.(e.pointerId);begin(e.pointerId)
 }
 el.onpointerup=e=>{if(session&&session.source===e.pointerId)scan(false)}
 el.onpointercancel=el.onlostpointercapture=e=>{if(session&&session.source===e.pointerId)end()}
 const activation=e=>e.key===' '||e.key==='Enter'
 el.onkeydown=e=>{
  if(!activation(e))return previous.key?.(e)
  e.preventDefault();e.stopPropagation()
  if(!e.repeat)begin(e.key)
 }
 el.onkeyup=e=>{
  if(!activation(e))return
  e.preventDefault();e.stopPropagation()
  if(session?.source===e.key)scan(false)
 }
 el.onblur=e=>{
  if(typeof session?.source==='string')end()
  previous.blur?.(e)
 }
 el.onclick=e=>{
  // A browser click follows pointerup. A standalone assistive click
  // represents one deliberate short press, even with no pointer events.
  if(session||e?.detail>0||e?.pointerType)return
  const p=get()
  if(p?.id!=='branches'||el.isConnected===false)return
  contact.poll(p,true,0);contact.poll(p,false,64)
  change('Mode '+roman(i)+' · '+describe(p,i))
 }
}
const desks=new WeakMap()
export function branchDesk(root,p,change){
 if(!root)return
 root.hidden=p?.id!=='branches'
 if(root.hidden){desks.delete(root);root.replaceChildren();return}
 let desk=desks.get(root)
 if(!desk||desk.p!==p){
  root.replaceChildren()
  const buttons=[]
  desk={p,buttons}
  desks.set(root,desk)
  for(let i=0;i<2;i++){
   const b=document.createElement('button');b.type='button'
   b.title=hint;root.append(b);buttons.push(b)
   attachBranchButton(b,'toggle'+i,()=>desks.get(root)?.p,message=>{
    branchDesk(root,p,change);change(message)
   })
  }
  const note=document.createElement('span');note.textContent=hint;root.append(note)
 }
 desk.buttons.forEach((b,i)=>{
  b.textContent='Mode '+roman(i)+' · '+describe(p,i)
  b.setAttribute('aria-label',b.textContent)
 })
}
