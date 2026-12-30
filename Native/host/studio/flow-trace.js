// Voltage order is shared by both panel meters and the Studio plots.
// The coefficient/flag fields remain on the same clock as the audio samples.
export const flowNames={
 peaks:['Out 1','Out 2','Trig 1 · logic','Trig 2 · logic'],
 streams:['Out I','Out II','In I','In II','Excite I','Excite II','Level I','Level II'],
 frames:['Out I','Out II','Out III','Out IV','Frame step','Mix','In I','In II','In III','In IV','All','Frame CV']
}
const N=1024
function allocate(id,src){
 let start=0
 const take=n=>{
  const pos=start;start+=n
  return src?src.subarray(pos,start):new Float32Array(n)
 }
 const data={jacks:take(N*flowNames[id].length),state:take(id==='peaks'?16:24),config:take(16),leds:take(8),
  // 2 × input flags and 2 × time-aligned flags on Peaks. Streams has
  // peak gain, cutoff and actual meter readings per side. Frames has
  // 4 gain lanes and their post-extension controls plus a position word.
  trace:take(N*(id==='peaks'?4:id==='streams'?6:9))}
 if(src&&id==='streams'&&data.config[15]===8&&src.length>=start+256)data.timing=take(256)
 return data
}
export const restoreFlow=(id,a)=>allocate(id,a)
export class FlowTrace{
 constructor(id){this.id=id;this.f=allocate(id);if(id==='streams')this.timing=new Float32Array(8*32)}
 record(s,k,t){
  const {jacks,state,config,leds,trace}=this.f
  if(!t)leds.fill(0)
  const last=t===N-1,p=s.p
  if(this.id==='peaks'){
   const tr=s.peaksTrace
   for(let j=0;j<2;j++){
    const q=k*16+8*j
    jacks[j*N+t]=tr[q+5]
    jacks[(2+j)*N+t]=(tr[q]&1)?5:0
    trace[j*N+t]=tr[q]
    trace[(2+j)*N+t]=tr[q+1]
    if(tr[q]&1)leds[j]=1
    if(tr[q+1]&2)leds[2+j]=1
    if(last){
     for(let c=0;c<8;c++)state[j*8+c]=tr[q+c]
     config[j]=p.peaks?.enabled?p.peaks.channels[j].half:0
    }
   }
   if(last)config[2]=p.extras[0]
  }else if(this.id==='streams'){
   const tr=s.streamsTrace
   for(let j=0;j<2;j++){
    const q=k*24+12*j
    jacks[j*N+t]=tr[q+2]
    jacks[(2+j)*N+t]=tr[q]
    jacks[(4+j)*N+t]=tr[q+1]
    jacks[(6+j)*N+t]=tr[q+6]
    trace[j*N+t]=tr[q+5]
    trace[(j+2)*N+t]=tr[q+4]
    trace[(j+4)*N+t]=tr[q+8]
    if(last){
     for(let c=0;c<12;c++)state[j*12+c]=tr[q+c]
     for(let c=0;c<4;c++)leds[j*4+c]=s.streamsLeds[k*8+j*4+c]
    }
   }
   if(t>=N-8){
    const a=s.streamsTiming
    if(a&&a[k*32])for(let c=0;c<32;c++)this.timing[(t-N+8)*32+c]=a[k*32+c]
    else this.timing[(t-N+8)*32]=0
    if(last){
     config[0]=p.extras[0];config[1]=p.extras[7];config[2]=p.original?0:p.v[4]
     const colours=p.extras[13]===1&&s.streamsColours
     for(let c=0;c<8;c++)config[3+c]=colours?colours[8*k+c]:0
     let valid=true
     for(let i=0;i<8;i++)if(!this.timing[i*32])valid=false
     config[15]=valid?8:0
     if(valid)this.f.timing=this.timing
     else if(this.f.timing)delete this.f.timing
    }
   }
  }else{
   const tr=s.framesTrace,q=k*24
   for(let j=0;j<4;j++){
    jacks[j*N+t]=s.frameOutputs[j*48+k]
    jacks[(6+j)*N+t]=s.frameInputs[j*48+k]
    trace[j*N+t]=s.mem[s.outPtr+96*j+k]
    trace[(4+j)*N+t]=s.frameBlend[48*j+k]
    if(last)leds[j]=tr[q+4+j]/255
   }
   jacks[4*N+t]=tr[q+12]
   jacks[5*N+t]=s.frameOutputs[192+k]
   jacks[10*N+t]=s.frameCommon[k]
   jacks[11*N+t]=tr[q+20]
   trace[8*N+t]=tr[q+13]
   if(tr[q+12])leds[4]=1
   if(last){
    for(let j=0;j<24;j++)state[j]=tr[q+j]
    config[0]=p.mode;config[1]=s.frameTaps||0;config[2]=p.original?0:p.v[4]
    config[3]=p.extras[12];config[4]=p.extras[15]
    for(let j=0;j<4;j++)config[5+j]=p.v[j]
   }
  }
 }
}
