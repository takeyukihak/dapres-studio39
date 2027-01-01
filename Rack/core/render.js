// SPDX-License-Identifier: AGPL-3.0-only
// One processor and one clock per plug-in instance. No AudioContext or editor
// is needed. Each call advances the entire graph by one 48 kHz millisecond.
import {makeRackProcessor} from '../web/studio/rack-machine.js'
import {modulePath} from '../web/studio/catalog.js'
import {readRack,startRack,rows,makeNode,wire} from '../web/studio/rack-state.js'
import {wide,partition} from '../web/studio/parallel.js'
import {Imprint,meterDepth} from '../ui/measure.js'
if(!globalThis.structuredClone) globalThis.structuredClone=x=>JSON.parse(JSON.stringify(x))
const compiled=new Map(),modules=Object.create(null)
function prepare(id){
 if(id==='inflection'){prepare('rings');prepare('tides2');return}
 const path=modulePath(id)
 if(!path||modules[id])return
 const file=path.split('/').pop()
 if(globalThis.nativeDsp){modules[id]={nativeFile:file};return}
 if(!compiled.has(file))compiled.set(file,new WebAssembly.Module(globalThis.loadWasm(file)))
 modules[id]=compiled.get(file)
}
const Rack=makeRackProcessor(class {
 constructor(){
  this.directMeters=true
  this.port={postMessage:d=>{
   if(d.error)throw Error(d.error)
   if(d.values){
    this.cablePacket.set(d.values)
    this.snapshot=this.cablePacket
   }
  }}
 }
})
const left=new Float32Array(48),right=new Float32Array(48),output=[[left,right]]
const sustained=new Set(['plaits','braids','edges','tides','tides2','inflection'])
const voices=['plaits','rings','braids','elements','edges','inflection','peaks','tides','tides2','ears']
let rack,patch,signature,serial=0,measure,metrics,target,voice,playing,transport,bpm,tail,peak
let midiNote=-1,sounding=-1,soundingChannel=-1,velocity=1,manual=false,wakeKey=false,wakeStrike=false
const keys=new Map(),sustain=new Uint8Array(16),bend=new Float64Array(16)
function clearNotes(){
 wakeKey=wakeStrike=false
 keys.clear();sustain.fill(0);midiNote=sounding=soundingChannel=-1;bend.fill(0);velocity=1;manual=false
 if(!voice)return
 if(voice.hostMidi&&!voice.sleeping){
  for(let i=0;i<16;i++){
   voice.midi.event([voice.midi.frame,176+i,64,0])
   voice.midi.event([voice.midi.frame,176+i,123,0])
  }
 }
 voice.hostMidi=false;voice.manual=false;voice.keyGate=false
 voice.velocity=1;voice.slackVelocity=1;voice.hostVCA=null
}
function choose(p){
 const {midi,nodes}=p
 if(midi==='off')return null
 if(midi!=='auto')return midi
 return nodes.find(n=>n.p.id==='yarns'&&n.p.yarns?.enabled)?.key||
   nodes.find(n=>voices.includes(n.p.id))?.key||p.listen
}
function focus(mode){
 // Start a large real-time graph at Listen. Small patches can animate
 // all modules until the worker signals pressure. Offline stays complete.
 const live=mode===1||(mode===2&&rack.sources.length>8)
 const graph=rack.graph
 const suspended=voice?.sleeping
 if(!graph.focus(live?rack.master:null))return
 if(group)bind()
 // Do not expose a stale cable peak or the last lit lamp of an idle panel.
 rack.snapshot=null
 rack.values.fill(0)
 for(let i=0;i<rack.sources.length;i++)if(rack.sources[i].sleeping||rack.sources[i].railOnly){
  rack.lamps.fill(0,i*16,(i+1)*16)
  rack.voices?.fill(0,i*8,(i+1)*8)
  rack.edgeCodes?.fill(0,i*24,(i+1)*24)
  rack.contours?.fill(0,i*288,(i+1)*288)
  rack.ribbonGates?.fill(0,i*28,(i+1)*28)
 }
 if(voice?.id==='yarns'&&voice.p.yarns?.enabled){
  if(voice.sleeping){
   voice.midi.clear()
   if(voice.rackYarns)voice.rackYarns.layout=-1
  }else if(suspended)restoreHostKeys()
 }
}
function restoreHostKeys(){
 // Only host keys survive a disconnected DIN source. A negative
 // velocity is a key released while the pedal was down.
 const m=voice.midi
 for(let ch=0;ch<16;ch++)if(bend[ch]){
  const wheel=8192+bend[ch]*4096
  m.event([m.frame,224+ch,wheel&127,wheel>>7])
 }
 for(const [k,v] of keys)m.event([m.frame,144+(k>>7),k&127,Math.abs(v)])
 for(let ch=0;ch<16;ch++)if(sustain[ch])m.event([m.frame,176+ch,64,127])
 for(const [k,v] of keys)if(v<0)m.event([m.frame,128+(k>>7),k&127,0])
}
let group=null
function bind(){
 partition(rack.graph,group.rank,group.memory,group.wait)
}
function rackDivide(rank,memory,wait){
 group={rank,memory,wait}
 bind()
}
function rackCanBatch(){return !!rack.graph.split?.independent}
function rackWide(){return wide(rack.graph,rack.master)}
function rackPeak(v){if(v!==undefined)peak=v;return peak}
function rackOwner(){return rack.graph.nodes.get(rack.master).owner||0}
let viewKey=null,pristine=false
const pages=new Map()
function rememberPage(json){
 const state=group?.rank?undefined:JSON.stringify(patch)
 if(viewKey!==null&&json&&json.length<=131072)pages.set(json,{view:patch.view,volume:patch.volume,active:patch.active,zoom:patch.zoom,state})
 return state
}
function gestures(raw){
 if(Array.isArray(raw.actions))for(const a of raw.actions){
  if(!a||!rack.graph.nodes.has(a.strike||a.key))continue
  if(a.strike===target&&manual&&!keys.size)clearNotes()
  // A strike can precede the first host note and the first audible block.
  // Listen can wake a source before this edit reaches the audio block.
  if(a.strike===target&&(voice?.sleeping||voice?.hostVCA?.suspended)&&sustained.has(voice.id))wakeStrike=true
  rack.enqueue(a);tail=Math.max(tail,1600)
 }
}
function inspectEdit(json){
 const raw=JSON.parse(json)
 // Navigation and level changes leave the instrument graph intact.
 // Never cache a gesture. A repeated strike must reach the next block.
 // An explicit empty action list still takes the full validation path.
 const key=(raw.view==='hardware'||raw.view==='imprint')&&
  (raw.actions===undefined||Array.isArray(raw.actions)&&raw.actions.length)&&
  (raw.volume===undefined||Number.isFinite(raw.volume))?
  JSON.stringify({...raw,view:undefined,volume:undefined,zoom:undefined,active:undefined,actions:undefined}):null
 const page=key!==null&&key===viewKey&&signature&&patch
 return {json,raw,key,settings:page?null:readRack(raw)}
}
// Validate on the owner before an edit can retire any playing lane.
// Consume a prepared edit only once, against the same JSON.
let stagedEdit=null
function rackCheck(json){
 stagedEdit=null
 if(!(signature&&patch&&pages.has(json)))stagedEdit=inspectEdit(json)
}
function rackSet(json){
 // Report the resolved receiver on a committed edit. Switching to an
 // explicit selection of the same voice leaves pending MIDI intact.
 rackSet.midiChanged=false
 const staged=stagedEdit
 stagedEdit=null
 // An exact repeat of either validated page can reuse its saved state.
 // Never cache a command or carry an entry across a changed patch.
 if(signature&&patch&&pages.has(json)){
  const page=pages.get(json)
  patch.view=page.view
  patch.volume=page.volume
  patch.active=page.active;patch.zoom=page.zoom
  return page.state
 }
 const {raw,key,settings}=staged?.json===json?staged:inspectEdit(json)
 if(key!==null&&key===viewKey&&signature&&patch){
  if(raw.actions!==undefined)pristine=false
  patch.view=raw.view
  patch.volume=Math.max(0,Math.min(1,raw.volume??.5))
  patch.zoom=Number.isFinite(raw.zoom)&&raw.zoom>0?raw.zoom:1
  patch.active=rack.graph.nodes.has(raw.active)?raw.active:patch.listen
  gestures(raw)
  if(raw.actions===undefined&&pages.size>=2)pages.clear()
  return rememberPage(raw.actions===undefined?json:null)
 }
 pristine=false
 pages.clear()
 const p={volume:.5,view:'hardware',midi:'auto',running:false,muted:false,sync:true,zoom:1,...settings}
 p.active??=p.listen
 // Position, zoom, selection and page changes never rewire or retrigger.
 const sig=JSON.stringify([p.nodes.map(n=>[n.key,n.p,n.rear,n.strumLag]),p.edges,p.listen])
 // Changing a DIN route clears the receiver, even when the host
 // still addresses the same awake instrument.
 const receiver=voice?.id==='yarns'?voice:null
 const prior=receiver?.p.yarns,suspended=receiver?.sleeping,din=receiver?.dinSignature
 if(sig!==signature){
  for(const n of p.nodes)prepare(n.p.id)
  rack.port.onmessage({data:{rack:p,modules,serial:++serial}})
  rack.update();signature=sig;rack.snapshot=null;slots=plan=null
  // Direct panel packets are consumed synchronously by rackFrame().
  // Preserve the final meter values when process() clears the live taps.
  if(rack.cablePacket?.length!==rack.values.length)rack.cablePacket=new Float32Array(rack.values.length)
 }
 const k=choose(p),s=rack.graph.nodes.get(k)
 if(s!==voice){clearNotes();voice=s;target=k;tail=0;rackSet.midiChanged=true}
 // Rewiring invalidates the focus key. Bind once after resolving the
 // active voices. Knobs and cable gains keep the existing routes.
 focus(globalThis.audioIO?.[291])
 if(receiver&&receiver===voice&&voice.p.yarns?.enabled){
  // Returning from the legacy voice reconnects host notes to Multi.
  // A wake or a DIN change already handles the same restoration.
  if(!prior?.enabled&&manual){
   wakeKey=false;voice.hostMidi=true;voice.manual=voice.keyGate=voice.forced=false
  }
  if(!suspended&&!voice.sleeping){
   if(voice.dinSignature!==din)restoreHostKeys()
   else if(!prior?.enabled&&!voice.midi.prev){voice.midi.clear();restoreHostKeys()}
  }
 }
 if(patch?.running&&!p.running)tail=0
 if(!patch?.running&&p.running&&manual&&!keys.size)clearNotes()
 patch=p
 gestures(raw)
 viewKey=key
 return rememberPage(raw.actions===undefined?json:null)
}
function rackReset(){
 // A cold recall finishes by restoring the graph. A host can immediately
 // prepare it again. Keep the already cleared histories and all their
 // buffers, including the freshly initialized firmware instances.
 if(pristine&&patch&&!group){
  bpm=0
  focus(globalThis.audioIO?.[291])
  rack.version=++serial
  return JSON.stringify(patch)
 }
 group=null
 const old=patch||startRack()
 rack=new Rack();measure=new Imprint();metrics=new WeakMap();signature=null
 voice=null;target=null;playing=false;transport=false;tail=0;peak=0;bpm=0
 clearNotes()
 const restored=rackSet(JSON.stringify(old))
 pristine=true
 return restored
}
function rackStart(){patch=null;return rackReset()}
// Initialize the various control, circuit and DSP paths once, before the
// host's first callback. Drop all temporary nodes and their histories.
function rackPrime(){
 const types=[...rows.keys(),'inflection']
 const nodes=types.map((id,i)=>makeNode('n'+(i+1),id))
 const edges=nodes.slice(1).map((n,i)=>wire('w'+(i+1),nodes[i].key,0,n.key,'pitch',.1))
 rackSet(JSON.stringify({version:1,nodes,edges,listen:nodes[0].key}))
 const io=globalThis.audioIO
 io[97]=1
 for(let i=0;i<384;i++)rackRender()
 io.fill(0)
 rackStart()
}
// Only during pressure on the stopped receiver, keep the final wheel
// and modulation value per channel at the same sample. Preserve order
// across every other message, including pedal changes and key edges.
function roomForMulti(m){
 const q=m.queue
 if(q.length<(m.rackEvent?1015:512))return
 let mask=0,write=q.length
 for(let i=q.length-1;i>=0;--i){
  const e=q[i],kind=e[1]&240
  if(e[0]!==m.frame||!(kind===224||kind===176&&e[2]===1))mask=0
  else{
   const bit=1<<((e[1]&15)+(kind===224?16:0))
   if(mask&bit)continue
   mask|=bit
  }
  q[--write]=e
 }
 if(write)q.splice(0,write)
}
function midi(status,a,b,keepAttack){
 const kind=status&240,ch=status&15,id=ch*128+a
 if(!voice)return
 const multi=voice.id==='yarns'&&voice.p.yarns?.enabled
 const on=kind===144&&b>0
 if(multi&&kind>=128&&kind<240){
  if(on){voice.hostMidi=true;voice.forced=false}
  if(!voice.sleeping)roomForMulti(voice.midi)
  // Clear the receiving pedal before the controller reset. Multi
  // otherwise forgets its pedal state without releasing sustained keys.
  if(!voice.sleeping&&kind===176&&a===121&&sustain[ch])voice.midi.event([voice.midi.frame,status,64,0])
  if(!voice.sleeping)voice.midi.event([voice.midi.frame,status,a,b])
 }
 if(kind===224){bend[ch]=((a+128*b)-8192)/4096;return}
 if(on){
  keys.delete(id);keys.set(id,b)
  manual=true
 }else if(kind===128||kind===144){
  if(sustain[ch]&&keys.has(id))keys.set(id,-Math.abs(keys.get(id)))
  else keys.delete(id)
 }else if(kind===176&&(a===64||a===121)){
  // Reset the issuing channel's wheel and pedal, leaving held keys down.
  if(a===121)bend[ch]=0
  sustain[ch]=+(a===64&&b>=64)
  if(!sustain[ch])for(const [k,v] of keys)if((k>>7)===ch&&v<0)keys.delete(k)
 }else if(kind===176&&(a===120||a===123)){
  sustain[ch]=0
  for(const k of keys.keys())if((k>>7)===ch)keys.delete(k)
  // After release the empty key stack still has a sounding channel.
  if(a===120&&!keys.size&&(soundingChannel<0||soundingChannel===ch)){wakeStrike=false;tail=0;if(!keepAttack){rack.gain=0;if(voice.hostVCA)voice.hostVCA.gain=0}}
 }else return
 const prev=midiNote
 midiNote=-1
 for(const [k,v] of keys){midiNote=k&127;soundingChannel=k>>7;velocity=Math.abs(v)/127}
 if(midiNote<0&&prev>=0&&!(kind===176&&a===120))tail=1200
 if(midiNote>=0)sounding=midiNote
 if(!multi&&manual){
  voice.manual=true
  voice.keyGate=midiNote>=0
  // A dormant MIDI gate belongs to the current target. Keep it separate
  // from a panel strike, which belongs to the instrument across edits.
  // A connected strum jack suppresses the initial automatic strike,
  // even if its cable carries zero. Keep that first gate independent.
  if(voice.sleeping&&(voice.ms>0||voice.id==='rings'&&rack.graph.rows.get(target)?.ports.has('strum')))wakeKey=midiNote>=0
  else if(voice.sleeping)voice.forced=wakeStrike||midiNote>=0
  else if(on||midiNote!==prev&&midiNote>=0)voice.forced=true
  voice.velocity=velocity;voice.slackVelocity=velocity
  if(sustained.has(voice.id)){
   const vca=voice.hostVCA??={gain:0,target:0,suspended:false,samples:new Float32Array(48)}
   vca.target=voice.keyGate?Math.sqrt(velocity):0
  }
 }
}
// Source order can change without replacing the graph. Refresh the local
// slots on either a parameter edit or a change in focus or partition.
let plan,slots
function localSlots(){
 const graph=rack.graph.split?.view||rack.graph.livePlan||rack.graph
 if(plan===graph)return
 plan=graph;slots=[]
 const sources=rack.sources
 for(let i=0;i<sources.length;i++){
  const s=sources[i]
  if(s.remote||s.sleeping||s.railOnly)continue
  let d=metrics.get(s)
  if(!d){d={l:0,r:0,last:0,i:0,n:0};metrics.set(s,d)}
  const p=patch.nodes[i].p
  slots.push({s,p,d,bank:s.macMeter,depth:meterDepth(p)})
 }
}
function sample(){
 for(let j=0;j<slots.length;j++){
  const {s,d,bank}=slots[j]
  let l=0,r=0
  if(bank){
   const h=bank.history
   // A VCA changes the rounded output after monitor(). Scan it here,
   // also supporting old hosts whose history has only three elements.
   if(!h[3])bank.scan()
   s.macPrevious=h[2];h[2]=s.left[47]
   s.macScan=bank.stats
   l=bank.stats[0];r=bank.stats[1]
  }else if(globalThis.nativeScan){
   const stats=s.macScan??=new Float64Array(7)
   s.macPrevious=s.macLast||0
   if(globalThis.nativeScan(s.left,s.right,s.macPrevious,stats)){
    l=stats[0];r=stats[1];s.macLast=s.left[47]
   }else s.macScan=null
  }
  if(!s.macScan)for(let i=0;i<48;i++){l=Math.max(l,Math.abs(s.left[i]));r=Math.max(r,Math.abs(s.right[i]))}
  d.l=Math.max(l,d.l*.985);d.r=Math.max(r,d.r*.985)
  if(s.id==='rings'&&s.p.mode===12){
   const a=s.ringsOutputs
   let plate=globalThis.nativeTrackPeak?.(a),metal=globalThis.nativeTrackPeak?.(a,true)
   if(plate===undefined||metal===undefined){
    plate=metal=0
    for(let i=0;i<48;i++){plate=Math.max(plate,Math.abs(a[i]));metal=Math.max(metal,Math.abs(a[i+48]))}
   }
   const buf=d.history??=new Float32Array(1500)
   buf[d.i++]=d.plate=plate*.2;buf[d.i++]=d.metal=metal*.2
   buf[d.i++]=Math.max(0,(s.slackCount||0)-d.last);d.last=s.slackCount||0
   d.i%=1500;d.n=Math.min(1500,d.n+3)
  }else if(d.history){d.history=null;d.i=d.n=d.last=0}
 }
 measure.sample(plan)
}
// A silent host probe of a cleared graph must not force another rebuild.
function rackIdle(){return pristine&&!patch.running&&!tail&&!keys.size}
const cancelledUntil=new Uint8Array(16)
function rackRender(){
 const io=globalThis.audioIO
 focus(io[291])
 // Multiple edits may arrive before this block. Restart a key ramp only
 // if the voice really spends a block disconnected from Listen.
 if(voice?.sleeping&&voice.hostVCA)voice.hostVCA.gain=0
 const start=!transport&&io[97]>0
 transport=io[97]>0
 bpm=patch.sync&&io[96]>0&&Number.isFinite(io[96])?Math.max(1,Math.min(999,io[96])):0
 if(start&&manual&&!keys.size)clearNotes()
 // A layout or legacy clock change reinitializes Multi even without
 // a DIN cable. Inspect the last rendered settings, not transient edits.
 if(voice?.id==='yarns'&&voice.p.yarns?.enabled&&!voice.sleeping){
  const m=voice.midi,y=voice.p.yarns
  if(m.prev&&(m.layout!==y.layout||!y.handoff&&m.ext!==y.external)){
   m.clear();restoreHostKeys()
  }
 }
 const normal=Math.min(64,io[98]|0)
 // Ordinary status bytes never use the upper bits. A recovery block
 // replaces the 16 emergency releases with the original MIDI events.
 const length=normal===16?io[99]>>>8:0
 const packed=length>64&&length<=128
 const count=packed?length:normal
 const priorChannel=soundingChannel
 // Another channel's cancelled attack must not retrigger a held key
 // or cut off its release. Keep resets and subsequent attacks in order.
 // A Rings strum survives a closed gate. Discard only attacks
 // cancelled before rendering, including a first or same-channel note.
 const strum=count>1&&voice?.id==='rings'
 const protect=strum||count>1&&priorChannel>=0&&voice?.manual&&!voice.sleeping&&(voice.hostVCA||voice.id==='elements')
 if(protect){
  cancelledUntil.fill(0)
  for(let i=1;i<count;i++){
   const j=99+3*i,word=packed?io[147+i]|0:0
   const status=packed?word>>>16:io[j]&255,ch=status&15
   if((status&240)!==176)continue
   const cc=(packed?word>>>8:io[j+1])&127
   if(cc===120||cc===123)cancelledUntil[ch]=i
  }
 }
 let taps=0
 for(let i=0;i<count;i++){
  let status,a,b
  if(packed){
   const word=io[147+i]|0
   status=word>>>16;a=(word>>>8)&127;b=word&127
  }else{
   const j=99+3*i
   status=io[j]&255;a=io[j+1]&127;b=io[j+2]&127
  }
  const kind=status&240,ch=status&15
  if(kind===144&&b){
   if(protect&&i<cancelledUntil[ch])continue
   taps|=1<<ch
  }
  else if(kind===176&&(a===120||a===123))taps&=~(1<<ch)
  // The muted note has not sounded yet. Do not reset another
  // channel's gain when its short gate still needs rendering.
  midi(status,a,b,kind===176&&a===120&&taps&&ch!==priorChannel&&
   !voice?.sleeping&&(voice?.hostVCA||voice?.id==='elements'))
 }
 // Keep the gate's last rendered state through intervening edits.
 if(voice?.hostVCA)voice.hostVCA.suspended=!!voice.sleeping
 // The panel attack has not sounded yet. If the last held key lifted,
 // give it the same envelope as a strike made after release.
 if(wakeStrike&&!voice?.sleeping){
  wakeStrike=false
  if(!keys.size&&!taps&&voice.hostVCA)clearNotes()
 }
 if(wakeKey&&!voice?.sleeping){
  wakeKey=false
  if(voice?.manual&&voice.keyGate)voice.forced=true
 }
 // The last attack can end before this step is rendered, leaving
 // an older key held. Play its own pitch, wheel and velocity for one
 // step without changing the order of the keys or their pedal state.
 let note=sounding,channel=soundingChannel,level=velocity,shortTap=false
 if(taps&&count>1&&voice?.manual&&!voice.sleeping&&(voice.hostVCA||voice.id==='elements')){
  for(let i=count-1;i>=0;i--){
   const j=99+3*i,word=packed?io[147+i]|0:0
   const status=packed?word>>>16:io[j]&255,ch=status&15
   const value=(packed?word:io[j+2])&127
   if((status&240)!==144||!value||!(taps&(1<<ch)))continue
   note=(packed?word>>>8:io[j+1])&127
   channel=ch;level=value/127
   shortTap=!keys.size||note!==sounding||channel!==soundingChannel
   if(!keys.size){
    sounding=note;soundingChannel=channel;velocity=level;tail=1200
   }
   break
  }
 }
 const run=transport||patch.running||keys.size>0||tail>0
 if(run||count)pristine=false
 if(!run){
  if(playing){rack.gain=0;peak=0}
  io.fill(0,0,96);playing=false;return
 }
 playing=true
 localSlots()
 for(let i=0;i<slots.length;i++){
  const {s,p,bank,depth}=slots[i]
  if(bank)bank.history[3]=s.hostVCA?0:depth
  s.p.bpm=bpm||p.bpm
  s.p.note=s===voice&&note>=0&&!s.hostMidi?Math.max(12,Math.min(105,note+bend[channel])):p.note
 }
 const fade=transport||patch.running||keys.size?1:Math.min(1,tail/100)
 if(tail>0)--tail
 rack.volume=patch.muted?0:patch.volume*fade
 // A complete key press within this millisecond still needs a gate.
 // Render the same attack as one full step. Keep the key and pedal
 // state untouched and leave no deferred note-off across transport resets.
 if(shortTap){
  voice.keyGate=true
  voice.velocity=voice.slackVelocity=level
  if(voice.hostVCA)voice.hostVCA.target=Math.sqrt(level)
  try{rack.process(null,output)}finally{
   voice.keyGate=midiNote>=0
   voice.velocity=voice.slackVelocity=velocity
   if(voice.hostVCA)voice.hostVCA.target=voice.keyGate?Math.sqrt(velocity):0
   if(voice.keyGate&&note!==midiNote)wakeKey=true
   if(!voice.keyGate)tail=1200
  }
 }else rack.process(null,output)
 // The output peak moves with Listen between workers. Local panel
 // histories still advance on every worker.
 if(!rack.sink?.remote){
  peak*=.985
  for(let i=0;i<48;i++){
   io[i*2]=left[i];io[i*2+1]=right[i]
   peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]))
  }
 }
 sample()
}
// Quantization is restricted to drawing coordinates. Voltages, samples and
// the stored graph always retain full precision.
const point=x=>Math.round(x*100000)/100000
function meter(s,i){
 if(s.remote)return null
 const d=metrics.get(s),live=playing&&!s.sleeping&&!s.railOnly&&d,l=live?d.l:0,r=live?d.r:0
 const m={key:patch.nodes[i].key,id:s.id,l,r,peak:Math.max(l,r),ms:s.ms,
  phase:s.g?.x??(s.beat%1||0),sleeping:!!s.sleeping,held:!!(s.sleeping||s.railOnly),railOnly:!!s.railOnly,info:Array.from(s.info||[])}
 if(patch.view!=='imprint')return m
 if(s.id==='rings'&&s.p.mode===12){
  m.plate=d?.plate||0;m.metal=d?.metal||0;m.contacts=d?.last||0
  m.slack=[]
  if(d)for(let j=0;j<d.n;j++)m.slack.push(point(d.history[(d.i-d.n+j+1500)%1500]))
 }
 const quantized=measure.read(m,s)
 if(m.print&&!quantized)for(const a of [m.print.frame,m.print.ink,m.print.trace])
  for(let i=0;i<a.length;i++)if(a[i])a[i]=point(a[i])
 if(s.sleeping||s.railOnly||!playing&&d)m.held=true
 return m
}
const fields={lamps:16,voices:8,edgeCodes:24,contours:288,ribbonGates:28}
// Panel copies are consumed synchronously by the JSON encoder. Refill
// every slot, including zeros and cells merged from a lane last time.
// Keep the typed audio buffers separate from the writable merge targets.
function panelCopy(key,a){
 const cache=rack.panelBuffers??=Object.create(null)
 let out=cache[key]
 if(!out||out.length!==a.length)out=cache[key]=new Array(a.length)
 for(let i=0;i<a.length;i++)out[i]=a[i]
 return out
}
function frameData(){
 const f={keys:patch.nodes.map(n=>n.key),meters:rack.sources.map(meter),serial,target,midiNote,
  transport,playing,bpm:bpm||patch.nodes[0].p.bpm,peak,delayed:Array.from(rack.graph.delayed)}
 for(const k of ['values','lamps','voices','edgeCodes','contours','ribbonGates']){
  const a=k==='values'&&rack.frames%48===0&&rack.snapshot?rack.snapshot:rack[k]
  if(a)f[k]=panelCopy(k,a)
 }
 return f
}
function rackFrame(){
 if(!group?.rank)return JSON.stringify(frameData())
 // A secondary context owns only part of the panel. Avoid serializing
 // thousands of empty contour cells for panels owned by other workers.
 const values=rack.frames%48===0&&rack.snapshot?rack.snapshot:rack.values
 const part={meters:rack.sources.map(meter),values:panelCopy('values',values),peak}
 for(const key in fields){
  const a=rack[key]
  if(!a)continue
  const width=fields[key],pairs=part[key]=[]
  for(let i=0;i<rack.sources.length;i++){
   if(rack.sources[i].remote)continue
   for(let k=i*width;k<(i+1)*width;k++)if(a[k]!==0)pairs.push(k,a[k])
  }
 }
 return JSON.stringify(part)
}
function rackJoin(a,b){
 const f=frameData(),others=[null,JSON.parse(a),JSON.parse(b)]
 for(let i=0;i<rack.sources.length;i++){
  const o=others[rack.sources[i].owner]
  if(!o)continue
  f.meters[i]=o.meters[i]
  for(const key in fields)if(f[key])f[key].fill(0,i*fields[key],(i+1)*fields[key])
 }
 for(const o of [others[1],others[2]])for(const key in fields){
  const pairs=o[key]
  if(pairs)for(let k=0;k<pairs.length;k+=2)f[key][pairs[k]]=pairs[k+1]
 }
 for(let i=0;i<rack.graph.edges.length;i++){
  const o=others[rack.graph.nodes.get(rack.graph.edges[i].from).owner]
  if(o){f.values[i*2]=o.values[i*2];f.values[i*2+1]=o.values[i*2+1]}
 }
 if(rackOwner())f.peak=others[rackOwner()].peak
 return JSON.stringify(f)
}
Object.assign(globalThis,{rackIdle,rackCanBatch,rackPeak,rackWide,rackOwner,rackJoin,rackDivide,rackStart,rackPrime,rackSet,rackCheck,rackReset,rackRender,rackFrame})
