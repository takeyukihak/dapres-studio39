// Component-value models of the three Mutable Instruments mixers.
// Jack values are volts. See mix-notes.txt for derivations and limits.
import {loaded,loadSpec,timingSpec} from './mix-load.js'
const names=['I','II','III','IV']
const signals=()=>names.map((n,i)=>['In '+n,i<2?'Left':'Right'])
const cvInputs=()=>signals().concat(names.map(n=>['CV '+n,'Open']))
const outputs=()=>names.map(n=>'Out '+n)
const bank=(base,label,def,options)=>names.map((n,i)=>[base+i,label+' '+n,def,options])
const vec=()=>new Float64Array(4)
const clip=x=>Math.max(-10.5,Math.min(10.5,x))
const fs=48000
// Integrate a single RC pole over a linearly interpolated input sample.
function pole(us){
 const t=us*1e-6*fs, a=Math.exp(-1/t), b=t*(1-a)
 const last=vec(), y=vec()
 return (i,x,ramp)=>{
  // Exact first-order hold references the previous input. Zero retains
  // the older response for settings saved with Studio 18.
  y[i]=x+a*(y[i]-(ramp?last[i]:x))-b*(x-last[i])
  last[i]=x
  return y[i]
 }
}
const load10=k=>.1*k*(1-k)
const blinds={
 labels:'Gain I,Gain II,Gain III,Gain IV,Polarity wave',
 values:[.76,.32,.85,.61,.46],modes:'Bipolar',
 description:'Unplug a signal for a +5 V source. Each CV depth reverses below centre. Polarity wave rotates a bipolar control through four channels in tempo.',
 controlStart:4,inputs:cvInputs(),outputs:outputs(),monitor:[1,3],patched:[0,1,0,1],
 spec:[...bank(0,'CV depth',1),[4,'Wave period',2,'1 beat|2 beats|4 beats|8 beats|16 beats'],[5,'Direction',0,'Forward|Reverse'],loadSpec,timingSpec],
 create(){
  const control=pole(4.7),sum=pole(66.5*.047),bias=vec()
  const gainPeak=new Float64Array(8)
  let phase=0,frame=0
  return {gainPeak,tick(p,io){
   if(frame===0)gainPeak.fill(0)
   if(++frame===48)frame=0
   const load=loaded(p,402)
   const {v,extras:e}=p
   const x=io.extension
   phase+=(p.bpm||120)/(60*fs*(1<<e[4]))
   phase-=Math.floor(phase)
   const theta=phase*2*Math.PI
   const a=x?Math.cos(theta)*5*x:0,b=x?Math.sin(theta)*5*x*(e[5]?-1:1):0
   let carry=0
   for(let i=0;i<4;i++){
    // Only the panel and static CV contribution can be held. The wave,
    // both poles and the VCA continue at full audio rate.
    if(!io.hold){
     const k=v[i], t=e[i], cv=io.connected[4+i]?io.input[4+i]:0
     bias[i]=10*k/(1+load10(k))-1000/205+cv*(2*t-1)/(1+load10(t))
    }
    const w=i===0?a:i===1?b:i===2?-a:-b
    const u=control(i,clip(bias[i]+w),e[10])
    const signal=io.connected[i]?io.input[i]:5
    // Equal control voltages on the reference and multiplier V2164 cells.
    const ratio=Math.max(0,1+signal/10)
    const wet=clip(u*ratio*4.30/33.2)
    const y=sum(i,clip(carry+66.5*(wet/4.30-u/33.2)),e[10])
    io.info[i]=u*6.65/33.2
    const gain=io.info[i]
    if(gain>gainPeak[i*2])gainPeak[i*2]=gain
    if(-gain>gainPeak[i*2+1])gainPeak[i*2+1]=-gain
    io.out[i]=io.patched[i]?y*load:y
    carry=io.patched[i]?0:y*(4.30/4.302)
   }
  }}
 }
}
const shades={
 labels:'Gain I,Gain II,Gain III,Null target,Null',
 values:[.76,.3,.85,.5,.2],modes:'Bipolar|Positive',
 description:'Choose an attenuator or attenuverter per channel. Null moves the average gain of each cascaded mix toward a target. Centre cancels a common input at full depth.',
 inputs:[['In I','Left'],['In II','Right'],['In III','Left']],outputs:outputs().slice(0,3),monitor:[0,2],
 spec:[...bank(0,'Switch',0,'Follow mode|Bipolar|Positive').slice(0,3),
       ...bank(3,'Normal',1,'Open|+5 V|+10 V').slice(0,3),[6,'Board',0,'4.0|3.1'],loadSpec,timingSpec],
 create(){
  // R4 is inside the feedback loop. A loaded jack retains its gain
  // until the output amplifier runs out of swing. C4 sees the internal
  // amplifier voltage, which remains continuous across load changes.
  const gains=vec(),signals=vec(),last=vec(),op=vec()
  let previous=0,a=0,b=0
  const t=2.2e-6*fs,highA=Math.exp(-1/t),highB=t*(1-highA)
  return {tick(p,io){
   const {v,extras:e}=p
   const load=loaded(p,1000)
   if(load!==previous){
    const tau=t/load
    a=Math.exp(-1/tau);b=tau*(1-a);previous=load
   }
   let total=0,start=0
   for(let i=0;i<3;i++){
    const k=v[i], positive=e[i]===2||(!e[i]&&p.mode===1)
    const normal=io.connected[i]?0:e[i+3]
    const series=normal===1&&!e[6]?2:1
    signals[i]=io.connected[i]?io.input[i]:normal*5
    // Express the nominal +5 V normal in volts even on the resistor-fed board.
    gains[i]=(positive?k:2*k-1)*series/(series+load10(k))
    total+=gains[i]
    if(io.patched[i]||i===2){
     const correction=(2*v[3]-1-total/(i-start+1))*io.extension
     let carry=0
     for(let j=start;j<=i;j++){
      const g=gains[j]+correction
      io.info[j]=g
      const patched=io.patched[j],scale=patched?load:1
      const x=clip((carry+g*signals[j])/scale)
      op[j]=x+(patched?a:highA)*(op[j]-(e[10]?last[j]:x))-(patched?b:highB)*(x-last[j])
      last[j]=x
      carry=op[j]*scale
      io.out[j]=carry
     }
     total=0
     start=i+1
    }
   }
   io.info[3]=0
  }}
 }
}
// Isolate the optional moving-pot history from the earlier signal chain.
// The first bank always advances, so disabling the option restores its
// sample-exact state, including the tails of both post-VCA poles.
import {veilsSweep} from './veils-offset.js'
import {complementMask,complementVolts} from './complement.js'
function veilsPole(us){
 const t=us*1e-6*fs,a=Math.exp(-1/t),b=t*(1-a)
 const last=new Float64Array(8),y=new Float64Array(8)
 function run(j,x,ramp){
  y[j]=x+a*(y[j]-(ramp?last[j]:x))-b*(x-last[j])
  last[j]=x
  return y[j]
 }
 run.fork=()=>{last.copyWithin(4,0,4);y.copyWithin(4,0,4)}
 return run
}
const veils={
 labels:'Gain I,Gain II,Gain III,Gain IV,Headroom',
 values:[.72,.58,.43,.88,.4],modes:'11.0 · Slider|4.0 · Pot',
 description:'Response moves from linear to exponential. Offsets belong to the slider board only. Headroom scales each cascaded group to a shared gain budget while preserving its balance.',
 controlStart:4,inputs:cvInputs(),outputs:outputs(),monitor:[1,3],patched:[0,1,0,1],
 spec:[...bank(0,'Response',0),...bank(4,'Offset · 11.0',0),[8,'Gain budget',.5],loadSpec,timingSpec,
       [11,'Offset RC · 11.0',0,'Step|Moving wiper']],
 display(i,x,p){
  if(!p?.extras[11])return ''
  if(p.mode===1||p.original)return i===11?'Bypass':''
  if(i<4||i>7)return ''
  const r=50*x*(1-x)
  return Math.round(x*100)+'% · '+(12*r/(120+r)).toFixed(2)+' ms'
 },
 create(){
  const v4stage=pole(4.7),v11stage=veilsPole(4.99),sum=veilsPole(.51)
  const offsets=vec(),moving=vec(),last=vec().fill(-1),factor=vec(),target=vec(),gains=vec()
  const gainPeak=new Float64Array(8)
  let old=-1,frame=0,tracking=false,settled=false
  return {gainPeak,tick(p,io){
   if(frame===0)gainPeak.fill(0)
   if(++frame===48)frame=0
   const load=loaded(p,510)
   const {v,extras:e}=p, v4=p.mode===1, stage=v4?v4stage:v11stage
   const pot=v4?10:20, normal=v4?24:24.9, bottom=v4?.51:2
   // Hold gain coefficients only when CVs are stationary, the wipers
   // are at rest and the optional second bank is inactive. Refresh the
   // complete control state on the first sample of every block.
   const refresh=!io.hold||tracking||!settled
   if(refresh){
    settled=true
    const enable=!v4&&!p.original&&e[11]===1&&old===p.mode
    if(!enable)tracking=false
    else if(!tracking&&(last[0]!==e[4]||last[1]!==e[5]||last[2]!==e[6]||last[3]!==e[7])){
     moving.set(offsets);v11stage.fork();sum.fork();tracking=true
    }
    for(let i=0;i<4;i++){
     const off=v4?0:e[i+4]
     if(last[i]!==off){
      const r=50*off*(1-off),tau=100e-6*120*r/(120+r)
      factor[i]=tau>0?Math.exp(-1/(fs*tau)):0
      const next=10*off/(120+r)
      if(tracking)moving[i]=veilsSweep(moving[i],last[i],off,target[i],next)
      target[i]=next
      last[i]=off
     }else if(tracking)moving[i]=target[i]+factor[i]*(moving[i]-target[i])
     if(old!==p.mode)offsets[i]=target[i]
     offsets[i]=target[i]+factor[i]*(offsets[i]-target[i])
     if(offsets[i]!==target[i])settled=false
    }
   }
   const selected=tracking?4:0
   const pairs=p.complement===true&&!p.original?complementMask(io.connected,io.patched):0
   for(let bank=0;bank<=selected;bank+=4){
    const bias=bank?moving:offsets,emit=bank===selected
    let start=0,power=0
    for(let i=0;i<4;i++){
     if(refresh){
      const k=v[i],paired=pairs&(1<<i),patched=paired||io.connected[i+4]
      const cv=paired?complementVolts(io.input,io.patched,i):patched?io.input[4+i]:10
      const current=cv*k/(100+(patched?0:normal)+pot*k*(1-k))+bias[i]-2.5/20000
      const ratio=Math.max(0,current*49.9/2.5)
      const fraction=(bottom+10*(1-e[i]))/(bottom+10)
      const gain=Math.min(31.6227766017,fraction===1?ratio:Math.pow(ratio,1/fraction))
      gains[i]=gain
     }
     const gain=gains[i]
     power+=gain*gain
     if(io.patched[i]||i===3){
      const budget=.5+e[8]
      const trim=power>budget*budget?1+io.extension*(budget/Math.sqrt(power)-1):1
      let carry=0
      for(let j=start;j<=i;j++){
       const g=gains[j]*trim
       if(emit){
        io.info[j]=g
        if(g>gainPeak[2*j])gainPeak[2*j]=g
       }
       const local=stage(j+bank,clip((io.connected[j]?io.input[j]:0)*g),e[10])
       const y=sum(j+bank,clip(carry+local),e[10])
       if(emit)io.out[j]=io.patched[j]?y*load:y
       carry=y*(5.6/5.61)
      }
      power=0
      start=i+1
     }
    }
   }
   old=p.mode
  }}
 }
}
export const mixModels={blinds,shades,veils}
