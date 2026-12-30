import {ringLiveNext} from './ring-live.js'
import {loadAlternates,choose} from './firmware.js'
import {panel32} from './firmware-ui.js'
import {initial as studyDefaults,options as studyModes} from "./variations.js"
import {variations} from "./variations-ui.js"
import {positionDesk} from './position-desk.js'
import {edgeWords} from './edges-trim.js'
import {liveMarbles,readMarbles} from './marbles-capture.js'
import {livePlaits} from './plaits-travel.js'
import {playedFrame} from './rack-display-clock.js'
import {elementsLive} from './elements-play.js'
import {tideDesk,tidesRead,tideStopped,tideClockCable,tideLive} from './tides-buttons.js'
import {branchDesk} from './branches-buttons.js'
import {peaksLive} from './peaks-gestures.js'
import {beadsLive} from './beads-media.js'
import {createTapDesk} from './beads-desk.js'
import {loadHistory,soundHistory} from './map-history.js'
import {traceDesk} from './read-trace.js'
import {newMapPacket,newRingPacket,restore} from './map-samples.js'
import {flowTitles} from './flow-view.js'
import {saveFlow} from './flow-export.js'
import {branchesTargets,branchesOutputs} from './branches-panel.js'
import {rackBank} from './rack-bank.js'
import {beadsTargets,beadsOutputs} from './beads-panel.js'
import {braidsJacks} from './braids-panel.js'
import {elementsNames} from './elements-panel.js'
import {clockText} from './probe-meter.js'
import {createEarDesk} from './ears-desk.js'
import {createEdgesCapture} from './edges-capture.js'
import {beadsMemory} from './beads-memory.js'
import {cloudMemory} from './cloud-bank.js'
import {studyTitles} from './signal-views.js'
import {stageTargets,stageOutputs} from './stages.js'
import {cloudsNames} from './clouds-panel.js'
import {warpsJacks} from './warps-panel.js'
import {warpsWords,warpsLive} from './warps-trim.js'
import {tidesTargets,tidesOutputs} from './tides-panel.js'
import {tideJacks} from './tides2-panel.js'
import {plaitsControl,plaitsPanelName} from './plaits-front.js'
import {plaitsNames} from './plaits-panel.js'
import {principle} from './principle.js'
import {createMeter} from './meter.js'
import {active as multiActive,makeMulti} from './yarns-state.js'
import {MidiInput} from './yarns-input.js'
import {createYarns,example} from './yarns-ui.js'
import {lengthOf,setLength} from './marbles-length.js'
import {hardware} from './hardware.js'
import {ringNames} from './ring-panel.js'
import {resonatorHue} from './panel-lamps.js'
import {bay} from './jack-view.js'
import {responseDesk} from './filter-response-view.js'
import {models} from './circuits.js'
import {direct} from './direct.js'
import {frameTouch} from './frames-view.js'
import {framesLabels} from './frames-panel.js'
import {mapLane} from './map-view.js'
import {createLearn} from './marbles.js'
import {createKeys} from './keys.js'
import {createPaint} from './paint.js'
import {createMorph} from './morph.js'
import {cords} from './routes.js'
import {stageUI,stageLED} from './stages.js'
import {peaksPanel} from './peaks.js'
import {streamsLabels} from './streams.js'
import {panel} from './panel.js'
import {acceptsAudio} from './patch.js'
let driver=null,patch=null,sourceView,midiView
const getModule=async id=>{const path=modulePath(id);if(!path)return null
 const response=await fetch(path)
 if(!response.ok)throw Error('Cannot load '+id)
 return WebAssembly.compile(await response.arrayBuffer())}
import {Recorder} from './recorder.js'
let tape=new Recorder()
import {catalog,settings,modulePath,type,restoreSettings,modeChoices} from './catalog.js'
import {View} from './view.js'
const $=id=>document.getElementById(id),on=(id,fn)=>$(id).onclick=fn
const traceTitle={...studyTitles,plaits:'OUT + AUX   /   Trigger, decay and LPG · 1 s',tides:'High, Low, Uni, Bi   /   Output volts',tides2:'I – IV   /   Output volts    ·    Trigger + clock'}
const pad=i=>String(i+1).padStart(2,'0')
let ctx,ready,node,p,index,view,live=false,hold=false,token=0,queue=[],audio=null,audioName='',loading=false
let keyTime=0,keyTimer=null,keyState={manual:false,gate:false,velocity:1}
const lesson=principle(),meter=createMeter()
let monitorFrame=null
meter.bind(()=>monitorFrame,probeLane=>post({probeLane}),(on,i)=>plate.markProbe(on,i))
const pressed=new Map()
const pendingMidi=[],heldMidi=new Map()
function midiPatch(){return multiActive(p)?p:multiActive(driver?.p)?driver.p:null}
function midiSend(status,n=0,v=0,time){
 if(!midiPatch())return
 const trigger=status===250||status===251||(status&240)===144
 if(!live&&!loading&&!trigger)return
 const when=Number.isFinite(time)?time:performance.now()
 if(!live||!node){
  if(pendingMidi.length>=512){pendingMidi.length=0;input.reset();return}
  pendingMidi.push([when,status,n,v])
  if(!loading)start()
  return
 }
 // Bound the look-ahead. A stale DOM timestamp must never delay a note-off.
 const lag=Math.max(-.005,Math.min(.01,(when-performance.now())*.001))
 const frame=Math.round((ctx.currentTime+.005+lag)*48000)
 if(multiActive(p))room.scheduled(status,n,frame)
 post({midi:[frame,status,n,v]})
}
function flushMidi(){
 if(!pendingMidi.length)return
 const base=ctx.currentTime*48000+240,offset=pendingMidi[0][0]
 for(const [when,status,n,v] of pendingMidi)post({midi:[Math.round(base+48*Math.max(0,when-offset)),status,n,v]})
 pendingMidi.length=0
}
const input=new MidiInput(midiSend,(n,v,ch)=>multiActive(p)&&room.record(n,v,ch),()=>!!midiPatch()?.yarns?.handoff)
function resetMidi(){
 if(keyState.manual)automatic()
 input.reset();pendingMidi.length=0;heldMidi.clear()
 post({midiReset:true})
}
const room=createYarns({loadProgram:()=>{sync();post({p,midiReset:true,midi:p.yarns?.handoff?[0,252,127,127]:[0,252,0,0]})},get:()=>p,take:r=>post({yRecord:r}),
 insert:r=>{
  const frame=Math.round((ctx.currentTime+.005)*48000)
  post({yRecordStep:{...r,frame}});return frame
 },
 apply:()=>{sync();post({p})},reset:resetMidi,send:midiSend,live:()=>live,play:()=>{if(!live)start()}})

