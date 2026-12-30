// Braids 1.9. The firmware handles quadrature, debouncing and menu edits.
// The host supplies GPIO levels, live ADC codes and bounded patch storage.
import {firmware} from './braids-menu-code.js'
import {scanDesk,closeScan} from './braids-scan.js'
import {braidsSpec} from './braids-panel.js'
import {catalog} from './catalog.js'

const models=catalog.find(row=>row[0]==='braids')[5].split('|')
const labels=['Wave',...braidsSpec.slice(0,18).map(row=>row[1]),'Brightness','Calibration','CV tester','Marquee','Version']
const home=[50,15401,2048],sessions=new WeakMap()
let compiled
function instance(){
 compiled??=new WebAssembly.Module(Uint8Array.from(atob(firmware),ch=>ch.charCodeAt(0)))
 const w=new WebAssembly.Instance(compiled).exports
 w.boot()
 return w
}
function acceptable(cal){
 const [a,b,c]=cal
 return a>=-4096&&a<=4096&&b>=10000&&b<=22000&&c>=0&&c<=4095
}
function reason(p){
 if(p.extras[18])return 'Choose the Firmware engine to use the encoder.'
 if(p.mode===47&&!sessions.get(p)?.hidden)return 'Select a regular wave before entering the menu.'
 if(p.extras[11]===4)return 'Select a pitch range available in the v1.9 menu.'
 return ''
}
export class BraidsFace{
 constructor(p){
  this.p=p
  this.initial={mode:p.mode,extras:p.extras.slice(0,18),face:p.braidsFace}
  const w=this.w=instance()
  this.a=new Int32Array(w.memory.buffer,w.readPanel(),48)
  this.bytes=new Uint8Array(w.memory.buffer,w.messageBuffer(),55)
  const f=p.braidsFace
  if(f){
   this.bytes.fill(0);this.bytes.set(f.message)
   w.writeSetting(19,f.brightness)
   w.recall(...f.cal)
  }
  this.cal=f?.cal??home
  this.last=null;this.hidden=false;this.notice=''
  this.sync()
  w.listen(0,0,0,0,p.mode,0)
  w.readPanel()
 }
 sync(){
  const {p,w,a}=this
  if(!this.hidden&&a[16]!==p.mode)w.writeSetting(0,p.mode)
  for(let i=0;i<18;i++)if(a[17+i]!==p.extras[i])w.writeSetting(i+1,p.extras[i])
  w.readPanel()
 }
 feed(t,n=0){
  if(!t||t.length<n+6)return
  const x=t[n+5],d=this.last==null?0:(x-this.last)&65535
  this.last=x
  this.w.listen(t[n],t[n+1],t[n+2],t[n+3],t[n+4],d>32767?0:d)
  this.w.readPanel()
 }
 tick(ms){
  if(this.probe?.active)return
  if(this.contact)return this.advance()
  if(ms>0)this.w.scan(Math.min(2000,Math.floor(ms)),7)
  this.w.readPanel()
 }
 press(owner,notify,valid,at=performance.now()){
  if(this.contact||this.probe)return
  const c=this.contact={owner,notify,valid,at,ticks:0,detents:0,long:false}
  this.notice=''
  // DOM presses are debounced. Eight low samples cover both 0x80 and 0x00.
  this.lowTo(8)
  const wait=Math.max(0,Math.ceil(807-(performance.now()-at)))
  c.timer=setTimeout(()=>{if(this.contact===c)this.advance(807)},wait)
  return c
 }
 lowTo(target){
  const c=this.contact
  const n=Math.min(2000,Math.floor(target)-c.ticks)
  if(!(n>0))return
  this.transact('low',()=>{this.w.scan(n,6);c.ticks+=n})
 }
 advance(minimum=0){
  const c=this.contact
  if(!c)return
  if(!c.valid())return this.release(true)
  const long=c.long
  this.lowTo(Math.max(minimum,performance.now()-c.at))
  if(!long&&c.long)c.notify(this.caption())
 }
 release(abort=false){
  const c=this.contact
  if(!c)return
  clearTimeout(c.timer)
  if(abort||!c.valid()){
   this.w.abortContact()
   this.w.readPanel()
   this.contact=null
   return
  }
  const wasLong=c.long
  this.lowTo(performance.now()-c.at)
  this.contact=null
  const result=this.transact('up',()=>this.w.scan(10,7))
  if(!wasLong)c.notify(result)
 }
 act(kind,count=1){
  if(this.probe)return 'Close Contact scan to use the Edit knob.'
  const {w,contact:c}=this
  this.notice=''
  if(kind==='turn'){
   const pins=count<0?[3,1,5,7]:[5,1,3,7]
   const n=Math.min(200,Math.trunc(Math.abs(count)))
   if(!c)return this.transact('turn',()=>{
    for(let i=0;i<n;i++)for(const bits of pins)w.scan(1,bits)
   })
   if(!c.valid()){this.release(true);return this.caption()}
   // Back-fill four sampled pin states per detent, in order. When a browser
   // coalesces motion, never rewind time to place a turn before a prior poll.
   this.lowTo(performance.now()-c.at-4*n)
   for(let i=0;i<n;i++){
    // The firmware checks the long press before the edge on each poll.
    // A detent straddling the boundary can change the selected row first.
    if(!c.long&&c.ticks+4>=807){
     for(const bits of pins)this.transact('turn',()=>{w.scan(1,bits&6);c.ticks++})
    }else this.transact('turn',()=>{
     for(const bits of pins){w.scan(1,bits&6);c.ticks++}
    })
    c.detents+=count<0?-1:1
   }
   return this.caption()
  }
  if(c)return this.caption()
  return this.transact(kind,()=>{w.scan(kind==='hold'?810:10,6);w.scan(10,7)})
 }
 transact(kind,action){
  const {a,w,p,contact:c}=this
  this.sync()
  const prior=a[0],key=a[2],bright=a[35]
  const canHold=kind==='sample'&&!(w.contactBits()&256)
  action()
  if(canHold&&(w.contactBits()&256))kind='hold'
  w.readPanel()
  if(c&&!c.long&&(w.contactBits()&256)){
   c.long=true
   clearTimeout(c.timer)
   kind='hold'
  }
  this.hidden=!!a[7]
  p.mode=this.hidden?47:a[16]
  for(let i=0;i<18;i++)p.extras[i]=a[i+17]
  // Save only completed edits. A half-entered marquee must not leak to a patch.
  if(bright!==a[35]||prior===5&&a[0]!==5||prior===4&&a[0]===2||prior===2&&key===23&&kind==='hold'){
   const next=Array.from(a.subarray(40,43))
   if(acceptable(next))this.cal=next
   else{
    w.recall(...this.cal)
    this.notice='Calibration outside the virtual input range. Previous values kept.'
   }
   const end=this.bytes.indexOf(0)
   p.braidsFace={brightness:a[35],message:Array.from(this.bytes.subarray(0,end)),cal:this.cal.slice()}
  }
  return this.caption()
 }
 close(restore=false){
  closeScan(this)
  this.release(true)
  const {p,initial}=this
  if(restore){
   p.mode=initial.mode
   initial.extras.forEach((v,i)=>p.extras[i]=v)
   if(initial.face)p.braidsFace=initial.face
   else delete p.braidsFace
  }else if(this.hidden&&p.mode===47)p.mode=this.a[16]
 }
 caption(){
  const {a}=this
  if(a[0]===0)return 'Braids 1.9'
  if(a[0]===3||a[0]===4)return 'Apply '+(a[0]===3?'C2':'C4')+' and press · ADC '+a[38]
  if(a[0]===5)return 'Letter '+(a[6]+1)+' · Press to advance, hold to save'
  if(this.hidden)return 'Marquee · Hidden wave 49'
  const i=a[2]===0?0:a[1],title=labels[i]
  if(a[0]===2){
   if(i===20)return 'Calibration · Hold to start'
   if(i===21)return 'CV tester · 12-bit ADC'
   if(i===22)return 'Marquee · Hold to write'
   if(i===23)return 'v1.9 · Hold for factory settings'
   return title+' · Press to edit'
  }
  if(!i)return a[17]?'META · '+models[a[16]]+' / '+models[a[43]]:'Wave · '+models[a[16]]
  const v=a[16+i],choices=braidsSpec[i-1]?.[3]
  return title+' · '+(i===19?['50%','75%','100%'][v]:i===5?['None','125 µs','250 µs','500 µs','1 ms','2 ms','4 ms'][v]:choices?choices.split('|')[v]:v)
 }
}
export function menuFor(p){return sessions.get(p)}
export function menuAction(p,action,n){
 let m=sessions.get(p)
 if(action==='start'){
  if(reason(p))return reason(p)
  if(!m){m=new BraidsFace(p);sessions.set(p,m)}
 }else if(action==='restore'||action==='keep'){
  m?.close(action==='restore');sessions.delete(p)
  return action==='restore'?'Original menu values restored.':'Menu closed. Edits kept.'
 }else if(m)return m.act(action,n)
 return m?.caption()||''
}
// Segment bit order follows braids/resources/characters.py. All values in the
// four 16-bit words come directly from the original character ROM.
const lines=['4 2H22','24 4V16','24 20V32','22 34H4','2 32V20','2 16V4','5 5L11 15','13 4V15','21 5L15 15','15 18H22','15 21L21 31','13 21V32','11 21L5 31','4 18H11']
export function drawSegments(cap,a){
 if(!cap)return
 const stamp=[a[3],a[12],a[13],a[14],a[15]].join('.')
 if(cap._braidsStamp===stamp&&cap.innerHTML)return
 cap._braidsStamp=stamp
 let out=''
 for(let k=0;k<4;k++){
  let on='',off=''
  for(let i=0;i<14;i++){
   if(a[12+k]&(0x8000>>i))on+='M'+lines[i]
   else off+='M'+lines[i]
  }
  out+='<g transform="translate('+(k*31+4)+' 2)"><path opacity=".09" d="'+off+'"/><path opacity="'+((a[3]+1)/4)+'" d="'+on+'"/></g>'
 }
 cap.innerHTML='<svg aria-hidden="true" viewBox="0 0 127 40" width="100%" height="100%" stroke="#ff493a" stroke-width="2.7" stroke-linecap="square" fill="none">'+out+'</svg>'
}
export function menuScreen(cap,p){
 const m=sessions.get(p)
 if(!m){cap._braidsStamp=null;return false}
 m.cap=cap;drawSegments(cap,m.a);return true
}
export function feedMenu(p,t,n=0){sessions.get(p)?.feed(t,n)}

