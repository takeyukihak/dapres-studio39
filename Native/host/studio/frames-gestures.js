// D’APRÈS Frames. Opt-in panel events derived from Émilie Gillet's
// frames/ui.cc and drivers/switches.h. See frames-gestures-notes.txt.
// All transient state belongs to one patch object. Nothing is serialized.
const sessions=new WeakMap()
const curves=['Step','Linear','Ease in','Ease out','Sine','Bounce']
const isButton=k=>k==='frameAdd'||k==='frameDel'
import {framePreview} from './frames-animation.js'
import {FrameScan,frameNearest,position,pot,keyAt,rawFrame} from './frames-scan.js'
export {frameNearest} from './frames-scan.js'
const gain=v=>Math.floor(Math.fround(Math.fround(v)*65535))
const gains=r=>r.slice(1).map(gain)
const copy=rows=>rows.map(row=>row.slice())
const percent=v=>Math.round(v*100)+'%'
const clock=()=>performance.now()

function closeScan(s){
 if(!s?.scan)return
 clearTimeout(s.scan.timer)
 s.scan=null
}
function address(p,s){
 return s?.scan?s.scan.raw[4]:position(p.v[0])
}
function syncScan(p,s,at=Math.floor(clock())){
 const q=s.scan
 if(!q)return false
 // An explicit Studio bank edit supersedes a pending gain movement.
 if(q.bank!==p.keys){
  closeScan(s);s.scan=new FrameScan(p,s,at)
  return true
 }
 let changed=false
 while(q.pending&&q.last<at){
  q.last++
  if(q.poll(p,s)){
   changed=true
   touch(s,q.last)
  }
 }
 q.last=at
 return changed
}
function schedule(p,s){
 const q=s.scan
 if(!q||!q.pending||q.timer!=null||!s.sender)return
 const sender=s.sender
 // Event times are calculated one millisecond at a time. Never redraw
 // the entire patch 1,000 times a second. Only publish a changed batch.
 q.timer=setTimeout(()=>{
  q.timer=null
  if(sessions.get(p)!==s||s.scan!==q)return
  if(!sender.owns(p)||s.mode!==p.mode){closeScan(s);return}
  const changed=syncScan(p,s)
  sender.draw()
  if(changed)sender.send()
  schedule(p,s)
 },12)
}
export function frameEditLight(p){
 const s=sessions.get(p)
 if(!s?.scan||p.mode>=3||s.mode!==p.mode||s.scan.bank!==p.keys)return
 return s.scan.duty(p,s)
}
function closest(p){
 return p.mode>=3?-1:frameNearest(p.keys,position(p.v[0]))
}
function fresh(p){
 const n=closest(p),t=p.v[0]
 // Studio has no independent physical gain positions in keyframe mode.
 // Seed them just once on entry, then let them stay where the user left them.
 const r=p.keys.reduce((a,b)=>Math.abs(t-a[0])<=Math.abs(t-b[0])?a:b)
 return {mode:p.mode,base:p.mode===2?1:p.mode,polyReturn:1,
   pots:p.mode===4?p.v.slice(0,4).map(pot):gains(p.keys[n]||r),
   pin:null,layer:'normal',count:0,at:-Infinity,clear:false}
}
function state(p){
 const s=sessions.get(p)
 if(!s)return
 if(p.mode!==s.mode){closeScan(s);Object.assign(s,fresh(p))}
 if(s.clear&&s.clear!==JSON.stringify(p.keys))s.clear=false
 if(s.pin!==null&&!p.keys.some(r=>r[0]===s.pin))s.pin=null
 return s
}
function current(p,s){
 if(s.scan)return s.scan.target(p,s)
 return s.pin===null?closest(p):p.keys.findIndex(r=>r[0]===s.pin)
}
function snapshot(p,s){
 return {keys:copy(p.keys),mode:p.mode,v:p.v.slice(0,4),
  parameters:p.extras.slice(0,10),pots:s.pots.slice(),base:s.base,polyReturn:s.polyReturn}
}
function load(p,s,data){
 closeScan(s)
 p.keys=copy(data.keys)
 p.v.splice(0,4,...data.v)
 p.extras.splice(0,10,...data.parameters)
 p.mode=data.mode
 Object.assign(s,fresh(p),{pots:data.pots.slice(),base:data.base,polyReturn:data.polyReturn})
}
function touch(s,at){
 if(at-s.at>500){
  s.count=0
  if(s.layer==='saved'||s.layer==='cleared')s.layer='normal'
 }
 s.at=at
}
export function frameAction(p,action){
 if(p?.id!=='frames')return ''
 if(action==='disable'){
  closeScan(sessions.get(p))
  sessions.delete(p)
  return 'Studio controls restored.'
 }
 if(action==='enable'){
  if(!state(p))sessions.set(p,fresh(p))
  return 'Panel gestures on. Hold Add for curves or Delete for response.'
 }
 const s=state(p)
 if(!s)return ''
 if(action==='scan'&&p.mode<3){
  if(s.scan){closeScan(s);return 'Direct gesture edits restored.'}
  s.scan=new FrameScan(p,s,Math.floor(clock()))
  return 'Pot scan on. The four gains stay in place while Frame moves.'
 }
 syncScan(p,s)
 // A click may land after the next scan but before its scheduled repaint.
 // Recheck the confirmation against the actual, newly advanced bank.
 if(s.clear&&s.clear!==JSON.stringify(p.keys))s.clear=false
 if(action==='confirm'&&s.clear){
  // The Studio schema always requires two valid rows. A blank bank is
  // represented by Direct gains, with two identical inactive endpoints.
  s.undo=snapshot(p,s)
  const v=p.mode===4?p.v.slice(0,4):s.pots.map(n=>n/65536)
  p.keys=[[0,...v],[1,...v]]
  p.v.splice(0,4,...v)
  closeScan(s)
  s.mode=p.mode=4
  s.pin=null;s.clear=false;s.layer='cleared';s.count=0;s.at=clock()
  return 'Bank cleared. Direct gains active. Undo is available this session.'
 }
 s.clear=false
 if(action==='undo'&&s.undo){
  load(p,s,s.undo);delete s.undo
  return 'Previous bank restored.'
 }
 if(action==='recall'&&s.saved){
  s.undo=snapshot(p,s)
  load(p,s,s.saved)
  return 'Session snapshot recalled.'
 }
 if(action==='pin'){
  const index=current(p,s)
  if(s.pin===null&&index>=0){
   s.pin=p.keys[index][0];s.layer='normal'
   return 'Keyframe '+(index+1)+' pinned. Press either switch to release.'
  }
  s.pin=null;s.scan?.select(p)
  return 'Edit follows Frame.'
 }
 s.layer='normal'
 return 'Edit cancelled.'
}

