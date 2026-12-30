// D’APRÈS · Render a fresh start of the programmed Rack, including feedback.
// No live instruments, external inputs, manual strikes or audio files.
import {RackEngine} from './rack-engine.js'
import {Listener} from './listening.js'
import {readRack} from './rack-state.js'
import {modulePath,isCore} from './catalog.js'

const sampleRate=48000,block=48
const signatures={
 plaits:'plaitsInputs',braids:'braidsInputs',elements:'elementsPins',
 clouds:'cloudsPins',beads:'beadsPorts',warps:'warpsPorts',peaks:'peaksConfig',
 grids:'gridInputs',branches:'branchesTrace',edges:'edgesPins',stages:'stagePorts',
 frames:'framesPins',streams:'streamsPins',yarns:'yarnsInit',tides:'tidesPorts',
 tides2:'tidesProbe',rings:'noteInput',marbles:'clockScan'
}

// The caller can provide only patch data. Paths and supported entry points
// come from the same local catalog as the worklet. Shared files compile once.
async function load(path,signal){
 const url=new URL(path,import.meta.url)
 const res=await fetch(url,{mode:'same-origin',redirect:'error',signal})
 if(!res.ok)throw Error('Could not load '+path)
 const bytes=await res.arrayBuffer()
 signal?.throwIfAborted()
 const mod=await WebAssembly.compile(bytes)
 if(WebAssembly.Module.imports(mod).length)throw Error('Unexpected imports in '+path)
 return mod
}
export async function instruments(rack,signal){
 const programs=new Map(),modules={}
 for(const {p:{id}} of rack.nodes){
  const path=modulePath(id)
  if(!path){modules[id]=null;continue}
  if(!signatures[id])throw Error('Unsupported instrument '+id)
  if(!programs.has(path))programs.set(path,load(path,signal))
 }
 await Promise.all(programs.values())
 signal?.throwIfAborted()
 for(const {p:{id}} of rack.nodes){
  if(id in modules)continue
  const mod=await programs.get(modulePath(id))
  const api=new Map(WebAssembly.Module.exports(mod).map(e=>[e.name,e.kind]))
  const functions=['init','_initialize',signatures[id],isCore(id)?'render':'run']
  if(api.get('memory')!=='memory'||functions.some(key=>api.get(key)!=='function'))
   throw Error('Unexpected firmware for '+id)
  modules[id]=mod
 }
 return modules
}

export function wav24(frames){
 const bytes=frames*6
 const buffer=new ArrayBuffer(44+bytes),v=new DataView(buffer)
 const u32=(p,x)=>v.setUint32(p,x,true),u16=(p,x)=>v.setUint16(p,x,true)
 const label=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i))}
 label(0,'RIFF');u32(4,bytes+36);label(8,'WAVEfmt ')
 u32(16,16);u16(20,1);u16(22,2);u32(24,sampleRate);u32(28,sampleRate*6)
 u16(32,6);u16(34,24);label(36,'data');u32(40,bytes)
 return new Uint8Array(buffer)
}

// Signed PCM, nearest code with symmetric half-step rounding. The positive
// rail is one code below +1. No normalization, dither or extra fade.
export function pcm24(x){
 const n=Math.round(Math.abs(x)*8388608)
 return x<0?-Math.min(n,8388608):Math.min(n,8388607)
}
export function put(bytes,at,x){
 const n=pcm24(x)
 bytes[at]=n;bytes[at+1]=n>>8;bytes[at+2]=n>>16
}
const output=x=>Math.fround(Math.min(1,Math.max(-1,x)))
const yieldTurn=()=>new Promise(resolve=>setTimeout(resolve,0))

export async function renderRack({rack:input,seconds,volume=.4},progress=()=>{},signal){
 if(!Number.isFinite(seconds)||seconds<1||seconds>60)throw Error('Choose 1 to 60 seconds.')
 if(!Number.isFinite(volume))throw Error('Invalid output volume.')
 volume=Math.min(1,Math.max(0,volume))
 signal?.throwIfAborted()
 const rack=readRack(input),total=Math.round(seconds*sampleRate)
 let frames=0
 const report=phase=>progress({phase,frames,total,progress:frames/total})
 report('loading')
 const modules=await instruments(rack,signal)
 signal?.throwIfAborted()
 const graph=new RackEngine()
 graph.update(rack.nodes,rack.edges,modules)
 for(const s of graph.nodes.values())if(s.circuit)s.circuit.recordHistory=false
 const source=graph.nodes.get(rack.listen),listener=new Listener()
 const bytes=wav24(total)
 let gain=0,peak=0,power=0,clipped=0,at=44
 report('rendering')
 // Yield by elapsed host time. One dense graph can cost much more than
 // a lone oscillator. Scheduling has no influence on the sample clock.
 let last=performance.now(),lastProgress=last
 while(frames<total){
  signal?.throwIfAborted()
  graph.block()
  const sink=listener.process(source)
  const n=Math.min(block,total-frames)
  for(let k=0;k<n;k++){
   // Mirror RackWorklet.process() through its Float32 output boundary.
   gain+=.003*(volume-gain)
   const a=(sink.left[k]||0)*gain,b=(sink.right[k]||0)*gain
   const l=output(a),r=output(b)
   clipped+=Number(Math.abs(a)>1)+Number(Math.abs(b)>1)
   peak=Math.max(peak,Math.abs(l),Math.abs(r))
   power+=l*l+r*r
   put(bytes,at,l);put(bytes,at+3,r);at+=6
  }
  frames+=n
  if(frames===total)break
  if((frames/block)%8===0){
   const now=performance.now()
   if(now-last>=20){
    if(now-lastProgress>=80){report('rendering');lastProgress=now}
    await yieldTurn()
    last=performance.now()
   }
  }
 }
 report('rendering')
 signal?.throwIfAborted()
 return {wav:bytes.buffer,frames,sampleRate,peak,rms:Math.sqrt(power/(frames*2)),clipped}
}
