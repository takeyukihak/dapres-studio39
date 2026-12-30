// Re-drive one Rings with the simultaneous signals measured at its own
// input jacks. Never align outputs independently or fit an output gain.
import {Instrument} from './engine.js'
import {makePair,readRack} from './rack-state.js'
import {RackEngine} from './rack-engine.js'
export const columns='sample,t2_v,x2_v,strum_v,pitch_v,odd_v,even_v'
const check=(ok,message)=>{if(!ok)throw Error(message)}
const decimal=/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]{1,3})?$/
export function decode(text,rate,phase){
 check([48000,96000,192000].includes(rate),'Unsupported rate.')
 const step=rate/48000
 check(Number.isInteger(phase)&&phase>=0&&phase<step,'Select a valid clock phase.')
 check(typeof text==='string'&&text.length<=32000000,'Choose a CSV up to 32 MB.')
 const lines=text.trim().split(/\r?\n/),count=lines.length-1
 check(lines[0]===columns,'Expected '+columns)
 check(count>=rate/1000&&count<=2*rate&&count%(rate/1000)===0,'Choose 1–2000 complete milliseconds.')
 const n=count/step,a=Array.from({length:6},()=>new Float64Array(n))
 for(let i=0;i<count;i++){
  const v=lines[i+1].split(',')
  check(v.length===7&&v[0].trim()===String(i),'Check column count or sample number on line '+(i+2)+'.')
  for(let j=0;j<6;j++){
   const s=v[j+1].trim(),x=Number(s)
   check(decimal.test(s)&&Number.isFinite(x)&&Math.abs(x)<=24,'Expected a voltage within ±24 V on line '+(i+2)+'.')
   if(i%step===phase)a[j][(i-phase)/step]=x
  }
 }
 return {n,a,rate,phase}
}
// The bench assumes both outputs used and an unpatched excitation input.
// Keep the requested resonator, panel controls, note, tuning and voicing.
export function benchProfile(raw,probe){
 const p=readRack({version:1,nodes:[{key:'n1',p:raw}],edges:[],listen:'n1'}).nodes[0].p
 check(p.id==='rings','Select a Rings receiver.')
 check(probe===1||probe===2,'Choose Firmware ADC or Jack probe.')
 p.original=true;p.extras[1]=0;p.extras[5]=1;p.extras[10]=probe
 p.extras[2]=1;p.extras[3]=1
 p.ring.input.fill(null)
 return p
}
export function generated(p,mod,ratio,ms=620){
 const rack=makePair('marbles','rings')
 rack.nodes[0].p.original=true;rack.nodes[1].p=structuredClone(p)
 rack.edges[0].amount=ratio
 const g=new RackEngine()
 g.update(rack.nodes,rack.edges,{marbles:mod,rings:mod})
 const n=ms*48,a=Array.from({length:6},()=>new Float64Array(n))
 for(let b=0;b<n;b+=48){
  g.block()
  const s=g.nodes.get('n2')
  a[2].set(s.ringsStrum,b);a[3].set(s.ringsPitch,b)
  for(let k=0;k<48;k++){
   a[0][b+k]=g.read('n1',5,k);a[1][b+k]=g.read('n1',1,k)
   a[4][b+k]=g.read('n2',1,k);a[5][b+k]=g.read('n2',2,k)
  }
 }
 return {n,a,rate:48000,phase:0}
}
function edges(seq){
 const up=[]
 // A high first sample has no recorded low predecessor. Keep the
 // actual voltage for the cold model, but never invent a measured rise.
 let high=seq[0]>=.5
 for(let k=0;k<seq.length;k++){
  const on=seq[k]>=(high?.5:1)
  if(on&&!high)up.push(k)
  high=on
 }
 return up
}
export function errors(a,b){
 let power=0,pk=0,at=-1,first=-1,count=0,input=0,model=0,sum=0
 for(let i=0;i<a.length;i++){
  const v=a[i]-b[i]
  check(Number.isFinite(v),'Non-finite modeled sample.')
  if(v){if(first<0)first=i;count++}
  power+=v*v;sum+=v;input+=a[i]*a[i];model+=b[i]*b[i]
  if(Math.abs(v)>pk){pk=Math.abs(v);at=i}
 }
 return {rms:Math.sqrt(power/a.length),peak:pk,at,first,count,bias:sum/a.length,
  input:Math.sqrt(input/a.length),model:Math.sqrt(model/a.length)}
}
export function replay(p,mod,record,ratio){
 check(Number.isFinite(ratio)&&Math.abs(ratio)<=2,'Check the X2 gain.')
 const {n,a,rate,phase}=record
 const unit=new Instrument(structuredClone(p),mod)
 unit.ringsStrum=new Float32Array(48);unit.ringsPitch=new Float32Array(48);unit.forced=false
 const odd=new Float32Array(n),even=new Float32Array(n),fires=[]
 for(let b=0;b<n;b+=48){
  unit.ringsStrum.set(a[2].subarray(b,b+48));unit.ringsPitch.set(a[3].subarray(b,b+48))
  unit.block()
  odd.set(unit.ringsOutputs.subarray(0,48),b);even.set(unit.ringsOutputs.subarray(48),b)
  for(let k=0;k<48;k++)if(unit.strums[k])fires.push(b+k)
 }
 // Wiring residuals use the submitted gain. The DSP receives STRUM and
 // V/oct themselves so an error in the source estimate cannot retune it.
 const pairs=[[a[2],a[0]],[a[3],a[1].map(v=>v*ratio)],[a[4],odd],[a[5],even]]
 return {n,a,rate,phase,...(record.wave?{wave:record.wave}:{}),ratio,odd,even,stats:pairs.map(([obs,expected])=>errors(obs,expected)),
  t2:edges(a[0]),gate:edges(a[2]),fires,profile:p,
  initialGateUnknown:['T2','STRUM'].filter((_,i)=>a[2*i][0]>=.5)}
}
export function residualCSV(out){
 const {a,n,rate,phase,odd,even,ratio}=out
 const lines=['frame48,record_sample,strum_minus_t2_v,pitch_minus_scaled_x2_v,model_odd_v,model_even_v,odd_residual_v,even_residual_v']
 for(let i=0;i<n;i++)lines.push([i,(out.wave?.firstSample??phase)+i*(rate/48000),a[2][i]-a[0][i],a[3][i]-ratio*a[1][i],odd[i],even[i],a[4][i]-odd[i],a[5][i]-even[i]].join(','))
 return lines.join('\n')+'\n'
}
