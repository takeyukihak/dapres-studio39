// D’APRÈS • Clouds adapter. One call per 32 native / 48 host frames.
// Patches carry additive signed volts. The host and trace share one DSP.
import {cloudsGain} from './clouds-panel.js'
import {CloudsRate} from './clouds-rate.js'
const clip=x=>x>1?1:x< -1?-1:x||0
export class CloudsRun{
 constructor(s){
  this.s=s
  this.bridge=new CloudsRate()
  this.active=false
  const d=s.dsp,buf=s.mem.buffer
  this.pins=new Float32Array(buf,d.cloudsPins(),11)
  this.scan=d.cloudsScan?new Float32Array(buf,d.cloudsScan(),11):null
  this.trim=d.cloudsTrim?new Uint16Array(buf,d.cloudsTrim(),12):null
  this.adc=d.cloudsAdc?new Uint16Array(buf,d.cloudsAdc(),10):null
  this.state=new Float32Array(buf,d.cloudsState(),32)
  this.grains=new Float32Array(buf,d.cloudsGrains(),64*8)
  this.bus=new Float32Array(10*48)
  this.left=new Float32Array(48);this.right=new Float32Array(48)
  this.inL=new Float32Array(48);this.inR=new Float32Array(48)
  this.wave=new Float32Array(buf,d.cloudsWave(),512)
  this.trace={phase:0,adc:new Uint16Array(22*10),wave:new Float32Array(512),jacks:new Float32Array(4096),state:new Float32Array(32*22),grains:new Float32Array(64*8)}
  this.mask=0;this.heldTrigger=0;this.carry=0;this.rand=48927;this.phase=0
 }
 highRate(){return this.s.p.cloudsRate===1&&this.s.p.extras[5]!==1}
 patch(jack,volts){
  if(!Number.isInteger(jack)||jack<0||jack>9||volts?.length!==48)return false
  const bit=1<<jack,start=48*jack
  if(this.mask&bit){for(let i=0;i<48;i++)this.bus[start+i]+=volts[i]}
  else this.bus.set(volts,start)
  this.mask|=bit
  return true
 }
 save(){
  if(this.s.p.extras[5]===1)return null
  const d=this.s.dsp,n=d.cloudsSave()
  return n?new Uint8Array(d.memory.buffer,d.cloudsMemory(),n).slice():null
 }
 load(bytes,player=this.s.p.mode){
  if(bytes instanceof ArrayBuffer)bytes=new Uint8Array(bytes)
  if(!(bytes instanceof Uint8Array)||(bytes.length!==118812&&bytes.length!==130852))return null
  const {dsp:d,p}=this.s
  new Uint8Array(d.memory.buffer,d.cloudsMemory(),bytes.length).set(bytes)
  const code=d.cloudsLoad(bytes.length,player)
  if(code<0)return null
  p.extras[0]=code&3;if(p.extras[5]===1)p.extras[5]=0;p.mode=code>>2;p.freeze=true
  this.carry=0;this.heldTrigger=0
  this.bridge.reset()
  if(this.highRate()){this.state[0]=p.mode;this.state[1]=p.extras[0];this.state[2]=1}
  return {quality:p.extras[0],mode:p.mode,freeze:true}
 }
 render(s,p,a,gate,hit,extAudio){
  const {pins,mask,bus,inL,inR,left,right}=this,e=p.extras,m=s.mem,u=s.inputPtr
  const legacy=e[5]===1,offset=hit?s.pendingOffset||0:0,carry=this.carry
  const fir=this.highRate()
  if(this.trim){
   const trim=legacy?null:p.cloudsTrim
   this.trim[11]=trim?.length===11?1:0
   if(this.trim[11])this.trim.set(trim)
  }
  if(fir!==this.active){this.bridge.reset();this.active=fir}
  this.mask=0;s.pendingOffset=0
  this.carry=legacy?0:offset
  pins.fill(0)
  const held=this.heldTrigger;this.heldTrigger=0
  // Instrument.input supplies 48 kHz for FIR, 32 kHz otherwise. A patch
  // overrides the jack's source. Right normals to left on a mono patch.
  if(!legacy){
   const step=p.bpm/2880000,g=gate?5:0
   let connected=mask,native=false
   const mix=globalThis.nativeMix
   if(mix&&e.length===28){
    const controls=this.sourceControls??=new Float64Array(30)
    controls.set(e);controls[28]=this.rand;controls[29]=this.phase
    native=mix.cloudBus(bus,controls,mask,offset,carry,hit,gate,fir,step,s.inputs[0],s.inputs[1])
    if(native!==false){connected=native;this.rand=controls[28]}
   }
   if(native===false)for(let j=0;j<10;j++){
    const src=e[8+j]||0,base=j*48,patched=mask&(1<<j)
    if(patched)continue
    const normalR=j===7&&(src===1||(!src&&((mask&64)||e[14])))
    if(src>=2||!src&&(j===1||j===6||j===7&&!normalR))connected|=1<<j
    for(let i=0;i<48;i++){
     const k=fir?i:i*2/3|0
     let v=0
     if(normalR)v=bus[288+i]
     else if(src===2)v=e[18+j]*.001
     else if(src===3||src===4)v=5*s.inputs[src-3][k]
     else if(src===5)v=g
     else if(src===6||!src&&j===1)v=i<carry||hit&&i>=offset?5:0
     else if(src===7)v=5*Math.sin(2*Math.PI*(this.phase+i*step))
     else if(src===8){
      this.rand=(Math.imul(this.rand,1664525)+1013904223)>>>0
      v=5*(this.rand/2147483648-1)
     }else if(!src&&(j===6||j===7))v=5*s.inputs[j-6][k]
     bus[base+i]=v
    }
   }
   this.phase=(this.phase+48*step)%1
   for(let j=0;j<10;j++)pins[j]=bus[48*j]||0
   if(this.scan&&e[5]>=3){
    // clouds/drivers/adc.cc scans channels in order on a 10.5 MHz clock.
    // Approximate the end of each 480-cycle acquisition at host resolution,
    // using the 500 cycles per conversion in the upstream timing comment.
    // floor((480 + 500 * channel) * 48000 / 10500000), zero-based.
    const scan=this.scan
    scan[2]=bus[48*2+2]   // position, ADC 0
    scan[8]=bus[48*8+4]   // density, ADC 1
    scan[3]=bus[48*3+9]   // size CV, ADC 3
    scan[4]=bus[48*4+13]  // V/oct, ADC 5
    scan[5]=bus[48*5+18]  // blend CV, ADC 7
    scan[9]=bus[48*9+22]  // texture CV, ADC 9
    scan[10]=1
   }
   // Capture a short patched trigger between successive 1 kHz gate reads.
   // Original and ADC scan responses poll the pin strictly at each block boundary.
   if(e[5]===0){
    if((mask&2)&&pins[1]<1)for(let i=49;i<96;i++){
     if(bus[i]>=1){this.heldTrigger=bus[i];break}
    }
    if(held&&pins[1]<1){pins[1]=held;connected|=2}
   }
   pins[10]=connected
   const gain=cloudsGain(e[6])*.2
   if(fir)return this.bridge.run(this,p,a,hit,gain)
   const interpL=!!(mask&64)||(e[14]!==0&&e[14]!==3&&e[14]!==4)
   const interpR=!!(mask&128)||(e[15]===1||(!e[15]&&((mask&64)||e[14]))?interpL:(e[15]!==0&&e[15]!==3&&e[15]!==4))
   if(!mix?.cloudWrite(m,u,bus,s.inputs[0],s.inputs[1],gain,interpL,interpR))for(let k=0;k<32;k++){
    const j=k*3>>1
    // Linear half-sample pickup for 48 kHz patch buses. The direct input
    // uses the host's native 32 kHz sample without a second conversion.
    const L=bus[288+j],R=bus[336+j]
    const l=(k&1)&&interpL?(L+bus[289+j])*.5:bus[288+j+(k&1)],r=(k&1)&&interpR?(R+bus[337+j])*.5:bus[336+j+(k&1)]
    m[u+k]=clip(l*gain);m[u+96+k]=clip(r*gain)
    s.inputs[0][k]=m[u+k];s.inputs[1][k]=m[u+96+k]
   }
  }
  const q=s.dsp.run(p.note,a,p.v[1],p.v[2],p.v[3],p.mode,+!!p.freeze,+hit)/4
  if(globalThis.nativeMix?.cloudRead(m,q,u,left,right,inL,inR))return q
  for(let i=0;i<48;i++){
   const k=i*2/3|0,f=k===31?0:i*2/3-k,t=q+k
   left[i]=m[t]+(m[t+1]-m[t])*f
   right[i]=m[t+96]+(m[t+97]-m[t+96])*f
   inL[i]=m[u+k]+(m[u+k+1]-m[u+k])*f
   inR[i]=m[u+96+k]+(m[u+97+k]-m[u+96+k])*f
  }
  return q
 }
 record(k,pos){
  const t=this.trace,b=t.jacks,p=this.active?this.bridge:this
  if(!pos)t.phase=k
  if(!pos||!k){
   const row=Math.floor((pos+t.phase)/48)
   t.state.set(p.state,32*row)
   if(p.adc&&!p.state[31])t.adc.set(p.adc,10*row)
   else t.adc.fill(0,10*row,10*row+10)
  }
  b[pos]=this.left[k];b[1024+pos]=this.right[k]
  b[2048+pos]=this.inL[k];b[3072+pos]=this.inR[k]
  if(this.active&&pos===975)this.bridge.snapshot=true
  if(pos===1023){
   t.rate=+this.active
   if(!this.active){t.grains.set(this.grains);this.s.dsp.cloudsWave();t.wave.set(this.wave)}
   else if(!this.bridge.snapshot&&this.bridge.warm<3){t.wave.fill(0);t.grains.fill(-1)}
  }
 }
}