// Each data word is an event from Ui::Poll. Zero is a press. The same hold
// can issue an 801 and a 3001 event while the pointer remains down.
export function frameEvent(p,key,data,at=clock()){
 const s=state(p)
 if(!s||!isButton(key))return ''
 syncScan(p,s)
 touch(s,at)
 if(!data)return ''
 s.clear=false
 if(s.pin!==null){s.pin=null;s.scan?.select(p);return 'Pin released.'}
 const add=key==='frameAdd'
 if(!add&&p.mode!==4&&address(p,s)<128&&--s.count<=-10){
  closeScan(s)
  s.count=0
  if(p.mode===3)s.mode=p.mode=s.polyReturn
  else{s.polyReturn=p.mode;s.mode=p.mode=3}
 }
 if(data>3000){
  if(add){
   s.saved=snapshot(p,s);s.layer='saved'
   return 'Snapshot in memory. Recall before leaving this patch.'
  }
  s.clear=JSON.stringify(p.keys);s.layer='normal'
  return 'Clear all keyframes and enter Direct gains?'
 }
 if(data>800){
  if(p.mode===3)return 'Poly LFO uses the four gain knobs.'
  s.layer=add?'curve':'response'
  s.lastChannel=-1;s.previewEpoch=Math.floor(clock())
  return (add?'Curve':'Response')+' edit. Turn the four gains. Tap either switch to leave.'
 }
 if(s.layer!=='normal'||p.mode===3){
  s.layer='normal'
  return p.mode===3?'Poly LFO.':'Gain controls restored.'
 }
 if(p.mode===4)return 'Choose a keyframe mode to edit the bank.'
 const i=current(p,s)
 if(add){
  if(i>=0)s.scan?.select(p)
  if(i>=0){
   if(++s.count>=5){
    if(p.mode===2)s.mode=p.mode=s.base
    else{s.base=p.mode;s.mode=p.mode=2}
    return p.mode===2?'Sequencer on.':'Sequencer off.'
   }
   const destination=current(p,s)
   return destination<0?'Edit position outside the keyframe window.':'Keyframe '+(destination+1)+' selected.'
  }
  if(p.keys.length>=64)return 'Bank full.'
  const x=s.scan?keyAt(s.scan.raw[4]):p.v[0],row=[x,...s.pots.map(n=>n/65535)]
  if(s.scan&&p.keys.some(r=>position(r[0])===position(x))){
   s.scan.select(p)
   return 'Keyframe already exists.'
  }
  p.keys=[...p.keys,row].sort((a,b)=>a[0]-b[0])
  s.scan?.select(p)
  return 'Added keyframe '+(p.keys.indexOf(row)+1)+'.'
 }
 if(i<0){s.scan?.select(p);return 'No keyframe in range.'}
 if(p.keys.length<=2)return 'Studio keeps two endpoints. Hold Delete to clear the bank.'
 s.undo=snapshot(p,s)
 p.keys=p.keys.filter((_,j)=>j!==i)
 s.scan?.select(p)
 return 'Removed keyframe '+(i+1)+'.'
}

