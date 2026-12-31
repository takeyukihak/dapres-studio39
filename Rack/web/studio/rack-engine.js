// The rack runs on the same 48-frame clock as Instrument. A cable carries
// volts, including a plugged-in zero. No monitor processing in the graph.
import {advance} from "./parallel.js"
import {StrumLine} from './rack-strum.js'
import {linksFan} from './links-load.js'
import {bindRibbons,ribbons} from './rack-rear.js'
import {DIN,dinCable,sendDin,snapshotDin,syncDin,checkDin} from './rack-din.js'
import {rackBank} from './rack-bank.js'
import {RackInflection} from './rack-inflection.js'
import {Instrument} from './engine.js'
import {sourceVolts} from './circuits.js'
import {stageLink} from './stages.js'
import {beadsLink} from './beads-panel.js'
import {tidesLink} from './tides-panel.js'

const size=48
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const compare=(a,b)=>a<b?-1:a>b?1:0
function volts(s,ch,k){
 if(!s?.ms)return 0
 let v
 if(s.circuit)v=s.circuit.raw[ch]?.[k]
 else v=sourceVolts(s,ch,k)
 return Number.isFinite(v)?v:0
}

// Tarjan emits the sink components first. All edges inside one component
// read their previous block, including self-patches. Every other edge reads
// this block. Timing is independent of patch order and node placement.
function schedule(rows){
 const stack=[],order=[]
 let next=0
 function visit(v){
  v.low=v.index=++next
  stack.push(v)
  for(const w of v.next){
   if(!w.index){visit(w);v.low=Math.min(v.low,w.low)}
   else if(!w.root)v.low=Math.min(v.low,w.index)
  }
  if(v.low===v.index){
   let w
   do{w=stack.pop();w.root=v;order.push(w)}while(w!==v)
  }
 }
 for(const v of rows.values())if(!v.index)visit(v)
 return order.reverse()
}

