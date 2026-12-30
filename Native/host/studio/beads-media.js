// Copyright 2015 Emilie Gillet.
// Copyright 2018 Fred's Lab and Mutable Instruments.
// Copyright 2018 Emilie Gillet.
//
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.

// D’APRÈS. Media, manual input gain and feedback pickup, from the
// Beads Ui and PotController by Émilie Gillet. See beads-media-notes.txt.
const f=Math.fround,bound=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const adc=x=>Math.min(65535,Math.floor(f(bound(x))*65536))/65536
const enabled=p=>p?.id==='beads'&&!!p.extras[16]
const contacts=new WeakMap(),commands=new WeakMap()
let serial=0

// One transient request per physical hold. Keep this value out of JSON,
// undo history, A/B and portable racks even while automatic gain is active.
export function beadsLive(p){
 if(!enabled(p)||p.extras[17]!==0){commands.delete(p);return p}
 const id=commands.get(p)
 return id?{...p,beadsMediaEvent:id}:p
}
function restart(p){
 p.extras[17]=0
 commands.set(p,++serial)
 return 'Auto · Gain measurement restarted'
}
export class BeadsContact{
 constructor(position,media,gain){
  this.position=position;this.x=adc(position)
  this.filtered=this.previous=this.x
  this.main=position;this.media=media;this.gain=gain
  this.bits=255;this.start=this.time=0
  this.state=0;this.released=false;this.action=''
 }
 set(x){this.position=bound(x);this.x=adc(x)}
 lock(){
  this.wasCatching=this.state===3
  this.state=1
 }
 unlock(){this.state=this.state===2||this.wasCatching?3:0}
 // Four CV reader calls per system tick. Feedback has a 0.05 coefficient
 // and zero hysteresis. The UI then advances the pickup state machine.
 pot(){
  for(let j=0;j<4;j++)this.filtered=f(this.filtered+f(f(.05)*f(this.x-this.filtered)))
  const v=this.filtered
  switch(this.state){
   case 0:this.previous=this.main=v;break
   case 1:
    if(Math.abs(f(v-this.previous))>f(.03)){
     this.stored=this.previous;this.previous=v;this.state=2
    }
    break
   case 2:this.previous=v;break
   case 3:{
    const d=f(v-this.previous)
    if(Math.abs(d)<=f(.005))break
    const ratio=d>0?f(f(f(1.001)-this.stored)/f(f(1.001)-this.previous)):
      f(f(f(.001)+this.stored)/f(f(.001)+this.previous))
    this.main=this.stored=bound(f(this.stored+f(d*bound(ratio,.1,10))))
    if(Math.abs(f(this.stored-v))<f(.005))this.state=0
    this.previous=v
    break
   }
  }
 }
 scan(down){
  this.time++
  const bits=this.bits=(this.bits*2+ +!down)&255
  const edge=bits===128
  if(edge){this.start=this.time;this.released=false;this.action=''}
  let duration=0
  if(!this.released){
   if(!bits&&this.time-this.start>=1500)duration=this.time-this.start
   if(bits===127)duration=this.time-this.start+1
  }
  this.pot()
  if(!bits&&this.state===2){
   this.start=this.time
   this.gain=Math.trunc(f(1+f(this.previous*255)))
  }
  // Poll queues switch edges before its pot update. The foreground
  // consumes them afterwards, including a long press while still down.
  if(edge)this.lock()
  if(duration){
   this.released=true
   if(this.state===2)this.action='manual'
   else if(duration>=1500){this.action='auto';this.gain=0}
   else {this.action='media';this.media=(this.media+1)&3}
   this.unlock()
   return this.action
  }
 }
}
function active(p){
 const s=contacts.get(p)
 if(s&&(!enabled(p)||p.extras[3]!==s.expected||p.extras[0]!==s.c.media)){
  contacts.delete(p)
  return null
 }
 return s
}
export function beadsFeed(p){
 const s=active(p)
 if(!s)return null
 return {
  min:0,max:1,step:.001,read:()=>s.c.position,
  write:v=>s.move(v),
  format:()=>s.c.state===2?'Gain '+p.extras[17]:'Feed '+Math.round(p.extras[3]*100)+'%',
  detail:'Hold Media and turn Feed to adjust manual gain. Release Media to pick up the feedback setting.'
 }
}
export function mediaMeter(p){
 const s=active(p)
 if(!s||s.c.state!==2)return null
 const y=f(f(.05)+f(f(.95)*p.extras[17]/256))
 const r=y<.25?0:y<.5?Math.floor((y-.25)*1024):255
 const g=y<.25?Math.floor(y*1024):y<.5?255:255-Math.floor((y-.5)*512)
 return 'rgb('+r+','+g+',0)'
}
const label=['Bright digital','Cold digital','Sunny tape','Scorched cassette']
export function attachBeadsMedia(el,get,notify,now=()=>performance.now()){
 const prior=el.onpointerdown,click=el.onclick,keydown=el.onkeydown,blur=el.onblur
 let held,swallow=false
 const valid=s=>s&&el.isConnected!==false&&get()===s.p&&active(s.p)===s
 function cancel(s){
  if(!s)return
  clearTimeout(s.alarm)
  if(contacts.get(s.p)===s)contacts.delete(s.p)
  if(held===s)held=null
 }
 function finish(s,action){
  const {c,p}=s
  clearTimeout(s.alarm);held=null;s.down=false
  if(c.state!==3)contacts.delete(p)
  p.extras[0]=c.media
  if(action==='auto')notify(restart(p))
  else notify(action==='manual'?'Manual gain · '+p.extras[17]:label[c.media])
 }
 function run(s,up=false){
  if(!valid(s))return cancel(s)
  clearTimeout(s.alarm)
  const t=Math.floor(now()),n=bound(t-s.at,0,1800)
  s.at=t
  const {p,c}=s
  for(let i=0;i<n+(up?7:0);i++){
   const action=c.scan(i<n)
   if(c.state===2||action==='manual')p.extras[17]=c.gain
   if(action)return finish(s,action)
  }
  if(up)return cancel(s)
  if(c.state===2)notify('Manual gain · '+p.extras[17])
  if(c.state!==2||Math.abs(c.filtered-c.x)>1e-6){
   const wait=Math.abs(c.filtered-c.x)>1e-6?12:Math.max(1,1507-c.time)
   s.alarm=setTimeout(()=>run(s),wait)
  }
 }
 function begin(source,y=0){
  const p=get()
  if(!enabled(p)||held||active(p)?.down||validAssign(p)?.down)return
  const a=validAssign(p)
  const old=active(p),c=old?.c??(a?.model.pots[0].state===3?a.model.pots[0]:null)??new BeadsContact(p.extras[3],p.extras[0],p.extras[17])
  if(a){a.model.pots[0]=new BeadsContact(p.extras[3]);c.media=p.extras[0]}
  c.bits=255;c.time=c.start=0;c.released=true;c.gain=p.extras[17]
  const s={p,c,down:true,at:Math.floor(now()),source,y,origin:c.position,expected:p.extras[3]}
  s.move=x=>{
   if(active(p)!==s)return
   if(held===s){
    run(s)
    if(held!==s)return
    c.set(x);clearTimeout(s.alarm);s.alarm=setTimeout(()=>run(s),12)
   }else{
    // A fresh physical adjustment after release picks up the old feedback
    // position. Only the effective setting is fed to the normal audio path.
    c.set(x)
    for(let i=0;i<100;i++)c.pot()
    p.extras[3]=s.expected=c.main
    if(!c.state)contacts.delete(p)
   }
  }
  contacts.set(p,s);held=s;swallow=true
  s.alarm=setTimeout(()=>run(s),1507)
 }
 el.setAttribute('aria-description','Tap for the next medium. Hold 1.5 seconds to restart automatic gain. Drag vertically for manual gain.')
 el.style.touchAction='none'
 el.oncontextmenu=e=>e.preventDefault()
 el.onpointerdown=e=>{
  if(e.button!==0||held)return
  swallow=false;prior?.call(el,e)
  if(enabled(get())){el.setPointerCapture?.(e.pointerId);begin(e.pointerId,e.clientY)}
 }
 el.onpointermove=e=>{
  if(held&&held.source===e.pointerId&&Number.isFinite(e.clientY))held.move(held.origin+(held.y-e.clientY)/150)
 }
 el.onpointerup=e=>{if(held&&held.source===e.pointerId)run(held,true)}
 el.onpointercancel=el.onlostpointercapture=e=>{if(held&&held.source===e.pointerId)cancel(held)}
 el.onkeydown=e=>{
  if(!enabled(get())||![' ','Enter'].includes(e.key))return keydown?.call(el,e)
  e.preventDefault();e.stopPropagation();if(!e.repeat)begin(e.key)
 }
 el.onkeyup=e=>{if(held&&held.source===e.key){e.preventDefault();e.stopPropagation();run(held,true)}}
 el.onblur=e=>{if(typeof held?.source==='string')cancel(held);blur?.call(el,e)}
 el.onclick=e=>{
  if(held||swallow&&e?.detail>0){swallow=false;return}
  swallow=false
  const p=get()
  if(!enabled(p))return click?.call(el,e)
  if(el.isConnected===false)return
  p.extras[0]=(p.extras[0]+1)&3
  notify(label[p.extras[0]])
 }
}
export function beadsMediaDesk(root,p,notify){
 const make=(tag,name)=>{
  const e=root.ownerDocument.createElement(tag)
  if(tag==='button')e.type='button'
  e.textContent=name;root.append(e);return e
 }
 const media=make('button','Media'),auto=make('button','Restart auto gain'),status=make('output','')
 status.setAttribute('aria-live','polite')
 make('small','Tap Media to cycle quality. Hold for 1.5 s to restart Auto. Drag vertically for manual gain.')
 const assign=make('button','Assign'),gate=make('button',''),meter=make('output','')
 const compare=make('button','Compare depths')
 compare.title='Swap the previous and edited assignment. This comparison is local to this patch.'
 compare.onclick=()=>{
  if(!enabled(p)||root.isConnected===false||validAssign(p)?.down)return
  const prior=depthMemory.get(p)
  if(!prior)return
  const current=p.extras.slice(18,22)
  for(let i=0;i<4;i++)p.extras[i+18]=prior[i]
  depthMemory.set(p,current)
  commit('Assign · '+destinations[p.extras[18]])
 }
 make('small','Tap Assign to choose a destination. Drag up or down to set its CV depth. Multiple starts with Feed. Full scale is 256.')
 attachBeadsAssign(assign,'e18',()=>p,commit)
 gate.onclick=()=>{
  if(!enabled(p)||root.isConnected===false||validAssign(p)?.down)return
  p.extras[13]=1-p.extras[13]
  commit(p.extras[13]?'Mono + gate':'Stereo')
 }
 function sync(message){
  root.hidden=!enabled(p)
  if(root.hidden){active(p);validAssign(p);return}
  compare.disabled=!depthMemory.has(p)||!!validAssign(p)?.down
  gate.textContent=p.extras[13]?'Gate · on':'Gate · off'
  gate.setAttribute('aria-pressed',String(!!p.extras[13]))
  meter.textContent=levels(p.extras)
  status.textContent=message||label[p.extras[0]]+' · '+(p.extras[17]?'Gain '+p.extras[17]:'Auto')
 }
 function commit(message){notify(message);sync(message)}
 attachBeadsMedia(media,()=>p,commit)
 auto.onclick=()=>{if(enabled(p)&&root.isConnected!==false)commit(restart(p))}
 sync()
 return sync
}