export function frameGestureBinding(p,key){
 const s=state(p)
 if(!s)return
 if(isButton(key))return {min:0,max:1,step:1,read:()=>0,
  write:v=>{if(v)frameEvent(p,key,1)},format:()=>key==='frameAdd'?'Add':'Delete',
  detail:key==='frameAdd'?'Hold 0.8 s to edit curves or 3 s for a session snapshot.':'Hold 0.8 s to edit response or 3 s to request a clear.'}
 if(s.scan&&p.mode<3){
  const index=key==='framePosition'?4:/^frameGain[0-3]$/.test(key)?+key.at(-1):-1
  if(index!==-1){
   const frame=index===4,target=current(p,s),layer=s.layer,controls=s.scan
   const format=v=>frame?String(rawFrame(v))+' / 60000':layer==='curve'?curves[(pot(v)*6)>>16]:
    layer==='response'?(pot(v)>>8)+' / 255':percent(v)
   return {min:0,max:1,step:frame?16/60000:1/4096,format,
    read:()=>frame?keyAt(controls.raw[4]):controls.raw[index]/65536,
    write:v=>{
     if(s.scan!==controls||s.mode!==p.mode||sessions.get(p)!==s)return
     syncScan(p,s)
     const w=frame?Math.round(v*3750)*16:Math.min(65520,Math.round(v*4096)*16)
     if(frame)p.v[0]=keyAt(w)
     s.scan.move(index,w)
     schedule(p,s)
    },
    detail:frame?'Raw Frame. Selects a key after a 64-code change in the filtered word.':
     layer==='curve'||layer==='response'?'Filtered '+layer+' edit.':
     target<0?'Stage a filtered gain for Add.':'Filtered gain for key '+(target+1)+'.'}
  }
 }
 if(key==='framePosition'&&p.mode<3)
  return {min:0,max:1,step:.001,format:percent,read:()=>p.v[0],write:v=>{p.v[0]=v;touch(s,clock())},detail:p.mode===2?'Edit position. The clock selects the playing step.':'Keyframe position before modulation.'}
 if(!/^frameGain[0-3]$/.test(key)||p.mode===3)return
 const k=Number(key.at(-1)),layer=s.layer
 if(layer==='curve'||layer==='response'){
  const curve=layer==='curve',i=k+(curve?0:4)
  return {min:0,max:1,step:1/65536,read:()=>{
    // Keep fractional dial travel between curve boundaries so small
    // keyboard nudges accumulate. Panel edits can change the same setting.
    const x=s.pots[k]
    if(curve)return (x*6>>16)===p.extras[i]?x/65536:(p.extras[i]+.5)/6
    return (x>>8)===(pot(p.extras[i])>>8)?x/65536:p.extras[i]
   },
   write:v=>{
    touch(s,clock())
    const x=s.pots[k]=pot(v)
    s.lastChannel=k
    p.extras[i]=curve?(x*6>>16):(x>>8)/256
   },format:v=>curve?curves[pot(v)*6>>16]:(pot(v)>>8)+' / 255',
   detail:(curve?'Curve':'Response')+' edit. Tap Add or Delete to return to gains.'}
 }
 if(p.mode===4)return
 const active=current(p,s)
 return {min:0,max:1,step:1/65536,format:percent,
  read:()=>active<0?s.pots[k]/65535:p.keys[active]?.[k+1]??0,
  write:v=>{
   touch(s,clock())
   const x=s.pots[k]=pot(v),index=current(p,s)
   if(index>=0)p.keys=p.keys.map((r,i)=>i===index?r.map((z,j)=>j===k+1?x/65535:z):r)
  },detail:active<0?'Set the gain for a new keyframe, then tap Add.':
   (s.pin===null?'Edit keyframe ':'Pinned keyframe ')+(active+1)+'.'}
}