const keyboard=createKeys($('performance'),{
 midiData(port,data,time,focused){
  if(!midiPatch())return false
  if(learn.recording()&&(data[0]&240)===144&&data[2]){if(focused)learn.key(data[1]);return true}
  if(focused||[128,176].includes(data[0]&240)||data[0]===252)input.receive('port:'+port,data,time)
  return true
 },
 midiLost(port){input.disconnect('port:'+port)},
 midiBlur(){input.release()},
 noteOn(note,velocity){
  if(learn.key(note))return
  if(midiPatch()){
   const channel=multiActive(p)?room.channel():midiPatch().yarns.mpe?1:midiPatch().yarns.parts[0].settings[0]%16
   heldMidi.set(note,channel)
   input.receive('keys',[144+channel,note,Math.max(1,Math.round(velocity*127))])
   return
  }
  pressed.delete(note);pressed.set(note,velocity)
  playKey(note,velocity)
 },
 noteOff(note){
  if(heldMidi.has(note)){
   input.receive('keys',[128+heldMidi.get(note),note,0])
   heldMidi.delete(note);return
  }
  const last=Array.from(pressed.keys()).at(-1)
  if(!pressed.delete(note)||note!==last)return
  if(pressed.size){const [n,v]=Array.from(pressed.entries()).at(-1);playKey(n,v)}
  else{
   clearTimeout(keyTimer)
   const letGo=()=>{
    if(pressed.size||!keyState.manual)return
    if(loading||performance.now()-keyTime<77){keyTimer=setTimeout(letGo,26);return}
    keyState={manual:true,gate:false,velocity:0};post({key:keyState});sync()
   }
   letGo()
  }
 }
})
function playKey(note,velocity){
 if(!p)return
 if(p.id==='ears')earDesk.leave()
 clearTimeout(keyTimer);keyTime=performance.now();keyState={manual:true,gate:true,velocity}
 p.note=Math.max(12,Math.min(105,note))
 sync();post({p,key:keyState,strike:true})
 if(!live)start(true)
}
function automatic(){
 clearTimeout(keyTimer);pressed.clear();keyboard.reset()
 keyState={manual:false,gate:false,velocity:1};post({key:keyState})
}
const morph=createMorph($('morph'),()=>p,next=>{p=next;sync();post({p})})
const paintState=()=>sourceView?driver.p:p?.id==='marbles'?p:null
const inspection=traceDesk(()=>({view,source:sourceView,held:hold,midi:midiView}),paintState,sync,()=>post(sourceView?{driver:driver.p}:{p}))
const learn=createLearn(paintState,()=>{post(sourceView?{driver:driver.p}:{p});sync()},automatic)
const editor=createPaint({get:paintState,send:()=>post(sourceView?{driver:driver.p}:{p}),play:()=>{if(!live)start()}})
const earDesk=createEarDesk($('earsDesk'),{
 get:()=>p,post,live:()=>live,start,automatic,
 blocked:()=>!!patch&&[patch,...patch.routes].some(r=>r.target==='jack:0'||r.target==='audio'),
 apply:strike=>{sync();post({p,strike})}
})
const edgeDesk=createEdgesCapture($('edgesCapture'),()=>p,post,()=>{sync();post({p})},()=>live)
const frozenDesk=beadsMemory($('beadsMemory'),{get:()=>p,post,ready:()=>!!node,running:()=>start(false,true),apply:()=>{
 queue=[];monitorFrame=null;hold=false;sync();post({p})
}})
const memory=cloudMemory({get:()=>p,post,ready:()=>!!node,running:()=>start(false,true),apply:()=>{
 queue=[];monitorFrame=null;hold=false;sync();post({p})
 $('state').textContent='Sample loaded · Freeze is on.';if(!live)$('signal').textContent='Loaded · Press Play'
}})
$('cloudPlayback').onchange=e=>{p.mode=e.target.selectedIndex;sync();post({p})}
$('cloudFormat').onchange=e=>{p.extras[0]=e.target.selectedIndex;sync();post({p})}
$('flowCSV').onclick=()=>saveFlow(p.id,view?.f)
const guidance={
 peaks:'Drag A or B to shape its sound. Yellow marks the input gate. Red marks the gate onset aligned to the output.',
 streams:'Drag the upper or lower trace. The red line follows the gain. Open Panel and choose Split to set a different function on each side.',
 frames:'Silver follows the raw gain. Yellow shows Crossover. Red flashes at each Frame step. Use Manual to scan the keyframes.'
}
function speedButtons(value){
 for(const b of $('speedTools').querySelectorAll('button'))b.setAttribute('aria-pressed',+b.dataset.stride===value)
}
for(const b of $('speedTools').querySelectorAll('button'))b.onclick=()=>{
 if(view?.id!=='stages')return
 const v=+b.dataset.stride
 if(view.detail.stride===v)return
 speedButtons(v);view.detail.reset(v)
 if(view.f?.stages)view.detail.add(view.f)
 hold=false;sync();view.paint()
 if(!live)start()
}
import {gridPress,gridReadout} from './grid-button.js'
async function sendGridButton(target,action='button'){
 const event=gridPress(target,action)
 if(!live)await start()
 if(!live||!(p===target||driver?.p===target))return
 if(event.action)post({gridButton:event,sourceGrid:target!==p})
 $('state').textContent=event.text
}
const plate=hardware({cloudBank:(target,index,action,done)=>memory.panel(target,index,action,done),earDesk,edgeDesk,meter,sendGridButton,yarns:room,
 get:()=>p,plot:()=>view?.f,playing:()=>live,
 source:()=>sourceView?driver?.p:null,sourcePlot:()=>sourceView?.f,
 sendSource:()=>{
  post({driver:driver.p});plate.sync();editor.draw();learn.sync()
  if(live)$('state').textContent='Marbles · Save setting stores both instruments.'
  inspection.sync()
 },
 pick:i=>selectMapLane(i<3?i+1:0,[3,0,1,2][i-3],false),
 primary:i=>!!patch&&patch.target!=='audio'&&(i<3?(patch.channel===i+4||patch.target==='pulse'&&patch.trigger===i+1):patch.channel===[3,0,1,2][i-3]),
 patched:name=>!!patch&&[patch,...patch.routes].some(r=>r.target===name),
 apply:(struck=false)=>{sync();post({p,strike:struck})},
 redraw:()=>{view?.paint();sourceView?.paint();midiView?.paint();editor.draw();meter.sync(plate.meterSource(),monitorFrame,true,p);lesson.paint()},
 play:()=>{if(!live)start()}
})
const response=responseDesk($('filterResponse'),()=>p)
const bench=bay({get:()=>p,send:()=>post({p}),plot:()=>view,redraw:()=>view?.paint(),patches:()=>patch?[patch,...patch.routes]:[]})
const matrix=cords(()=>patch,r=>{if(patch){patch.routes=r;post({patch});bench.sync();plate.sync()}})
function post(data){
 if(data.p||data.patch)showOutputs()
 if(data.p?.id==='marbles')data={...data,p:liveMarbles(data.p)}
 if(data.p?.id==='plaits')data={...data,p:livePlaits(data.p)}
 if(data.p?.id==='warps')data={...data,p:warpsLive(data.p)}
 if(data.p?.id==='elements')data={...data,p:elementsLive(data.p)}
 if(data.patch)tideClockCable(p,[data.patch,...(data.patch.routes||[])].some(r=>r.target==='tides:0'))
 if(data.p&&!data.key)morph.mark()
 if(data.p?.id==='peaks')data={...data,p:peaksLive(data.p)}
 if(data.p?.id==='beads')data={...data,p:beadsLive(data.p)}
 node?.port.postMessage(data.p?.id==='tides'?{...data,p:tideLive(data.p)}:data)
 if(p?.id==='ears'&&(data.patch||data.p))earDesk.sync()
}
function release(){
 automatic();pendingMidi.length=0;input.reset();heldMidi.clear()
 if(node){post({dispose:true});node.port.onmessage=null;node.port.close();node.disconnect();node=null}
 tideStopped(p);live=false;queue=[];loading=false;monitorFrame=null;memory.reset();frozenDesk.reset();edgeDesk.reset();earDesk.reset()
}
function markAudible(taps){
 const keys=$('tapDesk').children[1].children
 for(let i=0;i<8;i++){
  const lit=taps&&taps[i]>0&&taps[i+8]>0?'yes':'no'
  if(keys[i+2].dataset.live!==lit)keys[i+2].dataset.live=lit
 }
}
import {createBankDesk} from './plaits-bank-desk.js'
import {createRateDesk} from './clouds-rate-desk.js'
const bankDesk=createBankDesk($('plaitsBank'),()=>p,()=>{sync();post({p})})
const rateDesk=createRateDesk($('cloudsRate'),()=>p,()=>{sync();post({p})})
const showTapDesk=createTapDesk($('tapDesk'),()=>{sync();post({p})})
let measuredTaps=false
function tapDesk(){
 measuredTaps=!!(p.id==='beads'&&p.extras[16]&&view?.f?.beadsTaps?.[20])
 showTapDesk(p,measuredTaps)
 if(!measuredTaps)markAudible(null)
 $('scope').classList.toggle('tapMap',!!(p.id==='beads'&&p.extras[16]&&(measuredTaps||p.extras[9]===1)))
 if(p.id==='beads'&&!sourceView){
  $('legend').textContent=measuredTaps?'Time in ms   /   Dot size = tap gain':'Playback phase   /   Input + output'
 }
}
import {showReturn,showComplement} from './listening-controls.js'
const stereoField=positionDesk($('studio-outputs'),next=>{p.position=next;post({p})})
function showOutputs(){
 if(!p)return
 showReturn($('binaural'),p,p.id==='beads'&&live&&monitorFrame?.beads?.[33]===2)
 stereoField.sync(!$('binaural').hidden&&!!p.binaural,p.position,p.id)
 showComplement($('handover'),p,patch?[patch,...(patch.routes||[])]:[])
 $('cvHint').hidden=$('rackExample').hidden=p.id!=='veils'
 $('studio-outputs').hidden=$('binaural').hidden&&$('handover').hidden
}
$('binaural').onclick=()=>{p.binaural=!p.binaural;post({p});showOutputs();if(p.binaural)stereoField.reveal()}
$('handover').onclick=()=>{p.complement=!p.complement;post({p});showOutputs();bench.sync()}
function sync(){
 panel32(p,()=>{post({p});sync()})
 if(!live&&$('altLamp'))$('altLamp').style.opacity=.12
 variations(p,catalog[index],()=>{post({p});sync()})
 showOutputs()
 rateDesk.sync();if(!live)rateDesk.live(null)
 tideClockCable(p,patch&&[patch,...patch.routes].some(r=>r.target==='tides:0'))
 tideDesk($('tideDesk'),p,()=>{post({p});sync()})
 branchDesk($('branchDesk'),p,()=>{post({p});sync()})
 $('gridDesk').hidden=p?.id!=='grids'
 if(p?.id==='grids'&&!live)$('gridRate').textContent='Press Play'
 $('probeClock').hidden=!paintState()?.extras[27]
 if(!live)$('probeClock').textContent='X clock · Listening'
 earDesk.sync();if(!live)edgeWords(p,null);edgeDesk.sync();frozenDesk.sync();bankDesk.sync();if(!live)bankDesk.live(null)
 tapDesk()
 editor.draw();learn.sync();bench.sync();response.sync();room.sync();plate.sync();inspection.sync()
 if(view?.id==='yarns'&&p.id==='yarns'&&!live)view.paint()
 $('start').textContent=live&&keyState.manual?'Auto play':live?'Pause':'Play';$('start').classList.toggle('active',live)
 $('freeze').setAttribute('aria-pressed',p.freeze)
 $('hold').setAttribute('aria-pressed',hold);$('hold').textContent=hold?'Resume view':'Hold view'
 if(p.id==='streams'){
  const mode=$('mode'),old=mode.querySelector('option[value="-1"]')
  old?.remove()
  if(p.extras[0]){
   const opt=new Option(['','Split','Link I','Link II'][p.extras[0]]+' · Panel','-1')
   opt.disabled=true;mode.prepend(opt)
  }
 }
 $('mode').value=p.id==='streams'&&p.extras[0]?-1:p.mode
 const modelRoute=p.id==='rings'&&[1,2,12].includes(p.mode)?catalog[index][5].split('|')[p.mode].toLowerCase():''
 $('imprint-link').href='imprint.html'+(modelRoute?'?model='+modelRoute:'')+'#'+p.id
 if(p.id==='rings'&&!driver){
  const addr=new URL(location.href)
  if(!addr.searchParams.has('patch')&&(addr.searchParams.get('model')||'')!==modelRoute){
   if(modelRoute)addr.searchParams.set('model',modelRoute)
   else addr.searchParams.delete('model')
   history.replaceState(null,'',addr.pathname+addr.search+addr.hash)
  }
 }
 const selector=$('mode').parentElement
 let ringKey=$('ringLiveKey')
 if(!ringKey&&p.id==='rings'){
  ringKey=document.createElement('button')
  ringKey.type='button';ringKey.id='ringLiveKey'
  ringKey.textContent='Rings Live'
  ringKey.title='Tap to cycle models. Hold for the next bank.'
  ringKey.setAttribute('aria-label','Rings Live · tap for model, hold for bank')
  let t=null
  function apply(long){
   if(p.id!=='rings')return
   delete p.firmware;delete p.study;p.mode=ringLiveNext(p.mode,long)
   sync();post({p,strike:true})
  }
  function begin(){if(t===null)t=performance.now()}
  function end(){if(t===null)return;const span=performance.now()-t;t=null;apply(span>=600)}
  ringKey.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;ringKey.setPointerCapture(e.pointerId);begin()}
  ringKey.onpointerup=end;ringKey.onpointercancel=()=>{t=null};ringKey.onblur=()=>{t=null}
  ringKey.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();begin()}}
  ringKey.onkeyup=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();end()}}
  ringKey.onclick=e=>{if(!e.detail)apply(false)}
  ringKey.oncontextmenu=e=>e.preventDefault()
  $('firmware').before(ringKey)
 }
 if(ringKey)ringKey.hidden=p.id!=='rings'
 selector.classList.toggle('resonator',p.id==='rings')
 if(p.id==='rings'){
  const slack=p.mode===12
  if(!node&&!driver&&['Recorded study','Rings reference'].includes($('signal').textContent))
   $('signal').textContent=slack?'Rings reference':'Recorded study'
  selector.style.setProperty('--model-light',resonatorHue(p.mode))
  $('reference').textContent=slack?'Slack · D’APRÈS':'Rings · '+type('rings')
  $('feature').textContent=slack?'Slack / Resonance':'+ Double strike'
  $('desc').textContent=slack?'A loose piece of metal touches the resonator as it moves. Turn Structure up to widen the gap. Brightness sets hardness and Position moves the contact. Odd carries the surface, Even the loose piece.':midiView?'Select a CV and gate pair below the spectrum. With Extension on, Double strike adds a second excitation at the opposite position.':catalog[index][7]
 }
 try{$('recall').hidden=!localStorage.getItem('d6-'+p.id)}catch{$('recall').hidden=true}
 const values=[p.note,p.bpm,...p.v.map(v=>Number((v*100).toFixed(1)))]
 ;[...$('controls').children].forEach((l,i)=>{
 const slider=l.querySelector('input')
 if(p.id==='yarns'){
  l.hidden=!!multiActive(p)&&i!==1&&i!==5
  if(i===1){slider.min=multiActive(p)?40:42;slider.max=multiActive(p)?240:198}
 }
 if(i===0){slider.min=Math.min(36,p.note);slider.max=Math.max(84,p.note)}
 if(p.id==='frames'&&i>=2&&i<=5){
 const name=framesLabels(p)[i-2]
 l.hidden=name==='Unused';l.firstChild.textContent=name;slider.setAttribute('aria-label',name)
 }
 if(p.id==='plaits'&&i===5){
  l.firstChild.textContent='LPG decay';slider.setAttribute('aria-label','LPG and envelope decay')
 }
 if(p.id==='plaits'&&i>=2&&i<=4){
  const n=plaitsControl(p.mode,i-2),title=plaitsPanelName(i-2)+' · '+n
  l.firstChild.textContent=n;slider.setAttribute('aria-label',title);slider.title=title
 }
 if(p.id==='streams'&&i>=2&&i<=5){const name=streamsLabels(p.mode,p.extras)[i-2];l.firstChild.textContent=name;slider.setAttribute('aria-label',name)}
 if(p.id==='grids'&&i>=2&&i<=5){
 const label=i===4&&p.extras[0]?'Kick fill':(p.mode?['Length I','Length II','Density','Length III']:['East','North','Density',p.extras[10]?'Swing':'Chaos'])[i-2]
 l.firstChild.textContent=label;slider.setAttribute('aria-label',label)
 }
 if(p.id==='marbles'&&i===1&&p.extras[24])slider.disabled=true
 if(p.id==='beads'&&i===3){
 const name=p.extras[9]===1?'Delay':'Size'
 l.firstChild.textContent=name;slider.setAttribute('aria-label',name)
 }
 if(p.id==='warps'&&i===2){l.firstChild.textContent=p.mode===4?'Phase':p.mode>4?'Frequency':'Algorithm';slider.setAttribute('aria-label',l.firstChild.textContent)}
 slider.value=p.id==='marbles'&&i===5?lengthOf(p):p.id==='shelves'&&i>=2&&i<=5?p.v[i-2]*100:values[i]
 slider.disabled=!!(audio&&!$('load').hidden&&((i===0&&!['clouds','beads','warps'].includes(p.id))||(i===1&&!['clouds','beads','ripples','veils','blinds'].includes(p.id))))
 if(p.id==='marbles'||i===1&&p.id==='frames'||i===0&&p.id==='warps'&&p.mode%4!==0||['plaits','elements','rings','braids'].includes(p.id)||p.id==='streams'&&i===1)slider.disabled=false
 if(p.id==='beads'&&p.extras[9]===1&&i===3||p.id==='ripples'&&p.mode===2&&i===4)slider.disabled=true
 if(models[p.id]&&i<2)slider.disabled=false
 if((i===1&&(sourceView||midiView)&&patch?.target==='pulse'&&p.id==='rings')||(i===6&&p.original)||(p.id==='peaks'&&p.peaks?.enabled&&i!==1&&i!==6))slider.disabled=true
 if(p.id==='grids'){
  if(i===4&&p.extras[0])slider.value=values[i]=+(100*p.extras[1]).toFixed(1)
  if(i===6)l.hidden=!!(p.mode&&p.extras[4])
  if(i===2||i===3||i===5){
   if(p.mode){
    const lane=i===5?2:i-2
    const n=p.extras[4]?p.extras[5+lane]:1+(Math.floor(p.v[i-2]*255)>>3)
    Object.assign(slider,{min:1,max:32,step:1,value:n})
    slider.dataset.length='steps';l.querySelector('output').title='Enter length in steps'
   }else{
    Object.assign(slider,{min:0,max:100,step:.1,value:values[i]})
    delete slider.dataset.length;l.querySelector('output').title='Enter percent'
   }
  }
 }
 if(p.id==='plaits'&&i===0&&p.extras[23])slider.disabled=true
 if(multiActive(p)&&i===1&&p.yarns.external)slider.disabled=true
 l.querySelector('output').tabIndex=slider.disabled?-1:0
 l.querySelector('output').setAttribute('aria-disabled',String(slider.disabled))
 l.querySelector('output').textContent=slider.dataset.length?slider.value+' steps':p.id==='shelves'&&i>=2&&i<=5?Number((p.v[i-2]*30-15).toFixed(1))+' dB':p.id==='beads'&&p.extras[9]===1&&i===3?'On':p.id==='marbles'&&i===5?lengthOf(p)+(lengthOf(p)===1?' step':' steps'):i===0&&['beads','clouds'].includes(p.id)?(p.note-60)+' st':i===0?['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][p.note%12]+(Math.floor(p.note/12)-1):values[i]+(i>=2?'%':'')
 })
 if(p.id==='clouds'){
  $('cloudPlayback').selectedIndex=p.mode;$('cloudFormat').selectedIndex=p.extras[0]
  $('studyHint').textContent=p.extras[5]===2&&p.mode===1?'Unmodified Stretch · silent wet path':'Four local buffers'
 }
 panel(p,()=>{post({p});sync()})
 if(multiActive(p))$('panel').hidden=!p.yarns.parts.some(x=>x.settings[26]===33)
 stageUI(p,(strike=true)=>{post({p,strike});sync()})
 peaksPanel($('controls'),p,()=>post({p}))
 if(p.id==='plaits'){
  $('desc').textContent=p.extras[23]?'Frequency range overrides Studio pitch. Use In · V/oct for pitch modulation or select Studio note.':catalog[index][7]
 }
 if(p.id==='tides'){
  const plot=p.extras[10]&&p.extras[16]
  $('desc').textContent=plot?'Play to draw the firmware plotter. Uni and Bi drive X and Y. '+(plot===1?'The stereo monitor is muted.':'The stereo monitor follows X and Y.')+' Set Plotter to Off for normal controls.':catalog[index][7]
 }
 if(p.id==='tides2')$('desc').textContent=p.extras[5]===1?'Studio 11 monitor. Select Native rate in Panel to use the separate input jacks.':'Rotate the four outputs across the stereo field. For audio control, set Trigger, Clock or Trim source to Left or Right.'
 if(p.id==='streams'&&!sourceView)$('legend').textContent=p.extras[0]&&p.extras[10]&&p.extras[11]&&p.extras[12]?'Output timing   /   8 samples   ·   Nominal clocks':studyTitles.streams
 if(p.id==='grids'&&!sourceView)$('legend').textContent=p.mode?'Cycles   /   Drag across a circle to set its length':studyTitles.grids
 if(p.id==='frames'&&!sourceView){
  $('legend').textContent=p.mode===4?'Direct   /   Drag a lane to set gain':p.mode===3?'Four oscillators   /   Rate × Shape':p.mode===2&&!p.extras[10]?'Sequencer   /   Drag for interval':studyTitles.frames
  $('scope').setAttribute('aria-label',p.mode===4?'Drag each channel to adjust its gain.':$('legend').textContent)
 }
 $('bypass').setAttribute('aria-pressed',!p.original)
 $('bypass').textContent=p.original?'Extension off':'Extension on'
 $('feature').style.opacity=p.original?'.5':'1'
 lesson.sync(p);meter.sync(plate.meterSource(),monitorFrame,false,p)
}
function physicalGate(){return ['grids','branches','edges','peaks','streams','frames'].includes(p.id)}
function gateJack(){return p.id==='streams'?'streams:4':p.id==='frames'&&p.mode!==4?'frames:5':p.id+':0'}
function gridsHint(){
 const hint=p.mode?'Drag across a circle to set its length. Drag down in a row to raise its fill. Red marks each playhead.':'Drag the map to move. Drag a line down to raise fill. Yellow ticks show hits and silver ticks show auxiliary gates.'
 $('state').textContent=hint;$('scope').setAttribute('aria-label',hint)
}
function route(){
 const linked=driver?.p.id==='marbles'&&p.id!=='marbles'
 const midi=multiActive(driver?.p)&&p.id==='rings'
 midiView=midi?new View($('sourceScope'),'tune','yarns',()=>driver.p):null
 $('sourceScope').hidden=!linked&&!midi
 $('sourceScope').setAttribute('aria-label',midi?'Yarns. Select a row for CV and gate.':'Marbles. Tap a T row for timing or a voltage row for pitch.')
 $('scope').setAttribute('aria-label',p.id==='peaks'?'Drag each row to set its first two parameters.':p.id==='streams'?'Drag each channel to adjust its two parameters.':p.id==='grids'?'Drag the map to move. Adjust the density by dragging a row vertically.':p.id==='branches'?'Drag each channel horizontally to change probability.':p.id==='edges'?'Drag a voice vertically to set its level. Drag across Mix to set Staircase.':p.id==='stages'?'Tap a row to select the monitor. Red marks a high gate.':'Signal view. Drag to adjust the first two controls.')
 $('trigger').hidden=!linked
 $('trigger').value='0'
 $('duo').setAttribute('aria-pressed',linked&&p.id==='rings')
 sourceView=linked?new View($('sourceScope'),'steps','marbles'):null
 $('route').hidden=!driver
 $('patch').textContent=driver?'Unpin ×':'Pin as source +'
 $('cv').textContent=''
 patch=null
 if(!driver){matrix.reset();return}
 const src=driver.p.id,mar=src==='marbles'
 $('from').textContent=driver.name
 const lanes=models[src]?models[src].outputs.slice(0,src==='ripples'&&driver.p.mode!==2?3:undefined).map((l,k)=>src==='ripples'&&k===2?(driver.p.mode===2?'LP2':'HP'):l):multiActive(driver.p)?['CV 1','CV 2','CV 3','CV 4','Gate 1','Gate 2','Gate 3','Gate 4']:src==='volts'?['+5 V']:src==='rings'?['Monitor','Odd','Even']:mar?['X1','X2','X3','Y',...(models[p.id]||['tides','tides2','plaits','clouds','stages','warps','elements','braids','beads','grids','branches','edges','peaks','streams','frames','marbles','rings'].includes(p.id)?['T1','T2','T3']:[]) ]:src==='braids'?['Monitor','Out']:src==='elements'?['Monitor','Aux · L','Main · R']:src==='beads'?['Monitor',...beadsOutputs]:src==='stages'?stageOutputs:src==='clouds'?['Monitor','Out L','Out R']:src==='warps'?['Monitor','Main','Aux']:src==='peaks'?['A','B']:src==='branches'?branchesOutputs:src==='edges'?['Monitor','Out I','Out II','Out III','Out IV','Mix']:src==='grids'?['Kick','Snare','Hat','Aux I','Aux II','Aux III']:src==='frames'?['I','II','III','IV','Frame step','Mix']:src==='streams'?['Monitor','Out I','Out II']:src==='tides'?tidesOutputs:src==='plaits'?['Monitor','Out','Aux']:src==='tides2'?['I','II','III','IV']:[]
 $('lane').hidden=!lanes.length
 $('lane').replaceChildren(...lanes.map((l,i)=>new Option(l,i)))
 const jacks=models[p.id]?.inputs.map(([name],k)=>['jack:'+k,'In · '+name])||[]
 const targets=[...jacks,...(mar||midi?[['pulse',midi?'CV + gate pair':'Pitch + gate']]:[]),...(p.id==='rings'?ringNames.map((n,k)=>['ring:'+k,'CV · '+n]):[]),...(acceptsAudio(p.id)?[['audio',p.id==='plaits'?'Modulation in':p.id==='marbles'?'Clock in':'Audio in']]:[]),['pitch','Pitch'],...catalog[index][3].split(',').slice(0,4).map((l,i)=>[String(i),l])]
 if(p.id==='braids'||p.id==='elements')targets.push(...(p.id==='braids'?braidsJacks:elementsNames).map((s,j)=>[p.id+':'+j,'In · '+s]))
 if(p.id==='branches')targets.push(...branchesTargets)
 if(p.id==='rings')targets.push(['ring:5','In · Strum'],['ring:6','In · V/oct'],['ring:7','In · Audio'])
 if(['edges','grids','peaks','frames','streams','marbles'].includes(p.id)){
  // Pinned targets persist through mode changes. Keep the Frame jack address
  // and explain its role here without changing the mode-specific Rack labels.
  const state=p.id==='frames'&&p.mode===4?{...p,mode:1}:p
  rackBank[p.id].ports(state,(id,label)=>targets.push([id,'In · '+(id==='frames:5'?'Frame CV / trigger (except Direct)':({'marbles:4':'Jitter CV / T reset','marbles:6':'Steps CV / X reset','marbles:7':'Spread / register CV'})[id]||label)]),()=>{})
 }
 if(p.id==='beads')targets.push(...beadsTargets)
 if(p.id==='stages')targets.push(...stageTargets)
 if(p.id==='clouds'||p.id==='warps')targets.push(...(p.id==='clouds'?cloudsNames:warpsJacks).map((s,j)=>[p.id+':'+j,'In · '+s]))
 if(p.id==='tides')targets.push(...tidesTargets)
 if(p.id==='tides2'||p.id==='plaits')targets.push(...(p.id==='plaits'?plaitsNames:tideJacks).map((s,j)=>[p.id+':'+j,'In · '+s]))
 $('target').replaceChildren(...targets.map(([k,l])=>new Option(l,k)))
 $('lane').value=mar?'1':'0'
 if(mar&&physicalGate()){$('target').value=gateJack();$('lane').value='5'}
 if(p.id==='stages'&&p.extras[0]){$('target').value='stage:0';if(mar)$('lane').value='5'}
 if(p.id==='tides2'&&!mar)$('target').value=p.extras[5]===1?'pitch':'tides2:2'
 $('depth').value=100
 setRoute()
 matrix.reset(lanes,targets)
}
function setRoute(){
 matrix.clear()
 if(sourceView&&+$('lane').value>=4&&$('target').value==='pulse')$('lane').value=1
 if(midiView&&+$('lane').value>=4&&$('target').value==='pulse')$('lane').value=+$('lane').value-4
 patch={trigger:+$('trigger').value,routes:patch?.routes||[],target:$('target').value,amount:+$('depth').value,channel:+$('lane').value}
 $('depthText').textContent=patch.amount+'%'
 if((sourceView||midiView)&&p.id==='rings'&&$('controls').children.length)$('controls').children[1].querySelector('input').disabled=patch.target==='pulse'
 $('trigger').hidden=!sourceView||patch.target!=='pulse'
 $('lane').disabled=patch.target==='audio'
 if(sourceView?.f){sourceView.f.channel=patch.channel;sourceView.f.trigger=patch.channel>=4?patch.channel-3:patch.trigger;sourceView.paint()}
 post({patch});bench.sync();plate.sync()
}
function change(i,keep=false,initialModel=0){
 const id=++token
 release()
 tape=new Recorder();$('wav').disabled=true
 index=(i+catalog.length)%catalog.length
 const row=catalog[index],[key,name,role,labels,values,modes,vis,desc]=row
 if(!keep){
 p=settings(row)
 if(key==='rings'&&!driver&&[1,2,12].includes(initialModel))p.mode=initialModel
 if(key==='plaits'&&(audio||driver))p.extras[4]=.45
 if(key==='marbles'&&audio)p.extras[20]=3
 if(key==='rings'&&audio)p.extras[5]=2
 if(key==='rings'&&multiActive(driver?.p))p.original=true
 }
 room.resetView()
 $('panel').open=false;bench.reset();response.reset()
 $('studyTools').hidden=!flowTitles[key]&&!['clouds','stages'].includes(key)
 $('flowCSV').hidden=!flowTitles[key]
 $('memoryOpen').hidden=key!=='clouds'
 $('speedTools').hidden=key!=='stages';speedButtons(96)
 $('studyHint').textContent=flowTitles[key]?'1,024 samples   /   Inputs, outputs and controls':key==='stages'?'Red · gate     /     Yellow · monitor':'Four local buffers'
 route()
 editor.reset(key==='marbles');learn.reset();inspection.reset()
 hold=false
 history.replaceState(null,'',location.search+'#'+(driver?driver.p.id+'+':'')+key)
 document.title='D’APRÈS / '+name
 $('name').textContent=name
 $('number').textContent=pad(index)+' / 28'
 $('role').textContent=role
 $('reference').textContent=key==='volts'?'Volts · Reference study':key[0].toUpperCase()+key.slice(1).replace('2',' II')+' · '+type(key)
 $('feature').textContent='+ '+labels.split(',').at(-1)
 $('desc').textContent=desc
 $('mode').innerHTML=modeChoices(key,modes).map(([k,s])=>'<option value="'+k+'">'+s+'</option>').join('')
 $('mode').disabled=!modes.includes('|')
 $('load').hidden=!acceptsAudio(key)||!!driver
 $('freeze').hidden=!['clouds','beads'].includes(key)
 $('state').textContent=audio&&!$('load').hidden?audioName+' / Loop · click Load audio to replace':'Drag the plot to play and adjust '+labels.split(',').slice(0,2).join(' + ')+'.'
 $('signal').textContent='Recorded study'
 $('meter').textContent='Preview'
 if(key==='stages')$('state').textContent='Tap a row to select the monitor. Red marks a high gate. Light bands show active segments.'
 if(key==='clouds')$('state').textContent='Red tracks the write head. Each yellow grain moves in time and stereo space. Freeze holds the recording.'
 if(key==='grids')gridsHint()
 if(guidance[key])$('state').textContent=guidance[key]
 if(key==='branches')$('state').textContent='Drag a row to change its bias. The dots are draws. Two rows below them show the A and B decisions.'
 if(key==='edges')$('state').textContent='Drag a voice vertically to set its level. Drag Mix horizontally for Staircase. Red ticks mark hard sync.'
 if(key==='braids')$('state').textContent='Trace trigger edges, the AD envelope and the active oscillator model on the same timeline.'
 if(key==='elements')$('state').textContent='Choose a resonator in Panel. Strike to see the active modes or the vibration of the strings.'
 if(key==='beads')$('state').textContent='Grains show their envelope stage. Choose Delay to hear individual taps, or Wavetable to scan a bank.'
 if(key==='warps')$('state').textContent='Drag sideways through the algorithms. Move up for more Timbre. The left plot follows the input pair.'
 if(models[key])$('state').textContent='Tap Signals to audition an output. Patch bay selects the input for each jack.'
 $('scope').classList.toggle('seven',key==='marbles')
 $('controls').replaceChildren()
 const controls=['Pitch','BPM',...labels.split(',')]
 if(key==='peaks')controls[0]='Drum pitch'
 if(key==='grids')controls[0]='Monitor'
 if(key==='branches')controls[0]='Monitor'
 if(['clouds','beads'].includes(key))controls[0]='Transpose'
 if(['streams','kinks','ears','shelves','ripples','blades','links','blinds','shades','veils'].includes(key))controls[0]='Source'
 for(const [k,label] of controls.entries()){
 const l=document.createElement('label')
 l.innerHTML=label+'<output></output><input aria-label="'+label+'" type="range" min="'+(k===0?36:k===1?42:0)+'" max="'+(k===0?84:k===1?198:100)+'">'
 l.lastChild.oninput=e=>{
 const n=Number(e.target.value)
 if(k===0)p.note=n
 else if(k===1)p.bpm=n
 else if(key==='grids'&&k===4&&p.extras[0])p.extras[1]=n/100
 else if(key==='grids'&&p.mode&&(k===2||k===3||k===5)){
  if(p.extras[4])p.extras[5+(k===5?2:k-2)]=n
  else p.v[k-2]=(8*n-4)/255
 }
 else if(key==='marbles'&&k===5)setLength(p,n)
 else p.v[k-2]=n/100
 post({p,strike:key==='yarns'});sync()
 }
 if(k>=2)l.lastChild.step=.1
 if(key==='marbles'&&k===5)Object.assign(l.lastChild,{min:1,max:16,step:1})
 if(key==='shelves'&&k>=2&&k<=5){l.lastChild.step='any';l.classList.add('dbGain')}
 direct(l,k,key,k===0?settings(row).note:k===1?112:key==='marbles'&&k===5?lengthOf(settings(row)):Math.round(values[k-2]*100))
 $('controls').append(l)
 }
 sync()
 morph.reset()
 view=new View($('scope'),vis,key,()=>p);$('legend').textContent=sourceView?'Tap T for rhythm   /   Tap X or Y for pitch':view.label
 inspection.sync()
 if(key==='frames'||models[key]||key==='yarns'||key==='grids')sync()
 if(midiView){
  $('desc').textContent='Select a CV and gate pair below the spectrum. With Extension on, Double strike adds a second excitation at the opposite position.'
  $('legend').textContent='Yarns · Tap a row for CV + gate'
  $('state').textContent='Play or use the keyboard. Select an output pair on the lower graph.'
  const g=$('scope').getContext('2d')
  g.clearRect(0,0,$('scope').width,$('scope').height)
  $('signal').textContent='Ready'
  $('meter').textContent=' '
  return
 }
 const duo=sourceView&&key==='rings'
 const capture=duo?'duo':key==='rings'?'rings':key==='marbles'||sourceView?'map':null
 if(traceTitle[key]&&(key!=='frames'||sourceView))$('legend').textContent=traceTitle[key]
 Promise.all([fetch('prints/'+(duo?'duo':key)+'.bin').then(r=>r.arrayBuffer()),(key==='marbles'||sourceView)?fetch(duo?'prints/duo.json':'prints/map.json').then(r=>r.json()):null,key==='rings'?fetch('prints/'+(duo?'duo':'rings')+'-strikes.json').then(r=>r.json()):null,capture?fetch('prints/'+capture+'-signals.bin').then(r=>r.arrayBuffer()):null,
  (key==='marbles'||sourceView)?fetch('prints/map-history.bin').then(r=>r.arrayBuffer()):null,
  (key==='marbles'||duo)?fetch('prints/'+capture+'-take.bin').then(r=>r.arrayBuffer()):null
 ]).then(([b,recording,strikes,signal,history,take])=>{
 const map=key==='marbles'?recording:null
 if(token!==id||node)return
 const s=new Float32Array(b)
 let volts,ringJacks
 if(signal){
  const arr=new Float32Array(signal)
  let next=0
  if(capture!=='rings'){
   volts=newMapPacket()
   next=restore(arr,next,volts)
  }
  if(capture!=='map'){
   ringJacks=newRingPacket()
   next=restore(arr,next,ringJacks)
  }
  if(next!==arr.length)throw Error('Unexpected signal packet length')
 }
 if(recording){recording.samples=volts;recording.preview=true}
 if(key==='rings'){
  for(let z=0;z+2176<=s.length;z+=2176)view.add({a:s.subarray(z,z+1024),b:s.subarray(z+1024,z+2048),stats:s.subarray(z+2048,z+2176),strikes:strikes[z/2176],time:196608+z/2176*1024+1023})
  Object.assign(view.f,{ringJacks,rendered:view.f.time,preview:true})
 }else for(let j=0;j<96;j++)view.add({jack:models[key]?s.subarray(2048+1536*8):null,mon:p.wires?.monitor,grains:key==='beads'?s.subarray(2048+1536*8,2048+1536*8+32):null,beads:key==='beads'?s.subarray(2048+1536*8,2048+1536*8+64):null,...(j===95?map:null),a:s.subarray(0,1024),b:s.subarray(1024,2048),stats:s.subarray(2048+j*128,2176+j*128)})
 if(traceTitle[key]){
  const a=s.subarray(2048+1536*8)
  if(view.detail)Object.assign(view.f,view.detail.restore(a))
  if(key==='plaits'){
   view.f.plaits={state:a.subarray(2048,2072),jacks:a.subarray(0,2048)}
   const v=view.voice
   v.last.set(view.f.plaits.state);v.audio.set(view.f.plaits.jacks)
   v.trigger.set(a.subarray(2072,6072));v.lpg.set(a.subarray(6072,10072));v.decay.set(a.subarray(10072,14072));v.n=4000;v.pos=0
  }
  if(key==='tides')view.f.tides=a
  if(key==='tides2'){
   view.f.tide={range:0,mode:0,legacy:false,mask:a[6144],jacks:a.subarray(0,6144)}
   view.tide.add(view.f)
  }
 }
 if(recording){
  const target=sourceView||view
  if(sourceView)sourceView.add({...view.f,...recording,aligned:duo,channel:patch.channel,trigger:patch.channel>=4?patch.channel-3:patch.trigger})
  loadHistory(target.timeline,history,recording,take?soundHistory(take,duo,s,strikes):null)
  editor.receive(recording.events)
 }
 inspection.sync()
 plate.light(view.f);meter.sync(plate.meterSource(),monitorFrame,true,p)
 view.paint();sourceView?.paint()
 }).catch(e=>{
  if(token!==id||node)return
  $('state').textContent='Preview unavailable. Press Play for live measurements.'
  $('signal').textContent='Ready'
  $('traceFile').disabled=true
  console.warn('Preview',e)
 })
}
let playbackEpoch=0
function ensure(){
 if(!ctx){
  ctx=new AudioContext({sampleRate:48000,latencyHint:'interactive'})
  ctx.onstatechange=()=>{playbackEpoch=performance.now()}
  requestAnimationFrame(frame)
 }
 if(ctx.state!=='running')playbackEpoch=performance.now()
 return ctx.resume()
}
async function start(strike=false,idle=false){
 if(loading)return
 const id=token
 try{
 loading=true
 await ensure()
 if(id!==token)return
 if(!node){
 hold=false
 $('state').textContent='Starting audio…'
 if(ctx.sampleRate!==48000||!ctx.audioWorklet)throw Error('A 48 kHz AudioWorklet context is required.')

 ready??=ctx.audioWorklet.addModule('processor.js')
 const [mod,sourceMod,,firmwares]=await Promise.all([getModule(p.id),driver?getModule(driver.p.id):null,ready,loadAlternates(p.id)])
 if(id!==token)return
 view=new View($('scope'),p.vis,p.id,()=>p)
 if(midiView)midiView=new View($('sourceScope'),'tune','yarns',()=>driver.p)
 if(sourceView)sourceView=new View($('sourceScope'),'steps','marbles')
 node=new AudioWorkletNode(ctx,'dapres-studio',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{firmwares,p:p.id==='marbles'?liveMarbles(p):p.id==='plaits'?livePlaits(p):p.id==='peaks'?peaksLive(p):p.id==='beads'?beadsLive(p):p.id==='elements'?elementsLive(p):p.id==='warps'?warpsLive(p):tideLive(p),mod,patch,ears:p.id==='ears'?earDesk.startup():null,driver:driver?{p:driver.p,mod:sourceMod}:null}})
 node.port.onmessage=({data})=>{if(token===id){if(data.edgesAck){edgeDesk.status(data.edgesAck);return}if(data.beadsBank){frozenDesk.handle(data.beadsBank);return}if(data.bank){memory.handle(data.bank);return}if(data.yTake){room.result(data.yTake);return}if(data.altLevel!==undefined){const lamp=$('altLamp');if(lamp)lamp.style.opacity=live&&!p.original?Math.min(1,.12+Math.sqrt(data.altLevel)*1.35):.12}
 queue.push(data);if(queue.length>128)queue.shift()}}
 node.onprocessorerror=()=>{if(id===token){release();sync();$('state').textContent='Audio stopped. Reset to reload.'}}
 post({volume:$('volume').value/100})
 if(audio&&!$('load').hidden)post({source:audio})
 if(idle)post({live:false})
 meter.reconnect();node.connect(ctx.destination)
 }
 if(idle)return
 if(keyState.manual)keyTime=performance.now()
 live=true;post({live,strike,key:keyState});flushMidi();sync()
 $('state').textContent=p.id==='stages'?'Tap a row to select the monitor. Red marks a high gate. Light bands show active segments.':midiView?'Yarns · Tap a row for CV + gate':multiActive(p)?'Four CV outputs · Four gates · MIDI input stays on this device.':models[p.id]?'48 kHz   /   Signals shows each output before monitoring. Tap a row to listen.':sourceView?'Map · Select a gate and a voltage independently.':audio&&!$('load').hidden?audioName+' / Loop':guidance[p.id]||'48 kHz stereo · Drag the plot to shape the sound.'
 $('signal').textContent='Live / 48 kHz'
 }catch(e){if(id===token){release();sync();ready=null;$('state').textContent=e.message}}
 finally{if(id===token)loading=false}
}
function frame(now){
 const frameLimit=ctx.state==='running'?playedFrame(ctx,now,playbackEpoch):-1
 let paint=false,contact=0
 while(queue.length&&queue[0].time<=frameLimit){
 const f=queue.shift()
 const voiceChange=f.beads&&(f.beads[33]===2)!==(monitorFrame?.beads?.[33]===2)
 if(live&&f.tidesFiltered)tidesRead(p,f.tidesFiltered);monitorFrame=f
 stereoField.meter(f.motion)
 if(voiceChange)showOutputs()
 if(live&&f.edgeCodes)edgeWords(p,f.edgeCodes);meter.capture(f);meter.draw(f);room.captureEvents(f);tape.add(f);$('wav').disabled=false
 if(p.id==='warps'&&live&&f.warps?.calibration)warpsWords(p,f.warps.calibration,0,()=>live,f.warps.pc8)
 if(live&&f.marblesTake)readMarbles(p,f.marblesTake)
 if(!hold){if(p.id==='rings'){f.time=f.rendered;contact=Math.max(contact,f.slackContact||0)}
 if(p.id==='ears')earDesk.add(f)
 if(p.id==='clouds'&&p.mode)f.grains=null;view.add(f)
 if(midiView&&f.driverMidi)midiView.add({...f,aligned:true,midi:{...f.driverMidi,selected:patch.target==='pulse'?patch.channel:-1}})
 if(sourceView&&f.sourceMap)sourceView.add({...f,...f.sourceMap,aligned:p.id==='rings'})
 if(p.id==='stages')stageLED(f.stages?.active?.[1023]?31-Math.clz32(f.stages.active[1023]):-1,f.stages?.active?.[1023])
 if(driver)matrix.tick(f.values)
 editor.receive(sourceView?f.sourceMap?.events:f.events)
 paint=true}
 }
 if(paint){
 if(p.id==='grids'&&view.f?.avr)$('gridRate').textContent=gridReadout(view.f.avr.lock?.[0],view.f.avr.state[31]===1)
 if(p.id==='plaits'&&view.f?.plaits?.bank)bankDesk.live(view.f.plaits.bank)
 if(p.id==='clouds')rateDesk.live(view.f?.cloud)
 if(!$('probeClock').hidden)$('probeClock').textContent=clockText((sourceView||view).f?.clockDetection)
 if(p.id==='edges'&&view.f?.edgesTake)edgeDesk.status(view.f.edgesTake)
 if(p.id==='beads')frozenDesk.live(view.f?.beadsHeld)
 if(p.id==='beads'&&measuredTaps!==!!view.f.beadsTaps?.[20])tapDesk()
 if(!$('research').hidden&&$('traceFile').disabled)inspection.sync()
 if(p.id==='rings'&&p.mode===12&&contact)view.f.slackContact=contact
 plate.light(view.f);room.tick(view.f)
 if(measuredTaps)markAudible(view.f.beadsTaps)
 const caption=p.id==='tides'&&view.f?.tidesPlot&&p.extras[17]!==2?'X · Uni   /   Y · Bi inverted   ·   Live DAC sweep':p.id==='streams'&&view.f?.flow?.timing&&p.extras[12]?'Output timing   /   8 samples   ·   Nominal clocks':traceTitle[p.id]
 if(!measuredTaps&&p.id!=='frames'&&caption&&$('legend').textContent!==caption)$('legend').textContent=caption
 const peak=view.paint()??Math.max(...view.f.a.map(Math.abs),...view.f.b.map(Math.abs));sourceView?.paint();midiView?.paint()
 $('meter').textContent=(peak>1e-6?(20*Math.log10(peak)).toFixed(1):'−∞')+' dBFS'
 }
 requestAnimationFrame(frame)
}
on('patch',()=>{
 const resume=live&&!keyState.manual
 if(driver){driver=null;patch=null}
 else{driver={p:structuredClone(p),name:catalog[index][1]};audio=null;audioName=''}
 change(index,true)
 if(resume)start()
 if(driver){$('state').textContent='Choose a destination. The source settings are pinned.';browse()}
})
$('trigger').onchange=setRoute
on('gridTap',()=>sendGridButton(p,'tap'))
on('gridReset',()=>sendGridButton(p,'reset'))
on('gridUnlock',()=>sendGridButton(p,'unlock'))
on('clockReset',()=>{post({clockReset:3});if(!live)start()})
$('target').onchange=$('depth').oninput=setRoute
$('lane').onchange=()=>{
 if(sourceView&&+$('lane').value>=4&&$('target').value==='pulse')$('target').value=physicalGate()?gateJack():p.id==='rings'?'ring:5':'jack:0'
 setRoute()
}
on('bypass',()=>{p.original=!p.original;post({p});sync()})
on('start',()=>{if(room.finish(true))return;if(live&&keyState.manual){automatic();start(true);return}if(live){automatic();if(midiPatch())resetMidi();live=false;tideStopped(p);post({live});sync();$('signal').textContent='Paused'}else start()})
on('strike',()=>{if(p.id==='ears'&&earDesk.strike())return;if(midiPatch()){room.audition(midiPatch());return}automatic();start(true)})
on('prev',()=>change(index-1));on('next',()=>change(index+1))
on('reset',()=>{audio=null;audioName='';driver=patch=null;change(index)})
on('freeze',()=>{p.freeze=!p.freeze;post({p});sync()})
on('hold',()=>{hold=!hold;sync();view?.paint();sourceView?.paint()})
$('mode').onchange=e=>{p.mode=+e.target.value
 if(p.id==='streams')p.extras[0]=0
 if(p.id==='grids')gridsHint()
 if(p.id==='ripples'&&p.mode!==2)p.wires.monitor=p.wires.monitor.map(i=>i===3?0:i)
 sync();post({p,strike:true})}
