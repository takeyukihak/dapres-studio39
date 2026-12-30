// D’APRÈS · Peaks dual processor editor. No DOM is accessed on the worklet thread.
export const peaksSpec=[
 [0,'Output timing',2,'Studio 15 · Direct|I/O buffer · 8 samples|DAC · 9 samples'],
 [1,'DAC trim I',0,null,-1079,1088],[2,'DAC trim II',0,null,-1079,1088],
 [5,'Knob response',0,'Direct|ADC scan · 12 kHz'],
 [3,'Trig I normal',0,'Studio clock|Low|High'],[4,'Trig II normal',0,'Studio clock|Low|High']
]
export const peaksTargets=[['peaks:0','In · Trig 1'],['peaks:1','In · Trig 2']]
export const peaksFunctions=[
 ['Envelope','Attack,Decay,Sustain,Release','Attack,Decay'],
 ['LFO','Rate,Shape,Variation,Phase','Rate,Shape'],
 ['Tap LFO','Level,Shape,Variation,Phase','Shape,Variation'],
 ['Kick','Pitch,Punch,Tone,Decay','Tone,Decay'],
 ['Snare','Pitch,Tone,Snappy,Decay','Tone,Snappy'],
 ['Hi-hat','',''],
 ['FM drum','Pitch,FM,Decay,Noise','Morph X,Morph Y'],
 ['Pulse shaper','Delay,Duration,Spacing,Repeats','Duration,Repeats'],
 ['Pulse randomizer','Accept,Repeat,Delay,Scatter','Repeat,Delay'],
 ['Bouncing ball','Gravity,Loss,Height,Velocity','Gravity,Loss'],
 ['Mini sequencer','Step 1,Step 2,Step 3,Step 4','Step 1,Step 2'],
 ['Number station','Tone,Transition,Noise,Distortion','Tone,Transition']
]
const makeChannel=(fn,values)=>({fn,values,half:0,division:1,width:38,manual:0})
export function peaksDefaults(p){
 return {enabled:true,monitor:true,channels:[0,1].map(j=>makeChannel(3+(p.mode+j)%4,[p.v[j*2],p.v[j*2+1],42000/65535,24000/65535]))}
}
const toPot=x=>Math.round(Math.min(1,Math.max(0,x))*65535)
// One scan interval is one host block. On a live connection consume
// complete pairs of edges even when only their final snapshot was sent.
// A newly started processor joins the current level without replaying
// anything the player did before playback.
const readers=new WeakMap()
// A single study can leave the physical plate during a live zeroing
// session. Keep an exit in Studio without serializing the session.
export const peaksSessions=new WeakMap()
function contacts(s,g){
 if(!g)return 0
 let r=readers.get(s)
 if(!r||g.key!==r.key){
  r={key:g.key,seq:g.seq,mask:g.mask,due:0}
  readers.set(s,r)
 }
 const n=g.seq-r.seq
 if(n>0){
  const i=g.events.length-n,first=g.events[i]
  if(!first||g.events[g.events.length-1].at-first.at>64){
   r.seq=g.seq;r.mask=g.mask;r.due=0
  }else if(!r.due){
   r.seq++;r.mask=first.mask
   r.due=n===1?0:Math.max(1,g.events[i+1].at-first.at)
  }
 }
 if(r.due>0)r.due--
 return r.mask
}
export function peaksBlock(v,p,period,external=0,panel=p.peaksGPIO?.mask||0){
 const state=p.peaks
 for(let j=0;j<2;j++){
  const patched=!!(external&(1<<j)),button=p.peaksGPIO?8|((panel>>j&1)<<2):0
  if(!state?.enabled){v.peaksConfig(j,-1,0,0,0,0,0,1,1,button,1,+patched);continue}
  const ch=state.channels[j],z=ch.values
  v.peaksConfig(j,ch.fn,ch.half,toPot(z[0]),toPot(z[1]),toPot(z[2]),toPot(z[3]),ch.division,
    Math.round(ch.width*.01*ch.division*period*48),ch.manual|button,+state.monitor,+(patched||!!ch.external))
 }
}
// Physical jacks are independent on the v30 board. Gate state is sampled
// at 48 kHz, before the original firmware combines the panel buttons.
export function peaksBus(s,j,bus){
 if(j!==0&&j!==1)return
 const input=s.peaksPins??=[null,null]
 input[j]=bus
}
export function peaksPrepare(s,p,period){
 const e=p.extras,m=s.mem,v=s.dsp
 let mask=0,held=s.peaksHigh||0
 for(let j=0;j<2;j++){
  const b=1<<j,bus=s.peaksPins?.[j],normal=e[3+j]
  if(!bus)held&=~b
  if(!bus&&!normal)continue
  mask|=b
  const offset=s.inputPtr+j*96
  let high=!!(held&b)
  for(let i=0;i<48;i++){
   high=bus?bus[i]>=(high?.5:1):normal===2
   m[offset+i]=+(high||(!i&&s.peaksStrike))
  }
  if(bus&&high)held|=b
  else held&=~b
  if(bus)s.peaksPins[j]=null
 }
 s.peaksHigh=held
 v.peaksIO(e[0],e[1],e[2],e[5])
 const zero=p.peaksGPIO?.zero
 if(zero){
  const d=zero.dials
  v.peaksZero?.(zero.tag,d[0],d[1],d[2],d[3])
 }else v.peaksZero?.(0,0,0,0,0)
 peaksBlock(v,p,period,mask,contacts(s,p.peaksGPIO))
}
let panel,lastP,lastState,refresh
export function peaksPanel(controls,p,change){
 if(p.id!=='peaks'){
  panel?.remove();panel=null;lastP=lastState=null
  return
 }
 if(panel?.isConnected&&lastP===p&&lastState===p.peaks){refresh();return}
 panel?.remove();lastP=p
 const state=lastState=p.peaks??={...peaksDefaults(p),enabled:false}
 const el=(tag,parent,text='')=>{const a=document.createElement(tag);a.textContent=text;parent.append(a);return a}
 panel=document.createElement('div')
 controls.after(panel)
 panel.id='peaks-panel'
 panel.style='background:var(--s,#e1e1e1);color:#121212;padding:1em var(--e,2vw);border-bottom:1px solid;line-height:1.3'
 const line=el('div',panel)
 line.style='display:flex;align-items:center;gap:1.3em;flex-wrap:wrap'
 const check=(parent,label,on,fn)=>{
  const l=el('label',parent)
  const cb=el('input',l);cb.type='checkbox';cb.style='margin:0 .5em 0 0;width:1em;accent-color:#0048bd';cb.checked=on
  l.append(label);cb.onchange=()=>fn(cb.checked)
  return cb
 }
 const channels=el('div',panel)
 const monitor=el('span',line)
 const resume=el('button',line,'DAC calibration active · Cancel and resume')
 resume.type='button'
 resume.style='border:1px solid;padding:.45em .7em;color:#0048bd'
 resume.onclick=()=>{
  const s=peaksSessions.get(p)
  if(!s?.zero)return
  s.zero=null
  toggle();change()
 }
 const hint=el('div',panel,'Use two knobs for Split mode. With the four-step sequencer on A, a rise on B resets A at its next clock. On Snare, turn Tone and Snappy fully up to switch to Hi-hat. The CV monitor leaves both jack outputs unchanged.')
 const sync=[]
 hint.style='font-size:.86em;margin-top:1em'
 const toggle=refresh=()=>{
  const on=state.enabled
  resume.hidden=!peaksSessions.get(p)?.zero
  enable.checked=on;hear.checked=state.monitor
  for(const read of sync)read()
  channels.style.display=on?'grid':'none'
  monitor.hidden=hint.hidden=!on
  for(const [i,input] of [...controls.querySelectorAll('input')].entries()){
   if(i!==1&&i!==6)input.disabled=on
  }
  const dropdown=document.getElementById('mode')
  if(dropdown)dropdown.disabled=on
 }
 const enable=check(line,'Independent A / B',state.enabled,on=>{state.enabled=on;toggle();change()})
 const hear=check(monitor,'Hear CV as tones',state.monitor,on=>{state.monitor=on;change()})
 line.append(monitor)
 channels.style='grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:2em;margin:1em 0'
 const select=(parent,label,items,value,handler)=>{
  const l=el('label',parent,label+' ')
  const s=el('select',l);s.style='min-height:34px;font:inherit;max-width:100%;color:inherit;border:0;border-bottom:1px solid'
  for(const [i,k] of items.entries()){const o=el('option',s,k);o.value=i}
  s.value=value;s.onchange=()=>handler(+s.value)
  return s
 }
 const slider=(parent,label,value,fn,low=0,high=100)=>{
  const l=el('label',parent,label+' ')
  const y=el('b',l,Math.round(value)+'%');y.style.color='#0048bd'
  const a=el('input',l);a.type='range';a.min=low;a.max=high;a.value=Math.round(value);a.setAttribute('aria-label',label)
  a.oninput=()=>{y.textContent=a.value+'%';fn(+a.value);change()}
  // A plot drag mutates the existing settings. Keep the native range input
  // and its pointer capture intact, updating only changed readouts.
  return next=>{
   const n=Math.round(next)
   if(+a.value!==n)a.value=n
   if(y.textContent!==n+'%')y.textContent=n+'%'
  }
 }
 for(let j=0;j<2;j++){
  const ch=state.channels[j],lane=el('div',channels)
  lane.style='min-width:0;border-top:1px solid;padding-top:.5em'
  const head=el('div',lane);head.style='display:flex;gap:1em;align-items:center;flex-wrap:wrap'
  const knobs=el('div',lane);knobs.style='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5em 1em;margin-top:.8em'
  let pots=[],width,clock,gate,voice,half
  const draw=()=>{
   pots=[];voice=ch.fn;half=ch.half
   knobs.replaceChildren()
   const labels=peaksFunctions[ch.fn][ch.half?2:1]
   if(labels)labels.split(',').forEach((label,k)=>{
    pots.push(slider(knobs,label,ch.values[k]*100,v=>{
     for(const c of state.plate===2?state.channels:[ch])c.values[k]=v/100
     if(state.plate===2)for(const read of sync)read()
    }))
   })
   if(ch.fn===5)el('span',knobs,'Fixed voice')
   clock=select(knobs,'Clock',['Every beat','Every 2nd','Every 3rd','Every 4th','Every 5th','Every 6th','Every 7th','Every 8th'],ch.division-1,n=>{ch.division=n+1;change()})
   width=slider(knobs,'Gate width',ch.width,v=>ch.width=v,1,98)
   gate=select(knobs,'Gate',['Clock','Panel high','Mute clock'],ch.manual,n=>{ch.manual=n;change()})
  }
  const fnInput=select(head,j?'B':'A',peaksFunctions.map(a=>a[0]),ch.fn,n=>{ch.fn=n;draw();change()})
  const halfInput=check(head,'Two knobs',!!ch.half,x=>{ch.half=+x;draw();change()})
  sync.push(()=>{
   if(ch.fn!==voice||ch.half!==half)draw()
   if(+fnInput.value!==ch.fn)fnInput.value=ch.fn
   halfInput.checked=!!ch.half
   if(+clock.value!==ch.division-1)clock.value=ch.division-1
   if(+gate.value!==ch.manual)gate.value=ch.manual
   width(ch.width)
   for(let k=0;k<pots.length;k++)pots[k](ch.values[k]*100)
  })
  draw()
 }
 toggle()
}