// Hand the original handlers every event when the desk is off. In gesture
// mode consume one press here, including the browser's follow-up click.
export function attachFrameButton(el,key,get,notify,observe){
 if(!isButton(key))return
 const old={},win=el.ownerDocument?.defaultView
 for(const k of ['pointerdown','pointerup','pointercancel','lostpointercapture','click','keydown','keyup','blur'])
  old[k]=el['on'+k]
 let hold=null,swallow=false
 function cancel(){
  if(!hold)return
  clearTimeout(hold.timer);hold=null
  win?.removeEventListener('blur',cancel)
 }
 function valid(h){
  return hold===h&&el.isConnected!==false&&h.p===get()&&state(h.p)===h.s&&h.mode===h.p.mode
 }
 function send(h,data,dt){
  if(!valid(h))return cancel()
  observe?.(dt,key,data)
  const message=frameEvent(h.p,key,data,h.start+dt)
  h.mode=h.p.mode
  if(message)notify(message)
 }
 function dispatch(h,up){
  if(!valid(h))return cancel()
  const t=Math.floor(clock()-h.start)
  // Seven low samples signal just_pressed at scan #6. The first stable
  // sample beyond each strict threshold is #807 or #3007.
  if(!h.long&&(up?t>807:t>=807)){h.long=true;send(h,801,807)}
  if(!h.saved&&h.long&&(up?t>3007:t>=3007)){h.saved=true;send(h,3001,3007)}
  if(up){
   if(!h.long)send(h,Math.max(1,t+1),t+6)
   cancel()
  }else if(!h.saved&&valid(h)){
   h.timer=setTimeout(()=>dispatch(h,false),(h.long?3007:807)-t)
  }
 }
 function down(p,s,id){
  if(hold)return
  const start=clock()
  swallow=true
  hold={p,s,id,start,mode:p.mode}
  observe?.(6,key,0)
  frameEvent(p,key,0,start+6)
  win?.addEventListener('blur',cancel)
  dispatch(hold,false)
 }
 el.onpointerdown=e=>{
  const p=get(),s=state(p)
  if(!s){swallow=false;return old.pointerdown?.call(el,e)}
  if(e.button!==0||hold)return
  el.setPointerCapture?.(e.pointerId)
  el.focus?.({preventScroll:true})
  down(p,s,e.pointerId)
 }
 el.onpointerup=e=>{
  if(hold&&hold.id===e.pointerId)return dispatch(hold,true)
  if(!state(get()))old.pointerup?.call(el,e)
 }
 for(const k of ['pointercancel','lostpointercapture'])el['on'+k]=e=>{
  if(hold&&hold.id===e.pointerId)cancel()
  if(!state(get()))old[k]?.call(el,e)
 }
 el.onblur=e=>{
  if(typeof hold?.id==='string')cancel()
  old.blur?.call(el,e)
 }
 const activation=e=>e.key===' '||e.key==='Enter'
 el.onkeydown=e=>{
  const p=get(),s=state(p)
  if(!s)return old.keydown?.call(el,e)
  if(!activation(e))return
  e.preventDefault();e.stopPropagation()
  if(!e.repeat)down(p,s,e.key)
 }
 el.onkeyup=e=>{
  if(hold&&hold.id===e.key){e.preventDefault();e.stopPropagation();dispatch(hold,true)}
  else if(!state(get()))old.keyup?.call(el,e)
 }
 el.onclick=(e={detail:0})=>{
  if(swallow&&e.detail!==0){swallow=false;return}
  swallow=false
  const p=get()
  if(!state(p))return old.click?.call(el,e)
  if(!hold&&!e.detail)notify(frameEvent(p,key,1))
 }
}