// Compile one patch point per destination on edits. Allocate the summing
// buffer here, never in the sample loop. Float64 keeps signed sums until the
// receiving circuit applies its own per-port gain, limits and normalization.
function strumSettings(s,n){
 if(s.id==='rings')s.strumLag=Number.isInteger(n.strumLag)&&n.strumLag>=0&&n.strumLag<=48?n.strumLag:0
}
function inlet(s,input,previous){
 const bus=new Float64Array(size)
 const key=String(input),num=Number(key.slice(key.indexOf(':')+1))
 const adapter={circuit:{raw:[bus]}}
 let send
 if(s.id==='inflection'&&key==='strum')send=()=>s.resetSignal(bus)
 else if(key==='audio'){
  const feed={left:bus,right:bus}
  send=()=>{
   s.feed=feed;s.feedGain=.2
   if(s.id==='rings')s.p.extras[5]=2
   if(s.id==='marbles'&&!s.p.extras[20])s.p.extras[20]=3
  }
 }else if(s.id==='rings'&&(key==='pitch'||key==='strum')){
  if(key==='pitch'){
   const pin=new Float32Array(size)
   send=()=>{pin.set(bus);s.ringsPitch=pin}
  }else{
   const line=previous||new StrumLine()
   send=()=>{s.strumLine=line;s.ringsStrum=line.read(bus,s.strumLag)}
  }
 }
 else if(key==='pitch')send=()=>{s.p.note=clamp(s.p.note+bus[47]*12,12,105)}
 else if(/^[0-3]$/.test(key))send=()=>{s.p.v[num]=clamp(s.p.v[num]+bus[47]*.1,0,1)}
 else if(rackBank[s.id]&&key.startsWith(s.id+':'))send=rackBank[s.id].send(s,num,bus)
 else if(s.circuit&&key.startsWith('jack:'))send=()=>s.circuit.link(num,adapter,0,1)
 else if(s.id==='rings'&&key.startsWith('ring:'))send=()=>s.ringInput.patch(num,bus)
 else if(s.id==='stages'&&key.startsWith('stage:'))send=()=>stageLink(s,key,adapter,0,1,sourceVolts)
 else if(s.id==='beads'&&key.startsWith('beads:'))send=()=>beadsLink(s,key,adapter,0,1,sourceVolts)
 else if(s.id==='tides'&&key.startsWith('tides:'))send=()=>tidesLink(s,key,adapter,0,1,sourceVolts)
 else if(s.pins&&key.startsWith('plaits:'))send=()=>{s.pins.set(bus,num*size);s.pinMask|=1<<num}
 else{
  const device=s.braid||s.element||s.warp||s.cloud||s.tide
  if(!device||!key.startsWith(s.id+':'))throw Error('Unknown rack input '+s.id+' / '+key)
  send=()=>device.patch(num,bus)
 }
 // Knob and transpose adapters consume only the last value of a
 // 48-frame block. A full-rate jack (including Rings pitch) always
 // consumes the entire signed sum. The first public bus read expands
 // the last control block and keeps that same view current thereafter.
 const knob=/^[0-3]$/.test(key),transpose=key==='pitch'&&s.id!=='rings'
 return new Inlet(bus,send,knob,transpose)
}
class Inlet{
 constructor(samples,send,knob,transpose){
  this.samples=samples;this.send=send;this.cables=[]
  this.knob=knob;this.transpose=transpose
  this.terminal=knob||transpose;this.pending=false
 }
 get bus(){
  this.complete()
  this.terminal=false
  return this.samples
 }
 complete(){
  if(this.pending){sum(this.samples,this.cables,size-1);this.pending=false}
 }
}
function sum(bus,cables,count){
 const first=cables[0],gain=first.amount,samples=first.samples
 // Preserve positive zero and the exact addition order of cables.
 for(let k=0;k<count;k++)bus[k]=0+samples[k]*gain
 for(let a=1;a<cables.length;a++){
  const {samples,amount}=cables[a]
  for(let k=0;k<count;k++)bus[k]+=samples[k]*amount
 }
}
function sendInput(port){
 const {samples,cables}=port
 if(port.terminal){
  let value=0
  for(let i=0;i<cables.length;i++)value+=cables[i].samples[47]*cables[i].amount
  samples[47]=value
  port.pending=true
 }else sum(samples,cables,size)
 port.send()
}

