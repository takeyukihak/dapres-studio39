// D’APRÈS · Difference. Two independent cold starts. No changes to the
// running graph, its memory, its clock, its MIDI state or its patch.
import {readRack,name,pad} from './rack-state.js'
import {rackPorts} from './rack-ports.js'
import {RackEngine} from './rack-engine.js'
import {Listener} from './listening.js'
import {instruments,wav24,put} from './rack-render.js'

export const lengths=[.25,1,2,4]
export const bins=400
const later=()=>new Promise(resolve=>setTimeout(resolve,0))
const lane=(key,label,out,unit)=>({key,label,out,unit,first:-1,last:-1,count:0,peak:0,power:0,at:-1,a:0,b:0})
export function comparison(job){
 const a=readRack(job.rack),b=readRack(job.rack)
 const index=a.nodes.findIndex(n=>n.key===job.key)
 if(index<0)throw Error('Select an instrument.')
 const x=a.nodes[index],y=b.nodes[index]
 if(!lengths.includes(job.seconds))throw Error('Invalid comparison length.')
 if(!Number.isFinite(job.volume)||job.volume<0||job.volume>1)throw Error('Invalid listening level.')
 if(job.kind==='delay'){
  if(!y.strumLag||!b.edges.some(e=>e.to===y.key&&e.input==='strum'))throw Error('Choose a delayed STRUM input.')
  delete x.strumLag
 }else if(job.kind==='extension'){
  x.p.original=true;y.p.original=false
 }else throw Error('Choose one comparison.')
 // Never schedule the two sides from separately changing user settings.
 return [a,b]
}
function build(r,modules){
 const g=new RackEngine()
 g.update(r.nodes,r.edges,modules)
 for(const s of g.nodes.values())if(s.circuit)s.circuit.recordHistory=false
 return g
}
const monitor=(x,gain)=>Math.min(1,Math.max(-1,(x||0)*gain))
function measure(row,k,a,b,pixels,offset,n){
 const d=b-a
 if(d===0)return
 if(!Number.isFinite(d))throw Error('Invalid sample at '+row.label)
 if(row.first<0){row.first=k;row.a=a;row.b=b}
 row.last=k;row.count++
 const m=Math.abs(d)
 row.power+=d*d
 if(m>row.peak){row.peak=m;row.at=k}
 const col=offset+Math.floor(k*bins/n)*2+(d>0?1:0)
 if(m>pixels[col])pixels[col]=m
}
function routes(rack){
 const sink=rack.nodes.find(n=>n.key===rack.listen)
 const result=['L','R'].map((ch,i)=>lane(sink.key,'Listen '+ch,-1-i,'FS'))
 for(const [i,node] of rack.nodes.entries()){
  const label=pad(i+1)+' '+name(node.p.id)+'   /   '
  for(const port of rackPorts(node.p).outputs){
   // Voltage outputs only. Serial messages may change the receiver,
   // but are never converted to or displayed as a voltage.
   if(!Number.isInteger(+port.id))continue
   result.push({...lane(node.key,label+port.label,+port.id,'V'),source:port.slot==null?'Studio':'Panel'})
  }
 }
 return result
}
export async function compareRack(job,progress=()=>{},signal){
 const [a,b]=comparison(job),n=Math.round(job.seconds*48000)
 const rows=routes(a),samples=new Float32Array(4*n)
 const pixels=new Float64Array(rows.length*bins*2)
 signal?.throwIfAborted()
 progress(0)
 const mods=await instruments(a,signal)
 const A=build(a,mods),B=build(b,mods),x=A.nodes.get(a.listen),y=B.nodes.get(b.listen)
 const listenerA=new Listener(),listenerB=new Listener()
 let gain=0,clock=performance.now()
 for(let base=0;base<n;base+=48){
  signal?.throwIfAborted()
  A.block();B.block()
  const l=listenerA.process(x),r=listenerB.process(y)
  for(let t=0;t<48;t++){
   const k=base+t
   gain+=.003*(job.volume-gain)
   // Same listening gain and Float32 boundary as the live worklet.
   samples[k]=monitor(l.left[t],gain);samples[n+k]=monitor(l.right[t],gain)
   samples[n*2+k]=monitor(r.left[t],gain);samples[n*3+k]=monitor(r.right[t],gain)
   measure(rows[0],k,samples[k],samples[n*2+k],pixels,0,n)
   measure(rows[1],k,samples[n+k],samples[n*3+k],pixels,bins*2,n)
  }
  for(let j=2;j<rows.length;j++){
   const row=rows[j],key=row.key,ch=row.out
   for(let t=0;t<48;t++)measure(row,base+t,A.read(key,ch,t),B.read(key,ch,t),pixels,j*bins*2,n)
  }
  if(base%384===0&&performance.now()-clock>64){
   progress((base+48)/n)
   await later()
   clock=performance.now()
  }
 }
 for(const row of rows){
  row.rms=Math.sqrt(row.power/n)
  delete row.power
 }
 signal?.throwIfAborted()
 progress(1)
 return {rows,samples,pixels,n}
}
// Equal headroom on all three auditions. A difference of opposite
// full-scale inputs fits without clipping. No automatic normalization.
export function audition({samples,n},version){
 if(![0,1,2].includes(version)||!Number.isInteger(n)||n<1||samples.length!==4*n)throw Error('Invalid audition.')
 const bytes=wav24(n)
 for(let j=0;j<2;j++)for(let i=0;i<n;i++){
  const k=i+j*n
  const a=samples[k],b=samples[2*n+k]
  put(bytes,44+6*i+j*3,.5*(version===0?a:version===1?b:b-a))
 }
 return bytes
}
export function differenceCSV({rows,n}){
 const columns='instance,output,lane,unit,rate,frames,first_sample,last_sample,changed_samples,a_at_first,b_at_first,peak_sample,peak_abs_difference,rms_difference,source'
 return [columns,...rows.map(r=>[r.key,'"'+r.label.replaceAll('"','""')+'"',r.out<0?'':r.out,r.unit,48000,n,
   r.first<0?'':r.first,r.last<0?'':r.last,r.count,r.count?r.a:'',r.count?r.b:'',r.at<0?'':r.at,r.peak,r.rms,r.source||'Listen'].join(','))].join('\n')+'\n'
}
