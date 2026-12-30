import {edgeInterval} from './edges-panel.js'
// D’APRÈS · Snapshot interpolation and block-safe parameter history.
import {validMulti} from './yarns-state.js'
import {specs} from './panel.js'
import {catalog,restoreSettings} from './catalog.js'

const copy=x=>structuredClone(x)
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function sequencer(st){
 return st.n>=3&&(st.rows[0][0]&3)!==1&&!(st.rows[0][0]&4)&&
   st.rows.slice(1,st.n).every(row=>(row[0]&27)===1)
}

// Discrete fields always belong to a real endpoint. In particular, do not
// walk through intervening algorithms, clock divisions or segment bit masks.
export function interpolate(a,b,t){
 if(a.id!==b.id)throw new Error('Snapshots belong to different instruments')
 if(t<=0)return copy(a)
 if(t>=1)return copy(b)
 const p=copy(t<.5?a:b)
 const mix=(x,y)=>x+(y-x)*t,integer=(x,y)=>Math.round(mix(x,y))
 const vector=(x,y)=>x.map((v,i)=>mix(v,y[i]))
 p.note=integer(a.note,b.note);p.bpm=integer(a.bpm,b.bpm)
 if(p.id==='yarns'&&!p.yarns?.enabled)p.bpm=Math.max(42,Math.min(198,p.bpm))
 p.v=vector(a.v,b.v)
 if(a.ring&&b.ring){
  p.ring.amount=vector(a.ring.amount,b.ring.amount)
  p.ring.input=p.ring.input.map((v,i)=>a.ring.input[i]==null||b.ring.input[i]==null?v:mix(a.ring.input[i],b.ring.input[i]))
 }
 if(a.wires&&b.wires){
  p.wires.trim=vector(a.wires.trim,b.wires.trim)
  p.wires.dc=vector(a.wires.dc,b.wires.dc)
 }
 for(const [i,,,choices,,max=1] of specs[p.id]||[]){
  // Integer-only Edges snapshots predate CV capture. Preserve their
  // stepped interpolation. A fractional endpoint selects 1/128 st.
  if(p.id==='edges'&&edgeInterval(i)&&(!Number.isInteger(a.extras[i])||!Number.isInteger(b.extras[i]))){
   p.extras[i]=Math.round(128*mix(a.extras[i],b.extras[i]))/128
   continue
  }
  if(!choices)p.extras[i]=(max===1?mix:integer)(a.extras[i],b.extras[i])
 }
 if(a.keys&&b.keys&&a.keys.length===b.keys.length){
  p.keys=a.keys.map((row,i)=>vector(row,b.keys[i]))
 }
 if(a.peaks&&b.peaks){
  p.peaks.channels.forEach((ch,i)=>{
   const x=a.peaks.channels[i],y=b.peaks.channels[i]
   ch.values=vector(x.values,y.values)
   ch.width=integer(x.width,y.width)
  })
 }
 if(a.stages&&b.stages){
  const x=a.stages,y=b.stages
  for(let i=0;i<(a.extras[0]&&b.extras[0]?6:Math.min(x.n,y.n));i++){
   const row=p.stages.rows[i]
   row[1]=mix(x.rows[i][1],y.rows[i][1])
   // A sequencer stores its direction selector in the first row.
   if(i||!(sequencer(x)||sequencer(y)))row[2]=mix(x.rows[i][2],y.rows[i][2])
  }
 }
 return p
}