// Prepare the reader when a patch changes. The common 48-sample lanes
// have fixed storage. SourceVolts remains the reference for sparse lanes
// (bit masks, sums and MIDI) and the public random-access read API.
function prepareLane(s,ch){
 const lane={s,ch,data:new Float64Array(size),source:null,offset:0,gain:1,buffer:false,stride:1,mask:0}
 if(s.circuit){lane.source=s.circuit.raw[ch];return lane}
 const buffered=channel=>{
  lane.source=s.mem;lane.buffer=true;lane.offset=96*channel;lane.gain=5
 }
 const packed=(array,channel)=>{
  lane.source=array;lane.offset=48*channel
 }
 switch(s.id){
  case 'inflection':packed(s.cvOut,ch);break
  case 'marbles':
   if(ch>=4){lane.source=s.gateBits;lane.mask=1<<(ch-4)}
   else{lane.source=s.trace;lane.offset=1+ch;lane.stride=5}
   break
  case 'peaks':
   if(!s.peaksTrace)return lane
   lane.source=s.peaksTrace;lane.offset=8*ch+5;lane.stride=16
   break
  case 'frames':
   if(ch===4&&s.framesTrace){lane.source=s.framesTrace;lane.offset=12;lane.stride=24}
   else if(s.frameOutputs)packed(s.frameOutputs,ch===5?4:ch)
   else return lane
   break
  case 'tides2':packed(s.slopeOutputs,ch);break
  case 'plaits':case 'streams':if(ch)buffered(ch-1);break
  case 'edges':if(ch&&ch!==5)buffered(ch-1);break
  case 'grids':buffered(ch%3);if(ch>=3)lane.offset+=48;break
  case 'branches':buffered(ch);break
  case 'rings':if(ch)packed(s.ringsOutputs,ch-1);break
  case 'beads':if(ch)return lane;break
  case 'warps':if(ch)packed(s.warp.outputs,ch-1);break
  case 'braids':if(ch)packed(s.braid.outputs,0);break
  case 'elements':case 'clouds':
   if(ch){
    const d=s.element||s.cloud
    lane.source=ch===1?d.left:d.right;lane.gain=5
   }
   break
  // Stages, Tides I and Beads jack buffers attach lazily during
  // rendering. Resolve those lanes with the live reader every block.
  default:return lane
 }
 if(!lane.source&&ch===0){lane.source=s.left;lane.gain=5}
 return lane
}
function capture(lane){
 const {s,ch,data,gain}=lane
 let {source,offset}=lane
 if(s.circuit)data.set(source)
 else if(!s.ms)data.fill(0)
 else if(lane.mask){
  const mask=lane.mask
  for(let k=0;k<size;k++)data[k]=(source[k]&mask)?5:0
 }else{
  // Some lanes are attached lazily. Resolve the current buffer once for
  // the whole block, including after a panel or firmware edit.
  let scale=gain
  if(!source)switch(s.id){
   case 'stages':source=ch?s.stageOutputs:s.stageMonitor;offset=ch?(ch-1)*size:0;break
   case 'beads':source=s.beadsOutputs;offset=(ch-1)*size;break
   case 'tides':source=s.tidesOutputs;offset=ch*size;break
   case 'yarns':if(!s.p?.yarns?.enabled){source=s.left;scale=5}break
   case 'volts':data.fill(5);return
  }
  if(!source){
   for(let k=0;k<size;k++){
    const v=sourceVolts(s,ch,k)
    data[k]=Number.isFinite(v)?v:0
   }
   return
  }
  const at=offset+(lane.buffer?s.outPtr:0),stride=lane.stride
  if(stride===1&&at>=0&&at+size<=source.length&&source.subarray&&globalThis.rackBus){
   if(source!==lane.storage||at!==lane.base){
    lane.storage=source;lane.base=at
    lane.slice=source.subarray(at,at+size)
   }
   const bus=lane.bus??=globalThis.rackBus()
   if(bus){
    bus.x.set(lane.slice);bus.p[0]=scale;bus.run(5);data.set(bus.a)
    return
   }
  }
  for(let k=0;k<size;k++){
   const v=source[at+stride*k]*scale
   data[k]=Number.isFinite(v)?v:0
  }
 }
}
// A held MIDI key can play a continuously oscillating source even when
// transport is running. Follow the key at the source so downstream effect
// tails remain audible. Control-voltage and trigger jacks stay unscaled.
function keyEnvelope(s,lanes){
 const {samples,target}=s.hostVCA
 let gain=s.hostVCA.gain
 for(let i=0;i<size;i++){
  gain+=(target-gain)*(target>.001?.016:.0023)
  if(gain<1e-8)gain=0
  samples[i]=gain
  s.left[i]*=gain;s.right[i]*=gain
 }
 s.hostVCA.gain=gain
 // Retain the last post-envelope block across edits until this voice renders again.
 s.hostVCA.outputs=lanes
 for(const lane of lanes)keyJack(s,lane,samples)
}
function keyJack(s,lane,samples){
 if(s.id==='tides')return
 if(s.id==='inflection'&&lane.ch>=2)return
 if(s.id==='tides2'&&(s.p.extras[7]||s.p.mode===2&&lane.ch>=2))return
 for(let k=0;k<size;k++)lane.data[k]*=samples[k]
}
function render(row){
 const {s,inputs,outputs,base,bank}=row,p=s.p
 // Volts has a physical fixed rail. Its pitch and knob sockets drive
 // only its local monitor, never its output. Keep the published lane
 // and any previous-block delay even when the monitor is suspended.
 if(s.railOnly){
  ++s.ms
  for(const lane of outputs)lane.data.fill(5)
  return
 }
 const note=p.note,excite=s.id==='rings'?p.extras[5]:0,clocks=s.id==='marbles'?p.extras[20]:0
 s.feed=null
 if(s.id==='rings')s.ringsPitch=s.ringsStrum=null
 if(row.knobs)for(let j=0;j<4;j++)base[j]=p.v[j]
 try{
  bank?.prepare(s)
  for(let j=0;j<inputs.length;j++)sendInput(inputs[j])
  if(row.din)sendDin(row.din,s)
  bank?.apply(s)
  s.block()
  for(let i=0;i<outputs.length;i++)capture(outputs[i])
  if(s.hostVCA)keyEnvelope(s,outputs)
 }finally{
  bank?.restore(s)
  if(inputs.length){
   if(row.knobs)for(let j=0;j<4;j++)p.v[j]=base[j]
   if(row.transpose)p.note=note
   if(s.id==='rings')p.extras[5]=excite
   if(s.id==='marbles')p.extras[20]=clocks
  }
 }
}