export function frameDesk(parent,get,notify){
 const make=(type,root,name)=>{
  const el=parent.ownerDocument.createElement(type)
  el.className=name;root.append(el);return el
 }
 const box=make('div',parent,'frame-desk')
 function add(text,action,description){
  const el=make('button',box,'frame-'+action)
  el.type='button';el.textContent=text;el.title=description
  el.onclick=()=>{
   const p=get()
   if(!p||p.id!=='frames')return
   const message=frameAction(p,action==='enable'&&state(p)?'disable':action)
   refresh();notify(message)
  }
  return el
 }
 const enable=add('Gestures','enable','Toggle panel gestures for this session. Turning off discards session memories.')
 const scan=add('Pot scan','scan','Smooth gain moves and follow the original keyframe selection threshold. This is a session setting.')
 const pin=add('Pin','pin','D’APRÈS · Keep editing this keyframe while moving Frame.')
 const recall=add('Recall','recall','Recall the session snapshot saved by holding Add for three seconds.')
 const undo=add('Undo','undo','Restore the bank before the last removal or recall.')
 const confirm=add('Clear bank','confirm','Clear all keyframes and enter Direct gains.')
 const cancel=add('Cancel','cancel','Keep all keyframes.')
 const status=make('span',box,'frame-status')
 status.setAttribute('role','status')
 const preview=framePreview(make,box,curves)
 const meter=make('div',box,'frame-words')
 const focus=make('b',meter,'frame-target')
 const rail=make('div',meter,'frame-track')
 const band=make('i',rail,'frame-band')
 const pointer=make('i',rail,'frame-cursor')
 const guide=make('small',meter,'frame-guide')
 const tracks=['I','II','III','IV'].map(name=>{
  const line=make('div',meter,'frame-level')
  const channel=make('b',line,'frame-channel');channel.textContent=name
  const raw=make('span',line,'frame-raw')
  const accepted=make('span',line,'frame-held')
  const stored=make('span',line,'frame-key')
  return {raw,accepted,stored}
 })
 const marks=[]
 const write=(el,value)=>{if(el.textContent!==String(value))el.textContent=String(value)}
 function draw(p,s){
  const q=s.scan,k=current(p,s)
  const address=q.raw[4],active=k>=0,centre=active?position(p.keys[k][0]):0
  const left=Math.max(0,centre-2047),right=Math.min(60000,centre+2047)
  const pct=x=>(x/600).toFixed(4)+'%'
  band.hidden=!active
  if(active){band.style.left=pct(left);band.style.width=pct(right-left)}
  pointer.style.left=pct(address)
  while(marks.length<p.keys.length)marks.push(make('i',rail,'frame-mark'))
  marks.forEach((m,j)=>{
   m.hidden=j>=p.keys.length
   if(!m.hidden){
    m.style.left=pct(position(p.keys[j][0]))
    m.classList.toggle('active',j===k)
   }
  })
  const target=active?(s.pin!==null?'Pin ':'Key ')+(k+1)+' / '+p.keys.length:'New key'
  write(focus,target+'    ·    Frame '+address)
  rail.setAttribute('role','img')
  rail.setAttribute('aria-label',active?'Key at '+centre+', edit range '+left+' to '+right+', knob '+address:'No selected key. Frame '+address+'.')
  const curve=s.layer==='curve',response=s.layer==='response'
  write(guide,'Gain    /    Knob    /    Accepted    /    '+(curve?'Curve':response?'Response':'Key'))
  for(let j=0;j<4;j++){
   const {raw,accepted,stored}=tracks[j]
   write(raw,q.raw[j]);write(accepted,q.accepted[j])
   write(stored,curve?curves[p.extras[j]]:response?pot(p.extras[4+j])>>8:
    active?gain(p.keys[k][j+1]):'New')
  }
 }
 const sender={
  owns:p=>box.isConnected!==false&&!box.hidden&&!parent.hidden&&p===get(),
  draw:()=>refresh(),send:()=>notify('Filtered panel edit.')
 }
 function refresh(){
  const p=get()
  box.hidden=p?.id!=='frames'
  if(box.hidden){preview();return}
  const s=state(p)
  preview(p,s)
  enable.setAttribute('aria-pressed',String(!!s))
  scan.hidden=!s||p.mode>=3||!!s.clear
  if(s){
   if(s.scan&&s.sender&&s.sender!==sender){
    closeScan(s)
    s.scan=new FrameScan(p,s,Math.floor(clock()))
   }
   s.sender=sender
   if(s.scan&&s.scan.bank!==p.keys)syncScan(p,s)
   if(s.scan&&s.scan.raw[4]!==rawFrame(p.v[0])){
    s.scan.move(4,rawFrame(p.v[0]));s.scan.last=Math.floor(clock())
   }
   if(s.scan)schedule(p,s)
  }
  scan.setAttribute('aria-pressed',String(!!s?.scan))
  meter.hidden=scan.hidden||!s?.scan
  if(!meter.hidden)draw(p,s)
  confirm.hidden=cancel.hidden=!s?.clear
  pin.hidden=!s||p.mode>=3||!!s.clear
  if(!pin.hidden){
   pin.disabled=s.pin===null&&current(p,s)<0
   pin.setAttribute('aria-pressed',String(s.pin!==null))
  }
  recall.hidden=!s?.saved||!!s.clear
  undo.hidden=!s?.undo||!!s.clear
  const label=!s?'Studio controls':s.clear?'Clear all keyframes?':
    s.pin!==null?'Pinned · '+(current(p,s)+1):
    s.layer==='curve'||s.layer==='response'?(s.layer==='curve'?'Curve':'Response')+' · Tap to exit':
    p.mode===3?'Poly LFO':p.mode===4?'Direct gains':
    s.scan?(current(p,s)<0?'Stage levels for Add':'Editing key '+(current(p,s)+1)):
    (closest(p)<0?'New':'Key '+(closest(p)+1))+' · Hold Add / Delete'
  if(label!==status.textContent)status.textContent=label
 }
 refresh()
 return refresh
}