const between=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
const int=(v,min,max)=>Number.isInteger(v)&&between(v,min,max)
const unit=x=>between(x,0,1)
const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(unit)
// Reject stale or incomplete local snapshots before sending parameters to DSP.
function valid(p,current){
 if(p?.id==='yarns'&&p.yarns!==undefined&&!validMulti(p.yarns))return false
 if(!p||p.id!==current.id||p.vis!==current.vis||!vector(p.v,current.v.length)||
    !int(p.note,12,105)||!(p.id==='yarns'&&p.yarns?.enabled?int(p.bpm,40,240):int(p.bpm,42,198))||!Array.isArray(p.extras)||
    p.extras.length!==current.extras.length||!p.extras.every(Number.isFinite))return false
 const row=catalog.find(r=>r[0]===p.id)
 if(!row||!int(p.mode,0,row[5].split('|').length-1))return false
 for(const [i,,,opts,min=0,max=1] of specs[p.id]||[]){
  if(p.id==='edges'&&edgeInterval(i)){
   if(!Number.isFinite(p.extras[i])||!int(128*p.extras[i],128*min,128*max))return false
   continue
  }
  if(opts?!int(p.extras[i],0,opts.split('|').length-1):!(max===1?between:int)(p.extras[i],min,max))return false
 }
 if(p.id==='frames'&&(!Array.isArray(p.keys)||!int(p.keys.length,2,64)||
    !p.keys.every((r,i)=>vector(r,5)&&(!i||r[0]>p.keys[i-1][0]))))return false
 if(p.id==='stages'){
  const st=p.stages
  if(!st||st.mode!==p.mode||!int(st.n,1,6)||!int(st.listen,0,p.extras[0]?5:st.n-1)||
     !Array.isArray(st.rows)||st.rows.length!==6||!st.rows.every(r=>
       Array.isArray(r)&&r.length===3&&int(r[0],0,31)&&unit(r[1])&&unit(r[2])))return false
 }
 if(p.id==='peaks'){
  const lanes=p.peaks?.channels
  if(!Array.isArray(lanes)||lanes.length!==2||!lanes.every(c=>c&&int(c.fn,0,11)&&
    int(c.division,1,8)&&int(c.width,1,98)&&int(c.manual,0,2)&&int(c.half,0,1)&&vector(c.values,4)))return false
 }
 return true
}