// Redirect just the physical Edit control while a firmware session is open.
export function attachBraids(el,get,notify){
 let drag,key
 const send=(kind,n)=>{
  const p=get()
  if(sessions.has(p))notify(menuAction(p,kind,n))
 }
 const begin=owner=>{
  const p=get(),m=sessions.get(p)
  if(m&&!m.contact&&owner.panel===m)m.press(owner,notify,()=>get()===p&&sessions.get(p)===m&&el.isConnected!==false&&!globalThis.document?.hidden&&m.visible?.()!==false)
 }
 const end=(owner,cancel)=>{
  if(owner&&owner.panel?.contact?.owner===owner)owner.panel.release(cancel)
 }
 function cancel(){
  end(drag,true);end(key,true)
  drag=null;key=null
 }
 function handle(name,fn){
  const direct=el['on'+name]
  el['on'+name]=e=>{
   if(!sessions.has(get())){cancel();return direct?.call(el,e)}
   if(sessions.get(get()).probe){
    cancel()
    if(name==='wheel'||name==='contextmenu')e.preventDefault()
    return
   }
   fn?.(e)
  }
 }
 handle('pointerdown',e=>{
  if(e.button!==0||drag)return
  el.setPointerCapture(e.pointerId)
  const panel=sessions.get(get())
  drag={panel,id:e.pointerId,x:e.clientX,y:e.clientY,at:0,plain:!e.altKey&&!panel.contact}
  begin(drag)
 })
 function turn(n){
  if(drag)drag.plain=false
  send('turn',n)
 }
 handle('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return
  const k=Math.trunc((drag.y-e.clientY+(e.clientX-drag.x)*.4)/(e.shiftKey?26:9))
  if(k===drag.at||drag.panel!==sessions.get(get()))return
  // A normal drag before the hold threshold is still a turn-only gesture.
  // Alt, a wheel detent, or a separate contact keeps PC13 low instead.
  if(drag.plain){
   const m=drag.panel
   m.advance()
   if(!m.contact?.long)end(drag,true)
   drag.plain=false
  }
  const delta=k-drag.at;drag.at=k;send('turn',delta)
 })
 handle('pointerup',e=>{
  if(drag?.id!==e.pointerId)return
  end(drag,false);drag=null
 })
 for(const name of ['lostpointercapture','pointercancel'])handle(name,e=>{
  if(!drag||e?.pointerId!=null&&e.pointerId!==drag.id)return
  end(drag,true);drag=null
 })
 handle('blur',()=>{if(key){end(key,true);key=null}})
 handle('click',e=>{if(e.detail===0&&!sessions.get(get()).contact)send('click')})
 handle('dblclick',e=>e.preventDefault())
 handle('contextmenu',e=>e.preventDefault())
 handle('wheel',e=>{if(e.deltaY){e.preventDefault();e.stopPropagation();turn(e.deltaY>0?-1:1)}})
 handle('keydown',e=>{
  const n=({ArrowLeft:-1,ArrowDown:-1,ArrowUp:1,ArrowRight:1,PageUp:5,PageDown:-5})[e.key]
  if(!n&&![' ','Enter'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  if(n)turn(n)
  else if(!key&&!e.repeat){key={name:e.key,panel:sessions.get(get())};begin(key)}
 })
 handle('keyup',e=>{
  if(!key||key.name!==e.key)return
  e.preventDefault();e.stopPropagation()
  end(key,false);key=null
 })
}
export function braidsDesk(parent,get,notify){
 const add=(where,tag,cls,text)=>{
  const el=parent.ownerDocument.createElement(tag)
  el.className=cls;where.append(el);if(text)el.textContent=text
  return el
 }
 const box=add(parent,'div','frame-desk braids-desk')
 const button=(text,action,n)=>{
  const b=add(box,'button','bm-'+action+(n<0?'-back':''),text)
  b.type='button'
  b.onclick=()=>{
   const p=get()
   if(p?.id!=='braids')return
   const result=menuAction(p,action,n)
   refresh();notify(result)
  }
  return b
 }
 const open=button('Firmware menu','start')
 const controls=[button('−','turn',-1),button('+','turn',1),button('Press','click'),button('Hold','hold')]
 const contact=add(box,'button','bm-contact','Press + turn')
 contact.type='button'
 contact.title='Keep the encoder pressed while turning. Press again to release.'
 controls.push(contact,button('Keep','keep'),button('Restore','restore'))
 contact.onclick=()=>{
  const p=get(),m=sessions.get(p)
  if(!m)return
  if(!m.contact)m.press(contact,notify,()=>get()===p&&sessions.get(p)===m&&!parent.hidden&&!box.hidden&&box.isConnected!==false&&!globalThis.document?.hidden)
  else if(m.contact.owner===contact)m.release()
  refresh()
 }
 controls[0].setAttribute('aria-label','Turn encoder counterclockwise')
 controls[1].setAttribute('aria-label','Turn encoder clockwise')
 const label=add(box,'span','frame-status bm-title')
 const trace=add(box,'div','bm-press')
 Object.assign(trace.style,{backgroundColor:'#0048bd',color:'#e1e1e1',padding:'9px 12px',flex:'0 0 100%',boxSizing:'border-box'})
 const time=add(trace,'span','bm-elapsed')
 const rail=add(trace,'div','bm-line')
 const fill=add(rail,'div','bm-hold-progress')
 Object.assign(rail.style,{marginTop:'7px',height:'3px',backgroundColor:'#153983'})
 Object.assign(fill.style,{height:'100%',backgroundColor:'#e1e1e1'})
 Object.assign(time.style,{font:'500 11px/1.1 ui-monospace,monospace',fontVariantNumeric:'tabular-nums'})
 rail.setAttribute('role','progressbar')
 rail.setAttribute('aria-label','Encoder hold')
 rail.setAttribute('aria-valuemin','0')
 rail.setAttribute('aria-valuemax','807')
 const scope=add(box,'div','bm-adc')
 const lanes=['TIM','COL','V/O','FM'].map(s=>{
  const row=add(scope,'div','bm-row')
  add(row,'span','bm-port',s)
  const line=add(row,'div','bm-line')
  return [add(line,'span','bm-cursor'),add(row,'span','bm-code')]
 })
 const scan=scanDesk(box,add,()=>sessions.get(get()),notify,refresh)
 const guide=add(box,'span','frame-status bm-guide')
 let at=null,queued=false,active=null
 function entered(m){
  if(active&&active!==m){closeScan(active);active.release(true)}
  active=m
 }
 const paint=m=>{
  drawSegments(m.cap,m.a)
  const c=m.contact
  scan(m)
  controls[0].disabled=controls[1].disabled=!!m.probe
  controls[2].disabled=controls[3].disabled=!!c||!!m.probe
  contact.disabled=!!m.probe||!!c&&c.owner!==contact
  contact.setAttribute('aria-pressed',String(!!c))
  const name=c?c.owner===contact?'Release':'Pressed':'Press + turn'
  if(contact.textContent!==name)contact.textContent=name
  trace.hidden=!c
  if(c){
   const v=Math.min(c.ticks,807)
   const mode=c.long?'Long press':String(v).padStart(3,'0')+' / 807 ms'
   time.textContent=mode+'   ·   '+(c.detents>0?'+':'')+c.detents+(Math.abs(c.detents)===1?' detent':' detents')
   fill.style.width=v/807*100+'%'
   fill.style.backgroundColor=c.long?'#f5ed59':'#e1e1e1'
   rail.setAttribute('aria-valuenow',v)
  }
  const title=m.caption()
  if(label.textContent!==title)label.textContent=title
  const cv=m.a[2]===21||m.a[0]===3||m.a[0]===4
  scope.hidden=!cv
  if(cv)lanes.forEach(([bar,code],i)=>{
   const q=m.a[36+i],txt=m.last==null?'—':String(q).padStart(4,'0')
   if(txt!==code.textContent){
    bar.style.left=q/4095*100+'%'
    code.textContent=txt
   }
  })
  const text=m.notice||(m.a[0]===0?'Starting the panel…':cv?(m.last==null?'Start audio to read the input converters.':'Timbre, colour, pitch, FM · Last scan'):'Drag to turn. Tap to press. Use Press + turn, Alt-drag or hold Space and turn.')
  let hint=text
  if(m.probe&&m.a[0]!==0)hint=m.notice||'Contact scan edits the live menu. Restore undoes menu changes. A hold on Version resets its settings.'
  else if(c)hint=c.long?'Turn to continue. Releasing now sends no click.':m.a[0]===2&&m.a[2]===23?'Long press resets the firmware settings.':'Turn while pressed. Release early to click the selected item.'
  if(guide.textContent!==hint)guide.textContent=hint
 }
 function queue(){
  if(queued||typeof requestAnimationFrame!=='function')return
  queued=true;requestAnimationFrame(frame)
 }
 function frame(time){
  queued=false
  const p=get(),m=sessions.get(p)
  if(!m||box.hidden||parent.hidden||box.isConnected===false){
   entered(null)
   at=null;return
  }
  if(at==null)at=time
  const d=Math.floor(time-at)
  if(d>0){at+=d;m.tick(d);paint(m)}
  queue()
 }
 function refresh(){
  const p=get()
  box.hidden=p?.id!=='braids'
  if(box.hidden){entered(null);return}
  if(sessions.has(p)&&reason(p))menuAction(p,'keep')
  const m=sessions.get(p)
  if(active!==m){
   entered(m)
   if(m)m.visible=()=>!box.hidden&&!parent.hidden&&box.isConnected!==false
  }
  open.hidden=!!m;open.disabled=!!reason(p)
  controls.forEach(b=>b.hidden=!m)
  label.hidden=!m
  if(!m){
   scan(null);at=null;scope.hidden=trace.hidden=true;guide.textContent=reason(p)||'Use the original 4-character display and Edit encoder.'
   return
  }
  m.sync();paint(m);queue()
 }
 refresh()
 return refresh
}
