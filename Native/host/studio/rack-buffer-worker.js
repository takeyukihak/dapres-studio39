import {makeRackProcessor} from './rack-machine.js'
import {pageFrames,pages,AUTO,maxReserve} from './rack-buffer.js'

// Fixed sizes use 4, 8 or 20 buffers. Auto uses 8, 16 or 32. A returned buffer is
// permission to advance the graph by one page. No timers and no busy wait.
const bytes=2*pageFrames*Float32Array.BYTES_PER_ELEMENT
export function startRenderer(host){
 let stream,started=false,failed=false,total,number=0,ack,meter
 function fail(e){
  if(failed)return
  failed=true
  host.postMessage({error:e?.message||'Rack worker stopped.'})
 }
 const Rack=makeRackProcessor(class{
  constructor(){
   this.port={postMessage:d=>{
    if(d.error)fail(Error(d.error))
    else if(d.delayed)ack=d
    else if(d.scope)meter={...d,values:d.values.slice()}
   }}
  }
 })
 const rack=new Rack()
 // Each source is already Float32, DC blocked, and limited to ±0.58.
 // Unity here preserves the exact values for the playback-side fader.
 rack.gain=1;rack.volume=1
 function render(block){
  if(failed)return
  try{
   if(block.byteLength!==bytes)throw Error('Incomplete stereo buffer.')
   const left=new Float32Array(block,0,pageFrames),right=new Float32Array(block,bytes/2,pageFrames)
   const lastScope=rack.scope
   ack=meter=null
   rack.process([],[[left,right]])
   // Cable maxima are copied in postMessage above, before the rack
   // clears them. The other arrays stay valid until the next page.

   if(!failed)stream.postMessage({number:number++,left,right,ack,meter,restart:rack.scope!==lastScope},[block])
  }catch(e){fail(e)}
 }
 host.onmessage=({data})=>{
  if(failed)return
  try{
   if(data.stream){
    if(stream)throw Error('Already connected.')
    total=pages(data.ms);stream=data.stream
    stream.onmessage=e=>{
     if(failed)return
     const d=e.data
     if(d instanceof ArrayBuffer){render(d);return}
     if(data.ms!==AUTO||!started||d?.reserve!==2*total||d.reserve>maxReserve){
      fail(Error('Unexpected buffer reserve request.'));return
     }
     // Requests and returned buffers share the same ordered port. New
     // pages always continue the graph from the last rendered sample.
     const added=total
     total=d.reserve
     for(let j=0;j<added&&!failed;j++)render(new ArrayBuffer(bytes))
    }
    return
   }
   if(Number.isFinite(data.volume))throw Error('Volume belongs to the playback thread.')
   rack.port.onmessage({data})
   if(!started&&data.rack){
    if(!stream)throw Error('Rack stream missing.')
    started=true
    for(let i=0;i<total&&!failed;i++)render(new ArrayBuffer(bytes))
   }
  }catch(e){fail(e)}
 }
}
if(typeof self!=='undefined'&&typeof document==='undefined')startRenderer(self)
