// D’APRÈS · Peaks physical controls. Port of Émilie Gillet's peaks/ui.cc.
// This state belongs to the current object only. The DSP still receives
// ordinary settings and optional transient calibration commands.
import {peaksDefaults,peaksFunctions,peaksSessions as sessions} from './peaks.js'
import {zeroStart,zeroRead,zeroDial,zeroFresh,zeroOffset,zeroDesk,zeroBinding} from './peaks-zero.js'
// Transient panel GPIO belongs only on the live worklet message. A held
// contact must never overwrite a saved mute, clock, or macro setting.
let session=0
export function peaksLive(p){
 const held=sessions.get(p),s=held?.zero?syncSession(p):held,gpio=s?.gpio
 if(s?.zero)return {...p,peaksGPIO:{...gpio,zero:{tag:s.zero.tag,dials:s.zero.dials.slice()}}}
 return gpio?{...p,peaksGPIO:gpio}:p
}
// Rack may combine edits into a display frame. Preserve a brief contact
// that went high and low between successive publications. Replace the
// command on each edge so a snapshot already in flight remains unchanged.
function edge(s){
 const {key,seq,events}=s.gpio
 const history=events.slice(-15)
 history.push({at:s.ms,mask:s.panel})
 s.gpio={key,seq:seq+1,mask:s.panel,events:history}
}
export const peakTable=[[0,0],[1,1],[2,2],[3,4],[10,10],[7,7],[8,8],[6,6]]
export const peakNames=['Envelope','LFO','Tap LFO','Drums','Mini sequencer','Pulse shaper','Pulse randomizer','FM drum']
const layouts=['Twin','Split','Edit A','Edit B'],plate=[2,1,3,4]
const word=x=>Math.max(0,Math.min(65535,Math.round(x*65535)))
const percent=x=>Math.round(x*100)+'%'
const buttons=['peakLayout','peakFn','peakGate0','peakGate1']
const stamp=p=>p.peaks?.enabled?JSON.stringify([p.peaks.plate,...p.peaks.channels.map(c=>[c.fn,c.half,c.values])]):JSON.stringify([p.mode,p.v.slice(0,4)])
const view=s=>s.mode===3?1:0
const clock=()=>Math.floor(performance.now())
function fresh(p,start){
 const on=p.peaks?.enabled
 // Macro presets use the four front-panel dial positions until the first
 // true panel edit. Preserve independent channels, even non-panel voices.
 const data=on?p.peaks:peaksDefaults(p),ch=data.channels
 const mode=on?ch.every(c=>c.half)?1:plate.indexOf(data.plate)===0?0:data.plate===4?3:2:0
 const f=ch.map((c,j)=>{
  const i=peakTable.findIndex(a=>a[j]===c.fn)
  return i>=0?i:c.fn>=3&&c.fn<=5?3:0
 })
 const pots=(!on?p.v.slice(0,4):mode===1?ch.flatMap(c=>c.values.slice(0,2)):ch[+(mode===3)].values).map(word)
 if(!on)for(const c of ch)c.values=pots.map(x=>x/65535)
 const mem=ch.flatMap(c=>c.values.map(v=>word(v)>>8))
 if(mode<=1){
  mem.fill(0,4) // A fresh Twin/Split panel has no edited B pickup bytes.
  for(let i=0;i<4;i++)mem[i]=pots[i]>>8
 }
 return {data,start,mode,f,pots,dials:pots.slice(),mem,snap:false,got:[false,false,false,false],
  threshold:Array(4).fill(mode>=2?256:64),digit:[0,0],gate:[0,0],combo:0,ms:1,raw:0,panel:0,gpio:{key:++session,seq:0,mask:0,events:[]},caps:[null,null],
  buttons:Array(4).fill(255),press:Array(4).fill(0),finish:Array(4).fill(Infinity),
  stamp:stamp(p),hold:Array(4).fill(null),at:clock(),timer:0}
}
const gateLabel=s=>['Triggers low','Trigger 1 high','Trigger 2 high','Both triggers high'][s.panel]
function panelLights(s){
 for(let j=0;j<2;j++)s.caps[j]?.(!!(s.panel&(1<<j)))
}
function disarm(s){
 if(!s)return
 clearTimeout(s.timer);s.timer=0;s.finish.fill(Infinity)
 s.panel=0;s.gpio={key:++session,seq:0,mask:0,events:[]};panelLights(s)
 s.hold.fill(null);s.buttons.fill(255);s.press.fill(0);s.raw=0
}
function syncSession(p){
 const old=sessions.get(p)
 if(!old||old.stamp===stamp(p))return old
 disarm(old)
 const s=fresh(p,old.start)
 s.snap=old.snap
 sessions.set(p,s)
 return s
}
function commit(p,s){
 s.data.enabled=true;s.data.plate=plate[s.mode]
 p.peaks=s.data;s.stamp=stamp(p)
}
function lock(s){s.threshold.fill(256);s.got.fill(false)}
function controlMode(s){
 for(let j=0;j<2;j++){
  const ch=s.data.channels[j]
  ch.half=+(s.mode===1)
  if(s.mode===1)ch.values.splice(0,2,s.pots[j*2]/65535,s.pots[j*2+1]/65535)
  if(s.mode===0)ch.values=s.pots.map(x=>x/65535)
 }
}
function title(s){
 const v=view(s),channels=s.data.channels
 const expected=peakTable[s.f[v]]
 const custom=(j)=>expected[j]!==channels[j].fn
 const name=j=>peaksFunctions[channels[j].fn][0]
 const fn=s.mode<2&&(custom(0)||custom(1))?(name(0)===name(1)?name(0):name(0)+' / '+name(1)):
  custom(v)?name(v):peakNames[s.f[v]]
 return layouts[s.mode]+' · '+fn
}
function saveZero(p,s,reset){
 const z=s.zero,words=zeroFresh(z)
 if(!words)return 'Wait for a fresh DAC reading during playback.'
 if(!s.start.trims)s.start.trims=p.extras.slice(1,3)
 p.extras[1]=zeroOffset(words,0);p.extras[2]=zeroOffset(words,1)
 s.zero=null
 if(!reset)return 'Both trims saved. Voices kept.'
 // The Split action in Ui::OnSwitchReleased calls SaveState,
 // ChangeControlMode and SetFunction for both voices.
 s.mode=0;s.f=[0,0];s.snap=false;s.combo=0
 s.dials=z.dials.slice();s.pots=words.slice()
 s.threshold.fill(64);s.got.fill(false)
 s.mem.fill(0)
 for(let k=0;k<4;k++)s.mem[k]=words[k]>>8
 for(const ch of s.data.channels)ch.fn=0
 controlMode(s);commit(p,s)
 return 'Both trims saved. Twin envelopes. Snap off.'
}
function release(p,s,key,data){
 if(s.zero)return key?'DAC calibration · Split saves and resets the voices.':saveZero(p,s,true)
 const long=data>600
 if(key===0){
  if(long){
   s.mode=(s.mode+2)%4
   s.f[0]=s.f[1]
   for(let j=0;j<2;j++)s.data.channels[j].fn=peakTable[s.f[0]][j]
   lock(s)
  }else if(s.mode<2)s.mode=1-s.mode
  else{s.mode=3-(s.mode&1);lock(s)}
  controlMode(s)
 }else{
  const n=view(s),f=s.f[n],next=long?(f+4)%8:((f+1)&3)+(f&4)
  for(let j=0;j<2;j++)if(s.mode<2||j===n){
   s.f[j]=next;s.data.channels[j].fn=peakTable[next][j]
  }
 }
 commit(p,s)
 return title(s)
}
// PC13, PC14, PA8 and PB4 in Switches::Debounce order as indexed
// by the event queue. Selector holds do not include the two triggers.
export function peakScan(p,mask,ticks){
 const s=sessions.get(p)
 if(!s)return ''
 const before=s.panel
 let message=''
 for(let n=0;n<ticks;n++){
  s.ms++
  const previous=s.panel
  for(let j=0;j<4;j++)s.buttons[j]=(2*s.buttons[j]+1-((mask>>j)&1))&255
  const event=[0,0]
  for(let j=0;j<4;j++){
   const b=s.buttons[j]
   if(b===128)s.press[j]=s.ms
   if(j>=2){
    const bit=1<<(j-2)
    if(b===128)s.panel|=bit
    if(b===127&&s.press[j])s.panel&=~bit
    continue
   }
   if(!b&&s.press[j]&&s.ms-s.press[j]>600){
    if(!s.buttons[1-j]){
     s.press[0]=s.press[1]=0
     if(s.zero)continue
     if(++s.combo===3){
      s.combo=0
      for(const c of s.data.channels)c.fn=11
      commit(p,s)
      message='Number Station · Function changes the selected channel or pair.'
     }else message='Both held · '+s.combo+' of 3'
    }else{
     event[j]=s.ms-s.press[j]
     s.press[j]=0
    }
   }
   if(b===127&&s.press[j]){
    // Ui::Poll retains the timestamp on normal release. A very short
    // second bounce can raise another released() without just_pressed().
    event[j]=s.ms-s.press[j]+1
   }
  }
  if(s.panel!==previous)edge(s)
  for(let j=0;j<2;j++)if(event[j])message=release(p,s,j,event[j])
 }
 if(before!==s.panel){
  panelLights(s)
  message=(message||title(s))+' · '+gateLabel(s)
 }
 return message
}
export function peakAction(p,key){
 if(p?.id!=='peaks')return ''
 const old=syncSession(p)
 if(key==='enable'){
  if(!old)sessions.set(p,fresh(p,{had:Object.hasOwn(p,'peaks'),data:structuredClone(p.peaks)}))
  return 'Tap Split or Function. Hold for 0.6 s. Hold both three times for Number Station.'
 }
 if(!old)return ''
 if(key==='restore'||key==='disable'){
  disarm(old);sessions.delete(p)
  if(key==='restore'){
   if(old.start.trims){p.extras[1]=old.start.trims[0];p.extras[2]=old.start.trims[1]}
   if(old.start.had)p.peaks=structuredClone(old.start.data)
   else delete p.peaks
   return 'Entry settings restored.'
  }
  return 'Studio controls restored. Channel edits kept.'
 }
 if(old.zero){
  if(key==='keep')return saveZero(p,old,false)
  if(key==='cancel'){
   old.zero=null
   return 'Calibration cancelled. Both trims unchanged.'
  }
  return 'Release Split to save or choose Cancel.'
 }
 if(key==='zero'){
  if(old.raw||old.hold.some(Boolean))return 'Release all buttons first.'
  disarm(old)
  old.zero=zeroStart(old.dials)
  return 'Function held at startup. The jacks now carry the DAC offsets.'
 }
 if(key==='flat'){
  if(!old.start.trims)old.start.trims=p.extras.slice(1,3)
  p.extras[1]=p.extras[2]=0
  return 'Both DAC trims cleared.'
 }
 if(key==='snap'){
  old.snap=!old.snap
  lock(old)
  return old.snap?'Snap on · Move a dial to within two steps of its stored byte in Edit A or B.':'Snap off · Dials move the selected channel immediately.'
 }
 if(key==='both'){
  // The keyboard shortcut operates just the two selectors.
  for(let j=0;j<2;j++){
   old.hold[j]=null;old.buttons[j]=255;old.press[j]=0;old.finish[j]=Infinity
  }
  old.raw&=12
  const hint=peakScan(p,old.raw|3,608)
  peakScan(p,old.raw,8)
  return hint
 }
 return ''
}
export function peakPot(p,k,value){
 const s=sessions.get(p)
 if(!s||!Number.isInteger(k)||k<0||k>3||!Number.isFinite(value))return
 if(s.zero)return zeroDial(s.zero,k,word(value))
 const x=s.dials[k]=word(value)
 if(Math.abs(x-s.pots[k])<s.threshold[k])return false
 s.pots[k]=x;s.threshold[k]=64
 const bank=s.mode===3?1:0,index=bank*4+k
 if(s.mode>=2){
  if(s.snap&&!s.got[k]&&Math.abs(s.mem[index]-(x>>8))>2)return false
  s.got[k]=true
 }
 s.mem[index]=x>>8
 const ch=s.data.channels
 if(s.mode===0)for(const c of ch)c.values[k]=x/65535
 else if(s.mode===1)ch[k>>1].values[k&1]=x/65535
 else ch[bank].values[k]=x/65535
 commit(p,s)
 return true
}
export function peakGestureBinding(p,key){
 const s=syncSession(p)
 if(!s)return
 if(s.zero){
  const binding=zeroBinding(s,key)
  if(binding)return binding
 }
 const j=buttons.indexOf(key)
 if(j>=2)return {momentary:true,min:0,max:1,step:1,read:()=>s.panel>>(j-2)&1,
  write:()=>{},format:x=>x?'Pressed':'Released',
  detail:'The trigger is sampled at 1 kHz. A yellow rim marks a debounced panel press. Red follows the processor output.'}
 if(j>=0)return {selector:true,min:0,max:1,step:1,read:()=>0,
   write:v=>{if(v)release(p,s,j,1)},
   format:()=>j?title(s).split(' · ')[1]:layouts[s.mode],
   detail:j?'Tap to cycle four functions. Hold 0.6 s to switch banks.':'Tap for Twin / Split or A / B. Hold 0.6 s to enter or leave individual editing.'}
 if(!/^peakPot[0-3]$/.test(key))return
 const k=Number(key.at(-1)),n=s.mode===1?k>>1:view(s)
 const fn=s.data.channels[n].fn
 const label=peaksFunctions[fn][s.mode===1?2:1].split(',')[s.mode===1?k&1:k]||'Parameter '+(k+1)
 const picking=s.mode>=2&&s.snap&&!s.got[k],target=s.mem[4*n+k]
 return {min:0,max:1,step:1/65535,read:()=>s.dials[k]/65535,
  write:v=>peakPot(p,k,v),
  format:v=>picking?(word(v)>>8)+' / '+target:percent(v),
  detail:title(s)+' · '+label+(picking?' · Snap. Dial / target, within 2.':'')}
}
export function peakInspect(p){
 const s=sessions.get(p)
 if(!s)return null
 return {mode:s.mode,panel:s.panel,contacts:s.buttons.slice(),functions:s.f.slice(),combo:s.combo,snap:s.snap,got:s.got.map(Number),memory:s.mem.slice(),
  values:s.data.channels.flatMap(c=>c.values.map(word)),voices:s.data.channels.map(c=>c.fn),
  accepted:s.pots.slice(),threshold:s.threshold.slice()}
}
// Direct transcription of RefreshLeds preceding the six-bit PWM reduction.
// The two input selectors and the live PWM levels are independent.
export function peakIndicators(p,t,trace,offset=0,rack=false){
 const s=sessions.get(p)
 if(!s)return
 if(s.zero){
  zeroRead(s.zero,trace,offset,rack)
  return {split:true,pattern:15,levels:[0,0]}
 }
 const flash=(t>>7)&7,v=s.f[view(s)]
 const split=s.mode===2?flash===1:s.mode===3?flash===1||flash===3:s.mode===1
 let pattern=t&256&&v>=4?0:1<<(v&3)
 const number=s.data.channels[0].fn===11
 const present=trace&&(!rack||trace[offset+9])
 // Function can be changed on B while A remains in Number Station.
 // The firmware still displays the last digit and gate of the inactive B.
 if(present)for(let j=0;j<2;j++)if(s.data.channels[j].fn===11&&
     trace[rack?offset+(j?10:2):2+8*j]===11){
  s.digit[j]=trace[rack?offset+5+j:6+8*j]
  s.gate[j]=trace[rack?offset+7+j:7+8*j]
 }
 if(number)pattern=(s.digit[0]^s.digit[1])&15
 const levels=[0,0]
 if(present)for(let j=0;j<2;j++){
  const a=rack?trace[offset+3+j]:trace[3+j*8],f=s.f[j]
  levels[j]=number?(s.gate[j]?255:0):
   f===3||f===7?Math.abs(a)>>8:f===1||f===2||f===4?
   Math.min(255,Math.max(0,((a*409>>8)+32768)>>8)):(a>>7)&255
 }
 return {split,pattern,levels}
}
export function peakLight(lamps,slot){
 return slot===3?+lamps.split:(lamps.pattern>>[5,6,8,9].indexOf(slot))&1
}
export const peakInk=(lamps,j)=>'rgba(254,2,30,'+((lamps.levels[j]>>2)/63)+')'