// The Assign contact owns three otherwise independent PotControllers.
// Their physical positions are local to the current patch, never serialized.
const slots=[3,2,4],destinations=['Feed','Mix','Verb','Multiple']
const assignments=new WeakMap(),depthMemory=new WeakMap()
export class BeadsAssign{
 constructor(e){
  this.pots=slots.map(j=>new BeadsContact(e[j]))
  for(const c of this.pots)c.main=c.x
  this.bits=this.seed=255;this.ignore=false
  this.dest=e[18];this.amount=e.slice(19,22);this.gate=e[13]
 }
 tick(assign,seed){
  this.bits=(2*this.bits+ +!assign)&255
  this.seed=(2*this.seed+ +!seed)&255
  let changed=false,touched=false
  for(let i=0;i<3;i++){
   const c=this.pots[i]
   c.pot()
   if(c.state!==2)continue
   touched=true
   if(!this.bits){
    const code=Math.trunc(c.previous*256)
    if(this.amount[i]!==code||this.dest!==3)changed=true
    this.dest=3;this.amount[i]=code
   }
  }
  if(this.bits===128){
   this.ignore=false
   for(const c of this.pots)c.lock()
  }
  if(!this.bits&&this.seed===128){
   this.gate=1-this.gate;this.ignore=true
   for(const c of this.pots)c.unlock()
   changed=true
  }
  if(this.bits===127&&!this.ignore){
   this.ignore=true
   for(const c of this.pots)c.unlock()
   if(!touched)this.dest=this.dest===3?0:(this.dest+1)%3
   changed=true
  }
  return changed
 }
}
function levels(e){
 return slots.map((_,i)=>destinations[i]+' '+(e[18]===3?e[19+i]:e[18]===i?256:0)).join(' · ')
}
function invalidate(s){
 if(!s)return
 clearTimeout(s.alarm)
 if(assignments.get(s.p)===s)assignments.delete(s.p)
}
function validAssign(p){
 const s=assignments.get(p)
 if(!s)return
 if(!enabled(p)||s.down&&(s.el.isConnected===false||s.get()!==p||
    s.reference.some((v,i)=>p.extras[watch[i]]!==v))){
  invalidate(s);return
 }
 // Preserve independent pickup on untouched channels. An explicit edit
 // of the ordinary value bypasses pickup on that one physical knob.
 if(!s.down)for(let i=0;i<3;i++){
  const j=slots[i]
  if(p.extras[j]!==s.reference[j-2]){
   s.model.pots[i]=new BeadsContact(p.extras[j])
   s.reference[j-2]=p.extras[j]
  }
 }
 return s
}
const watch=[2,3,4,13,18,19,20,21]
function snapshot(s){s.reference=watch.map(j=>s.p.extras[j])}
function pickup(s,i,position){
 const c=s.model.pots[i]
 c.set(position)
 // Settle each post-release physical edit before submitting a host value.
 for(let k=0;k<100;k++)c.pot()
 s.p.extras[slots[i]]=c.main
 snapshot(s)
 if(!s.down&&!s.model.pots.some(c=>c.state===3))invalidate(s)
}
export function assignDial(p,j){
 const s=validAssign(p),i=slots.indexOf(j)
 if(!s||i<0)return
 const c=s.model.pots[i]
 if((!s.down||s.model.ignore)&&c.state!==3)return
 return {
  min:0,max:1,step:.001,read:()=>c.position,
  format:()=>s.down&&!s.model.ignore?'Assign · '+levels(p.extras):
   'Pickup · '+Math.round(p.extras[j]*100)+'%',
  write:v=>{
   if(validAssign(p)!==s)return
   if(s.down&&!s.model.ignore)s.move(i,v)
   else pickup(s,i,v)
  }
 }
}
export function attachBeadsAssign(el,key,get,notify,now=()=>performance.now()){
 const seed=key==='e10',prior=el.onpointerdown,click=el.onclick,
  keydown=el.onkeydown,keyup=el.onkeyup,blur=el.onblur,move=el.onpointermove,
  up=el.onpointerup,cancel=el.onpointercancel,lost=el.onlostpointercapture
 let held,swallow=false
 function begin(source,y){
  const p=get(),old=validAssign(p)
  if(!enabled(p)||held||active(p)?.down)return false
  if(seed){
   if(!old?.down||old.model.ignore)return false
   old.flush()
   // The Seed contact itself takes seven scans to become an event.
   // One earlier Assign sample is enough for its held test on that tick.
   if(validAssign(p)!==old||old.model.bits===255)return false
   held={s:old,source};old.seeding=true;old.schedule()
   return true
  }
  if(old?.down)return false
  const e=p.extras,model=new BeadsAssign(e)
  if(old)old.model.pots.forEach((c,i)=>{if(c.state===3)model.pots[i]=c})
  // A previous Media adjustment may still be in feedback pickup.
  const media=active(p)
  if(media){model.pots[0]=media.c;contacts.delete(p)}
  const index=e[18]===3?0:e[18]
  const before=e.slice(18,22),start=Math.floor(now())
  const s={p,el,get,model,before,initialGate:e[13],down:true,seeding:false,at:start}
  snapshot(s);assignments.set(p,s)
  held={source,s,y,index,origin:model.pots[index].position}
  s.schedule=()=>{clearTimeout(s.alarm);s.alarm=setTimeout(()=>s.flush(),9)}
  s.flush=(release=false)=>{
   clearTimeout(s.alarm)
   if(validAssign(p)!==s||!s.down)return
   const t=Math.floor(now()),n=bound(t-s.at,0,250)
   s.at=t
   if(release&&t-start<7){invalidate(s);return}
   let changed=false
   for(let j=0;j<n+(release?7:0);j++){
    if(model.tick(j<n,s.seeding&&j<n))changed=true
    if(model.bits===128&&s.pending){
     s.pending.forEach((v,i)=>model.pots[i].set(v))
     s.pending=null
    }
   }
   if(release){
    s.down=false
    if(model.dest===3&&(before[0]!==3||model.amount.some((v,i)=>v!==before[i+1])))
     depthMemory.set(p,before)
    if(!model.pots.some(c=>c.state===3))invalidate(s)
   }else if((s.seeding&&model.seed!==0)||model.pots.some(c=>Math.abs(c.x-c.filtered)>1e-6)){
    s.schedule()
   }
   if(changed||release){
    e[18]=model.dest;e[13]=model.gate
    for(let i=0;i<3;i++)e[19+i]=model.amount[i]
    snapshot(s)
    notify((model.ignore&&!release||model.gate!==s.initialGate)?'Output · '+(model.gate?'Mono + gate':'Stereo'):
      'Assign · '+destinations[e[18]]+' · '+levels(e))
   }
  }
  s.move=(i,v)=>{
   s.flush()
   if(validAssign(p)!==s||model.ignore)return
   // A pointer can report travel before the contact has settled.
   // Start applying that travel only after the locking edge.
   if(s.at-start<7){
    s.pending??=[]
    s.pending[i]=v
    s.schedule()
   }else{
    model.pots[i].set(v);s.schedule()
   }
  }
  return true
 }
 function end(abort){
  const {s}=held
  held=null
  if(seed){
   if(!abort)s.flush()
   s.seeding=false
  }else if(abort){
   if(validAssign(s.p)===s){
    const e=s.p.extras
    invalidate(s)
    if(s.before.some((v,i)=>v!==e[18+i])){
     for(let i=0;i<4;i++)e[18+i]=s.before[i]
     notify('Assign · edit cancelled')
    }
   }
  }else s.flush(true)
 }
 if(!seed){
  el.style.touchAction='none'
  el.setAttribute('aria-description','Hold Assign and turn Feed, Mix or Verb. Drag vertically for the selected depth. Press Seed while holding Assign to change the output.')
 }
 el.onpointerdown=e=>{
  if(held)return
  swallow=false
  prior?.call(el,e)
  if(e.button===0&&begin(e.pointerId,e.clientY)){
   swallow=true;el.setPointerCapture?.(e.pointerId)
  }
 }
 el.onpointermove=e=>{
  if(!held||held.source!==e.pointerId)return move?.call(el,e)
  if(!seed&&Number.isFinite(e.clientY)&&Number.isFinite(held.y))
   held.s.move(held.index,held.origin+(held.y-e.clientY)/150)
 }
 for(const [name,fn] of [['onpointerup',up],['onpointercancel',cancel],['onlostpointercapture',lost]]){
  el[name]=e=>{
   if(held&&held.source===e.pointerId)end(name!=='onpointerup')
   fn?.call(el,e)
  }
 }
 el.onkeydown=e=>{
  if(e.key!==' '&&e.key!=='Enter')return keydown?.call(el,e)
  if(!held&&!e.repeat&&!begin(e.key))return keydown?.call(el,e)
  if(held){e.preventDefault();e.stopPropagation()}
 }
 el.onkeyup=e=>{
  if(held&&held.source===e.key){e.preventDefault();e.stopPropagation();end(false)}
  else keyup?.call(el,e)
 }
 el.onblur=e=>{if(typeof held?.source==='string')end(true);blur?.call(el,e)}
 el.onclick=e=>{
  if(held||swallow&&e?.detail>0){swallow=false;return}
  swallow=false
  if(!enabled(get())||seed)return click?.call(el,e)
  if(el.isConnected===false)return
  const p=get(),v=p.extras[18]
  p.extras[18]=v===3?0:(v+1)%3
  notify('Assign · '+destinations[p.extras[18]])
 }
}
