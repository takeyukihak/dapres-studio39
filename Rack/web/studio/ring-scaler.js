// Control arithmetic adapted from rings/cv_scaler.cc, © 2015 Emilie Gillet.
// MIT license and details of the host-side ADC are in ring-cv-notes.txt.
// The original channel order is frequency, structure, brightness, damping,
// position. The five physical jacks run left to right in a different order.
const panelIndex=[1,3,0,2,4]
const f=Math.fround
const alpha=Float32Array.of(1,.1,.1,.05,.01,1,.01,.01,.01,.01,.01,.005,.005,.005,.005,.005)
const sat=(x,hi=1)=>Math.max(0,Math.min(hi,x))
const adc=x=>Math.max(0,Math.min(4095,Math.floor(x*4096)))
const vref=3.3, bias=10*20/120, gain=20/100
const offset=adc(bias/vref)/4096
const normalFM=vref*100/(3300+100)
// rings_v30.brd: R26/C29 (FM), R18/C26, R25/C28, R31/C36, R32/C38.
// Each input sees 100 kΩ, 20 kΩ feedback and a 120 kΩ bias resistor.
const fmTau=20e3*2.2e-9,cvTau=20e3*10e-9
const fmStep=Math.exp(-1/(48000*fmTau)),cvStep=Math.exp(-1/(48000*cvTau))
const fmRC=Math.exp(-.0005/fmTau),cvRC=Math.exp(-.0005/cvTau)
const rail=v=>Math.max(0,Math.min(vref,v))
const mix=(prev,target,k)=>f(prev+f(k*f(target-prev)))
const positive=x=>x<0?-1:1
const pot=(p,index)=>index<11?p.v[index-7]:(p.ring.amount[panelIndex[index-11]]+1)*.5

export class RingScaler{
 constructor(){
  this.adc=new Uint16Array(16)
  this.settled=false;this.settledADC=new Uint16Array(16)
  this.settledInternal=false;this.settledZero=offset
  this.lp=new Float32Array(16)
  this.cv=new Float64Array(5)
  this.nextCV=new Float64Array(5)
  this.previousPins=0
  this.patch=new Float32Array(4)
  this.adc[5]=adc((10*47/180)/vref)
  this.chord=this.transpose=this.fm=this.fmCV=this.tonic=0
  this.phase=this.pending=0
  this.active=false
 }
 // Sample the capacitor at t=0 or 24, then evolve it over the next 24
 // sample intervals. Keep the future value separate from the ADC reading.
 // In particular, t=48 belongs to the next block even if the cable is
 // removed or rerouted at that boundary. Unpatched DC and the older
 // two-point API retain their held-interval control law.
 scan(p,volts,samples=null,pins=0,start=0){
  const a=this.adc,prime=!this.active
  for(let i=0;i<5;i++){
   const j=panelIndex[i],bit=1<<j,v=bias-gain*volts[j]
   const hold=i?cvRC:fmRC
   const dynamic=(pins|this.previousPins)&bit
   const at=prime?rail(v):dynamic?this.nextCV[i]:rail(v+(this.cv[i]-v)*hold)
   this.cv[i]=at
   a[i]=adc(at/vref)
   if(pins&bit){
    const step=i?cvStep:fmStep,end=j*48+start+24
    let y=at
    for(let k=end-24;k<end;k++){
     const u=bias-gain*samples[k]
     y=rail(u+(y-u)*step)
    }
    this.nextCV[i]=y
   }else{
    this.nextCV[i]=rail(v+(at-v)*hold)
   }
  }
  this.previousPins=pins
  a[6]=adc((p.extras[8]-12)/60)
  a[7]=adc(p.v[0])
  // ADC2 alternates starting and collecting a conversion. A mux scan
  // covers eight panel controls in sixteen reads (8 ms).
  if(prime){
   for(let i=8;i<16;i++)a[i]=adc(pot(p,i))
   this.pending=a[15]
   this.phase=0
  }else if(this.phase&1){
   const next=this.phase>>1
   a[8+((next+7)&7)]=this.pending
   this.pending=adc(pot(p,8+next))
  }
  this.phase=(this.phase+1)&15
  this.active=true
  this.read(p.extras[1]===2,prime)
 }
 // CvScaler::Read in float32. A newly opened instrument starts with the
 // controls at rest. Subsequent reads keep the firmware's time constants.
 read(internal=false,prime=false,zero=offset){
  // Keep the analog scan and multiplexer running even at rest. Only an
  // exact fixed point of the digital filters and hysteresis can be reused.
  if(!prime&&this.settled&&this.settledInternal===internal&&Object.is(this.settledZero,zero)){
   let i=0
   while(i<16&&this.adc[i]===this.settledADC[i])i++
   if(i===16)return
  }
  this.filter(internal,prime,zero)
 }
 filter(internal,prime,zero){
  const oldFM=this.fmCV,oldTranspose=this.transpose,oldChord=this.chord
  let fixed=!prime
  const a=this.adc,lp=this.lp
  for(let i=0;i<16;i++){
   let value=a[i]/4096
   if(i<5)value=f(zero-value)
   if(i>=11){
    const k=value-.5,sq=f(k*k*4)
    value=positive(k)*f((i===11?f(sq*sq):sq)*f(3.3))
   }
   const old=lp[i]
   lp[i]=prime?value:mix(lp[i],value,alpha[i])
   if(fixed&&!Object.is(old,lp[i]))fixed=false
  }
  for(let i=0;i<4;i++){
   const v=f(f(lp[1+i]*lp[12+i])+lp[7+i])
   this.patch[i]=sat(v,i?1:f(.9995))
  }
  const fm=f(lp[0]*48)
  this.fmCV=prime||Math.abs(f(fm-this.fmCV))>=f(.8)?fm:mix(this.fmCV,fm,f(.02))
  this.fm=Math.max(-48,Math.min(48,f(this.fmCV*lp[11])))
  const trans=f(60*lp[6])
  const h=prime?0:trans>this.transpose?f(-.3):f(.3)
  this.transpose=Math.trunc(f(f(trans+h)+.5))
  this.tonic=f(12+(internal?trans:this.transpose))
  // Chord selection intentionally takes the *unfiltered* structure CV.
  const chord=f(f(f(f(zero-a[1]/4096)*lp[12])+lp[7])*10)
  const j=prime?0:chord>this.chord?f(-.1):f(.1)
  this.chord=sat(Math.trunc(f(f(chord+j)+.5)),10)
  this.settled=fixed&&Object.is(oldFM,this.fmCV)&&Object.is(oldTranspose,this.transpose)&&Object.is(oldChord,this.chord)
  if(this.settled){
   this.settledADC.set(a)
   this.settledInternal=internal;this.settledZero=zero
  }
 }
}
export const frequencyNormal=normalFM
