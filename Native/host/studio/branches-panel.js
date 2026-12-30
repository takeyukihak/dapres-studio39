// Branches v40. Both Studio and Rack use the same voltage planes and WASM.
export const branchesOutputs=['I A','II A','I B','II B']
export const branchesTargets=['Gate I','Probability I','Gate II','Probability II']
 .map((name,i)=>['branches:'+i,'In · '+name])
export const branchesSpec=[
 [0,'Latch I',0,'Off|On'],[1,'Latch II',0,'Off|On'],
 [2,'Monitor I',0,'B jack|A jack'],[3,'Monitor II',0,'B jack|A jack'],
 [4,'Gate II normal',0,'Gate I|I A|I B|Divide by 2|Divide by 3|Divide by 4'],
 [5,'CV path',1,'Studio 14 · Instant|PCB · 100 µs|PCB · Alternating ADC'],
 [6,'Probability I · ±5 V',0,null,-1],[7,'Probability II · ±5 V',0,null,-1],
 [8,'Gate I',0,'Clock|Low|High'],[9,'Gate II',0,'Normal|Low|High|Clock'],
 [10,'Seed · 0 = default',0,null,0,65535]
]
function ready(s){
 if(s.branchesTrace)return
 s.branchesTrace=new Float32Array(s.dsp.memory.buffer,s.dsp.branchesTrace(),48*16)
 s.branchesPins=new Float64Array(4*48)
 s.branchesMask=0
}
export function branchesBus(s,port,bus){
 ready(s)
 s.branchesPins.set(bus,port*48)
 s.branchesMask|=1<<port
}
export function branchesLink(s,target,d,channel,depth,sourceVolts,frames,offset=0){
 const port=+target.slice(9)
 if(!Number.isInteger(port)||port<0||port>3)return 0
 ready(s)
 const raw=d.circuit?.raw[channel],at=port*48
 if(d.circuit&&!raw)return 0
 s.branchesMask|=1<<port
 let value=0
 for(let k=0;k<48;k++){
  const v=raw?raw[k]:sourceVolts(d,channel,k)
  value=Number.isFinite(v)?v*depth:0
  s.branchesPins[at+k]+=value
  if(frames)frames[offset+k]=value
 }
 return value
}
export function branchesBlock(s,p,gate,hit){
 ready(s)
 const {mem:m,inputPtr:base,dsp:v,controlPtr:ctl,branchesMask:mask}=s
 if(mask)m.set(s.branchesPins,base)
 m[ctl+11]=p.original?0:p.v[4]
 m[ctl+12]=+!!s.branchesStrike
 v.branchesPatch(16|mask)
 const q=v.run(p.note,p.v[0],p.v[1],p.v[2],p.v[3],p.mode,+gate,+hit)/4
 if(mask){s.branchesPins.fill(0);s.branchesMask=0}
 return q
}
