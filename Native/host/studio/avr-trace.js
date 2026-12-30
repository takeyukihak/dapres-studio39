// All lane values are in volts. Snapshots end at the very sample delivered
// to the host, including when the processor has already rendered ahead.
import {avrLampMemory,avrLampSample} from './avr-lamps.js'
export const avrNames={
 grids:['Kick','Snare','Hat','Aux I','Aux II','Aux III'],
 branches:['I A','II A','I B','II B'],
 edges:['Out I','Out II','Out III','Out IV','Mix']
}
export function planes(id,a){
 const count=avrNames[id].length
 let start=0
 function take(n){const from=start;start+=n;return a.subarray(from,start)}
 const f={jacks:take(count*1024),state:take(32),levels:take(8),history:take(id==='branches'?320:128),map:take(id==='grids'?96:0),motion:take(id==='edges'?1024:0),shape:take(id==='edges'?1024:0)}
 // Preserve the earlier print layout. New prints append the lamp packet
 // and, on Grids, one local clock word.
 if(a.length>=start+4)f.lamps=take(4)
 if(id==='grids'&&a.length>start)f.lock=take(1)
 return f
}
export class AvrTrace{
 constructor(id){
  this.id=id
  const n=avrNames[id].length*1024+40+(id==='branches'?320:id==='grids'?224:2176)
  this.buffer=new Float32Array(n+4+(id==='grids'?1:0))
  this.f=planes(id,this.buffer)
  this.light=avrLampMemory()
  this.seq=0
 }
 record(s,k,t){
  const {jacks,state,history,map,levels,motion,shape}=this.f
  if(!t){levels.fill(0);this.f.lamps.fill(0)}
  avrLampSample(s,this.light,k,this.f.lamps,0)
  const mem=s.mem,z=s.outPtr+k
  if(this.id==='grids'){
   const g=s.gridState,mask=g[k]|0,flags=g[48+k]|0
   for(let j=0;j<6;j++){
    const high=mem[z+(j%3)*96+(j>=3?48:0)]
    jacks[t+j*1024]=5*high
    if(high)levels[j]=5
   }
   if(!t)state[29]=state[30]=0
   state[29]+=flags&1;state[30]+=(flags>>1)&1
   if(t===1023)this.f.lock[0]=s.dsp.gridLock?.()||0
   if(t===1023)state[31]=s.avrPatch?.mask&1?1:s.manual?2:0
   const layout=s.p.mode+2*s.p.extras[9]+4*s.p.extras[11]
   if((flags&2)||this.layout!==layout){
    history.fill(0);state[25]=-1;this.layout=layout
   }
   if(flags&8){
    const position=g[2*48+k]|0
    history[position]=mask+1
    for(let j=0;j<3;j++)history[32+j*32+position]=g[(17+j)*48+k]
    state[24]=++this.seq
    state[25]=position
   }
   if(t===1023){
    for(let j=0;j<24;j++)state[j]=g[j*48+k]
    const offset=(k>>4)*96
    for(let i=0;i<96;i++)map[i]=s.gridMap[offset+i]
    state[26]=s.p.mode;state[27]=s.p.extras[9];state[28]=s.p.extras[11]
   }
  }else if(this.id==='branches'){
   const data=s.branchesTrace
   for(let j=0;j<2;j++){
    const q=16*k+j*8
    const a=data[q+3],b=data[q+4]
    jacks[j*1024+t]=a;jacks[(j+2)*1024+t]=b
    if(a)levels[j]=5
    if(b)levels[j+2]=5
    if(data[q+1]){
     const i=j*160+(state[16+j]%32)*5
     history[i]=data[q+6]
     history[i+1]=data[q+5]
     history[i+2]=data[q+2]
     history[i+3]=data[q+7]
     history[i+4]=(s.ms-1)*48+k
     state[16+j]++
    }
    if(t===1023){
     for(let c=0;c<8;c++)state[j*8+c]=data[q+c]
     state[18+j]=(s.p.mode>>j)&1
     state[20+j]=s.p.extras[j]
    }
   }
  }else{
   let sum=0
   for(let j=0;j<4;j++){
    const v=mem[z+96*j]*5
    sum+=v;jacks[j*1024+t]=v;levels[j]=Math.max(levels[j],Math.abs(v))
   }
   jacks[4096+t]=sum*.25
   levels[4]=Math.max(levels[4],Math.abs(sum*.25))
   shape[t]=5*s.edgeMix[k]
   motion[t]=s.edgesTrace[k*32+14]
   if(t===1023){
    for(let j=0;j<32;j++)state[j]=s.edgesTrace[k*32+j]
    levels[5]=s.p.original?-1:s.p.v[4];levels[6]=s.p.mode;levels[7]=s.p.extras[12];history[0]=s.p.extras[16]||0;history[1]=s.p.extras[17]||0
   }
  }
 }
}
