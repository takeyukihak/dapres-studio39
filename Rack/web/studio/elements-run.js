// D’APRÈS Elements. The sixteen virtual inputs carry volts. Each control
// scan covers 16 firmware samples / 24 host samples.
import {cvFrames} from './elements-adc.js'
const tau=2*Math.PI
function upsample(src,base,k){
 const j=k*2/3|0,a=src[base+j]
 return j===31?a:a+(src[base+j+1]-a)*(k*2/3-j)
}
export class ElementsRun{
 constructor(s){
  this.s=s
  this.exciter=globalThis.rackExciter
  if(this.exciter){
   this.scanControls=new Float64Array(64)
   this.scanState=new Float64Array(11)
  }
  const d=s.dsp,b=d.memory.buffer
  this.pins=new Float32Array(b,d.elementsPins(),36)
  this.panel=d.elementsPanel?new Float32Array(b,d.elementsPanel(),32):null
  this.trim=d.elementsTrim?new Uint16Array(b,d.elementsTrim(),16):null
  this.state=new Float32Array(b,d.elementsState(),96)
  this.modes=new Float32Array(b,d.elementsModes(),512)
  this.detail=new Float32Array(b,d.elementsDetail(),1280)
  this.path=new Float32Array(b,d.elementsPath(),96)
  this.bus=new Float32Array(16*48)
  this.left=new Float32Array(48);this.right=new Float32Array(48)
  this.mask=0;this.phase=0;this.seed=879;this.carry=0;this.held=0
  this.trace={phase:0,play:new Float32Array(16),detail:new Float32Array(640),jacks:new Float32Array(4096),raw:new Float32Array(3072),state:new Float32Array(44*48),modes:new Float32Array(256)}
 }
 patch(jack,volts){
  if(!Number.isInteger(jack)||jack<0||jack>15||volts?.length!==48)return false
  const bit=1<<jack,start=48*jack
  if(this.mask&bit){for(let i=0;i<48;i++)this.bus[start+i]+=volts[i]}
  else this.bus.set(volts,start)
  this.mask|=bit
  return true
 }
 // Audio is already at 32 kHz when supplied by the Studio input. Explicit
 // patch buses are sampled at the corresponding (possibly fractional) time.
 source(src,j,i,gate,hit,offset,extAudio){
  const s=this.s,e=s.p.extras
  if(src===2)return e[46+j]*.001
  if(src===3||src===4)return extAudio?5*s.inputs[src-3][i*2/3|0]:0
  if(src===5)return gate&&(!hit||i>=offset)?5:0
  if(src===6)return i<this.carry||hit&&i>=offset?5:0
  if(src===7)return 5*Math.sin(tau*(this.phase+i*this.rate))
  if(src===8){
   this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
   return 5*(this.seed/2147483648-1)
  }
  return 0
 }
 render(s,p,a,gate,hit,extAudio){
  const {mask,pins,left,right}=this,e=p.extras,m=s.mem,u=s.inputPtr
  this.mask=0
  const off=hit?s.pendingOffset||0:0
  s.pendingOffset=0
  pins.fill(0)
  if(this.trim){
   const a=p.elementsTrim
   this.trim[14]=a?.length===14?1:0
   if(this.trim[14])this.trim.set(a)
   this.trim[15]=p.elementsBase||0
  }
  if(e[28]){
   this.rate=2**(e[27]*8-4)/48000
   if(!this.prepare(m,u,p,mask,gate,hit,extAudio,off))this.scan(s,p,mask,gate,hit,extAudio,off)
   this.carry=off;this.phase=(this.phase+48*this.rate)%1
  }else{this.carry=this.held=0}
  const q=s.dsp.run(p.note,a,p.v[1],p.v[2],p.v[3],p.mode,+!!(gate||p.elementsPress),+hit)/4
  if(this.exciter?.(m,u,q,s.inputs[0],s.inputs[1],left,right))return q
  for(let i=0;i<48;i++){
   left[i]=upsample(m,q,i);right[i]=upsample(m,q+96,i)
   // The host level meters see the post-gate exciter feeds.
   s.inputs[0][i]=upsample(m,u,i);s.inputs[1][i]=upsample(m,u+96,i)
  }
  return q
 }
 prepare(m,u,p,mask,gate,hit,extAudio,off){
  if(!this.exciter||p.extras.length!==64||this.s.p.extras!==p.extras)return false
  const a=this.scanState,s=this.s
  this.scanControls.set(p.extras)
  a[0]=mask;a[1]=+!!gate;a[2]=+!!hit;a[3]=+!!extAudio;a[4]=+!!p.elementsPress
  a[5]=off;a[6]=this.phase;a[7]=this.rate;a[8]=this.seed;a[9]=this.carry;a[10]=this.held
  if(!this.exciter(m,u,this.pins.byteOffset/4,s.inputs[0],s.inputs[1],this.bus,this.scanControls,a,cvFrames))return false
  this.seed=a[8];this.held=a[10]
  return true
 }
 scan(s,p,mask,gate,hit,extAudio,off){
   const {bus,pins}=this,e=p.extras,m=s.mem,u=s.inputPtr
   const scanned=e[28]>=3
   let connected=mask
   for(let j=0;j<16;j++){
    const bit=1<<j,k=j*48,patched=!!(bit&mask)
    let src=e[30+j]
    if(!src){
     if(j===2)src=5
     else if(j===4||j===5)src=extAudio?j-1:1
     else if(j===1||j>=6){
      const auto=e[26]
      src=auto===1?7:auto===2?5:auto===3?3:auto===4?4:auto===5?(j>=6&&j<11?3:4):auto===6?-1:1
     }
    }
    if(src!==1)connected|=bit
    for(let half=0;half<2;half++){
     // A patch carries 48 kHz zero-order-held volts. Local oscillators
     // have continuous phase. Audio jacks and gate retain their own clocks.
     const i=half*24+(scanned?cvFrames[j]:0)
     let v=patched?bus[k+Math.floor(i)]:src===0&&j===3?10*e[7]-5:src===-1?5:this.source(src,j,i,gate,hit,off,extAudio)
     if(j===2){
      const held=this.held;this.held=0
      // Warm response catches narrow cable gates between 2 kHz reads.
      // Power-on response uses the original instantaneous polling.
      if(e[28]===1&&patched&&v<1){
       for(let t=1;t<24;t++)if(bus[k+i+t]>=1){this.held=bus[k+i+t];break}
      }
      if(e[28]===1&&held&&v<1)v=held
      pins[half*18+17]=p.elementsPress||e[63]&&gate&&(!hit||i>=off)?5:0
     }
     pins[half*18+j]=v||0
    }
    if(j===4||j===5){
     const dest=u+(j-4)*96
     for(let n=0;n<32;n++){
      const i=n*3>>1
      let sample
      if(patched)sample=(n&1?(bus[k+i]+bus[k+i+1])*.5:bus[k+i])*.2
      else if(src===3||src===4)sample=extAudio?s.inputs[src-3][n]:0
      else sample=this.source(src,j,i,gate,hit,off,extAudio)*.2
      m[dest+n]=Math.max(-1,Math.min(1,sample||0))
     }
    }
   }
   pins[16]=pins[34]=connected
 }
 record(k,pos){
  const t=this.trace,s=this.s,b=t.jacks,r=t.raw,start=k<24?0:48
  if(!pos)t.phase=k%24
  if(!pos||k%24===0){
   const j=48*Math.floor((pos+t.phase)/24)
   for(let i=0;i<48;i++)t.state[j+i]=this.state[start+i]
  }
  b[pos]=this.left[k];b[pos+1024]=this.right[k]
  b[pos+2048]=s.inputs[0][k];b[pos+3072]=s.inputs[1][k]
  for(let j=0;j<3;j++)r[j*1024+pos]=upsample(this.path,j*32,k)
  if(pos===1023){
   if(this.panel)for(let i=0;i<16;i++)t.play[i]=this.panel[(k<24?0:16)+i]
   for(let j=0;j<256;j++)t.modes[j]=this.modes[(k<24?0:256)+j]
   const model=this.state[start+15],count=model?this.state[start+23]*128:0
   for(let j=0;j<640;j++)t.detail[j]=j<count?this.detail[(k<24?0:640)+j]:0
  }
 }
}
