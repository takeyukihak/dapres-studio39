import {railBoard} from './rail-view.js'
import {gridSettings,gridGuide,attachGridSettings} from './grid-settings.js'
import {attachMarbles,byteGauge} from './marbles-touch.js'
import {travelGauge,attachTravel} from './plaits-touch.js'
import {attachTideButton,tideLamp} from './tides-buttons.js'
import {attachBranchButton} from './branches-buttons.js'
import {attachTides2Display,tide2Hint} from './tides2-display.js'
import {attachElementsPlay} from './elements-play.js'
import {attachCloudsMode} from './clouds-mode.js'
import {braidsDesk,attachBraids,menuFor,menuScreen,feedMenu} from './braids-menu.js'
import {attachRingVoice,attachRingModel,ringVoiceHint,ringModelHint} from './ring-voices.js'
import {ringDesk} from './ring-model.js'
import {exitPlotter} from './tides-plot.js'
import {PanelLamps,clockLamps} from './panel-lamps.js'
import {warpsProbing,warpsJackHint} from './warps-panel.js'
import {warpsDesk,attachWarpsButton,warpsLamp} from './warps-button.js'
import {peakDesk,attachPeakButton,peakIndicators,peakLight,peakInk} from './peaks-gestures.js'
import {frameDesk,attachFrameButton,frameEditLight} from './frames-gestures.js'
import {YarnsLamps} from './yarns-lamps.js'
import {attachStreamsButton,streamsLamp,streamsDisplay,streamsInk} from './streams-buttons.js'
import {attachBeadsMedia,attachBeadsAssign} from './beads-media.js'
import {BeadsLamps} from './beads-lamps.js'
import {mixLights,MixLamps} from './mix-lamps.js'
import {active as multiActive} from './yarns-state.js'
import {tapYarns} from './yarns-tap.js'
import {plaitsTurn,rangeIndex,ModelButtons,plaitsLight,plaitsControl,plaitsPanelName} from './plaits-front.js'
import {lengthOf,knobPosition,knobLength} from './marbles-length.js'
import {face,layout,binding,setValue,clamp} from './hw-map.js'
import {geometry} from './hw-geometry.js'
import {catalog,settings} from './catalog.js'
const $=id=>document.getElementById(id)
const push=(el,v)=>el.setAttribute('aria-pressed',String(!!v))
const sizes={screw:9,button:15,knob:38,big:51,trim:22,mini:18,led:8,switch:14,in:22,out:22}
const wheels=['big','knob','trim','mini','slider']
const labels={in:'Input',out:'Output',knob:'Knob',big:'Knob',trim:'Trim',mini:'Trim',slider:'Fader',switch:'Switch',button:'Button',pad:'Contact mic'}
const hues=['#69dc97','#f5ce39','#fd5044']
const controlActions=['sampleWrite','play','load','strike','piezo','tap','yRecord','yMidi','yRun','yOut']
const number=k=>Number(k?.match(/\d+$/)?.[0])
const percent=x=>x*100+'%'
const pos=(b,value)=>clamp((value-b.min)/(b.max-b.min||1),0,1)
const roundV=n=>Number.isFinite(n)?n.toFixed(2)+' V':'—'
const info=c=>c.opts.detail||'This part is shown for reference. Its hardware function has no independent control in this version.'
const defaultMessage='Drag vertically. Hold Shift for fine control. Double-click to reset.'
function probe(c,f){
 const k=c.key||'',j=number(k)
 if(!f)return null
 if(k.startsWith('flow'))return f.flow?.jacks[j*1024+1023]
 if(k.startsWith('avr'))return f.avr?.jacks[j*1024+1023]
 if(k.startsWith('braid'))return f.braids?.jacks[j*1024+1023]
 if(k.startsWith('bead'))return f.beadsJacks?.[j*1024+1023]
 if(k.startsWith('element'))return f.element?.jacks[j*1024+1023]
 if(k.startsWith('cloud'))return f.cloud?.jacks[j*1024+1023]
 if(k.startsWith('warp'))return f.warps?.jacks[j*1024+1023]
 if(k.startsWith('segment'))return f.stages?.jacks[j*1024+1023]
 if(k.startsWith('pj'))return f.plaits?.jacks[j*1024+1023]
 if(k.startsWith('tj'))return (f.tides||f.tide?.jacks)?.[j*1024+1023]
 if(k.startsWith('ym'))return f.midi?.jacks[j*1024+1023]
 if(k.startsWith('out'))return f.jack?.[j*1024+1023]
 if(k.startsWith('in'))return f.jackIn?.[j]
 if(k.startsWith('read'))return j<3?((f.gateBits||0)&1<<j?5:0):f.volts?.[[3,0,1,2][j-3]]
 if(k.startsWith('listen'))return j?f.b?.[1023]:f.a?.[1023]
}
export function controlDefault(p,c){
 const initial=settings(catalog.find(r=>r[0]===p.id))
 initial.mode=c.key==='mode'?(c.opts.min??0):p.mode
 // A switch can change the unit of a dial. Restore the dial only.
 if(p.id==='clouds'&&c.key==='blend')initial.extras[7]=p.extras[7]
 if(p.id==='plaits'&&c.key==='note')initial.extras[23]=p.extras[23]
 if(p.id==='marbles')initial.extras[24]=p.extras[24]
 if(p.id==='rings'&&c.key==='frequency')initial.extras[10]=p.extras[10]
 return binding(initial,c)
}
export function jackIndex(c){
 if(c.kind!=='out'&&!c.key?.startsWith('flow'))return -1
 const k=c.key||''
 if(/^read[0-6]$/.test(k))return [4,5,6,3,0,1,2][number(k)]
 return /^(?:tj|pj|ym|out|listen|cloud|warp|segment|braid|bead|element|avr|flow)\d+$/.test(k)?number(k):-1
}
import {waveHold} from './edge-hold.js'
export function hardware({cloudBank,earDesk,edgeDesk,meter,sendGridButton,yarns,get:destination,plot:monitor,playing,apply:commit,redraw,patched,play,source,sourcePlot,sendSource,pick,primary}){
 const pair=$('pairFaces'),a=$('hwSource'),z=$('hwTarget')
 let editingSource=false,lastTarget=null,lastSource=null
 const upstream=()=>editingSource&&!!source()
 const get=()=>upstream()?source():destination()
 const plot=()=>upstream()?sourcePlot():monitor()
 const apply=()=>upstream()?sendSource():commit()
 function switchPanel(toSource){
  editingSource=toSource
  sync();redraw()
 }
 a.onclick=()=>switchPanel(true);z.onclick=()=>switchPanel(false)
 const desk=$('desk'),tab=$('hardwareTab'),main=$('studioTab'),plate=$('plate'),rack=$('rackPlate'),box=$('readout')
 const value=$('hwValue'),title=$('hwName'),hint=$('hwHint'),track=$('hwTrack'),layer=$('hwLayer'),reset=$('hwReset')
 let multiPanel=false,lamps=null
 let recordPanel=null,recordScreen=null,recordBar=null
 const lampName=(layout,j)=>{
  const n=['I','II','III','IV'][j]
  if(layout===0||layout===5)return ['Gate I','Velocity I','Voice I · Aux I','Voice I · Aux II'][j]
  if(layout===1||layout===3||layout===6)
   return ['Gate I','Gate II','Voice I · Aux I',layout===1?'Voice II · Aux I':'Voice II · Aux II'][j]
  return 'Voice '+n+(layout===9?' · Aux I':' · Gated velocity')
 }
 // Hardware hides the sequencer editor. Keep part selection and discarding
 // an unfinished take available here, using the same controller and state.
 function recordingBar(){
  const r=recordPanel
  if(!r||!['choose','live'].includes(r.phase)){
   if(recordBar)recordBar.hidden=true
   return
  }
  if(!recordBar){
   recordBar=document.createElement('div')
   recordBar.className='hwLine';recordBar.setAttribute('role','group')
   recordBar.setAttribute('aria-label','Yarns recording')
   Object.assign(recordBar.style,{marginTop:'.6em',flexWrap:'wrap',gap:'.5em'})
   box.append(recordBar)
  }
  recordBar.hidden=false
  const signature=r.phase+'-'+r.count+'-'+r.part
  if(recordBar.dataset.mode===signature)return
  recordBar.dataset.mode=signature
  recordBar.replaceChildren()
  function command(name,action){
   const b=document.createElement('button')
   b.type='button';b.textContent=name;b.onclick=action
   Object.assign(b.style,{border:'1px solid',padding:'.48em .7em',fontWeight:'bold'})
   recordBar.append(b)
  }
  if(r.phase==='choose'){
   for(let i=0;i<r.count;i++)command('Part '+(i+1),()=>yarns.panelRecord(i))
  }else{
   command('Finish take',()=>yarns.panelRecord())
   command('Discard take',()=>yarns.discard())
  }
 }
 function recorder(f){
  if(!recordPanel||recordPanel.phase!=='live'||!recordScreen)return
  const rec=f?.midi?.record
  if(!rec||rec.part!==recordPanel.part)return
  const next=String(rec.step).padStart(2,'0')
  if(recordScreen.textContent!==next)recordScreen.textContent=next
  if(selected?.key==='yRecord')value.textContent=(rec.overdub?'Dub ':'Rec ')+next
 }

 let wanted=new URLSearchParams(location.search).get('view')==='hardware'
 let measuring=false,measured=-1,lastList
 let board
 let active=false,id='',list=[],selected=null,shift='normal',zoom=false,tapped=0
 const keyboard=()=>matchMedia('(min-width: 881px)').matches
 function size(){
  if(!active||!geometry[id])return
  const g=geometry[id],width=rack.clientWidth
  const desired=zoom?Math.max(.93,Math.min(2.28,innerWidth/270)):Math.min(width/g.w,keyboard()?Math.max(1.42,Math.min(2.7,innerHeight/580)):1.56)
  const w=g.w*desired
  plate.style.width=w+'px';plate.style.height=g.h*desired+'px'
  plate.style.fontSize=desired+'px'
  $('enlarge').hidden=w<=width-5&&!zoom
  push($('fitPlate'),!zoom);push($('zoomPlate'),zoom)
 }
 function choose(v){
  wanted=v
  if(!v&&multiPanel)yarns?.closePanel()
  const u=new URL(location.href)
  if(v)u.searchParams.set('view','hardware');else u.searchParams.delete('view')
  history.replaceState(null,'',u.pathname+u.search+u.hash)
  sync();redraw()
 }
 tab.onclick=()=>choose(true);main.onclick=()=>choose(false)
 $('quickPlay').onclick=()=>$('start').click()
 $('zoomPlate').onclick=()=>{zoom=true;size();rack.scrollLeft=(rack.scrollWidth-rack.clientWidth)/2}
 $('fitPlate').onclick=()=>{zoom=false;size()}
 function editLayer(next){
  shift=next
  const slot=id==='plaits'?(shift==='lpg'?12:shift==='pitch'?6:5):shift==='t'?14:shift==='y'?8:4
  build(get(),id,slot);sync()
 }
 for(const b of layer.children)b.onclick=()=>editLayer(b.dataset.edit)
 function linked(c){
  if(c?.kind!=='in')return false
  const k=c.key||'',id=get().id
  if(id==='marbles'&&c.slot>=22&&c.slot<=30)return !upstream()&&patched('marbles:'+(c.slot-22))
  if(id==='rings'&&c.slot>=21&&c.slot<=23)return patched('ring:'+(c.slot-16))
  if(id==='peaks')return patched('peaks:'+([12,15].indexOf(c.slot)))
  if(id==='streams')return patched('streams:'+([22,23,25,28,21,24].indexOf(c.slot)))
  if(id==='frames')return patched('frames:'+(c.slot-17))
  if(id==='grids')return patched('grids:'+([2,5,8,14,16,17,18,22].indexOf(c.slot)))
  if(id==='branches')return patched('branches:'+([3,4,10,11].indexOf(c.slot)))
  if(id==='edges')return patched('edges:'+([2,3,4,9,10,11,16,17,18,23,24,25].indexOf(c.slot)))
  if(id==='braids')return patched('braids:'+(c.slot-13))
  if(id==='beads')return patched('beads:'+([22,23,24,25,26,27,29,30,31,32].indexOf(c.slot)))
  if(id==='elements')return patched('elements:'+([16,17,24,25,26,27,40,41,42,43,44,45,46,47,48,49].indexOf(c.slot)))
  if(id==='stages')return patched('stage:'+(c.slot<34?c.slot-22:c.slot-34))
  const j=id==='clouds'?c.slot-16:id==='warps'?c.slot-9:id==='plaits'?[19,26,21,23,20,22,24,25].indexOf(c.slot):id==='tides'?[20,15,16,19,18,13,12,14,17].indexOf(c.slot):id==='tides2'?[18,19,20,21,22,23,28,29].indexOf(c.slot):-1
  if(j>=0)return patched(id+':'+j)
  return k.startsWith('in')?patched('jack:'+number(k)):k.startsWith('cv')?patched('ring:'+number(k)):false
 }
 function restore(c){
  const p=get(),b=binding(p,c)
  if(!b||linked(c))return
  if(c.key.startsWith('cv'))p.ring.input[number(c.key)]=null
  else{
   const d=controlDefault(p,c)
   if(d)setValue(b,d.read());else setValue(b,(b.min+b.max)*.5)
  }
  apply()
 }
 reset.onclick=()=>{
  if(id==='elements'&&selected?.slot===9&&elementsPlay)elementsPlay.reset()
  else if(selected)restore(selected)
 }
 function write(c,v){
  const p=get(),b=binding(p,c)
  if(!b||linked(c))return
  setValue(b,v)
  if(p.id==='ripples'&&p.mode!==2)p.wires.monitor=p.wires.monitor.map(n=>n===3?0:n)
  apply()
 }
 track.oninput=()=>{if(selected)write(selected,+track.value)}
 function select(c){
  if(selected&&selected!==c)selected.el.classList.remove('chosen')
  selected=c;c.el.classList.add('chosen')
  describe();light(plot())
 }
 function describe(){
  if(!selected)return
  const p=get(),c=selected,b=binding(p,c),key=c.key||'',kind=c.kind,lock=linked(c)
  const live=controlActions.includes(key),inspect=/^(read|listen|ym|tj|pj|cloud|warp|segment|braid|element|bead|avr|flow)/.test(key)
  const code=labels[kind]||kind
  $('hwKind').textContent=(!b&&!live&&!inspect?'Reference  /  ':'')+code
  title.textContent=p.id==='grids'&&key==='tap'?(p.extras[14]?'Reset pattern':'Tap tempo'):c.name
  title.classList.toggle('compact',c.name.length>13)
  if(p.id==='tides'&&p.extras[10]===4&&kind==='button'){
   track.hidden=reset.hidden=true
   value.textContent='Factory test'
   hint.textContent='Hold to test this contact during playback. The generator is paused. Select another Signal path to exit.'
   return
  }
  if(p.id==='tides'&&p.extras[10]&&p.extras[16]&&kind==='button'){
   track.hidden=reset.hidden=true
   value.textContent='Plotter'
   hint.textContent='Release either button to return to the generator.'
   return
  }
  if(p.id==='grids'&&key==='tap'&&gridSettings(p)){
   track.hidden=reset.hidden=true
   title.textContent='Settings';value.textContent=gridSettings(p).caption()
   value.classList.toggle('compact',value.textContent.length>8)
   hint.textContent='Move X, Y, Chaos or a fill dial. Hold again to return to the pattern.'
   return
  }
  if(p.id==='elements'&&c.slot===9&&elementsPlay){
   track.hidden=true;reset.hidden=!p.elementsTrim&&!elementsPlay.calibrating
   reset.textContent=elementsPlay.calibrating?'Cancel calibration':'Reset calibration'
   value.textContent=elementsPlay.caption();value.classList.toggle('compact',value.textContent.length>8)
   hint.textContent=elementsPlay.hint()
   return
  }
  if(p.id==='clouds'&&(c.slot===7||c.slot===8)&&cloudMode){
   track.hidden=reset.hidden=true
   title.textContent=cloudMode.menu()
   value.textContent=cloudMode.value();value.classList.toggle('compact',value.textContent.length>8)
   hint.textContent=cloudMode.hint()
   return
  }
  if(key==='mode'&&menuFor(p)){
   track.hidden=reset.hidden=true
   value.textContent=menuFor(p).caption()
   hint.textContent='Turn to move. Press to select.'
   return
  }
  track.hidden=!b||lock||kind==='out'||kind==='switch'||kind==='button'
  reset.hidden=(!b||lock||kind==='out'||b.momentary||!!b.selector)
  reset.textContent=key.startsWith('cv')?'Unpatch':'Reset control'
  value.textContent=lock?'Patched':b?b.format(b.read()):live?({sampleWrite:'Memory',yOut:'Log',yRecord:playing()?'MIDI':'Step',yMidi:'Input',yRun:'Clock',play:playing()?'Pause':'Play',tap:p.id==='grids'&&p.extras[14]?'Reset':(p.id==='grids'&&plot()?.avr?.lock?.[0]||p.bpm)+' BPM',piezo:'Tap',strike:'Strike',load:'Load'})[key]:'—'
  if(multiPanel&&recordPanel){
   if(key==='yRecord')value.textContent=recordPanel.value
   if((c.slot===8||c.slot===9)&&['step','live'].includes(recordPanel.phase))
    value.textContent=recordPanel.phase==='live'?'MIDI':'Step'
  }
  if(!track.hidden){
   Object.assign(track,{min:b.min,max:b.max,step:b.step,value:b.read()})
   track.setAttribute('aria-label',c.name+' adjustment')
   track.setAttribute('aria-valuetext',b.format(b.read()))
  }
  let message=lock?'A routed signal takes priority. Change the cable in the patch section.':b?.detail||c.opts.detail
  if(p.id==='grids'&&key==='tap')message=gridGuide
  if(p.id==='tides2'&&c.slot===5)message=tide2Hint(p)
  if(p.id==='rings'&&key==='e0')message=ringVoiceHint
  if(p.id==='rings'&&key==='mode'&&p.extras[14])message=ringModelHint
  if(!message){
   if(key.startsWith('amt'))message='Turn either side of centre. Set a voltage on the jack below, or route a CV from a pinned source.'
   else if(key.startsWith('cv'))message='Set a DC voltage here. The small knob above sets depth and polarity.'
   else if(key.startsWith('read'))message=upstream()?'Press an output to select its row in the map. T sets timing, X or Y sets voltage.':'Current voltage from the sequence map. Pin this study as a source to route the output.'
   else if(key.startsWith('flow')||key.startsWith('avr')||key.startsWith('cloud')||key.startsWith('element')||key.startsWith('bead')||key.startsWith('braid'))message='Last signal sample. Select Scope to inspect the waveform.'
   else if(key.startsWith('warp'))message='Press to monitor this output on both channels. Extension off preserves the original stereo pair.'
   else if(key.startsWith('segment'))message='Press to listen to this output. Select Scope to inspect it without switching the monitor.'
   else if(key.startsWith('pj'))message='Last raw sample before stereo width and level.'
   else if(p.id==='tides'&&p.extras[10]===4&&key.startsWith('tj'))message='Factory signal. All four jacks stay live with the stereo monitor muted.'
   else if(p.id==='tides'&&p.extras[10]&&p.extras[16]&&key.startsWith('tj'))message='Live plotter output. The normal monitor matrix is paused.'
   else if(key.startsWith('tj'))message='Voltage at this output. Press to listen to it on both channels.'
   else if(key.startsWith('ym'))message='Measured output voltage at the end of the visible window.'
   else if(key.startsWith('listen'))message='Latest sample on the stereo monitor, after level control.'
   else if(key.startsWith('clock'))message='Use Load audio to supply a clock, or use the internal gate.'
   else if(!b&&!live)message=info(c)
   else if(live)message='Press the control on the panel.'
   else if(kind==='out')message='Press a jack to hear it on both channels. Signals shows every output.'
   else if(kind==='in')message='Choose a source with the slider. Open restores the normal connection. Fine adjustment is in Patch bay.'
   else if(wheels.includes(kind))message=defaultMessage
   else message=b.momentary?'Press and hold to send a gate.':'Press to advance to the next setting.'
  }
  hint.textContent=measuring&&jackIndex(c)>=0?'Measuring this jack. Turn the monitor off to restore the jack action.':message
  value.classList.toggle('compact',value.textContent.length>8)
 }
 function press(c){
  const k=c.key,p=get(),b=binding(p,c)
  if(exitPlotter(p,k)){apply();return}
  if(jackIndex(c)>=0&&meter.tap(jackIndex(c)))return
  if(upstream()&&k?.startsWith('read'))return pick(number(k))
  if(k==='sampleWrite')return $('memoryOpen').click()
  if(k?.startsWith('warp')){
   if(p.extras[2]||p.original){hint.textContent='Select Firmware and enable Extension to audition a single output.';return}
   p.extras[13]=p.extras[14]=number(k);apply();return
  }
  if(k?.startsWith('segment')){
   if(p.stages&&(p.extras[0]||number(k)<p.stages.n)){p.stages.listen=number(k);apply()}
   return
  }
  if(k?.startsWith('tj')){
   const j=number(k),a=p.id==='tides'?7:13
   if(p.id==='tides'&&(!p.extras[10]||p.extras[10]===4||p.extras[16])||p.id==='tides2'&&(p.extras[5]===1||p.original)){hint.textContent='The selected path bypasses the monitor matrix.';return}
   p.extras[a]=p.extras[a+1]=j+(p.id==='tides2'?1:0);apply();return
  }
  if(k==='yRecord')return yarns?.panelRecord()
  if(multiPanel&&recordPanel&&(c.slot===8||c.slot===9)){
   if(['step','live'].includes(recordPanel.phase))return yarns.panelStep(c.slot===8)
   if(['choose','learning','pending'].includes(recordPanel.phase))return
  }
  if(k==='yOut'){hint.textContent=$('yOut').querySelector('summary').textContent+' · Open Studio for the event log.';return}
  if(k==='yMidi')return document.querySelector('.dk-midi:not([hidden])')?.click()
  if(k==='yRun')return $('yRun').click()
  if(k==='strike')return $('strike').click()
  if(k==='play')return $('start').click()
  if(k==='load')return $('load').click()
  if(k==='piezo'){
   if(!patched('jack:0')){p.wires.inputs[0]=0;apply();$('strike').click()}
   else hint.textContent='Remove the input cable to use the contact surface.'
   return
  }
  if(k==='tap'&&p.id==='grids'&&sendGridButton){sendGridButton(p);return}
  if(k==='tap'&&multiActive(p)){
   const t=tapYarns(p)
   if(t.changed)apply()
   hint.textContent=t.text
   return
  }
  if(k==='tap'){
   const now=performance.now(),ms=now-tapped;tapped=now
   if(ms>=250&&ms<=1500){p.bpm=clamp(Math.round(60000/ms),42,198);apply()}else hint.textContent='Tap again to set the tempo.'
   return
  }
  if(!b||linked(c)||wheels.includes(c.kind)||c.kind==='in')return
  if(b.momentary)return
  if(b.advance)return write(c,b.advance())
  const v=b.read()+(c.opts.reverse?-1:1)
  write(c,v>b.max?b.min:v<b.min?b.max:v)
 }
 let refreshRings,refreshFrames,refreshPeaks,refreshBraids,cloudMode,tide2Display,elementsPlay
 let gridTap
 let refreshWarps
 const frameUpdate=message=>{apply();hint.textContent=message}
 function setup(c){
  const el=c.el,rev=c.opts.reverse?-1:1
  let moving=null
  el.onfocus=()=>select(c)
  el.ondblclick=e=>{if(wheels.includes(c.kind)){e.preventDefault();restore(c)}}
  el.onpointerdown=e=>{
   if(e.button!==0)return
   el.setPointerCapture(e.pointerId)
   select(c);const b=binding(get(),c)
   if(!b||linked(c)||!wheels.includes(c.kind)&&!b.momentary)return
   const v=c.key==='length'?knobPosition(b.read()):id==='plaits'&&c.key==='e23'?plaitsTurn(b.read()):b.read()
   moving={id:e.pointerId,y:e.clientY,x:e.clientX,v,b}
   if(b.momentary){write(c,b.max);play()}
  }
  el.onpointermove=e=>{
   if(!moving||moving.id!==e.pointerId||moving.b.momentary)return
   const {x,y,v,b}=moving
   if(c.key==='length'||id==='plaits'&&c.key==='e23'){
    const delta=(y-e.clientY+.35*(e.clientX-x))/(e.shiftKey?1200:150)
    moving.v=clamp(v+delta,0,1);moving.x=e.clientX;moving.y=e.clientY
    const n=id==='plaits'?1+rangeIndex(moving.v):knobLength(moving.v,lengthOf(get()))
    if(n!==b.read())write(c,n)
    return
   }
   const span=c.kind==='slider'?Math.max(80,el.getBoundingClientRect().height):150
   const d=(y-e.clientY+(e.clientX-x)*.35)*rev*(b.max-b.min)/(span*(e.shiftKey?8:1))
   const n=clamp(v+d,b.min,b.max)
   moving.v=n;moving.x=e.clientX;moving.y=e.clientY
   write(c,n)
  }
  function release(){
   const old=moving;moving=null
   if(old?.b.momentary)write(c,old.b.min)
  }
  el.onpointercancel=el.onpointerup=el.onlostpointercapture=release
  el.onclick=e=>{select(c);press(c)}
  el.onkeydown=e=>{
   const b=binding(get(),c)
   if(!b||measuring&&jackIndex(c)>=0)return
   if(b.momentary&&[' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat){write(c,b.max);play()}return}
   const sign=({ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1})[e.key]
   if(!sign&&!['Home','End'].includes(e.key))return
   e.preventDefault();e.stopPropagation()
   if(id==='rings'&&c.key==='mode'){if(sign&&b.advance)write(c,b.advance(sign));return}
   write(c,sign?b.read()+sign*rev*(e.shiftKey?b.step:Math.max((b.max-b.min)/100,b.step)):e.key==='Home'?b.min:b.max)
  }
  el.onkeyup=e=>{if([' ','Enter'].includes(e.key)&&binding(get(),c)?.momentary)write(c,0)}
  el.onblur=()=>{if(binding(get(),c)?.momentary)write(c,0)}
  if(id==='ears'&&c.key==='piezo'&&earDesk)earDesk.attach(el,()=>select(c))
  if(id==='edges'&&c.slot>=33&&c.slot<=36)waveHold(el,c.slot-33,get,edgeDesk)
  if(id==='rings'&&c.key==='e0')attachRingVoice(el,get,frameUpdate)
  if(id==='rings'&&c.key==='mode')attachRingModel(el,get,frameUpdate)
  if(id==='tides')attachTideButton(el,c.key,get,frameUpdate)
  if(id==='branches')attachBranchButton(el,c.key,get,frameUpdate)
  if(id==='streams')attachStreamsButton(el,c.key,get,frameUpdate)
  if(id==='beads'&&c.key==='e0')attachBeadsMedia(el,get,frameUpdate)
  if(id==='beads'&&(c.key==='e18'||c.key==='e10'))attachBeadsAssign(el,c.key,get,frameUpdate)
  if(id==='warps'&&c.key==='mode')attachWarpsButton(el,get,frameUpdate)
  if(id==='frames')attachFrameButton(el,c.key,get,frameUpdate)
  if(id==='braids'&&c.key==='mode')attachBraids(el,get,frameUpdate)
  if(id==='peaks')attachPeakButton(el,c.key,get,frameUpdate,play)
 }
 let plaitsTouch,marblesTouch
 const marblesGauge=byteGauge(box)
 const gauge=travelGauge(box)
 function build(p,next,slot=null){
  marblesTouch?.destroy();marblesTouch=null
  plaitsTouch?.destroy();plaitsTouch=null
  gridTap?.cancel();gridTap=null
  elementsPlay?.cancel();elementsPlay=null
  tide2Display?.cancel();tide2Display=null
  cloudMode?.cancel();cloudMode=null
  id=next;selected=null;plate.replaceChildren()
  const g=geometry[id]
  multiPanel=!!multiActive(p)
  lamps=mixLights(p.id)?new MixLamps():clockLamps(id)?new PanelLamps():id==='beads'?new BeadsLamps():id==='yarns'?new YarnsLamps():null
  list=layout(id,shift)
  recordScreen=null
  if(multiPanel)for(const c of list){
   // layout() returns shared options. Keep these labels local to Multi.
   c.opts={...c.opts}
   const i=c.slot
   if(i===4){c.key='yTempo';c.name='Tempo';c.opts.detail='Set the internal clock. MIDI clock takes priority when selected.'}
   if(i===7){c.key='yRecord';c.opts.detail='Record a MIDI phrase while playing or edit steps while paused.'}
   if(i===8){c.key='yRun';c.opts.detail='Start or stop the firmware transport. Audio monitoring remains on.'}
   if(i===14&&document.querySelector('.dk-midi:not([hidden])')){c.key='yMidi';c.opts.detail='Request MIDI input or disconnect. No MIDI is sent.'}
   if(i===22){c.key='yOut';c.opts.detail='Show generated MIDI and through messages. No external connection.'}
   if(c.kind==='out'&&i!==22)c.key='ym'+(Math.floor((i-12)/4)+(i%4===1?4:0))
   if(c.kind==='led')c.name=lampName(p.yarns.layout,(i-11)/4)
  }
  plate.dataset.face=id;plate.style.backgroundImage='url("faces/'+id+'.svg")'
  const logo=document.createElement('b')
  logo.className='panelName'
  const title=catalog.find(r=>r[0]===p.id)[1]
  logo.textContent=title;logo.style.fontSize=Math.min(11,(g.w-38)/(.52*title.length))+'em'
  if(g.w<106)logo.hidden=true
  plate.append(logo)
  layer.hidden=id!=='marbles'&&id!=='plaits'
  const edit=id==='plaits'?[['normal','Main'],['lpg','LPG'],['pitch','Pitch']]:[['normal','Main'],['t','T edit'],['y','Y edit']]
  for(let j=0;j<layer.children.length;j++){
   const b=layer.children[j]
   b.dataset.edit=edit[j][0];b.textContent=edit[j][1]
   push(b,b.dataset.edit===shift)
  }
  const plaits=id==='plaits'?new ModelButtons(()=>{get().extras[6]^=1;apply()},editLayer):null
  for(const c of list){
   const {kind,key,opts,x,y,w,h}=c
   if(kind==='slot')continue
   const fixed=['screw','led','screen'].includes(kind)
   const el=c.el=document.createElement(fixed?'div':'button')
   const d=opts.size??sizes[kind]??w
   const a=kind==='slider'?22:kind==='pad'?54:d
   const b=kind==='switch'?26:kind==='slider'||kind==='screen'?h:kind==='pad'?117:d
   el.className='part '+kind
   Object.assign(el.style,{left:percent(x/g.w),top:percent(y/g.h),width:percent(a/g.w),height:percent(b/g.h)})
   if(fixed)el.setAttribute('aria-hidden','true')
   else{
    el.setAttribute('aria-label','Hardware '+c.name)
    setup(c)
    if(plaits&&key==='mode')plaits.attach(c)
   }
   const cap=document.createElement('i')
   el.append(cap)
   lamps?.attach(c,el,cap)
   plate.append(el)
  }
  if(id==='grids'){
   const tap=list.find(c=>c.slot===6)
   gridTap=attachGridSettings(tap.el,get,action=>sendGridButton?.(get(),action),apply,()=>select(tap))
  }
  if(id==='elements'){
   const bySlot=i=>list.find(c=>c.slot===i)
   elementsPlay=attachElementsPlay(get,i=>bySlot(i).el,action=>{
    if(action==='elementsDown')play?.()
    apply()
   },()=>select(bySlot(9)),()=>{if(selected?.slot===9)describe()})
  }
  if(id==='tides2'){
   const bySlot=i=>list.find(c=>c.slot===i)
   tide2Display=attachTides2Display(get,i=>bySlot(i).el,apply,()=>select(bySlot(5)),false,box)
  }
  if(id==='marbles'&&shift==='normal'){
   const by=n=>list.find(c=>c.slot===n)
   marblesTouch=attachMarbles({get,canTake:()=>!upstream(),at:n=>by(n).el,update:apply,gauge:marblesGauge,select:n=>select(by(n))})
  }
  if(plaits&&shift==='normal'){
   const by=n=>list.find(c=>c.slot===n)
   plaitsTouch=attachTravel({get,at:n=>by(n).el,update:apply,gauge,select:n=>select(by(n)),buttons:plaits})
  }
  if(id==='clouds'){
   const piece=n=>list.find(c=>c.slot===n)
   cloudMode=attachCloudsMode(piece(7).el,get,apply,()=>{if(active&&id==='clouds'){describe();light(plot())}},
    n=>select(piece([7,8,2][n])),{write:piece(8).el,freeze:piece(2).el,bank:cloudBank})
  }
  if(id==='rings'&&p.mode===12&&slot==null)slot=5
  selected=list.find(c=>slot!=null&&c.slot===slot)||list.find(c=>c.key==='v0'&&c.el)||list.find(c=>wheels.includes(c.kind)&&binding(p,c))||list.find(c=>c.kind==='in'&&c.key)
  if(selected)selected.el.classList.add('chosen')
  size()
 }
 function light(f){
  if(!active||!id)return
  if(upstream())f=sourcePlot()
  const p=get(),stat=n=>f?.stats?.[120+n]||0
  if(id==='clouds'&&playing()&&f?.cloud)cloudMode?.feed?.(f.cloud)
  if(id==='elements'&&playing())elementsPlay?.feed(f?.element?.play)
  if(id==='braids'&&!f?.braids?.legacy)feedMenu(p,f?.braids?.panel)
  const peaks=id==='peaks'?peakIndicators(p,performance.now(),f?.flow?.state):null
  const streamPanel=id==='streams'?streamsDisplay(p,f?.flow?.config,3):null
  if(multiPanel)recorder(f)
  if(id==='plaits'){
   if(playing())plaitsTouch?.feed?.(f?.plaits?.calibration)
   const t=(Math.floor((f?.rendered??performance.now()*48)/768))&31
   for(const c of list)if(c.kind==='led')plaitsLight(c,p,f?.plaits,plaitsTouch?.layer()||shift,t<16?t:31-t)
  }else if(lamps)lamps.single(p,f)
  else for(const c of list){
   if(id==='peaks'&&c.key?.startsWith('peakGate')){
    const j=number(c.key),ink=peaks?peakInk(peaks,j):''
    c.el.style.backgroundColor=peaks?ink:f?.flow?.leds[j]?'#fe021e':''
    c.el.children[0].style.backgroundColor=ink
   }
   if(c.kind!=='led')continue
   const k=c.key||'',j=number(k)
   let v=probe(c,f),color=''
   if(k==='mode'||/^e\d/.test(k)){
    const n=k==='mode'?p.mode:p.extras[j]
    color=hues[n%3];v=k==='e13'&&n===0?0:5
   }
   if(p.id==='kinks'&&c.slot===6&&f?.jackIn)v=(f.jackIn[1]+f.jackIn[2])*.5
   if(p.id==='elements'){
    if(playing()&&(f?.element?.play?.[0]&16))continue
    v=stat(c.slot===14?1:2)*12
   }
   if(k==='clip'){v=stat(3)?5:0;color='#fd3641'}
   if(id==='shelves'&&c.slot===31){v=(f?.shelves?.[0]||0)/.7;color='#fe021e'}
   if(id==='branches'){
    const j=c.slot===6?0:1,levels=f?.avr?.levels
    v=levels?Math.max(levels[j],levels[j+2]):stat(j)*5
    if(f?.avr?.lamps)v=f.avr.lamps[j]*5
    color=(f?.avr?.lamps?v<0:f?.avr?.state[j*8+2])?'#fe021e':'#75d689'
   }
   if(id==='edges')v=5*(f?.avr?.lamps?.[c.slot-29]??f?.avr?.state?.[(c.slot-29)*8+4]??0)
   if(id==='clouds'&&cloudMode?.mode){cloudMode.lamp(c.slot-3,c.el);continue}
   if(id==='clouds')v=Math.max(stat(4),stat(5))>[.01,.1,.32,.75][c.slot-3]?5:0
   if(id==='warps'){
    if(c.slot===2&&warpsProbing(p)&&selected?.kind==='in'){
     const message=warpsJackHint(selected.slot,f?.warps?.probe,linked(selected))
     if(hint.textContent!==message)hint.textContent=message
    }
    const ink=warpsLamp(p,c.slot,playing()?f?.warps?.state?.at(p.mode>=4?-5:-12):null)
    // The primary LED sits under the transparent Algorithm control.
    if(c.slot===2)list.find(q=>q.slot===3).el.firstChild.style.backgroundColor=ink||''
    color=ink??(c.slot===2?'hsl('+Math.round(285*(f?.warps?.state?.at(-12)??p.v[0]))+' 80% 60%)':p.mode%4?hues[(p.mode-1)%4]:'')
    v=color?5:0
   }
   if(id==='tides'){[v,color]=tideLamp(p,c.slot,f?.tidesValue??stat(4))}
   if(id==='tides2'){
    if(c.slot<24)continue // UI-driven Mode, Range and Shift lamps.
    v=stat(c.slot-24)*5
   }
   if(id==='peaks'){
    const fn=Math.round(stat(2))
    v=peaks?peakLight(peaks,c.slot)*5:c.slot===3?p.peaks?.enabled?5:0:[5,6,8,9][fn>2?3:fn]===c.slot?5:0
   }
   if(p.id==='grids')v=gridSettings(p)?(gridSettings(p).mask&(8>>(c.slot-11))?5:0):f?.avr?.lamps?5*f.avr.lamps[c.slot-11]:f?.avr?.levels[c.slot-11]??stat(c.slot-11)*5
   if(id==='streams'&&c.slot>=6&&c.slot<=13){
    const j=c.slot-6,rgb=streamsInk(p,j,streamPanel)
    if(rgb){v=rgb.v;color=rgb.color}
    else{
     const x=streamsLamp(p,j)??f?.flow?.leds[(j%2)*4+(j>>1)]??0
     v=Math.abs(x)*5;color=x<0?'#fe021e':'#75d689'
    }
   }
   if(id==='frames'){
    const state=f?.flow?.state
    if(c.slot>=6&&c.slot<10)v=state?state[c.slot-2]/51:stat(c.slot-6)*5
    if(c.slot===10&&state){
     const [r,g,b]=[state[8],state[9],state[10]]
     v=Math.max(r,g,b)/51;color='rgb('+r+','+g+','+b+')'
    }
    if(c.slot===12){
     const edit=frameEditLight(p)
     v=edit==null?(state?.[11]?5:0):edit/.7
    }
   }
   if(id==='stages'&&c.slot<40&&p.stages){
    const j=[8,9,11,12,14,15].indexOf(c.slot)
    v=j>=0&&(p.extras[0]||j<p.stages.n)?5:0;color=hues[p.stages.rows[j]?.[0]&3]
   }
   if(p.id==='stages'&&c.slot>=40)v=((f?.stages?.active?.[1023]??0)&1<<(c.slot-40))?5:0
   if(c.name.startsWith('Negative'))v=Math.min(v,0)
   if(c.name.startsWith('Positive'))v=Math.max(v,0)
   const power=Math.min(1,Math.abs(v||0)*.7)
   c.el.style.setProperty('--led',power?(color||(v<0?'#fd3641':'#d6f748')):'#363839')
   c.el.style.opacity=.62+.38*power
  }
  if(selected&&/^(read|listen|ym|tj|pj|cloud|warp|segment|braid|element|bead|avr|flow)/.test(selected.key||'')){
   const raw=measuring&&selected.key.startsWith('listen')&&measured===jackIndex(selected)
   const n=raw?(f?.probeLane===7+measured?f.probe?.[1023]:null):probe(selected,f)
   value.textContent=!/^(listen|pj|cloud)/.test(selected.key)?roundV(n):Number.isFinite(n)?(Math.abs(n)<.0005?0:n).toFixed(3):'—'
  }
 }
 function sync(){
  const target=destination(),src=source()
  if(!src||src!==lastSource||target.id!==lastTarget)editingSource=false
  lastSource=src;lastTarget=target.id
  const p=get(),next=face(p),power=p.id==='volts',show=wanted&&(power||!!geometry[next])
  pair.hidden=!show||!src
  if(!pair.hidden){
   z.textContent=target.id==='tides2'?'Tides II':target.id[0].toUpperCase()+target.id.slice(1)
   push(a,editingSource);push(z,!editingSource)
  }
  if(!show)id=''
  tab.disabled=!power&&!geometry[next]
  tab.title=power?'Inspect Volts PCB v01':'Open hardware layout'
  desk.classList.toggle('split',show)
  document.body.classList.toggle('hardware',show)
  push(tab,show);push(main,!show)
  rack.hidden=box.hidden=$('quickPlay').hidden=$('faceStatus').hidden=!show
  active=show
  document.querySelector('#bench .panel').hidden=show
  $('principle').hidden=show
  $('probe').hidden=!show
  $('hwCloud').hidden=!show||p.id!=='clouds'
  if(!show){gridTap?.cancel();plaitsTouch?.cancel();marblesTouch?.cancel();cloudMode?.cancel();tide2Display?.cancel();elementsPlay?.cancel();return}
  if(p.id==='warps'&&!refreshWarps)refreshWarps=warpsDesk(box,get,frameUpdate,true,()=>{
   if(active&&id==='warps')light(plot())
  })
  refreshWarps?.()
  if(p.id==='frames'&&!refreshFrames)refreshFrames=frameDesk(box,get,frameUpdate)
  refreshFrames?.()
  if(p.id==='braids'&&!refreshBraids)refreshBraids=braidsDesk(box,get,frameUpdate)
  refreshBraids?.()
  if(p.id==='peaks'&&!refreshPeaks)refreshPeaks=peakDesk(box,get,frameUpdate)
  refreshPeaks?.()
  if(p.id==='rings'&&!refreshRings)refreshRings=ringDesk(box,get,frameUpdate)
  refreshRings?.()
  $('quickPlay').textContent=playing()?'Pause':'Play'
  plate.hidden=box.hidden=power
  if(board)board.hidden=!power
  if(power){
   if(id){
    marblesTouch?.destroy();marblesTouch=null
    plaitsTouch?.destroy();plaitsTouch=null
    gridTap?.cancel();gridTap=null
    elementsPlay?.cancel();elementsPlay=null
    tide2Display?.cancel();tide2Display=null
    cloudMode?.cancel();cloudMode=null
   }
   id='';selected=lamps=recordPanel=null;list=[];multiPanel=false
   $('enlarge').hidden=true
   $('faceStatus').textContent='PCB v01'
   board??=railBoard(rack)
   return
  }
  if(next!==id||!list.length||multiPanel!==!!multiActive(p)){shift='normal';zoom=false;build(p,next)}
  recordPanel=multiPanel?yarns?.panel():null
  recordingBar()
  let count=0
  for(const c of list){
   const {el,key,kind,opts}=c
   if(multiPanel&&el&&kind==='led'){
    c.name=lampName(p.yarns.layout,(c.slot-11)/4)
    el.title=c.name
   }
   if(!el||kind==='screw'||kind==='led')continue
   if(kind==='screen'){
    if(p.id==='braids'&&menuScreen(el.firstChild,p))continue
    if(multiPanel)recordScreen=el.firstChild
    el.firstChild.textContent=recordPanel?.display?recordPanel.display:multiPanel?['1M','2M','4M','2P','4P','2>','4>','8>','4T','4V','3+'][p.yarns.layout]:p.id==='braids'?catalog[1][5].split('|')[p.mode].slice(0,6).toUpperCase():String(p.extras[0]+1).padStart(2,'0')
    continue
   }
   if(recordPanel&&[7,8,9].includes(c.slot)){
    const r=recordPanel,rec=c.slot===7,tie=c.slot===8,taking=r.phase==='live'||r.phase==='step'
    c.name=rec?r.label:taking?(tie?'Tie':'Rest'):(tie?'Start / stop':'Tap tempo')
    c.opts.detail=rec?r.detail:taking?
      'Insert a '+(tie?'tie':'rest')+' in part '+(r.part+1)+(r.phase==='live'?' through the firmware.':' in the step editor.'):
      tie?'Start or stop the firmware transport. Audio monitoring remains on.':p.yarns.external?p.yarns.handoff?'Tap to set internal tempo without resetting held notes.':'MIDI clock selected.':'Tap at least twice. The average resets after 1.5 seconds.'
    el.setAttribute('aria-label','Hardware '+c.name)
    el.disabled=r.phase==='pending'||r.phase==='learning'||(!rec&&r.phase==='choose')||(!taking&&c.slot===9&&p.yarns.external&&!p.yarns.handoff)
    if(rec){
     push(el,taking||r.phase==='pending'||r.phase==='choose')
     el.classList.toggle('on',taking)
    }
   }
   if(id==='plaits'&&/^v[0-2]$/.test(key)){
    const j=number(key)
    c.name=plaitsControl(p.mode,j)
    el.setAttribute('aria-label','Hardware '+plaitsPanelName(j)+' · '+c.name)
   }
   if(id==='plaits'&&key==='mode'){
    c.name=p.extras[6]&1?(c.slot===2?'Green bank':'Red bank'):(c.slot===2?'Previous':'Next')
    el.setAttribute('aria-label','Hardware '+c.name)
   }
   const b=binding(p,c),present=b||controlActions.includes(key)||/^(read|listen|ym|tj|pj|cloud|warp|segment|braid|element|bead|avr|flow)/.test(key||'')
   const canEdit=present&&!linked(c)
   el.classList.toggle('passive',!present)
   el.classList.toggle('wired',linked(c)||b&&kind==='in'&&(key.startsWith('cv')?p.ring.input[number(key)]!=null:b.read()!==0))
   el.title=c.name+(b?' · '+b.format(b.read()):present?'':' · Reference')
   if(id==='rings'&&key==='mode'&&kind==='button')el.setAttribute('aria-label','Hardware '+el.title)
   if(id==='branches'&&/^toggle[01]$/.test(key)){
    el.title+=p.extras[+key.at(-1)]?' · Latched':' · Gate'
    el.setAttribute('aria-label','Hardware '+el.title)
   }
   if(canEdit&&kind!=='out'&&kind!=='in')count++
   if(upstream()&&key?.startsWith('read'))el.classList.toggle('wired',primary(number(key)))
   if(!b){
    if(wheels.includes(kind))for(const name of ['role','aria-valuemin','aria-valuemax','aria-valuenow','aria-valuetext'])el.removeAttribute(name)
    continue
   }
   const v=b.read(),t=key==='length'?knobPosition(v):id==='plaits'&&key==='e23'?plaitsTurn(v):opts.reverse?1-pos(b,v):pos(b,v)
   if(wheels.includes(kind)){
    el.style.setProperty('--turn',(t-.5)*288+'deg')
    el.style.setProperty('--level',percent(1-t))
    el.setAttribute('role','slider')
    for(const [n,val]of [['min',b.min],['max',b.max],['now',v],['text',b.format(v)]])el.setAttribute('aria-value'+n,val)
   }else if(kind==='switch')el.style.setProperty('--level',percent(.24+.52*t))
   else if(kind==='button'||kind==='out'){
    el.classList.toggle('on',key!=='mode'&&!lamps&&!!v)
   }
  }
  gridTap?.sync()
  elementsPlay?.sync()
  tide2Display?.sync()
  cloudMode?.sync()
  $('faceStatus').textContent=count+' controls   /   '+(list.filter(c=>['knob','big','mini','trim','switch','slider','button'].includes(c.kind)&&c.el?.classList.contains('passive')).length?'Dimmed parts for reference':'Shared settings')
  plaitsTouch?.sync()
  marblesTouch?.sync()
  describe();light(plot())
 }
 function markProbe(on,i){
  if(lastList===list&&on===measuring&&measured===i)return
  lastList=list;measuring=on;measured=i
  for(const c of list)if(jackIndex(c)>=0&&c.el)c.el.classList.toggle('probed',on&&i>=0&&jackIndex(c)===i)
  if(active){describe();light(plot())}
 }
 return {sync,size,light,markProbe,meterSource:()=>active&&upstream()?'marbles':destination().id}
}
