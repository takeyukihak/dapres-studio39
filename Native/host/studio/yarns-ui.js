import {makeMulti,active,parts,globalSpecs,partSpecs,isPoly,layouts,noteName,shortName} from './yarns-state.js'
import {tapYarns,clearYarnsTap} from './yarns-tap.js'
import {createLearner} from './yarns-learn.js'
import {createPrograms} from './yarns-program.js'
const $=id=>document.getElementById(id),push=(b,on)=>b.setAttribute('aria-pressed',!!on)
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const pad=n=>String(n).padStart(2,'0')
function make(parent,tag,cls='',text=''){
 const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el
}
function button(parent,text,fn){
 const el=make(parent,'button','',text);el.type='button';el.onclick=fn;return el
}
function field(parent,label,range,fn){
 const wrap=make(parent,'label','yField')
 make(wrap,'span','',label)
 const el=make(wrap,Array.isArray(range)?'select':'input')
 el.setAttribute('aria-label',label)
 if(Array.isArray(range))el.append(...range.map((s,i)=>new Option(s,i)))
 else Object.assign(el,{type:'number',inputMode:range.min<0?'decimal':'numeric',min:range.min,max:range.max,step:1})
 el.onchange=()=>{
  if(!Array.isArray(range))el.value=clamp(Math.round(Number(el.value)),+el.min,+el.max)
  fn(Number(el.value))
 }
 return el
}
export function example(y){
 const a=y.parts[0];a.mode=2
 a.steps.splice(0,16,60,100,129,0,128,0,60,56,128,0,60,112,60,72,128,0)
}
export function createYarns({get,apply,reset,send,live,play,take,insert,loadLayout,loadProgram}){
 const head=$('yHead'),area=$('yEditor')
 let choosing=-1,notice='',lastInput=-1,lastAudio=-1,draining=false
 let capture=-1,waiting=false,pauseAfter=false,logRows=[],logPending=false,dropped=0,alert=''
 let focus=0,step=0,arming=false,last=null,wasActive=false,running=false,programGeneration=0
 const patch=()=>get().yarns,current=()=>patch().parts[focus]
 const channel=()=>learner.active()?learner.channel():patch()?.mpe?1:active(get())?current().settings[0]%16:0
 const bank=make(head,'div','yBank')
 const chord=button(bank,'Accord',()=>select(false))
 const multi=button(bank,'MIDI / CV',()=>select(true))
 const top=make(head,'div','yBar')
 const layout=field(top,'Layout',layouts,v=>{
  const y=patch()
  if(y.layout===8||v===8){
   for(let j=0;j<4;j++)Object.assign(y.parts[j].settings,{0:v===8?0:j,1:v===8?36+2*j:0,2:v===8?36+2*j:127})
  }
  delete y.mpe;y.layout=v;focus=step=0;arming=false;reset();apply()
 })
 const mpeSwitch=field(top,'Expression',['Standard','MPE 1M'],v=>{
  const y=patch()
  if(v){y.layout=0;y.parts[0].mode=0;y.mpe=[48,2,0,0,0];focus=step=0;arming=false}
  else delete y.mpe
  reset();apply()
 })
 const mpeFields=[['Member bend',{min:0,max:48}],['Master bend',{min:0,max:24}],['Release hold',['Slide','None','Pressure','Both']],['Note priority',['Last','Low','High']],['Glide ms',{min:0,max:500}]].map(([label,range],index)=>field(top,label,range,v=>{
  const y=patch();if(y.mpe){y.mpe[index]=v;apply()}
 }))
 const policy=field(top,'Clock changes',['Studio 21','Firmware'],v=>{
  clearYarnsTap(get())
  if(v)patch().handoff=1
  else delete patch().handoff
  apply()
 })
 policy.title='Firmware keeps notes and timing state on clock changes. Studio 21 resets the processor.'
 const clock=field(top,'Clock',['Internal','MIDI clock'],v=>{
  const y=patch()
  y.external=!!v
  if(!y.handoff){clearYarnsTap(get());reset()}
  apply()
 })
 const bpm=field(top,'Tempo',{min:40,max:240},v=>{clearYarnsTap(get());get().bpm=v;apply()})
 const tap=button(top,'Tap tempo',()=>{
  const phase=panel()?.phase
  if(phase==='step'||phase==='live')return panelStep(false)
  if(phase!=='idle')return
  const t=tapYarns(get())
  if(t.changed)apply()
  tip.textContent=t.text
 })
 const info=make(top,'output','yTransport','Stopped')
 const transport=status=>patch().handoff?send(status,127,127):send(status)
 const run=button(top,'Run',()=>transport(running?252:250))
 run.id='yRun'
 const panic=button(top,'Panic',()=>{learner.close();cancelTake();reset();transport(252);arming=false;sync();updateHardware()})
 panic.title='Release notes, clear held pedals and reset the transport'
 const tools=make(area,'div','yBar yMain'),partsBox=make(tools,'div','yBank')
 const buttons=[0,1,2,3].map(i=>button(partsBox,'Part '+(i+1),()=>{focus=i;step=0;arming=false;sync();updateHardware()}))
 const source=field(tools,'Source',['Keys','Arpeggiator','Sequence'],v=>{
  if(v)delete patch().mpe;current().mode=v;arming=false;reset();apply()
 })
 const length=field(tools,'Length',{min:1,max:64},v=>{current().length=v;apply()})
 const recordBtn=button(tools,'Step record',()=>arm())
 recordBtn.id='yRec'
 const rec=button(tools,'Capture MIDI',beginTake)
 function beginTake(){
  if(learner.active())return
  if(finish()||waiting)return
  if(!live()){play();return}
  arming=false;waiting=true;notice=alert='';lastInput=-1
  take({part:focus,on:true});sync();updateHardware()
 }
 rec.id='yTake'
 const clear=button(tools,'Clear part',()=>{
  const a=current();for(let i=0;i<64;i++){a.steps[2*i]=128;a.steps[2*i+1]=96}
  step=0;apply()
 })
 const learner=createLearner({area,tools,patch,make,button,field,load:loadLayout,
  sync:()=>{arming=false;sync()},
  commit:next=>{
   get().yarns=next;focus=step=0;arming=false
   reset();apply();updateHardware()
  }
 })
 const programs=createPrograms({area,make,button,get,
  blocked:()=>waiting||capture>=0||arming||choosing>=0||learner.active(),
  commit:({yarns,bpm,tuning})=>{
   learner.close();cancelTake()
   focus=step=0;running=arming=false;last=null;programGeneration++
   // Clear held notes and pending MIDI before installing the new Multi.
   // The host can put Stop on its first sample, including same-layout loads.
   reset()
   const p=get()
   if(p.yarns.intervals)yarns.intervals=p.yarns.intervals.slice()
   if(p.yarns.handoff)yarns.handoff=1
   p.yarns=yarns;p.bpm=bpm;p.extras.splice(16,12,...tuning)
   if(loadProgram)loadProgram()
   else{apply();if(live())transport(252)}
   updateHardware()
  }
 })
 const link=button(tools,'Play through Rings',()=>document.dispatchEvent(new Event('yarnsrings')))
 const csv=button(tools,'Save CV',()=>download())
 const seq=make(area,'div','ySequence')
 const grid=make(seq,'div','yGrid')
 const tiles=Array.from({length:64},(_,i)=>{
  const b=button(grid,'',()=>{step=i;sync();updateHardware()})
  make(b,'small','',pad(i+1));make(b,'strong');make(b,'i')
  return b
 })
 const detail=make(seq,'div','yBar yDetail')
 const count=make(detail,'b')
 const pitch=field(detail,'Note',Array.from({length:130},(_,j)=>noteName(j)),v=>edit(v))
 const speed=field(detail,'Velocity',{min:1,max:127},v=>{const a=current().steps;a[2*step+1]=v|(a[2*step+1]&128);apply()})
 const slide=button(detail,'Slide',()=>{current().steps[step*2+1]^=128;apply()})
 button(detail,'Rest',()=>edit(128,true));button(detail,'Tie',()=>edit(129,true))
 const tip=make(area,'div','yTip')
 const params=make(area,'div','yParams')
 const folder=make(area,'details','yMore');make(folder,'summary','','Voice, modulation and clock')
 const more=make(folder,'div','yParams')
 const midi=make(area,'details','yMore')
 midi.id='yOut'
 const output=make(midi,'summary','','MIDI out  /  Local monitor')
 const controls=make(midi,'div','yBar')
 button(controls,'Save events',()=>saveData(['sample,status,data1,data2',...logRows.map(row=>row.join(','))],'midi'))
 button(controls,'Clear log',()=>{logRows=[];dropped=0;showLog()})
 const log=make(midi,'pre','yLog')
 midi.ontoggle=showLog
 const ranges=[]
 function addParam(s,global){
  const a=s.address
  const basic=!global&&[0,16,17,48,49,50,51,52,53,54,55].includes(a)
  const ctl=field(basic?params:more,s.label,s.names||s,n=>{
   const t=global?patch().global:current().settings
   t[a]=n
   if(!global){
    if(a===1||a===3)t[a+1]=Math.max(t[a+1],n)
    if(a===2||a===4)t[a-1]=Math.min(t[a-1],n)
    if(a===0||a===1||a===2||a===16)reset()
   }
   apply()
  })
  ranges.push([s,global,ctl])
 }
 partSpecs.forEach(s=>addParam(s,false));globalSpecs.forEach(s=>addParam(s,true))
 function showLog(){
  output.textContent='MIDI out  /  Local monitor · '+logRows.length+' events'+(dropped?' · '+dropped+' earlier events omitted':'')
  if(!midi.open)return
  log.textContent=logRows.length?logRows.slice(-12).reverse().map(([s,x,a,b])=>{
   const sys=({248:'Clock',250:'Start',251:'Continue',252:'Stop'})[x]
   const ev=({128:'Note off',144:'Note on',160:'Poly AT',176:'CC',208:'Pressure',224:'Bend'})[x&240]||'Data'
   return String(s).padEnd(10)+(sys||('Ch '+pad((x&15)+1)+'  '+ev.padEnd(10)+a+'  '+b))
  }).join('\n'):'No events yet.'
 }
 // MIDI may be scheduled several ms ahead of the worklet. Keep an end
 // request behind the last scheduled note or physical Tie/Rest gesture.
 function scheduled(status,key,time){
  if(capture<0||waiting||!Number.isFinite(time))return
  if((status&240)===144||((status&240)===176&&(key===112||key===113)))
   lastInput=Math.max(lastInput,time)
 }
 function captureEvents(f){
  if(f.midi&&Number.isFinite(f.time)){
   lastAudio=f.time
   if(draining&&lastAudio>=lastInput){
    draining=false
    if(waiting&&capture>=0&&active(get()))take({part:capture,on:false})
   }
  }
  const a=f.midi?.out
  if(!a?.length||!active(get()))return
  for(let i=0;i<a.length;i+=4)logRows.push([f.rendered-1023+a[i],a[i+1],a[i+2],a[i+3]])
  if(logRows.length>4096)dropped+=logRows.splice(0,logRows.length-4096).length
  if(!logPending){logPending=true;requestAnimationFrame(()=>{showLog();logPending=false})}
 }
 function cancelTake(){
  choosing=capture=-1;waiting=pauseAfter=draining=false;notice=alert='';lastInput=lastAudio=-1
 }
 function finish(pause=false){
  if(pause&&(waiting||capture>=0))pauseAfter=true
  if(waiting)return true
  if(capture<0)return false
  waiting=true;draining=lastInput>lastAudio
  if(!draining)take({part:capture,on:false})
  sync();updateHardware();return true
 }
 function result(r){
  if(!waiting||draining||r.part!==(capture<0?focus:capture)||!!r.on!==(capture<0))return
  waiting=false
  const pause=pauseAfter;pauseAfter=false
  if(pause&&live())queueMicrotask(()=>{if(live()&&active(get()))$('start').click()})
  if(!active(get()))return
  if(!r.ok){capture=-1;notice=alert='Start audio, then try Capture MIDI again.';sync();updateHardware();return}
  if(r.on){capture=r.part;sync();updateHardware();return}
  capture=-1
  if(r.length>0){
   const a=patch().parts[r.part]
   a.mode=2;a.length=r.length;a.steps=r.steps
   step=0;focus=r.part;alert='Captured '+r.length+(r.length===1?' step.':' steps.')
  }else alert='No steps captured. Previous part retained.'
  notice=alert;apply()
 }
 // The Hardware plate shares the editor's selected part and take.
 // The paused editor path stays silent. The live path talks to Multi.
 function panel(){
  if(!active(get()))return null
  const count=parts[patch().layout],part=capture>=0?capture:focus
  const phase=learner.active()?'learning':waiting?'pending':capture>=0?'live':arming?'step':choosing>=0?'choose':'idle'
  const n=part+1,display=phase==='step'?pad(step+1):phase==='idle'||phase==='learning'?null:'R'+n
  const label=phase==='live'?'Finish take':phase==='step'?'End step entry':phase==='choose'?'Cancel':phase==='pending'?'Waiting':'Record'
  const value=phase==='live'?'REC '+n:phase==='step'?'Step '+pad(step+1):phase==='choose'?'Part':phase==='learning'?'Learn':phase==='pending'?'…':live()?'MIDI':'Step'
  const detail=phase==='learning'?'Finish layout learning in Studio before recording.':
   phase==='choose'?'Choose a part below. Press Record again to cancel.':
   phase==='pending'?(capture>=0?'Finishing the current take.':'Waiting for the recorder.'):
   phase==='step'?'Silent step entry · Part '+n+'. Play a key, use Start for Tie or Tap for Rest. Record ends entry.':
   phase==='live'?'Recording MIDI · Part '+n+'. Play keys. Start adds a tie, Tap a rest. Record finishes the take.':
   live()?'Record MIDI into '+(count===1?'part 1':'a selected part')+'. A running sequence can be overdubbed.':
   'Audio paused. Record edits steps silently. For a live MIDI take press Play first.'
  return {phase,count,part,display,label,value,detail:(phase==='idle'&&notice?notice+' ':'')+detail}
 }
 function closePanel(){if(choosing!==-1){choosing=-1;programs.sync()}}
 function panelRecord(i){
  if(!active(get())||waiting||learner.active())return
  if(capture>=0){finish();return}
  if(arming){arm();return}
  if(choosing>=0){
   const valid=choosing===patch().layout&&Number.isInteger(i)&&i>=0&&i<parts[choosing]
   closePanel()
   if(!valid){updateHardware();return}
   focus=i;step=0
  }else if(parts[patch().layout]>1){
   choosing=patch().layout;notice='';updateHardware();return
  }
  notice=''
  if(live())beginTake()
  else arm()
 }
 function panelStep(tie){
  if(!active(get())||waiting||learner.active())return
  if(capture>=0){
   const time=insert?.({part:capture,tie})
   if(Number.isFinite(time))lastInput=Math.max(lastInput,time)
  }else if(arming)edit(tie?129:128,true)
 }
 function discard(){
  if(capture<0||waiting||!active(get()))return
  cancelTake();notice=alert='Take discarded. Previous part retained.'
  reset();apply()
 }
 function updateHardware(){programs.sync();document.dispatchEvent(new Event('yarnsfocus'))}
 function select(enabled){
  const p=get()
  clearYarnsTap(p)
  p.yarns??=makeMulti()
  if(!enabled)p.bpm=clamp(p.bpm,42,198)
  p.yarns.enabled=enabled;arming=false;reset();apply()
 }
 function resetView(){
  clearYarnsTap(get())
  programs.close();learner.close();cancelTake();logRows=[];dropped=0;showLog()
  last=null;wasActive=running=arming=false;focus=step=0
  folder.open=false
  const p=get()
  if(p.id!=='yarns'||p.yarns)return
  const preset=new URLSearchParams(location.search).get('yarns')
  if(preset==='mpe'){p.yarns=makeMulti(0);p.yarns.mpe=[48,2,0,0,0]}else if(preset==='multi'||preset==='sequence'){
   p.yarns=makeMulti()
   if(preset==='sequence'){p.bpm=120;example(p.yarns)}
  }
 }
 function arm(){
  if(learner.active())return
  if(!active(get()))select(true)
  arming=!arming
  if(arming){current().mode=2;reset()}
  apply()
 }
 function edit(note,advance=false,v=null){
  const a=current(),i=step*2
  a.steps[i]=note
  if(v!==null)a.steps[i+1]=v
  else if(note<128&&!(a.steps[i+1]&127))a.steps[i+1]=96
  if(advance)step=(step+1)%a.length
  apply()
 }
 function record(n,v,ch){
  if(learner.record(n,ch))return true
  if(!arming||!active(get())||current().mode!==2||current().settings[0]!==16&&channel()!==ch)return false
  edit(n,true,v);return true
 }
 function sync(){
  const p=get(),yes=!!active(p)
  if(yes!==wasActive&&p.id==='yarns'){
   $('desc').textContent=yes?'CV and gates are captured before the audition mixer. Choose a waveform to hear the four voices, or pin Yarns and patch the outputs.':'Morph between equal temperament and history-dependent tuning. Bars show the applied deviation in cents.'
  }
  if(!yes)learner.close()
  head.hidden=p.id!=='yarns'
  area.hidden=top.hidden=!yes
  if(!yes)programs.close()
  document.body.classList.toggle('yMulti',yes)
  if(yes!==wasActive){
   cancelTake()
   last=null;running=false;arming=false;wasActive=yes
   $('signal').textContent=live()?'Live / 48 kHz':yes?'Ready':'Ready to play'
   const g=$('scope').getContext('2d')
   g.clearRect(0,0,$('scope').width,$('scope').height)
  }
  if(head.hidden)return
  push(chord,!yes);push(multi,yes)
  $('legend').textContent=yes?'CV  −3 to +8 V    /    Gate  0 to 5 V':'Applied tuning   /   Cents'
  $('scope').setAttribute('aria-label',yes?'Output voltages and gates. Tap to send a test note.':'Four voices. Tuning difference in cents.')
  $('reference').textContent=yes?'Yarns · CV / Gate':'Yarns · Firmware DSP'
  if(!live())$('state').textContent=yes?'Play the keyboard or set a part to Sequence. Tap the graph for a test note.':'Drag the plot to change the chord.'
  if(!yes){arming=false;return}
  const y=patch(),n=parts[y.layout]
  if(choosing!==y.layout||learner.active()||arming||waiting)closePanel()
  if(focus>=n)focus=0
  const a=current(),prog=a.mode===2,arp=a.mode===1
  if(!prog)arming=false
  if(step>=a.length)step=a.length-1
  if(y.mpe&&(y.layout!==0||a.mode!==0))delete y.mpe
  mpeSwitch.value=+!!y.mpe
  mpeFields.forEach((e,i)=>{e.parentNode.hidden=!y.mpe;if(y.mpe)e.value=y.mpe[i]})
  source.value=a.mode;layout.value=y.layout;clock.value=+y.external;policy.value=y.handoff||0
  bpm.value=p.bpm;bpm.disabled=y.external
  buttons.forEach((b,i)=>{b.hidden=i>=n;push(b,focus===i)})
  length.parentNode.hidden=seq.hidden=clear.hidden=!prog
  length.value=a.length;push(recordBtn,arming)
  recordBtn.textContent=arming?'End recording':'Step record'
  if(prog){
   count.textContent='Step '+pad(step+1)
   const k=step*2,d=a.steps
   pitch.value=d[k];speed.value=d[k+1]&127||96
   speed.disabled=slide.disabled=d[k]>=128
   push(slide,d[k]<128&&!!(d[k+1]&128))
   for(let i=0;i<64;i++){
    const b=tiles[i],n=d[2*i],v=d[2*i+1]
    b.hidden=i>=a.length
    if(b.hidden)continue
    push(b,i===step)
    b.children[1].textContent=shortName(n)
    b.children[2].style.width=(n>=128?0:(v&127)*100/127)+'%'
    b.classList.toggle('glide',n<128&&!!(v&128))
    b.setAttribute('aria-label','Step '+(i+1)+' · '+noteName(n))
   }
  }
  const poly=isPoly(y.layout,focus)
  for(const [s,global,el] of ranges){
   const k=s.address
   el.parentNode.hidden=!global&&((k===16&&!poly)||(k>=50&&k<=55&&!arp)||([48,49].includes(k)&&!prog&&!arp)||(y.layout===8&&(k===2||k===31)))
   el.value=(global?y.global:a.settings)[k]
   if(!global&&k===51)el.options[5].disabled=!poly
  }
  tip.textContent=y.mpe?'Channel 1 controls master bend. Play on channels 2–16. CV 1 pitch, 2 velocity, 3 slide (CC74), 4 pressure. Use the Expression controls for bend, priority and glide.':arming?'Play a note to write a step. Rest and Tie move the cursor. The cursor wraps at the last step.':
    y.handoff&&y.external?'MIDI clock selected. If stopped, send Start. A valid tap interval resumes Internal without clearing held notes.':
    y.handoff?'Firmware keeps held notes across clock changes. The lower strip marks clock pulses sent by Multi.':
    y.external?'Send MIDI Start and clock. The monitor uses 24 ticks per quarter note.':
    y.layout>=5&&y.layout<=7?'Only the local voices are audible. Remote voices are reserved. No external MIDI is sent.':
    prog?'Select a step to change its note and velocity. Slide carries pitch into the next note.':
    arp?'Hold keys to arpeggiate. Set Euclid length to zero to use the selected pattern.':
    'Play keys or tap the graph. The keyboard follows the selected part’s MIDI channel.'
  if(!live()){capture=-1;waiting=pauseAfter=draining=false}
  rec.disabled=waiting||!live()||learner.active()
  rec.title=live()?'Capture incoming MIDI in the firmware':'Press Play before recording'
  rec.textContent=capture>=0?'Finish take':'Capture MIDI'
  push(rec,capture>=0)
  const taking=capture>=0||waiting,locked=taking||learner.active()
  const rest=arming||capture>=0
  if(rest||locked||y.external&&!y.handoff)clearYarnsTap(p)
  tap.textContent=rest?'Insert rest':'Tap tempo'
  tap.disabled=waiting||learner.active()||(!rest&&y.external&&!y.handoff)
  tap.title=rest?'Write a rest to the selected part':y.external?y.handoff?'Tap in time to return to Internal.':'MIDI clock selected.':'Tap at least twice. The average resets after 1.5 seconds.'
  learner.update(taking)
  if(taking)tip.textContent='Recording part '+(focus+1)+'. Play notes. CC 112 inserts a tie and CC 113 inserts a rest. Finish take returns the sequence to the editor.'
  else if(learner.active())tip.textContent='Learning captures up to eight keys without sending new notes to the instrument.'
  else if(alert){tip.textContent=alert;alert=''}
  for(const el of [mpeSwitch,...mpeFields,multi,chord,clock,policy,layout,source,length,link,recordBtn,clear,...buttons,...ranges.map(r=>r[2])])el.disabled=locked
  seq.inert=locked
  programs.sync()
  tick(last)
 }
 function tick(f){
  if(!active(get()))return
  last=f
  const state=f?.midi?.state
  csv.disabled=!state
  running=!!state?.[16]
  const pos=state?.[12+focus]??-1
  const label=f?.midi?.overflow?'Queue reset':running?(pos>=0?'Step '+pad(pos+1):'Running'):patch().external?'MIDI idle':'Stopped'
  if(info.textContent!==label)info.textContent=label
  if(run.textContent!==(running?'Stop':'Run'))run.textContent=running?'Stop':'Run'
  for(let j=0;j<current().length;j++)tiles[j].classList.toggle('playing',running&&j===pos)
 }
 function download(){
  if(!last?.midi)return
  const {jacks}=last.midi
  const rows=['sample,CV1_V,CV2_V,CV3_V,CV4_V,G1_V,G2_V,G3_V,G4_V']
  for(let k=0;k<1024;k++)rows.push([last.rendered-1023+k,...Array.from({length:8},(_,j)=>jacks[j*1024+k])].join(','))
  saveData(rows,'jacks')
 }
 function saveData(rows,kind){
  const link=document.createElement('a')
  link.download='Dapres-Yarns-'+kind+'-'+(last?.rendered??0)+'.csv'
  link.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}))
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }
 function audition(p){
  const part=p.yarns.parts[p===get()?focus:0],ch=p.yarns.mpe?1:part.settings[0]%16
  const n=p.yarns.layout===8?part.settings[1]:clamp(p.note,part.settings[1],part.settings[2])
  const generation=programGeneration
  send(144+ch,n,100)
  // A graph tap from the old program must not release a new held key.
  setTimeout(()=>{if(generation===programGeneration&&(get()===p||p!==get()&&get().id!=='yarns'))send(128+ch,n,0)},260)
 }
 return {sync,record,finish,result,captureEvents,scheduled,panel,panelRecord,panelStep,closePanel,discard,channel,tick,resetView,arm,audition,part:()=>focus}
}
