// A Stages control chain runs independently from the audio graph. The
// original firmware decides which edits propagate across the rear link.
// The host applies one complete result to the patch, including when paused.
import {stagePatch} from './stages.js'
import {ribbons} from './rack-rear.js'
const live=new WeakMap(),name=['Ramp','Step','Hold','Alt']
const label=k=>String(k+1).padStart(2,'0')
const same=(a,b)=>a?.length===b.length&&a.every((v,i)=>v===b[i])
function snapshot(group,state){
 return group.map(({key,p})=>{
  const temp={...p}
  if(temp.stages?.mode!==p.mode)stagePatch({mem:new Float32Array(20),inputPtr:0,beat:0},temp)
  const rows=temp.stages.rows.map(r=>r[0])
  let mask=0
  for(let j=0;j<6;j++){
   const source=p.extras[j+1]
   if((source?source!==1:(rows[j]&24)===8)||state.edges.some(e=>e.to===key&&e.input==='stage:'+j))mask|=1<<j
  }
  return {st:temp.stages,rows,mask}
 })
}
let compiled
async function firmware(){
 if(!compiled)compiled=(async()=>{
  const r=await fetch('stages.wasm')
  if(!r.ok)throw Error('Stages firmware unavailable.')
  return WebAssembly.compile(await r.arrayBuffer())
 })().catch(e=>{compiled=null;throw e})
 return compiled
}
export class StageContacts{
 constructor(group,state,v,view){
  this.group=group;this.state=state;this.v=v;this.view=view
  this.contacts=new Map();this.useLive=false
  this.armed=false;this.first=-1
  this.abort=()=>this.cancel('Press cancelled.')
 }
 valid(){
  return same(ribbons(this.state.nodes).find(x=>x.includes(this.group[0])),this.group)
 }
 cancel(text){
  clearTimeout(this.alarm)
  this.win?.removeEventListener('blur',this.abort)
  this.contacts.clear();this.data=null;this.first=-1;this.armed=false
  this.view?.paint(text)
 }
 gateReading(before=snapshot(this.group,this.state)){
  if(!this.useLive)return {masks:before.map(q=>q.mask)}
  const r=this.view.readGates?.()
  if(!r||r.wait)return {wait:r?.wait||'Waiting for audio.'}
  if(before.some((q,i)=>q.mask!==r.route[i]||+(!!this.group[i].p.extras[14])!==r.probe[i]))
   return {wait:'Waiting for the new gate settings.'}
  return r
 }
 begin(){
  this.before=snapshot(this.group,this.state)
  const reading=this.gateReading(this.before)
  if(reading.wait){this.cancel(reading.wait);return false}
  this.gateMasks=reading.masks
  const ptr=this.v.stageButtons(this.group.length)
  const data=this.data=new Uint8Array(this.v.memory.buffer,ptr,16*this.group.length)
  this.before.forEach(({rows},i)=>{
   for(let k=0;k<6;k++)data[16*i+k]=rows[k]&7
   data[16*i+6]=this.gateMasks[i]
  })
  // Prime the mask read by the last board, or settled patch routing.
  // Never replay the 2000-update hold over an already retained map.
  this.v.stagePoll(12)
  this.last=Math.floor(performance.now());this.changed=false;this.request=0
  return true
 }
 scan(ms){
  if(!ms)return
  this.v.stagePoll(Math.min(8192,ms))
  // A complete request has arrived back at the very first board.
  // During initial forwarding an uninitialized remote channel can
  // carry the 0xf0 default flag. Only 0xfd..0xff are real requests.
  if(this.data[8]>=253)this.request=this.data[8]
 }
 commit(final){
  if(!this.request&&!final)return
  const now=snapshot(this.group,this.state)
  if(!this.valid()||now.some(({rows,mask},i)=>mask!==this.before[i].mask||!same(rows,this.before[i].rows))){
   this.cancel('Configuration changed. Press again.');return
  }
  if(this.useLive&&!same(this.gateReading(now).masks,this.gateMasks)){
   this.cancel('Audio gate map changed. Press again.');return
  }
  let dirty=false
  now.forEach(({st,rows},i)=>{
   for(let k=0;k<6;k++){
    const code=(rows[k]&24)|this.data[i*16+k]
    if(code===rows[k])continue
    dirty=true
    this.group[i].p.stages=st;st.rows[k][0]=code
   }
  })
  if(dirty){
   this.before=snapshot(this.group,this.state)
   this.changed=true
   this.view.commit()
  }
  const result=this.request===255?'Loop request':this.request===254?'Segment type':this.request===253?'Alternate type':''
  if(result)this.message=result+(dirty?' applied.':' unchanged.')
  if(final&&!this.changed&&!result&&!this.message)this.message='No change. Choose endpoints inside one gate group.'
  this.request=0
  this.view.paint(this.message)
 }
 advance(){
  const now=Math.floor(performance.now())
  this.scan(Math.max(0,now-this.last));this.last=now
 }
 schedule(){
  clearTimeout(this.alarm)
  if(!this.contacts.size)return
  const due=Math.min(...Array.from(this.contacts.values(),c=>c.next))
  if(!Number.isFinite(due))return
  this.alarm=setTimeout(()=>{
   if(!this.data)return
   if(!this.valid()||[...this.contacts.values()].some(c=>c.el.isConnected===false))return this.abort()
   this.advance()
   for(const c of this.contacts.values()){
    const elapsed=this.last-c.at
    c.next=c.at+(elapsed<24?24:elapsed<844?844:elapsed<3102?3102:Infinity)
   }
   this.commit(false);this.schedule()
  },Math.max(1,due-this.last))
 }
 bit(k,on){
  const i=16*Math.floor(k/6)+7,mask=1<<(k%6)
  this.data[i]=on?this.data[i]|mask:this.data[i]&~mask
 }
 down(k,source,el){
  if(!this.valid()||this.contacts.has(k)||this.contacts.size===2)return
  if(this.armed){
   if(this.first===k){this.first=-1;this.view.paint('Choose a first endpoint.');return}
   if(this.first<0){this.first=k;this.view.paint('Now choose the other endpoint.');return}
   const first=this.first
   this.pulse(first,k);return
  }
  if(!this.contacts.size){
   if(!this.begin())return
   this.message=''
   this.win=el.ownerDocument?.defaultView;this.win?.addEventListener('blur',this.abort)
  }else this.advance()
  this.contacts.set(k,{source,el,at:this.last,next:this.last+24})
  this.bit(k,true);this.schedule();this.view.paint('Holding '+[...this.contacts.keys()].map(label).join(' + '))
 }
 up(k,source,cancel=false){
  if(this.contacts.get(k)?.source!==source)return
  if(cancel||!this.valid())return this.abort()
  this.advance();this.contacts.delete(k);this.bit(k,false)
  if(this.contacts.size){this.commit(false);this.schedule();return}
  // Flush the final release and its packet across at most five hops.
  this.scan(16);this.commit(true);this.cancel(this.message)
 }
 pulse(...keys){
  if(!this.valid()||this.contacts.size)return
  if(!this.begin())return
  this.message=''
  for(const k of keys)this.bit(k,true)
  this.scan(32)
  for(const k of keys)this.bit(k,false)
  this.scan(16);this.commit(true);this.cancel(this.message)
 }
}

