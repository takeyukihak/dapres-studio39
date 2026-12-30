import {channelTrim} from './edges-trim.js'
// D’APRÈS · Edges CV recording. GPL-3.0-or-later.
// The audio thread keeps a take separate from the editable patch. Only Apply
// copies its signed pitch intervals back to the matching voice's settings.
const gate=[3,7,11,13],names=['I','II','III','IV']
const validVoice=k=>Number.isInteger(k)&&k>=0&&k<4
const base=k=>19+9*k
const operations=['','start','next','finish','discard']
export function edgeStatus(s){
 const take=s.edgeTake
 if(!take||!s.dsp?.edgesTake)return null
 const r=new Int32Array(s.dsp.memory.buffer,s.dsp.edgesTake(),15)
 if(r[0]===0)return null
 return {id:take.id,seq:take.seq,phase:r[0],channel:r[1],code:r[2],root:r[3],
  path:r[4],count:r[5],rootPitch:r[6],steps:[0,...r.slice(7,6+r[5])],pitch:r[14]}
}
export function edgeAction(s,d){
 const op=operations.indexOf(d?.op)
 const invalid=()=>({id:d?.id,seq:d?.seq,phase:0,error:'Capture unavailable. Start a new take.'})
 if(!s?.dsp?.edgesRecord||s.id!=='edges'||op<1||!validVoice(d.channel)||
    !Number.isSafeInteger(d.id)||!Number.isSafeInteger(d.seq))return invalid()
 if(op===1){
  if(s.edgeTake||![1,2].includes(d.path))return invalid()
 }else if(!s.edgeTake||s.edgeTake.id!==d.id||s.edgeTake.channel!==d.channel||s.edgeTake.seq>=d.seq)return invalid()
 if(!s.dsp.edgesRecord(op,d.channel,d.path??0))return invalid()
 s.edgeTake={id:d.id,seq:d.seq,channel:d.channel}
 const result=edgeStatus(s)
 if(result?.phase!==1)s.edgeTake=null
 return result??{id:d.id,seq:d.seq,phase:0}
}
const units=word=>word===0?'0':(word>0?'+':'')+Number((word/128).toFixed(3))
const fingerprint=(p,k)=>[p.edgesTrim?.[k]?.join(),p.original,p.extras[gate[k]],...p.extras.slice(base(k),base(k)+9)].join('/')
const validTake=r=>r&&validVoice(r.channel)&&[1,2].includes(r.path)&&Number.isInteger(r.count)&&
 r.count>=1&&r.count<=8&&Array.isArray(r.steps)&&r.steps.length===r.count&&r.steps[0]===0&&
 r.steps.every(x=>Number.isInteger(x)&&Math.abs(x)<=15360)
let identity=0