export function createMorph(parent,getState,apply){
 const doc=parent.ownerDocument
 const el=(tag,base,cls,text='')=>{
  const e=doc.createElement(tag);e.className=cls;e.textContent=text;base.append(e)
  return e
 }
 const button=(base,cls,label,task)=>{
  const e=el('button',base,cls,label);e.type='button';e.onclick=task;return e
 }
 const bar=el('section',parent,'morph-strip')
 bar.setAttribute('aria-label','Parameter snapshots')
 const caption=el('div',bar,'morph-caption')
 el('strong',caption,'','Morph')
 const display=el('span',caption,'morph-readout')
 const rail=el('div',bar,'morph-rail')
 const storeA=button(rail,'morph-store','Store A',()=>store(0))
 const a=button(rail,'morph-slot','A',()=>recall(0))
 const track=el('div',rail,'morph-track')
 const fader=el('input',track,'morph-fader')
 Object.assign(fader,{type:'range',min:0,max:1000,step:1,value:500})
 fader.setAttribute('aria-label','Morph A to B')
 const b=button(rail,'morph-slot','B',()=>recall(1))
 const storeB=button(rail,'morph-store','Store B',()=>store(1))
 const history=el('div',bar,'morph-history')
 const undo=button(history,'','Undo',()=>travel(-1))
 const redo=button(history,'','Redo',()=>travel(1))
 undo.title='Undo parameter change (Ctrl or Cmd + Z)'
 redo.title='Redo parameter change (Ctrl or Cmd + Shift + Z)'
 for(const slot of [a,b]){
  slot.title='Recall '+slot.textContent;slot.setAttribute('aria-label',slot.title)
 }
 const memory=new Map()
 let name,key,slots=[],past=[],future=[],now,gesture=null,group=null,busy=false,temporary=false
 function reset(){
  const p=getState()
  name=p.id;key='dapres-morph-v1-'+name
  const cache=memory.get(name)
  slots=cache?.slots||[null,null];temporary=!!cache?.temporary
  if(!memory.has(name)){
   try{
    const saved=JSON.parse(localStorage.getItem(key))
    if(Array.isArray(saved)&&saved.length===2)slots=saved.map(q=>q?.id===p.id?restoreSettings(catalog.find(r=>r[0]===p.id),q):null).map(q=>valid(q,p)?q:null)
   }catch{temporary=true}
  }
  past=[];future=[];gesture=group=null
  now={p:copy(p),pos:match(p)}
  fader.value=500
  sync()
 }
 function match(p){return same(slots[0],p)?0:same(slots[1],p)?1:null}
 function sync(){
  const {pos}=now
  const [A,B]=slots
  a.disabled=!A;b.disabled=!B
  fader.disabled=!A||!B
  undo.disabled=!past.length;redo.disabled=!future.length
  a.setAttribute('aria-pressed',pos===0);b.setAttribute('aria-pressed',pos===1)
  storeA.title=A?'Replace snapshot A':'Save this setting as A'
  storeB.title=B?'Replace snapshot B':'Save this setting as B'
  if(pos!=null)fader.value=Math.round(1000*pos)
  const percent=Math.round(pos*100)
  const label=!A&&!B?'Store A and B':!A?'Store A':!B?'Store B':pos==null?'Edited':
    'A '+(100-percent)+'% / B '+percent+'%'
  display.textContent=label+(temporary?' · Session only':'')
  fader.setAttribute('aria-valuetext',label)
  track.classList.toggle('is-idle',fader.disabled||pos==null)
 }
 function store(i){
  slots[i]=copy(getState())
  try{localStorage.setItem(key,JSON.stringify(slots));temporary=false}catch{temporary=true}
  memory.set(name,{slots,temporary})
  now.pos=i
  // Previous dial positions describe a different pair after an overwrite.
  for(const frame of [...past,...future])frame.pos=match(frame.p)
  sync()
 }
 function send(){
  busy=true
  try{apply(copy(now.p))}finally{busy=false}
 }
 function record(p,pos,play){
  if(same(p,now.p)){now.pos=pos;sync();return}
  if(!gesture||group!==gesture){
   past.push(now)
   if(past.length>96)past.shift()
   group=gesture
  }
  future=[]
  now={p:copy(p),pos}
  if(play)send()
  sync()
 }
 function mark(){
  if(busy||!now)return
  const p=getState()
  if(p.id!==name){reset();return}
  if(!same(now.p,p))record(p,match(p),false)
 }
 function recall(i){if(slots[i])record(slots[i],i,true)}
 function travel(delta){
  const src=delta<0?past:future,dest=delta<0?future:past
  if(!src.length)return
  finish();dest.push(now);now=src.pop();send();sync()
 }
 function finish(){
  if(group&&past.length&&same(past.at(-1).p,now.p)){past.pop();sync()}
  gesture=group=null
 }
 fader.oninput=()=>{
  if(!slots[0]||!slots[1])return
  const x=+fader.value/1000
  record(interpolate(slots[0],slots[1],x),x,true)
 }
 // One entry per drag (including the scope) or held keyboard adjustment.
 doc.addEventListener('pointerdown',e=>{
  finish()
  if(e.target.type==='range'||e.target.id==='scope'||e.target.id==='editMap')gesture={}
 },true)
 for(const event of ['pointerup','pointercancel','keyup'])doc.addEventListener(event,finish,true)
 doc.defaultView?.addEventListener('blur',finish)
 doc.addEventListener('keydown',e=>{
  if(!now||e.defaultPrevented||e.target.isContentEditable||e.target.closest('dialog,textarea,input:not([type=range])'))return
  if((e.metaKey||e.ctrlKey)&&!e.altKey){
   const key=e.key.toLowerCase()
   if(key==='z'||key==='y'){e.preventDefault();travel(e.shiftKey||key==='y'?1:-1)}
  }else if(e.target.type==='range'&&!e.repeat){finish();gesture={}}
 },true)
 return {reset,mark,sync}
}
