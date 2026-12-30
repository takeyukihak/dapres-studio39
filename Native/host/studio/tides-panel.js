// Tides (2014), 48 kHz host. Clock and trigger edges stay in the generator's
// sample domain. The output matrix never changes a patched voltage.
export const tidesOutputs=['High','Low','Uni','Bi']
const ratios='Frequency|1/16|1/12|1/8|1/6|1/4|1/3|1/2|3/5|2/3|3/4|4/5|1|5/4|4/3|3/2|5/3|2|3|4|6|8|12|16'
export const tidesSpec=[
 [10,'Signal path',1,'Studio 11 · Direct|Firmware · I/O|Firmware · DAC|DAC · Power-on|Factory test · live jacks'],
 [16,'Plotter',0,'Off|X/Y · jacks only|X/Y · monitor'],[17,'Plotter display',0,'Strokes|With moves|Time traces'],
 [0,'Range',0,'High|Medium|Low'],[1,'Freeze',0,'Off|On'],
 [2,'Clock',0,'Free · auto patch|Tempo|External|Free · sync off'],[3,'Tempo clock',2,'1 PPQN|2 PPQN|4 PPQN|8 PPQN|16 PPQN|24 PPQN'],
 [9,'Clock ratio',0,ratios],[4,'Trigger',0,'Gate|Pulse|Open'],
 [5,'Level',1],[6,'FM depth',0,null,-1],
 [7,'Monitor L',3,tidesOutputs.join('|')],[8,'Monitor R',2,tidesOutputs.join('|')],
 [11,'FM · ±5 V',0,null,-1],[12,'V/oct · ±5 V',0,null,-1],
 [13,'Shape · ±5 V',0,null,-1],[14,'Slope · ±5 V',0,null,-1],[15,'Smooth · ±5 V',0,null,-1]
]
export const tidesTargets=['Clock','Trigger','Freeze','Level','FM','Slope','Shape','Smoothness','V/oct']
 .map((name,i)=>['tides:'+i,'In · '+name])
function ready(s){
 if(s.tidesOutputs)return
 const j=s.dsp.tidesJacks()/4,a=s.dsp.tidesPorts()/4
 s.tidesOutputs=s.mem.subarray(j,j+4*48)
 s.tidesInputs=s.mem.subarray(a,a+9*48)
 s.tidesPlotTrace=s.dsp.tidesPlot?new Int16Array(s.mem.buffer,s.dsp.tidesPlot(),144):null
 s.tidesValue=s.dsp.tidesValue?new Int32Array(s.dsp.memory.buffer,s.dsp.tidesValue(),48):null
 s.tidesFiltered=s.dsp.tidesFiltered?new Int32Array(s.dsp.memory.buffer,s.dsp.tidesFiltered(),192):null
 s.tidesMask=0
 s.tidesDelay=new Float32Array(131072)
 s.tidesPeriod=0;s.tidesRise=-1;s.tidesLow=0
}
export function tidesLink(s,target,d,channel,depth,sourceVolts){
 ready(s)
 const port=+target.slice(6)
 if(!Number.isInteger(port)||port<0||port>=9)return 0
 const offset=port*48,raw=d.circuit?.raw[channel]
 if(d.circuit&&!raw)return 0
 s.tidesMask|=1<<port
 for(let i=0;i<48;i++){
  const v=raw?raw[i]:sourceVolts(d,channel,i)
  if(Number.isFinite(v))s.tidesInputs[offset+i]+=depth*v
 }
 return s.tidesInputs[offset+47]
}
export function tidesBlock(s,p,gate,hit){
 ready(s)
 const {mem:m,dsp:v,controlPtr:ptr,tidesOutputs:o,tidesDelay:delay}=s
 const e=p.extras,[a,b,c,d,x]=p.v,amount=p.original?0:x
 // A simulated power cycle starts with clean delay lines as well.
 const bench=e[10]===4,cold=bench?4:e[10]===3
 if(s.tidesCold!==undefined&&s.tidesCold!==cold){
  delay.fill(0);s.tidesPeriod=0;s.tidesRise=-1;s.tidesLow=0
 }
 s.tidesCold=cold
 const trim=p.tidesTrim
 if(s.tidesFiltered&&s.appliedTrim!==trim){
  v.tidesTrim(...(trim||[65535,20653,-9387,33100,-12673]))
  s.appliedTrim=trim
 }
 m[ptr+16]=s.tidesMask
 m[ptr+17]=p.bpm
 const plot=!bench&&e[10]&&s.tidesPlotTrace?e[16]||0:0
 if(s.tidesPlotTrace)m[ptr+19]=plot
 if(s.tidesValue)m[ptr+20]=p.tidesCapture&&!bench?1:0
 if(bench)m[ptr+21]=p.tidesKeys&3
 if(!!plot!==!!s.tidesPlotActive){
  delay.fill(0);s.tidesPeriod=0;s.tidesRise=-1;s.tidesLow=0
  s.tidesPlotActive=!!plot
 }
 const q=v.run(p.note,a,b,c,d,p.mode,+gate,+hit)/4
 if(s.tidesMask){s.tidesInputs.fill(0);s.tidesMask=0}
 const left=e[7]|0,right=e[8]|0
 const f=440*2**((p.note-69)/12)
 const fallback=48000/(f*2**(e[0]===0?1:e[0]===1?-4:-10))
 if(bench){
  // The original tests the full converter range. Keep this module's
  // audition pair silent. Routed jacks retain the actual test levels.
  s.dcL=s.dcR=0
  m.fill(0,q,q+48);m.fill(0,q+96,q+144)
 }else if(plot){
  // The full-scale X/Y signals stay at the jacks. Audition is opt-in.
  if(plot===1)s.dcL=s.dcR=0
  const gain=plot===2?.15:0
  for(let i=0;i<48;i++){
   m[q+i]=(o[96+i]*.25-1)*gain
   m[q+96+i]=o[144+i]*.2*gain
  }
 }else if(!e[10]){
  // Studio 11 snapshots retain their old centred unipolar monitor and lag.
  const n=Math.floor(48000*amount/f)
  for(let i=0;i<48;i++){
   const k=(s.ms*48+i)&4095,l=m[q+i]
   s.lag[k]=m[q+96+i]
   const r=s.lag[(k-n)&4095]
   m[q+i]=l*(1-d)+r*d
   m[q+96+i]=r*(1-d)+l*d
  }
 }else{
  for(let i=0;i<48;i++){
   const low=o[48+i],time=s.ms*48+i
   if(low&&!s.tidesLow){
    if(s.tidesRise>=0)s.tidesPeriod=time-s.tidesRise
    s.tidesRise=time
   }
   s.tidesLow=low
   const l=o[left*48+i]*(left===2?.125:.2)
   const r=o[right*48+i]*(right===2?.125:.2)
   const k=time&131071
   delay[k]=r
   const len=amount*Math.min(131070,.5*(s.tidesPeriod||fallback))
   const n=Math.floor(len),t=len-n
   const y=delay[(k-n)&131071]*(1-t)+delay[(k-n-1)&131071]*t
   m[q+i]=(1-d)*l+d*y
   m[q+96+i]=(1-d)*y+d*l
  }
 }
 for(let i=0;i<4;i++)s.info[i]=o[i*48+47]
 return q
}