export function createEdgesCapture(root,get,send,change,live){
 root.classList.add('edges-capture')
 const make=(parent,kind,cls,label)=>{
  const el=document.createElement(kind)
  if(cls)el.className=cls
  if(label)el.textContent=label
  parent.append(el);return el
 }
 function button(parent,label,fn){
  const b=make(parent,'button','',label)
  b.type='button';b.onclick=fn;return b
 }
 const main=make(root,'div','ec-main')
 const title=make(main,'strong','ec-title','Capture CV')
 const select=(label,items)=>{
  const el=make(main,'select')
  el.setAttribute('aria-label',label)
  items.forEach((name,i)=>{make(el,'option','',name).value=String(i)})
  return el
 }
 const voice=select('Voice',names.map(n=>'Voice '+n))
 const path=select('Capture pitch input',['12-bit','Quantized'])
 const readout=make(main,'output','ec-value')
 const commands=make(main,'div','ec-commands')
 const rec=button(commands,'Record',()=>start())
 const next=button(commands,'Next step',()=>step())
 const finish=button(commands,'Finish',()=>dispatch('finish'))
 const commit=button(commands,'Apply take',()=>apply())
 const cancel=button(commands,'Discard',()=>discard())
 const ribbon=make(root,'div','ec-steps')
 const cells=Array.from({length:8},(_,k)=>{
  const cell=make(ribbon,'button','ec-cell')
  cell.type='button'
  cell.onclick=()=>{if(mode==='review'&&k<take.count){detail=k;draw()}}
  make(cell,'small','',String(k+1).padStart(2,'0'))
  return {cell,value:make(cell,'b')}
 })
 const hint=make(root,'p','ec-hint')
 hint.setAttribute('role','status')
 let reference=null,original='',k=0,channelPath=1,detail=0,id=0,seq=0,mode='idle',busy=false,take=null,message=''
 const active=()=>mode==='record'||mode==='review'
 const locked=()=>busy||active()
 const conflict=()=>active()&&(reference!==get()||fingerprint(get(),k)!==original)
 const currentPath=()=>get()?.extras?.[base(k)]===2?2:1
 voice.onchange=()=>{
  if(!locked()){k=+voice.value;channelPath=currentPath();message=''}
  draw()
 }
 path.onchange=()=>{
  if(!locked()){channelPath=+path.value+1;message=''}
  draw()
 }
 const trim=channelTrim(root,get,change,live,locked)
 function dispatch(op){
  if(busy||mode!=='record')return
  busy=true;message=''
  send({edgesRecord:{op,channel:k,path:channelPath,id,seq:++seq}})
  draw()
 }
 function start(){
  if(locked()||get()?.id!=='edges')return
  if(!live()){message='Press Play before recording.';draw();return}
  reference=get();original=fingerprint(reference,k)
  id=++identity;seq=0;take=null;mode='record';dispatch('start')
 }
 function step(){
  if(!take)return
  dispatch(take.count===8?'finish':'next')
 }
 function status(r){
  if(mode!=='record'||!r||r.id!==id||r.seq!==seq)return
  busy=false
  if(![1,2].includes(r.phase)||r.channel!==k||!validTake(r)){
   discard(r.error||'Capture stopped. The saved intervals are unchanged.');return
  }
  take=r
  if(r.phase===2){mode='review';detail=r.count-1}
  draw()
 }
 function apply(){
  if(mode!=='review'||conflict()||!validTake(take))return
  const e=reference.extras,j=base(k)
  e[gate[k]]=5;e[j]=take.path;e[j+1]=take.count
  for(let i=1;i<take.count;i++)e[j+1+i]=take.steps[i]/128
  mode='idle';take=null;message='Applied to voice '+names[k]+'. Edit arp is active.'
  change();draw()
 }
 function discard(note=''){
  const stop=mode==='record'?{op:'discard',channel:k,id,seq:++seq}:null
  busy=false;mode='idle';take=null;message=note;id=0
  if(stop)send({edgesRecord:stop})
  draw()
 }
 function reset(){
  trim.stop();discard()
  reference=null;k=0;channelPath=currentPath()
 }
 function sync(){
  const p=get()
  if(p?.id!=='edges'){
   if(mode!=='idle')reset()
   root.hidden=true;reference=null;return
  }
  if(p!==reference){
   if(locked()||mode==='menu')discard()
   reference=p;k=0;channelPath=currentPath();message=''
  }
  draw()
 }
 function hold(i){
  if(get()?.id!=='edges'||!validVoice(i))return false
  if(locked())return true
  if(mode==='menu'){discard();return true}
  mode='menu';k=i;channelPath=currentPath();message='';draw();return true
 }
 function press(i){
  if(get()?.id!=='edges'||!validVoice(i))return false
  if(mode==='idle')return trim.advance()
  if(busy)return true
  if(mode==='record'&&take){
   if(i===((take.count-1)&3))dispatch('finish')
   else if(i===(take.count&3))step()
  }else if(mode==='menu'){
   message=''
   if(i===0)channelPath=3-channelPath
   if(i===1){
    const e=get().extras,g=gate[k]
    e[g]=e[g]===5?0:5;message='Voice '+names[k]+' · '+(e[g]===5?'Edit arp':'Hold')
    change()
   }
   if(i===2)start()
   if(i===3){mode='idle';trim.begin(k)}
   draw()
  }
  return true
 }
 function draw(){
  const p=get()
  trim.sync()
  root.hidden=p?.id!=='edges'
  if(root.hidden)return
  const ready=mode==='idle'||mode==='menu',record=mode==='record',review=mode==='review'
  root.dataset.phase=mode
  voice.value=String(k);path.value=String(channelPath-1)
  voice.disabled=path.disabled=locked()
  title.textContent=review?'Review CV':record?'Recording':mode==='menu'?'Wave menu':'Capture CV'
  rec.hidden=!ready;next.hidden=finish.hidden=!record;commit.hidden=!review;cancel.hidden=mode==='idle'
  cancel.textContent=mode==='menu'?'Close':'Discard'
  const n=take?.count??0
  next.disabled=finish.disabled=busy||!n
  next.hidden=!record||n===8
  commit.disabled=conflict()
  ribbon.hidden=ready
  const code=take?.code
  readout.textContent=review?'Step '+(detail+1)+'   ·   '+(take.steps[detail]/128)+' st':
   take?n+' / 8   ·   ADC '+String(code).padStart(4,'0'):''
  if(!ready)for(let i=0;i<8;i++){
   const {cell,value}=cells[i],word=take?.steps[i]
   cell.dataset.state=i>=n?'empty':(record?i===n-1:i===detail)?'current':'set'
   cell.disabled=!review||i>=n
   cell.setAttribute('aria-pressed',String(review&&i===detail))
   cell.setAttribute('aria-label','Step '+(i+1)+(i<n?', '+(word/128)+' semitones':', empty'))
   const text=i>=n?'·':i?units(word):'Root'
   if(value.textContent!==text)value.textContent=text
   cell.title=i<n?(word/128)+' st · '+word+' / 128':''
  }
  const text=message||(conflict()?'The destination changed. Discard this take before recording again.':
   mode==='menu'?'Wave I selects pitch resolution. II toggles Edit arp. III starts a take. IV opens calibration. Hold to exit.':
   ready?'Patch V/oct or turn Frequency. Record opens the voice and follows the root until Next step.':
   review?'Select a step for its exact interval. Apply replaces the arp on voice '+names[k]+' and selects Edit arp.':
   !n?'Reading V/oct…':
   (n===1?'Set the root. ':'Adjust the current interval. ')+(n<8?'Next step or Wave '+names[n&3]+' advances. ':'')+'Finish or Wave '+names[(n-1)&3]+' opens review.')
  if(hint.textContent!==text)hint.textContent=text
 }
 sync()
 return {sync,status,reset,hold,press}
}