$('volume').oninput=e=>post({volume:e.target.value/100})
on('store',()=>{
 try{
 localStorage.setItem('d6-'+p.id,JSON.stringify(p))
 const slot='d8-cable-'+p.id
 if(driver)localStorage.setItem(slot,JSON.stringify({driver,patch}));else localStorage.removeItem(slot)
 sync();$('state').textContent=driver?'Both instruments and routes saved locally.':'Setting saved locally. Audio files stay separate.'
 }catch{$('state').textContent='Local storage is unavailable.'}
})
on('recall',()=>{
 const s=JSON.parse(localStorage.getItem('d8-cable-'+p.id)||'null')
 const resume=live
 const recalled=restoreSettings(catalog[index],JSON.parse(localStorage.getItem('d6-'+p.id)))
 if(!recalled){$('state').textContent='This setting is incomplete.';return}
 p=recalled
 if(driver||s){
  driver=s?.driver??null
  if(driver){
   const row=catalog.find(r=>r[0]===driver.p.id)
   if(!row){driver=null;change(index,true);return}
   driver.p=restoreSettings(row,driver.p)??settings(row)
  }
  change(index,true)
  if(s){$('trigger').value=s.patch.trigger||0;$('lane').value=s.patch.channel;$('depth').value=s.patch.amount;$('target').value=s.patch.target;setRoute()
   const opts=Array.from($('target').options,o=>[o.value,o.text])
   matrix.reset(Array.from($('lane').options,o=>o.text),opts,s.patch.routes||[])
  }
  if(resume)start()
 }
 sync();post({p,strike:true});$('state').textContent='Setting recalled.'
})
on('load',()=>$('file').click())
$('file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 const id=token;e.target.value=''
 try{
 await ensure()
 const data=await ctx.decodeAudioData(await file.arrayBuffer())
 if(id!==token)return
 audio=[0,1].map(j=>data.getChannelData(Math.min(j,data.numberOfChannels-1)).slice(0,48000*30))
 audioName=file.name
 if(p.id==='marbles'&&!p.extras[20])p.extras[20]=3
 if(p.id==='rings')p.extras[5]=2
 if(p.id==='plaits'&&!p.extras.slice(3,6).some(Boolean))p.extras[4]=.45
 if(p.id==='ears')earDesk.leave()
 post({source:audio,p});sync();$('state').textContent=audioName+' / Loop · '+(audio[0].length/48000).toFixed(1)+' s · Reset to clear'
 }catch{if(id===token)$('state').textContent='Could not decode this file.'}
}
for(const [i,[key,name]] of catalog.entries()){
 const b=document.createElement('button')
 b.innerHTML=pad(i)+'<b>'+name+'</b><span>'+key[0].toUpperCase()+key.slice(1).replace('2',' II')+'</span>'
 b.onclick=()=>{const was=live&&!keyState.manual;$('all').close();change(i);if(was)start()}
 $('list').append(b)
}
function browse(){
 $('find').value=''
 for(const b of $('list').children)b.hidden=false
 $('all').showModal();$('all').scrollTop=0
 if(matchMedia('(pointer:fine)').matches)$('find').focus()
}
on('browse',browse);on('close',()=>$('all').close())
$('find').oninput=e=>{
 const s=e.target.value.trim().toLowerCase()
 ;[...$('list').children].forEach((b,i)=>b.hidden=![pad(i),...catalog[i].slice(0,4),catalog[i][5]].join(' ').toLowerCase().includes(s))
}
$('find').onkeydown=e=>{if(e.key==='Enter')$('list').querySelector('button:not([hidden])')?.click()}
window.addEventListener('keydown',e=>{
 if(e.key==='/'&&!$('all').open&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
  e.preventDefault();browse()
 }
})
function drag(e,first=false){
 const r=$('scope').getBoundingClientRect(),v=x=>Math.max(0,Math.min(1,x))
 const x=v((e.clientX-r.left)/r.width),y=v((e.clientY-r.top)/r.height)
 if(view?.detail?.touch){
  view.detail.touch(p,x,y,r.width,r.height,first)
  sync();post({p});view.paint();return
 }
 if(p.id==='stages'&&p.stages){
  const st=p.stages
  if(first){
   const lane=Math.min(5,Math.floor(y/.926*6))
   if(lane<(p.extras[0]?6:st.n))st.listen=lane
   sync();post({p});view.paint()
  }
  return
 }
 if(bench.touch(x,y,r,first)){sync();post({p});return}
 if(p.id==='frames'&&p.mode===4){
  const [k,n]=frameTouch(x,y);p.v[k]=v(n)
 }else{
  p.v[0]=x
  if(!(p.id==='beads'&&p.extras[9]===1))p.v[1]=1-y
 }
 sync();post({p})
}
$('scope').onpointerdown=e=>{if(multiActive(p)){room.audition(p);return}e.target.setPointerCapture(e.pointerId);if(models[p.id]||p.id==='stages'||view?.detail?.touch){drag(e,true);if(!live)start();return}
 automatic();drag(e,true);start(true)}