// Both the compact strip and the original panel send the same switch
// identifiers. Never consume a direct edit when the option is disabled.
export function attachStageButton(el,key,get){
 if(!/^kind[0-5]$/.test(key))return
 const previous={}
 for(const id of ['pointerdown','pointerup','pointercancel','lostpointercapture','keydown','keyup','blur','click','contextmenu'])previous[id]=el['on'+id]
 const access=()=>{
  const p=get(),session=live.get(p)
  if(!session||!session.valid())return
  const i=session.group.findIndex(n=>n.p===p)
  return i>=0?{session,k:i*6+Number(key.at(-1))}:undefined
 }
 let owned=false
 const handle=(id,f)=>{el['on'+id]=e=>{
  if(el.isConnected===false)return
  const s=access()
  if(id==='pointerdown')owned=!!s
  // A press can outlive the opt-in or the rear link. Its trailing click
  // must not change a segment in the now-direct control path.
  if(id==='click'&&owned&&(e?.detail||e?.pointerType)){owned=false;return}
  if(!s)return previous[id]?.call(el,e)
  f(e,s.session,s.k)
 }}
 handle('pointerdown',(e,s,k)=>{
  if(e.button!==0||s.contacts.has(k))return
  el.setPointerCapture?.(e.pointerId);s.down(k,e.pointerId,el)
 })
 for(const id of ['pointerup','pointercancel','lostpointercapture'])
  handle(id,(e,s,k)=>s.up(k,e.pointerId,id!=='pointerup'))
 const keyEvent=(e,s,k,down)=>{
  if(e.key!==' '&&e.key!=='Enter')return
  e.preventDefault();e.stopPropagation()
  if(!e.repeat){if(down)s.down(k,e.key,el);else s.up(k,e.key)}
 }
 handle('keydown',(e,s,k)=>keyEvent(e,s,k,true))
 handle('keyup',(e,s,k)=>keyEvent(e,s,k,false))
 handle('blur',(e,s,k)=>{
  if(typeof s.contacts.get(k)?.source==='string')s.abort()
  previous.blur?.call(el,e)
 })
 handle('contextmenu',e=>e.preventDefault())
 handle('click',(e,s,k)=>{
  if(e?.detail||e?.pointerType||s.contacts.size)return
  if(s.armed)s.down(k,'assist',el);else s.pulse(k)
 })
}

