import {rackPorts} from './rack-ports.js'
import {liveMarbles,readMarbles} from './marbles-capture.js'
import {livePlaits} from './plaits-travel.js'
import {displayClock} from './rack-display-clock.js'
import {peaksLive} from './peaks-gestures.js'
import {beadsLive} from './beads-media.js'
import {elementsLive} from './elements-play.js'
import {warpsLive} from './warps-trim.js'
import {tideLive} from './tides-buttons.js'
import {modulePath} from './catalog.js'

// Only layout changes invalidate a queued meter. Dragging a knob faster
// than the 48 ms meter interval must not freeze every trace in the rack.
function sameLayout(a,b){
 if(!a||a.listen!==b.listen||a.nodes.length!==b.nodes.length||a.edges.length!==b.edges.length)return false
 return a.nodes.every((x,i)=>{
  const y=b.nodes[i]
  return x.key===y.key&&x.p.id===y.p.id&&x.rear===y.rear
 })&&a.edges.every((x,i)=>{
  const y=b.edges[i]
  return x.id===y.id&&x.from===y.from&&x.to===y.to&&x.out===y.out&&x.input===y.input
 })
}

// A jack can change function while keeping its number (Beads R / Gate).
// Only run this on a probe request, never on an audio callback.
function sameTaps(a,b,x,y){
 if(!sameLayout(a,b))return false
 function signature(rack,q){
  const n=rack.nodes.find(n=>n.key===q.key&&n.p.id===q.id)
  if(!n)return null
  const ports=rackPorts(n.p)
  return (q.bus?ports.inputs:ports.outputs).find(v=>v.id===q.port)
 }
 return [x,y].every(q=>JSON.stringify(signature(a,q))===JSON.stringify(signature(b,q)))
}
export function rackAudio(get,report,paint,suspended=()=>{},refreshTaps=()=>{},monitor=null){
 const files=new Map(),sent=new Set()
 let context,player,serial=0,posted=0,raf=0,layout=null,floor=0
 const play=document.getElementById('play'),volume=document.getElementById('volume')
 const timing=document.getElementById('timing'),health=document.getElementById('buffer-health')
 const message=data=>player?.control.postMessage(data)
 let study=null,portrait=null,waiting=false
 function probe(x,y,token){
  portrait={x,y,token}
  waiting=!!x&&!sameTaps(layout,get(),x,y)
  if(!waiting)message({portrait})
 }
 const pending=[]
 const volumeChange=()=>{
  const level=Number(volume.value)/100
  const snap=player?.ms&&context.state!=='running'&&level===0
  player?.node.port.postMessage(snap?{volume:level,snap:true}:{volume:level})
 }
 volume.oninput=volumeChange
 function transport(){
  const running=context?.state==='running'
  if(!running){player?.clock.clear();suspended()}
  monitor?.transport(!!running)
  play.classList.toggle('live',running)
  play.textContent=running?'Pause':'Play'
  if(timing)timing.disabled=running||play.disabled
 }
 function dispose(){
  ++serial;cancelAnimationFrame(raf);pending.length=0
  const old=player;player=null;posted=0;layout=null;sent.clear()
  if(old){
   old.clock.clear()
   old.node.disconnect();old.node.port.close?.()
   old.worker?.terminate()
  }
  monitor?.reset()
  if(health)health.hidden=true
 }
 if(timing)timing.onchange=()=>{
  if(!timing.disabled&&player&&Number(timing.value)!==player.ms){
   dispose()
   report('Timing changed. Play restarts the patch from its saved controls.')
  }
  if(!timing.disabled)monitor?.reset(Number(timing.value)||0)
 }
 async function publish(id){
  const target=player,source=get(),rack=structuredClone(source),modules={}
  for(let i=0;i<rack.nodes.length;i++){
   const q=source.nodes[i].p
   if(q.id==='marbles'){const event=liveMarbles(q).marblesTake;if(event)rack.nodes[i].p.marblesTake=event}
   if(q.id==='plaits'){
    const live=livePlaits(q),travel=live.plaitsTravel
    if(live.extras!==q.extras)rack.nodes[i].p.extras=live.extras
    if(travel)rack.nodes[i].p.plaitsTravel=travel
   }
   if(q.id==='peaks'){
    const mask=peaksLive(q).peaksGPIO
    if(mask)rack.nodes[i].p.peaksGPIO=mask
   }
   if(q.id==='beads'){
    const live=beadsLive(q)
    if(live!==q)rack.nodes[i].p.beadsMediaEvent=live.beadsMediaEvent
   }
   if(q.id==='warps'){
    const pin=warpsLive(q).warpsForce
    if(pin)rack.nodes[i].p.warpsForce=pin
   }
   if(q.id==='elements'&&elementsLive(q).elementsPress)rack.nodes[i].p.elementsPress=true
   if(q.id==='tides'){
    const live=tideLive(q)
    if(live.tidesCapture)rack.nodes[i].p.tidesCapture=true
    if(live.tidesKeys)rack.nodes[i].p.tidesKeys=live.tidesKeys
   }
  }
  const loads=new Map()
  // Request unrelated engines concurrently. Marbles and Rings share their
  // module on disk, but each instance keeps its own WebAssembly memory.
  for(const {p} of rack.nodes){
   const path=modulePath(p.id)
   if(!path||sent.has(p.id)||loads.has(p.id))continue
   if(!files.has(path))files.set(path,fetch(path).then(async r=>{
    if(!r.ok)throw Error('Could not load '+p.id)
    return WebAssembly.compile(await r.arrayBuffer())
   }).catch(e=>{files.delete(path);throw e}))
   loads.set(p.id,files.get(path))
  }
  try{
   await Promise.all([...loads].map(async([key,file])=>{modules[key]=await file}))
  }catch(e){
   // An obsolete fetch failure cannot stop a later, healthy rack.
   if(id!==serial||target!==player)return
   pending.length=0
   throw e
  }
  if(serial!==id||!player)return
  const actions=pending.splice(0).filter(a=>rack.nodes.some(n=>n.key===a.key&&n.p.id===a.id))
  const update={modules,rack,serial:id}
  if(actions.length)update.actions=actions.map(a=>a.data)
  // The probe and its new patch reach the render thread atomically.
  // Slower WASM loads and superseded requests never install the new token.
  if(portrait?.x&&(waiting||!layout))update.portrait=portrait
  message(update)
  waiting=false
  if(!sameLayout(layout,rack))floor=id
  layout=rack
  for(const key of Object.keys(modules))sent.add(key)
  posted=id
 }
 function sync(){
  refreshTaps()
  if(!player)return
  // No buffered samples of an old patch should be heard after a pause
  // with edits. An unedited pause preserves the page cursor and voices.
  if(player.ms&&context.state==='suspended'&&!play.disabled){
   dispose()
   report('Patch edited while paused. Play starts the updated patch from the beginning.')
   return
  }
  const id=++serial
  if(!sameLayout(layout,get()))floor=id
  cancelAnimationFrame(raf)
  raf=requestAnimationFrame(()=>publish(id).catch(e=>{if(id===serial)report(e.message)}))
 }
 function status(d){
  if(!health)return
  health.hidden=false
  const reserve=d.reserveMs?' · Auto '+d.reserveMs+' ms':''
  health.textContent=(d.buffer==='refill'?'Refilling':'Buffered')+reserve+(d.gaps?' · '+d.gaps+(d.gaps===1?' gap':' gaps')+' · '+(d.lost/48).toFixed(1)+' ms':'')
  health.classList.toggle('interrupted',!!d.gaps)
 }
 async function connect(ms){
  report('Loading instruments…')
  await context.audioWorklet.addModule(ms?'./rack-buffer-worklet.js':'./rack-worklet.js')
  const node=new AudioWorkletNode(context,ms?'dapres-rack-buffer':'dapres-rack',
    {numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]})
  const current=player={node,control:node.port,worker:null,ms}
  monitor?.reset(ms)
  current.clock=displayClock(context,(d,more)=>{
   if(d.marblesTakes&&player===current&&d.serial>=floor&&d.serial<=posted){const nodes=get().nodes;d.marblesTakes.forEach((m,i)=>{if(m)readMarbles(nodes[i]?.p,m)})}
   if(player!==current||d.serial<floor||d.serial>posted)return false
   paint(d,more)
  },undefined,undefined,monitor?.observe,true)
  function failed(reason){
   if(player!==current)return
   dispose()
   context.suspend().then(transport,transport)
   report(reason||'Audio stopped. Press Play to restart.')
  }
  node.onprocessorerror=()=>failed()
  node.port.onmessage=({data:d})=>{
   if(player!==current)return
   if(d.error){report(d.error);return}
   if(d.buffer){status(d);return}
   if(d.serial>=floor&&d.serial<=posted)current.clock.receive(d)
  }
  if(ms){
   const worker=current.control=current.worker=new Worker(new URL('./rack-buffer-worker.js',import.meta.url),{type:'module'})
   const {port1,port2}=new MessageChannel()
   worker.onmessage=({data})=>{if(data.error)failed(data.error)}
   worker.onerror=worker.onmessageerror=()=>failed('Buffer unavailable. Select Direct and press Play.')
   node.port.postMessage({stream:port1,ms,inspect:true},[port1])
   worker.postMessage({stream:port2,ms},[port2])
   if(health){
    health.hidden=false;health.textContent='Filling…';health.classList.remove('interrupted')
   }
  }
  if(study?.key)message({study})
  volumeChange()
  node.connect(context.destination)
 }
 async function start(){
  if(play.disabled)return
  play.disabled=true;transport()
  try{
   if(!context){
    context=new AudioContext({sampleRate:48000,latencyHint:'interactive'})
    context.onstatechange=()=>{
     if(context.state==='running')player?.clock.resumed()
     transport()
    }
   }
   await context.resume()
   if(!player)await connect(Number(timing?.value)||0)
   await publish(++serial)
   if(player&&posted)report('Live · Select an output and an input.')
  }catch(e){
   dispose()
   if(context?.state==='running')await context.suspend()
   report(e.message||'Audio unavailable.')
  }finally{play.disabled=false;transport()}
 }
 async function pause(){
  if(context?.state!=='running')return
  await context.suspend()
  transport();report('Paused · Patch retained.')
 }
 play.onclick=async()=>context?.state==='running'?pause():start()
 async function action(key,data){
  const n=get().nodes.find(n=>n.key===key)
  if(!n)return
  if(!player||context.state!=='running'||posted!==serial||!posted){
   pending.push({key,id:n.p.id,data})
   if(!player||context.state!=='running')await start()
  }else message(data)
 }
 return {sync,pause,probe,study:(key,token)=>{study={key,token};message({study})},playing:()=>context?.state==='running',
  grid:(key,event)=>event.action?action(key,{key,gridButton:event}):Promise.resolve(),
  edge:(key,command)=>action(key,{key,edgeCommand:command}),
  strike:key=>action(key,{strike:key})
 }
}
