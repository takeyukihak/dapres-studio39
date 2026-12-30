// D’APRÈS / Contact. Live input matrix and sample-aligned capture.
// The two exposed output jacks always precede monitor selection and mastering.
const turn=Math.PI/2,tau=2*Math.PI
export class WarpsRun{
 constructor(s){
  const {dsp:v,mem:m}=s
  this.pins=new Float32Array(m.buffer,v.warpsPorts(),6*48)
  this.state=new Float32Array(m.buffer,v.warpsState(),12*48)
  this.inputs=new Float32Array(m.buffer,v.warpsJacks(),6*48)
  this.peaks=new Float32Array(m.buffer,v.warpsBands(),20*48)
  this.probe=v.warpsProbe?new Float32Array(m.buffer,v.warpsProbe(),5*48):null
  this.header=new Float32Array(5)
  this.pc8=v.warpsPC8?new Float32Array(m.buffer,v.warpsPC8(),48*3):null
  this.contacts=v.warpsContactTrim?new Float32Array(m.buffer,v.warpsContactTrim(),5):null
  this.calibration=v.warpsCalibration?new Float32Array(m.buffer,v.warpsCalibration(),48*8):null
  this.outputs=new Float32Array(96)
  this.trace={jacks:new Float32Array(8*1024),state:new Float32Array(12*1024),bands:new Float32Array(20),legacy:false}
  if(this.calibration)this.trace.calibration=new Float32Array(8)
  if(this.pc8)this.trace.pc8=new Float32Array(3)
  this.mask=0;this.l=0;this.r=0
 }
 patch(jack,volts){
  if(!Number.isInteger(jack)||jack<0||jack>5||volts?.length!==48)return false
  const bit=1<<jack,start=48*jack
  if(this.mask&bit)for(let k=0;k<48;k++)this.pins[start+k]+=volts[k]
  else this.pins.set(volts,start)
  this.mask|=bit
  return true
 }
 prepare(s,p,gate,hit){
  const {mask,pins}=this,{mem:m,controlPtr:ctl,inputPtr:q}=s,e=p.extras
  this.mask=0
  this.legacy=!!e[2]
  this.left=p.original||this.legacy?0:e[13]
  this.right=p.original||this.legacy?1:e[14]
  if(this.contacts){
   this.contacts[0]=!this.legacy&&e[16]===2?(p.warpsForce||0):0
   for(let i=0;i<4;i++)this.contacts[i+1]=p.warpsNormals?.[i]??0
  }
  if(this.legacy)return
  let connected=mask
  for(let j=0;j<6;j++)if(e[3+j])connected|=1<<j
  m[ctl+16]=connected
  m[ctl+17]=e[16]===2?2:e[16]===1?1:0
  if(this.calibration)for(let j=0;j<5;j++)m[ctl+19+j]=p.warpsTrim?.[j]??0
  const x=p.original?0:p.v[4],co=Math.cos(x*turn),si=Math.sin(x*turn)
  // Route before the codec. A virtual cable remains connected at 0 V.
  // ctl[18] is one plus the rotated audio mask, or zero for direct ABI.
  const lanes=connected&48
  m[ctl+18]=1+(!x||!lanes?lanes:x===1?(lanes&16)*2+(lanes&32)/2:48)
  const left=s.inputs[0],right=s.inputs[1],sourceA=e[7],sourceB=e[8]
  if(globalThis.nativeMix&&e.length===17){
   const controls=this.sourceControls??=new Float64Array(17)
   controls.set(e)
   if(globalThis.nativeMix.warpsPins(m,pins.byteOffset/4,mask,controls,left,right,gate,co,si,s.ms,p.bpm,q))return
  }
  for(let k=0;k<48;k++){
   for(let j=0;j<4;j++)if(!(mask&(1<<j))){
    const src=e[j+3]
    pins[j*48+k]=src===1?5*left[2*k+1]:src===2?5*right[2*k+1]:src===3?(gate?5:0):
      src===4?5*Math.sin(tau*(s.ms*48+k)*p.bpm/2880000):src===5?e[j+9]/10:0
   }
   for(let i=2*k;i<2*k+2;i++){
    const a=mask&16?pins[192+k]:sourceA===1?5*left[i]:sourceA===2?5*right[i]:0
    const b=mask&32?pins[240+k]:sourceB===1?5*left[i]:sourceB===2?5*right[i]:0
    m[q+i]=(a*co+b*si)/8
    m[q+96+i]=(b*co-a*si)/8
   }
  }
 }
 sample(s,q,i){
  const z=q+2*i,m=s.mem
  const main=(m[z]+m[z+1])*.5,aux=(m[z+96]+m[z+97])*.5
  this.outputs[i]=main*5;this.outputs[48+i]=aux*5
  this.l=this.left?aux:main;this.r=this.right?aux:main
  for(let j=0;j<4;j++)s.info[j]=this.state[12*i+j]
 }
 record(k,pos){
  const t=this.trace
  t.legacy=this.legacy
  if(pos===1023){
   if(this.calibration)for(let j=0;j<8;j++)t.calibration[j]=this.calibration[8*k+j]
   if(this.pc8)for(let j=0;j<3;j++)t.pc8[j]=this.pc8[3*k+j]
   t.probe=null
   if(this.probe&&this.probe[5*k]>=0){
    for(let j=0;j<5;j++)this.header[j]=this.probe[5*k+j]
    t.probe=this.header
   }
  }
  t.jacks[pos]=this.outputs[k];t.jacks[1024+pos]=this.outputs[48+k]
  for(let i=0;i<6;i++)t.jacks[(i+2)*1024+pos]=this.inputs[k*6+i]
  for(let i=0;i<12;i++)t.state[pos*12+i]=this.state[k*12+i]
  for(let i=0;i<20;i++)t.bands[i]=this.peaks[k*20+i]
 }
}
