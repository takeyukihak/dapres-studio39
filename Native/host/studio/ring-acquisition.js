// Rings • opt-in analog acquisition, original CvScaler and jack decisions.
// Firmware logic © 2015 Émilie Gillet. See ring-cv-notes.txt for MIT and
// the explicit assumptions about conversion clocks, probe and codec levels.
import {RingScaler} from './ring-scaler.js'
const f=Math.fround,cvZero=f(.505)
const pin=[1,3,0,2,4]
const rail=v=>Math.max(0,Math.min(3.3,v))
const code=x=>Math.max(0,Math.min(4095,Math.floor(4096*x)))
const pot=(p,j)=>code(j<3?p.v[j+1]:(1+p.ring.amount[pin[j-3]])*.5)
const short=x=>Math.max(-32768,Math.min(32767,Math.trunc(32768*x)))
const inputTarget=(j,v)=>j===5?10*47/180-.47*v:5/3-v*.2
const probeV=3.3*100/(470+100) // J7 normal through R57 and R14
const sampleAt=new Float64Array(8),step=new Float64Array(6),partial=new Float64Array(6)
for(let j=0;j<8;j++){
 // Estimate from the timing budget in drivers/adc.cc. Eight actual ranks.
 sampleAt[j]=(480+485*j)*48000/10500000
 if(j<6){
  const tau=j===5?47e3*2.2e-9:j?20e3*10e-9:20e3*2.2e-9
  step[j]=Math.exp(-1/(48000*tau))
  partial[j]=Math.exp(-(sampleAt[j]%1)/(48000*tau))
 }
}
class Detector{
 constructor(speed,threshold){
  this.speed=f(speed);this.threshold=f(threshold)
  this.low=f(this.threshold+f(f(-.05)*this.threshold))
  this.reset()
 }
 reset(){this.score=0;this.state=false}
 update(match){
  this.score=f(this.score+f(this.speed*f(match-this.score)))
  return this.state=this.score>=(this.state?this.low:this.threshold)
 }
}
export class RingAcquisition extends RingScaler{
 constructor(){
  super()
  this.cap=new Float64Array(6)
  this.excite=new Detector(.01,.5)
  this.trigger=new Detector(.05,.9)
  this.pitch=new Detector(.01,.5)
  this.audio=new Int16Array(24)
  this.status=[new Float32Array(8),new Float32Array(8)]
 }
 // Firmware runs DetectAudioNormalization before Read. The codec has an
 // extra block of latency relative to the ADC and the strum GPIO.
 detect(audio,level,normal){
  let count=0
  for(let k=0;k<24;k+=8){
   const s=audio[k]
   if(s>50&&s<1500)count++
   else if(s<-50&&s>-1500)count--
  }
  this.internalExciter=this.excite.update(f(count/3)*(this.prevBit?-1:1))
  if(this.internalExciter)audio.fill(0)
  this.internalStrum=this.trigger.update(this.bit===(normal?this.bit:level)?1:-1)
  const x=this.adc[5]/4096-.75
  const polarity=x>-.5&&x<.5?(x<0?-1:1):0
  this.internalNote=this.pitch.update(polarity*(this.bit?-1:1))
  this.rising=this.high&&!this.prevHigh
  this.prevBit=this.bit
  this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0
  this.bit=!!(this.seed>>>31)
  this.prevHigh=this.high
  this.high=normal?this.bit:level
 }
 start(p,volts,pitch,normal){
  const a=this.adc
  this.excite.reset();this.trigger.reset();this.pitch.reset()
  this.seed=0x21;this.bit=this.prevBit=this.high=this.prevHigh=this.gpio=false
  for(let j=0;j<6;j++){
   this.cap[j]=rail(inputTarget(j,j===5?(pitch?.[0]??0):volts[pin[j]]))
   a[j]=code(this.cap[j]/3.3)
  }
  a[6]=code((p.extras[8]-12)/60);a[7]=code(p.v[0])
  for(let j=0;j<8;j++)a[8+j]=pot(p,j)
  this.mux=7;this.collect=true;this.pending=a[15]
  // Warm the hidden normal contacts only on mode entry. No synthesized audio,
  // host clock, knob or cable movement is played during this settling period.
  for(let k=0;k<128;k++){
   this.audio.fill(p.extras[5]===1?(this.prevBit?-256:256):0)
   this.detect(this.audio,false,normal)
   this.acquire(5,pitch?pitch[0]:this.bit?probeV:0,null,0)
  }
  this.active=true
 }
 // Sample inside the aperture interval, then keep integrating to the end
 // of this block. The completed ADC1 words enter Read on the NEXT call.
 acquire(j,held,wire,base){
  const t=sampleAt[j]|0,k=step[j]
  let y=this.cap[j]
  if(wire){
   for(let i=0;i<24;i++){
    const u=inputTarget(j,wire[base+i])
    if(i===t)this.adc[j]=code(rail(u+(y-u)*partial[j])/3.3)
    y=rail(u+(y-u)*k)
   }
  }else{
   const u=inputTarget(j,held)
   this.adc[j]=code(rail(u+(y-u)*heldAt[j])/3.3)
   y=rail(u+(y-u)*heldEnd[j])
  }
  this.cap[j]=y
 }
 scanJack(p,volts,samples,wired,i,host,fire){
  const pitch=host?.ringsPitch,gate=host?.ringsStrum,audio=host?.inputs?.[0]
  const trigger=p.extras[1],source=p.extras[5]
  const normal=!gate&&(trigger===1||trigger===2)
  const prime=!this.active
  if(prime)this.start(p,volts,pitch,normal)
  if(gate)this.gpio=gate[i]>=(this.gpio?.5:1)
  else this.gpio=false
  if(source===2&&audio){
   for(let j=0;j<24;j++)this.audio[j]=short(audio[i+j])
  }else this.audio.fill(source===1?(this.prevBit?-256:256):0)
  this.detect(this.audio,gate?this.gpio:!!fire,normal)
  this.read(this.internalNote,prime,cvZero)
  this.note=this.internalNote?0:f(f(66.67)+f(f(-84.26)*this.lp[5]))
  // Physical STRUM samples a GPIO level at 2 kHz. Studio's virtual
  // Trigger/Direct jacks retain sample-accurate events when no cable is in.
  const manual=!gate&&!normal
  // The normal probe itself also toggles GPIO. The real Strummer ignores
  // those raw edges in auto mode. Do not inject them as virtual impulses.
  this.fire=manual?fire:source===0&&this.internalStrum?(gate?0:fire):+this.rising
  this.strumMode=manual?trigger:this.internalStrum?(this.internalNote?2:1):0
  this.source=this.internalExciter?1:source===0?0:2
  // Copy the three normalization flags and detector scores for the frame
  // actually heard, including the first half of a split worklet packet.
  const r=this.status[i?1:0]
  r[0]=+this.internalStrum;r[1]=+this.internalNote;r[2]=+this.internalExciter
  r[3]=this.trigger.score;r[4]=this.pitch.score;r[5]=this.excite.score
  r[6]=this.note;r[7]=this.tonic
  // ADC1 DMA and the two-phase ADC2 mux run after the current control read.
  for(let j=0;j<5;j++){
   const k=pin[j]
   this.acquire(j,volts[k],wired&(1<<k)?samples:null,k*48+i)
  }
  this.acquire(5,this.bit?probeV:0,pitch,i)
  this.adc[6]=code((p.extras[8]-12)/60);this.adc[7]=code(p.v[0])
  if(this.collect){
   this.adc[8+this.mux]=this.pending
   this.mux=(this.mux+1)&7
  }else this.pending=pot(p,this.mux)
  this.collect=!this.collect
 }
}
const heldAt=step.map((k,j)=>Math.pow(k,sampleAt[j]))
const heldEnd=step.map(k=>Math.pow(k,24))