// Run all missed 1 ms polls before changing the physical contact mask.
// The longest pending selector event is discharged after 608 scans. Drop
// idle time beyond that bound when a backgrounded tab resumes.
export function attachPeakButton(el,key,get,notify,play){
 const j=buttons.indexOf(key)
 if(j<0)return
 const old={},win=el.ownerDocument?.defaultView
 for(const k of ['pointerdown','pointerup','pointercancel','lostpointercapture','click','keydown','keyup','blur','contextmenu'])
  old[k]=el['on'+k]
 const gate=j>=2,shadow=el.style?.boxShadow||''
 let own=null,swallow=false
 function rim(on){
  if(el.style)el.style.boxShadow=on?'0 0 0 3px #f5ed59, 0 0 0 4px #0048bd':shadow
  el.setAttribute('aria-pressed',String(on))
 }
 function advance(p,s){
  const t=clock(),ticks=Math.max(0,t-s.at)
  s.at=t
  const message=peakScan(p,s.raw,Math.min(ticks,1024))
  if(message)notify(message)
  return t
 }
 function arm(p,s){
  clearTimeout(s.timer)
  const next=Math.min(...s.finish,...s.hold.map(x=>x?.due??Infinity))
  if(!Number.isFinite(next))return
  s.timer=setTimeout(()=>{
   if(s!==sessions.get(get())||p!==get()){disarm(s);return}
   if(el.isConnected===false||el.closest?.('[hidden]')?.hidden){
    const high=s.panel
    disarm(s)
    if(high)notify(gateLabel(s))
    return
   }
   const t=advance(p,s)
   for(let k=0;k<4;k++)if(s.finish[k]<=t)s.finish[k]=Infinity
   for(const h of s.hold)if(h&&h.due<=t)h.due=Infinity
   arm(p,s)
  },Math.max(1,next-clock()))
 }
 function down(p,s,id){
  if(s.hold[j])return
  const at=advance(p,s)
  if(gate){s.caps[j-2]=rim;play?.()}
  s.raw|=1<<j
  s.finish[j]=Infinity
  s.hold[j]=own={id,p,s,due:at+(gate?7:608)}
  swallow=true
  win?.addEventListener('blur',abort)
  arm(p,s)
 }
 function up(cancel){
  const h=own
  if(!h)return
  own=null;win?.removeEventListener('blur',abort)
  const {p,s}=h
  if(s!==sessions.get(get())||s.hold[j]!==h)return
  if(cancel){
   s.buttons[j]=255;s.press[j]=0;s.finish[j]=Infinity
   if(gate&&s.panel&(1<<(j-2))){
    s.panel&=~(1<<(j-2));edge(s);panelLights(s);notify(gateLabel(s))
   }
  }else s.finish[j]=advance(p,s)+7
  s.raw&=~(1<<j);s.hold[j]=null
  arm(p,s)
 }
 function abort(){up(true)}
 el.oncontextmenu=e=>{
  if(sessions.has(get()))e.preventDefault()
  else old.contextmenu?.call(el,e)
 }
 el.onpointerdown=e=>{
  const p=get(),s=sessions.get(p)
  if(!s){swallow=false;return old.pointerdown?.call(el,e)}
  if(e.button!==0||s.hold[j])return
  el.setPointerCapture?.(e.pointerId);el.focus?.({preventScroll:true})
  down(p,s,e.pointerId)
 }
 for(const k of ['pointerup','pointercancel','lostpointercapture'])el['on'+k]=e=>{
  if(own?.id===e.pointerId)return up(k!=='pointerup')
  if(!sessions.has(get()))old[k]?.call(el,e)
 }
 el.onblur=e=>{
  if(typeof own?.id==='string')abort()
  old.blur?.call(el,e)
 }
 el.onkeydown=e=>{
  const p=get(),s=sessions.get(p)
  if(!s)return old.keydown?.call(el,e)
  if(e.key===' '||e.key==='Enter'){
   e.preventDefault();e.stopPropagation()
   if(!e.repeat)down(p,s,e.key)
  }
 }
 el.onkeyup=e=>{
  if(own?.id===e.key){e.preventDefault();e.stopPropagation();up(false)}
  else if(!sessions.has(get()))old.keyup?.call(el,e)
 }
 el.onclick=(e={detail:0})=>{
  if(swallow&&(e.detail!==0||e.pointerId>=0)){swallow=false;return}
  swallow=false
  const p=get(),s=sessions.get(p)
  if(!s)return old.click?.call(el,e)
  if(e.detail||s.hold[j])return
  if(gate){
   const id=Symbol()
   down(p,s,id)
   setTimeout(()=>{if(own?.id===id)up(false)},40)
  }else if(!(s.raw&3))notify(release(p,s,j,1))
 }
}
export function peakDesk(parent,get,notify){
 const make=(tag,base,cls)=>{
  const el=parent.ownerDocument.createElement(tag)
  el.className=cls;base.append(el)
  return el
 }
 const box=make('div',parent,'frame-desk peaks-gestures')
 const control=(key,label,help)=>{
  const b=make('button',box,'peaks-'+key)
  b.type='button';b.textContent=label;b.title=help
  b.onclick=()=>{
   const p=get()
   if(p?.id!=='peaks')return
   const message=peakAction(p,key==='enable'&&sessions.has(p)?'disable':key)
   refresh();notify(message)
  }
  return b
 }
 const toggle=control('enable','Gestures','Scan all four buttons at 1 kHz. Turn off to keep edits and return to Studio controls.')
 const snap=control('snap','Snap','In Edit A or Edit B, pick up stored knob values before changing the sound.')
 const both=control('both','Both','One simultaneous hold of Split and Function. Three holds enter Number Station.')
 const restore=control('restore','Restore','Undo all panel edits since turning Gestures on.')
 const zero=zeroDesk(make,box,control)
 const label=make('span',box,'frame-status');label.setAttribute('role','status')
 const hint=make('span',box,'frame-status')
 hint.textContent='Hold Split or Function for 0.6 s. Hold both three times for Number Station. Yellow rims show manual gates after seven scans at 1 kHz. Red follows the output.'
 function refresh(){
  const p=get()
  box.hidden=p?.id!=='peaks'
  if(box.hidden)return
  const s=syncSession(p)
  toggle.setAttribute('aria-pressed',String(!!s))
  zero(p,s)
  restore.hidden=!s
  snap.hidden=both.hidden=hint.hidden=!s||!!s.zero
  if(s?.zero){label.textContent='Function · Calibration';return}
  label.textContent=s?title(s)+' · '+gateLabel(s)+(s.snap&&s.mode>=2?' · Picked up '+s.got.filter(Boolean).length+' / 4':''):'Studio controls'
  if(!s)return
  snap.setAttribute('aria-pressed',String(s.snap))
  both.textContent='Both · '+s.combo+'/3'
 }
 refresh()
 return refresh
}