export function stageSwitchDesk(box,group,state,ui,editor,readGates){
 const {el,button,change,report}=ui
 const controls=el(box,'div','','rearEdit')
 let session=live.get(group[0].p)
 if(session&&!same(session.group,group))session=null
 if(session&&[...session.contacts.values()].some(c=>c.el.isConnected===false))session.abort()
 const toggle=button(controls,'Firmware buttons',async()=>{
  if(session){
   session.cancel()
   for(const b of group)live.delete(b.p)
   session=null;paint();return
  }
  toggle.disabled=true
  try{
   const mod=await firmware()
   if(box.isConnected===false)return
   const v=new WebAssembly.Instance(mod).exports
   v._initialize()
   if(!v.stageButtons||!v.stagePoll)throw Error()
   session=new StageContacts(group,state,v,view)
   if(!session.valid()){session=null;return}
   for(const b of group)live.set(b.p,session)
   paint('Tap for type. Hold for a loop or press two pads together.')
  }catch{report('Could not load the Stages controls. Direct editing remains available.')}
  finally{toggle.disabled=false}
 })
 const pair=button(controls,'Loop pair',()=>{
  const arm=!session.armed
  session.cancel();session.armed=arm;paint(arm?'Choose the first endpoint, then the second.':'Selection cancelled.')
 })
 const use=button(controls,'Live gates',()=>{
  if(!session)return
  session.cancel();session.useLive=!session.useLive
  paint(session.useLive?'Gate grouping follows the audio chain.':'Using settled patch routing.')
 })
 use.title='Use the gate map last polled by the rightmost board. Turn off for editing with playback stopped.'
 const info=el(controls,'span','')
 info.style.fontVariantNumeric='tabular-nums'
 const status=el(controls,'output','')
 status.setAttribute('aria-live','polite')
 const grid=el(box,'div','','rearGrid')
 const pads=[]
 group.forEach((board,i)=>{
  const card=el(grid,'div','','rearUnit'),strip=el(card,'div','','rearStrip')
  for(let j=0;j<6;j++){
   const k=i*6+j,b=button(strip,label(k),()=>{})
   b.style.touchAction='none'
   attachStageButton(b,'kind'+j,()=>board.p)
   pads.push(b)
  }
 })
 let waiting=''
 function gates(){
  info.hidden=!session?.useLive
  if(info.hidden)return
  const r=session.gateReading()
  if(waiting&&waiting===status.textContent&&!r.wait)status.textContent='Choose a segment or a loop pair.'
  waiting=r.wait||''
  const held=[]
  r.lanes?.forEach((q,k)=>{
   if(q.remaining)held.push('Gate '+label(k)+' held '+(q.remaining*.001024).toFixed(3)+' / 2.048 s')
  })
  info.textContent=r.wait||(held.length>3?held.slice(0,3).join(' · ')+' · '+(held.length-3)+' more held':held.join(' · '))||'Audio map · 48 ms readings'
  if(session.data&&!same(r.masks,session.gateMasks))session.cancel('Audio gate map changed. Press again.')
 }
 function paint(message){
  if(box.isConnected===false)return
  toggle.setAttribute('aria-pressed',!!session)
  grid.hidden=pair.hidden=!session
  use.hidden=!session||!readGates
  use.setAttribute('aria-pressed',!!session?.useLive)
  gates()
  if(!session){status.textContent='';return}
  pair.setAttribute('aria-pressed',session.armed)
  if(message)status.textContent=message
  const configs=snapshot(group,state)
  pads.forEach((b,k)=>{
   const bits=configs[Math.floor(k/6)].rows[k%6]
   const txt='Switch '+label(k)+' · '+name[bits&3]+(bits&4?' · Loop':'')
   b.setAttribute('aria-label',txt);b.title=txt
   b.setAttribute('aria-pressed',!!(bits&4))
   b.classList.toggle('lit',session.contacts.has(k)||session.first===k)
  })
 }
 const view={paint,readGates,commit(){editor();change(null);report('Stages switch edit applied.')}}
 if(session)session.view=view
 paint(session?.armed?'Select loop endpoints.':'Tap for type. Hold for a loop or press two pads together.')
 return Object.assign(()=>paint(),{gates})
}