$('scope').onpointermove=e=>{if(e.target.hasPointerCapture(e.pointerId))drag(e)}
$('sourceScope').onpointerdown=e=>{
 const r=e.target.getBoundingClientRect()
 if(midiView){
  if((e.clientY-r.top)>=r.height-26)return
  $('lane').value=Math.max(0,Math.min(3,Math.floor((e.clientY-r.top)*4/(r.height-26))))
  $('target').value='pulse';setRoute()
  if(!live)start()
  return
 }
 const {trigger,channel}=mapLane((e.clientY-r.top)/r.height)
 selectMapLane(trigger,channel,true)
}
function selectMapLane(trigger,channel,autoPlay){
 if(trigger&&physicalGate()){
  if(!$('target').value.startsWith(p.id+':'))$('target').value=gateJack()
  $('lane').value=trigger+3
 }else if(trigger&&p.id==='rings'&&$('target').value.startsWith('ring:')){
  $('lane').value=trigger+3
 }else if(trigger&&models[p.id]&&$('target').value.startsWith('jack:')){
  $('lane').value=trigger+3
 }else if(trigger){
  if(+$('lane').value>=4)$('lane').value=1
  $('trigger').value=trigger;$('target').value='pulse'
 }else{
  $('lane').value=channel
  if($('target').value==='audio')$('target').value='pulse'
 }
 setRoute()
 if(autoPlay&&!live)start()
}
window.onresize=()=>{meter.sync(plate.meterSource(),monitorFrame,true,p);plate.size();view.paint();sourceView?.paint();midiView?.paint();editor.draw()}
window.onpagehide=()=>{release();sync()}
function openPatch(route,initial=false){
 if(route==='inflection'){location.replace('./imprint.html'+location.search+'#inflection');return}
 const [first,second]=route.split('+')
 const src=catalog.find(r=>r[0]===first)
 driver=src&&second?{name:src[1],p:settings(src)}:null
 if(driver?.p.id==='yarns'&&second==='rings'){
  driver.p.yarns=makeMulti(0);driver.p.bpm=120
  if(new URLSearchParams(location.search).get('yarns')==='sequence')example(driver.p.yarns)
 }
 audio=null;audioName=''
 const params=new URLSearchParams(location.search)
 const initialModel=initial&&route==='rings'&&!params.has('patch')?
  ({slack:12,string:2,sympathetic:1})[params.get('model')]:0
 change(Math.max(0,catalog.findIndex(row=>row[0]===(second||first))),false,initialModel)
 if(initial&&params.has('firmware')){choose(p,params.get('firmware'),Number(params.get('bank')||0));$('firmware').open=true;sync()}
 if(initial&&params.has('variation')){
  const n=Number(params.get('variation'))
  if(Number.isInteger(n)&&n>=0&&n<=(studyModes[p.id]?.length||0)){
   p.original=false;p.study=studyDefaults();p.study.program=n
   if(n===0){p.study.drive=.78;if(p.id==='links'||p.id==='marbles')p.study.channel=1}
   $('variations').open=true;sync()
  }
 }
}
document.addEventListener('yarnsfocus',()=>plate.sync())
document.addEventListener('yarnsrings',()=>{
 if(!multiActive(p))return
 driver={name:'Yarns',p:structuredClone(p)};audio=null;audioName=''
 change(catalog.findIndex(r=>r[0]==='rings'));start()
 $('deskViews').scrollIntoView()
})
on('duo',()=>{const playing=live;openPatch('marbles+rings');if(playing)start()})
window.onhashchange=()=>openPatch(location.hash.slice(1))
openPatch(location.hash.slice(1),true)

on('wav',()=>{
 if(!tape.frames.length)return
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([tape.wav()],{type:'audio/wav'}))
 a.download='Dapres-'+catalog[index][1]+'-'+Date.now()+'.wav'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 $('state').textContent='WAV · '+(tape.frames.length*1024/48000).toFixed(2)+' s · 48 kHz stereo · 32-bit float'
})