function parameters(s,p){
 const next={...p,v:p.v.slice(),extras:p.extras.slice()}
 // Identity of these tables controls upload and scale selection in Instrument.
 for(const k of ['keys','learned']){
  if(s.p[k]&&s.p[k]!==p[k]&&JSON.stringify(s.p[k])===JSON.stringify(p[k]))next[k]=s.p[k]
 }
 return next
}

export class RackEngine{
 constructor(){
  // Rack-local, bounded to the last synthetic stereo input. Never share
  // instrument memory or filtered outputs between instances.
  this.auditionCache={speed:NaN,age:-1,seed:0,a:0,b:0,endSeed:0,endA:0,endB:0,
   left:new Float32Array(48),right:new Float32Array(48)}
  this.nodes=new Map();this.leftSockets=new Map()
  this.edges=[]
  this.delayed=new Set()
  this.order=[]
  this.feedback=[];this.dinFeedback=[]
  this.routes=new Map()
 }
 sameTopology(nodes,edges){
  if(nodes.length!==this.nodes.size||edges.length!==this.routes.size)return false
  for(const {key,p,rear} of nodes)if(this.nodes.get(key)?.id!==p.id||this.leftSockets.get(key)!==rear)return false
  for(const e of edges){
   const r=this.routes.get(e.id)
   if(!r||r.from!==e.from||r.to!==e.to||r.out!==e.out||r.input!==e.input)return false
  }
  return true
 }
 update(nodes,edges,modules){
  // Moving a knob, editing a cable amount and reordering rows all retain
  // the graph, its summing buffers and the previous block of every loop.
  checkDin(nodes,edges)
  const groups=nodes.some(n=>n.rear!==undefined)?ribbons(nodes):[]
  if(this.sameTopology(nodes,edges)){
   for(const n of nodes){
    const {key,p}=n,s=this.nodes.get(key)
    strumSettings(s,n)
    s.p=parameters(s,p)
   }
   // Keep the preceding block readable between an amount edit and
   // the next render. Knob-only edits leave deferred sums untouched.
   for(const e of edges){
    const route=this.routes.get(e.id)
    if(!Object.is(route.amount,e.amount)){
     this.rows.get(e.to).ports.get(e.input)?.complete()
     route.amount=e.amount
    }
   }
   this.edges=edges.slice()
   syncDin(this.order)
   return
  }
  const routes=new Map(),dinFeedback=[]
  const rows=new Map(),live=new Map(),delayed=new Set(),feedback=[]
  for(const {key,p} of nodes){
   const prev=this.nodes.get(key)
   const s=prev?.id===p.id?prev:p.id==='inflection'?new RackInflection(p,modules):new Instrument(p,modules[p.id])
   // The rack reads gateBits and trace directly, without editor event arrays.
   if(p.id==='marbles')s.rackHistory=false
   const params=parameters(s,p)
   live.set(key,s)
   rows.set(key,{key,s,params,bank:rackBank[p.id],next:[],ports:new Map(),lanes:new Map(),base:new Float64Array(4)})
  }
  for(const e of edges)rows.get(e.from).next.push(rows.get(e.to))
  bindRibbons(groups,rows,render)
  const order=schedule(rows)
  // Sort a copy to keep cancellation independent of cable insertion order.
  const sorted=edges.slice().sort((a,b)=>compare(a.from,b.from)||Number(a.out)-Number(b.out)||compare(a.id,b.id))
  for(const e of sorted){
   const src=rows.get(e.from),dst=rows.get(e.to),ch=Number(e.out)
   if(e.out===DIN){
    const loop=src.root===dst.root,c=dinCable(e,src,dst,loop)
    // Several edits can precede the same render. Keep a pending flush
    // and any unread loss on the same physical MIDI route.
    const prior=this.rows?.get(e.to)?.din
    if(prior&&prior.source===c.source&&this.nodes.get(e.to)===dst.s&&!!prior.previous===loop){
     c.flush=prior.flush
     c.readLoss=prior.readLoss
    }
    if(loop){delayed.add(e.id);dinFeedback.push(c)}
    routes.set(e.id,c)
    continue
   }
   let lane=src.lanes.get(ch)
   if(!lane){
    lane=prepareLane(src.s,ch)
    src.lanes.set(ch,lane)
   }
   const loop=src.root===dst.root
   if(loop){
    delayed.add(e.id)
    if(!lane.past){
     lane.past=new Float64Array(size)
     // Use the last voltage actually sent, including its key envelope.
     const before=src.s.hostVCA?.outputs?.find(o=>o.ch===ch)
     if(before)lane.data.set(before.data)
     else{
      capture(lane)
      // A previously unplugged raw jack still needs the last envelope.
      // The monitor buffer already carries it.
      if(src.s.hostVCA&&lane.source!==src.s.left)keyJack(src.s,lane,src.s.hostVCA.samples)
     }
     feedback.push(lane)
    }
   }
   let port=dst.ports.get(e.input)
   if(!port){
    // Rebuilding an unrelated route must never insert a second rise on
    // a held gate. Drop delay memory only when this input is rewired.
    let old
    if(e.input==='strum'&&dst.s.strumLine){
     const match=w=>w.to===e.to&&w.input==='strum'
     const prior=Array.from(this.routes.values()).filter(match),next=edges.filter(match)
     if(next.length===prior.length&&next.every(w=>live.get(w.from)===this.nodes.get(w.from)&&
       prior.some(v=>w.id===v.id&&v.from===w.from&&v.out===w.out)))old=dst.s.strumLine
    }
    port=inlet(dst.s,e.input,old);dst.ports.set(e.input,port)
   }
   const cable={...e,samples:loop?lane.past:lane.data}
   port.cables.push(cable)
   routes.set(e.id,cable)
  }
  // No benefit when pitch is driven independently, or when only one
  // circuit is generating the default source. Decide on a topology edit.
  const shared=order.filter(row=>row.s.circuit&&!row.ports.has('pitch')&&!row.ports.has('audio')).length>1
  for(const row of order){
   const s=row.s
   if(s.circuit)s.auditionCache=shared&&!row.ports.has('pitch')&&!row.ports.has('audio')?this.auditionCache:null
   row.inputs=Array.from(row.ports.values())
   row.knobs=row.inputs.some(i=>i.knob)
   row.transpose=row.inputs.some(i=>i.transpose)
   row.outputs=Array.from(row.lanes.values())
   s.p=row.params
   // The generic start-up strike must not pre-empt a patched strum input.
   // A user strike still takes effect on any following block.
   if(s.id==='inflection'&&!row.ports.has('strum'))s.high=false
   if(s.id==='rings'&&!s.ms)s.forced=!row.ports.has('strum')
   // Physical output taps break normalled cascades. Multiple destinations
   // from the same jack count as one plug, even if their amounts are zero.
   if(s.id==='frames'){
    s.frameTaps=0
    for(const lane of row.outputs)if(lane.ch<4)s.frameTaps|=1<<lane.ch
   }
   if(s.circuit){
    if(s.id==='links')linksFan(edges,row.key,s.circuit.engine.receivers)
    s.circuit.taps.fill(0)
    for(const lane of row.outputs)s.circuit.taps[lane.ch]=1
   }
  }
  syncDin(order)
  for(const n of nodes)strumSettings(live.get(n.key),n)
  this.dinFeedback=dinFeedback
  this.rows=rows
  this.nodes=live
  this.leftSockets=new Map(nodes.filter(n=>n.rear!==undefined).map(n=>[n.key,n.rear]))
  this.routes=routes
  this.edges=edges.slice()
  this.delayed=delayed
  this.order=groups.length?order.filter(v=>!v.follower):order
  this.feedback=feedback
  this.livePlan=null;this.liveKey=undefined
 }
 // Live hosts may suspend disconnected branches. Build the upstream set
 // on a Listen or wiring change only. Follow the compiled dependencies:
 // these include DIN, rear ribbons in both directions, sidechains, and
 // physically connected zeroes, irrespective of the cable's gain.
 focus(key){
  if(this.liveKey===key)return false
  this.liveKey=key
  const sink=this.rows.get(key)
  if(!sink){
   this.livePlan=null
   for(const s of this.nodes.values()){s.sleeping=false;s.railOnly=false}
   for(const tap of this.routes.values())tap.sleeping=false
   return true
  }
  // Keep the closures over the active set local to a plan change.
  {
   const parents=new Map()
   for(const row of this.rows.values())parents.set(row,[])
   for(const row of this.rows.values())for(const child of row.next)parents.get(child).push(row)
   const active=new Set([sink])
   for(const row of active){
    if(row!==sink&&row.s.id==='volts')continue
    for(const input of parents.get(row))active.add(input)
   }
   const nodes=new Map()
   for(const [id,s] of this.nodes){
    const row=this.rows.get(id)
    s.sleeping=!active.has(row)
    s.railOnly=!s.sleeping&&row!==sink&&s.id==='volts'&&parents.get(row).some(v=>!active.has(v))
    if(!s.sleeping&&!s.railOnly)nodes.set(id,s)
   }
   for(const tap of this.routes.values())tap.sleeping=!nodes.has(tap.to)||this.nodes.get(tap.from).sleeping
   this.livePlan={
    nodes,rows:this.rows,
    order:this.order.filter(row=>active.has(row)),
    feedback:this.feedback.filter(lane=>!lane.s.sleeping),
    dinFeedback:this.dinFeedback.filter(tap=>!tap.sleeping)
   }
  }
  return true
 }
 block(){
  if(this.split)return advance(this.split,render,snapshotDin)
  const plan=this.livePlan||this
  for(let j=0;j<plan.dinFeedback.length;j++)snapshotDin(plan.dinFeedback[j])
  for(let j=0;j<plan.feedback.length;j++){
   const lane=plan.feedback[j]
   lane.past.set(lane.data)
  }
  for(let i=0;i<plan.order.length;i++)render(plan.order[i])
 }
 read(key,ch,k){return volts(this.nodes.get(key),ch,k)}
 strike(key){
  const s=this.nodes.get(key)
  if(s){s.forced=true;if(s.id==='yarns')s.userStrike=true}
 }
}
