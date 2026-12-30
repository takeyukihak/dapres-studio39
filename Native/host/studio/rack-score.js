// A performance from rest. Keep the 48 kHz stereo audition of every module,
// plus min, max and their first sample addresses on every voltage lane.
// None of the audio is derived from the display data.
import {readRack,name,pad} from './rack-state.js'
import {rackPorts} from './rack-ports.js'
import {RackEngine} from './rack-engine.js'
import {Listener} from './listening.js'
import {instruments,wav24,put} from './rack-render.js'
export const lengths=[1,2,4,8]
const sample=x=>Math.min(1,Math.max(-1,x))
function lane(port,ms){
 return {id:+port.id,label:port.label,source:port.slot==null?'Studio':'Panel',
  range:new Float64Array(ms*2),offset:new Uint8Array(ms*2),peak:0,at:0}
}
function capture(g,key,out,b){
 let lo=Infinity,hi=-Infinity,L=0,H=0
 for(let k=0;k<48;k++){
  const v=g.read(key,out.id,k)
  if(v<lo){lo=v;L=k}
  if(v>hi){hi=v;H=k}
 }
 const j=b*2
 out.range[j]=lo;out.range[j+1]=hi;out.offset[j]=L;out.offset[j+1]=H
 const a=Math.abs(lo),z=Math.abs(hi),p=Math.max(a,z)
 if(p>out.peak){out.peak=p;out.at=b*48+(a>z?L:a<z?H:Math.min(L,H))}
}
function makeTrack(node,i,n){
 const ports=rackPorts(node.p).outputs.filter(p=>Number.isInteger(+p.id))
 return {id:node.p.id,key:node.key,label:pad(i+1)+'  '+name(node.p.id),
   left:new Float32Array(n),right:new Float32Array(n),peak:0,at:0,
   jacks:ports.map(p=>lane(p,n/48))}
}
export async function renderScore({rack:data,volume,seconds},report=()=>{},signal){
 if(!lengths.includes(seconds))throw Error('Choose a score length.')
 if(!Number.isFinite(volume)||volume<0||volume>1)throw Error('Check the monitor level.')
 const rack=readRack(data),n=seconds*48000,ms=n/48
 signal?.throwIfAborted();report(0)
 const modules=await instruments(rack,signal),graph=new RackEngine()
 graph.update(rack.nodes,rack.edges,modules)
 const tracks=rack.nodes.map((node,i)=>makeTrack(node,i,n))
 const engines=tracks.map(t=>graph.nodes.get(t.key))
 const listeners=tracks.map(()=>new Listener())
 for(const s of engines)if(s.circuit)s.circuit.recordHistory=false
 const gains=new Float64Array(48)
 let gain=0,clock=performance.now()
 for(let b=0;b<ms;b++){
  signal?.throwIfAborted()
  graph.block()
  for(let k=0;k<48;k++)gains[k]=gain+=.003*(volume-gain)
  for(let j=0;j<tracks.length;j++){
   const track=tracks[j],s=listeners[j].process(engines[j])
   for(let k=0;k<48;k++){
    const i=b*48+k
    track.left[i]=sample((s.left[k]||0)*gains[k])
    track.right[i]=sample((s.right[k]||0)*gains[k])
    const v=Math.max(Math.abs(track.left[i]),Math.abs(track.right[i]))
    if(v>track.peak){track.at=i;track.peak=v}
   }
   for(const jack of track.jacks)capture(graph,track.key,jack,b)
  }
  if(b%16===15&&performance.now()-clock>=64){
   report((b+1)/ms)
   await new Promise(done=>setTimeout(done,0))
   clock=performance.now()
  }
 }
 signal?.throwIfAborted()
 report(1)
 return {tracks,n,listen:rack.listen,volume}
}
export function scoreBuffers(score){
 const out=[]
 for(const t of score.tracks){
  out.push(t.left.buffer,t.right.buffer)
  for(const q of t.jacks)out.push(q.range.buffer,q.offset.buffer)
 }
 return out
}
export function scoreWave(t){
 const bytes=wav24(t.left.length)
 for(let i=0;i<t.left.length;i++){
  put(bytes,44+6*i,t.left[i]);put(bytes,47+6*i,t.right[i])
 }
 return bytes
}
export function scoreCSV(t){
 const lines=['instance,instrument,lane,output,source,ms,min_sample,min_v,max_sample,max_v']
 for(const out of t.jacks){
  const prefix=[t.key,t.id,out.id,'"'+out.label.replaceAll('"','""')+'"',out.source].join(',')+','
  for(let j=0;j<out.range.length;j+=2){
   const first=j*24
   lines.push(prefix+[j/2,first+out.offset[j],out.range[j],first+out.offset[j+1],out.range[j+1]].join(','))
  }
 }
 return lines.join('\n')+'\n'
}
// One shared colour-independent stereo measure. Keep both channels in the
// picture even for a perfectly phase-opposed pair.
export function silhouettes(track,width){
 const n=track.left.length,size=Math.min(width,n),out=new Float32Array(size*2)
 for(let x=0;x<size;x++){
  let lo=0,hi=0
  const end=Math.floor((x+1)*n/size)
  for(let i=Math.floor(x*n/size);i<end;i++){
   const l=track.left[i],r=track.right[i]
   lo=Math.min(lo,l,r);hi=Math.max(hi,l,r)
  }
  out[x*2]=lo;out[x*2+1]=hi
 }
 return out
}
