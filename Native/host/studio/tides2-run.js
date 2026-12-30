// D’APRÈS Tides 2018. Source routing, reversible stereo monitoring and scope.
// Processing and all four direct output voltages live in tides2.wasm.
const tau=2*Math.PI, divisions=[1,2,4,.5,.25]
export class TidesRun{
 constructor(s){
  this.s=s;this.low=0;this.high=0
  this.pins=new Float32Array(s.mem.buffer,s.dsp.tidesInput(),8*48)
  this.probeRows=s.dsp.tidesProbe?new Uint32Array(s.mem.buffer,s.dsp.tidesProbe(),48*8):null
  this.phase=0;this.mask=0;this.firstClock=true;this.strikeTail=0;this.l=0;this.r=0
  this.trace={jacks:new Float32Array(6*1024),range:0,mode:0,mask:0,legacy:false}
  s.slopeOutputs=new Float32Array(4*48)
 }
 // Pin sources are consumed exactly once. Repeated cables at a jack sum.
 patch(jack,volts){
  if(!Number.isInteger(jack)||jack<0||jack>7||volts?.length!==48)return false
  const bit=1<<jack,start=48*jack
  if(this.mask&bit){for(let i=0;i<48;i++)this.pins[start+i]+=volts[i]}
  else this.pins.set(volts,start)
  this.mask|=bit
  return true
 }
 prepare(s,p,gate,hit,extAudio){
  const e=p.extras,{pins,mask,trace}=this,m=s.mem,ctl=s.controlPtr
  this.mask=0
  this.legacy=e[5]===1
  const saved=p.tides2Calibration,low=saved?.[0]||0,high=saved?.[1]||0
  if(this.low!==low||this.high!==high){
   if(s.dsp.tidesTrim&&!s.dsp.tidesTrim(low,high))s.dsp.tidesTrim(0,0)
   this.low=low;this.high=high
  }
  trace.probe=e[5]===2&&!!this.probeRows
  this.freq=440*2**((p.note-69)/12)
  this.control=!!e[7]
  this.left=p.original||this.legacy?0:e[13];this.right=p.original||this.legacy?0:e[14]
  this.turn=p.bpm/112*s.ms*(p.original?0:p.v[4])*.0008
  trace.range=e[7];trace.mode=p.mode;trace.legacy=this.legacy
  if(this.legacy){
   m[ctl+17]=this.control?this.freq/64:this.freq
   trace.mask=64;s.pendingOffset=0;this.firstClock=true;this.strikeTail=0
   return
  }
  let connected=mask
  const clock=e[4],trig=e[2]||((clock||(mask&128)||!e[0])?1:2),source=e[15]
  if(clock)connected|=128
  if(trig!==1)connected|=64
  if(source)connected|=59 // The five depth trims, excluding V/oct.
  trace.mask=connected;m[ctl+16]=connected
  const step=p.bpm*divisions[e[6]]/2880000,offset=s.pendingOffset||0
  s.pendingOffset=0
  if(clock!==1||mask&128)this.firstClock=true
  if(this.firstClock&&clock===1&&!(mask&128)){
   this.phase=0;this.firstClock=false
  }
  const g=gate?5:0,carry=this.strikeTail
  this.strikeTail=trig===5&&hit&&!(mask&64)?offset:0
  for(let i=0;i<48;i++){
   const l=extAudio?5*s.inputs[0][i]:0,r=extAudio?5*s.inputs[1][i]:0
   if(!(mask&64))pins[288+i]=trig===2?g:trig===3?l:trig===4?r:trig===5&&(i<carry||(hit&&i>=offset))?5:0
   if(!(mask&128))pins[336+i]=clock===1?(this.phase<.5?5:0):clock===2?l:clock===3?r:clock===4?g:0
   if(source){
    const v=source===1?g:source===2?l:source===3?r:source===4?5*Math.sin(tau*(s.ms*48+i)*p.bpm/2880000):5
    for(let j=0;j<6;++j)if(j!==2&&!(mask&(1<<j)))pins[j*48+i]=v
   }
   this.phase+=step
   if(this.phase>=1-1e-11)this.phase-=1
  }
 }
 sample(s,q,i){
  const p=s.p,c=p.v[2],d=p.v[3],m=s.mem
  let l=0,r=0,soloL=0,soloR=0
  this.ptr=q
  for(let h=0;h<4;h++){
   const raw=m[q+96*h+i],y=raw*.15
   s.slopeOutputs[h*48+i]=this.legacy?5*y:raw
   s.info[h]=this.legacy?y:raw*.2
   const pan=.5+.5*Math.sin(tau*(h/4+this.turn))
   const carrier=this.control?s.osc(h,this.freq*(1+h*.5)):1
   const gain=(h%2?c:1-c)*.8*carrier
   l+=y*gain*(1-d*pan);r+=y*gain*(1-d+d*pan)
   if(this.left===h+1)soloL=y*carrier
   if(this.right===h+1)soloR=y*carrier
  }
  this.l=this.left?soloL:l;this.r=this.right?soloR:r
 }
 record(k,pos){
  const s=this.s,b=this.trace.jacks
  for(let j=0;j<4;++j)b[j*1024+pos]=s.slopeOutputs[j*48+k]
  if(pos===1023){
   const t=this.trace
   t.detected=t.probe?this.probeRows[k*8]:t.mask
   t.scan=t.probe?this.probeRows[k*8+2]:0
  }
  b[4096+pos]=s.mem[this.ptr+48+k];b[5120+pos]=s.mem[this.ptr+144+k]
 }
}
