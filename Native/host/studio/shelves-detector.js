// IC14 on v05 and v60. See shelves-notes.txt for nominal semiconductor
// assumptions. This parallel detector does not clamp or modify the signal.
const fs=48000,dt=1/fs
const reference=10
// R117 and R118 form a 5 V Thevenin source at 50k. R115 adds 100k.
const senseRC=(100e3+50e3)*100e-9
const fall=Math.exp(-dt/senseRC)
export const shelvesThreshold=3*reference*(.5-100/(100+220+100))
// C55 charges through R113 and discharges through R114 and R116.
// Q1 base loading is approximated by a constant forward junction voltage.
const base=.65,drive=10.5-.6,knee=base*122/22
const lowOff=122e3*100e-9,highOff=100e3*100e-9
const lowOn=1/(1/12e3+1/122e3)*100e-9,highOn=1/(1/12e3+1/100e3)*100e-9
const goLow=drive*122/134,goHigh=(drive*100+base*12)/112
const lowAttack=Math.exp(-dt/lowOn),highAttack=Math.exp(-dt/highOn)
const lowRelease=Math.exp(-dt/lowOff),highRelease=Math.exp(-dt/highOff)
function charge(x,t){
 if(x<knee){
  const y=goLow+(x-goLow)*(t===dt?lowAttack:Math.exp(-t/lowOn))
  if(y<=knee)return y
  t-=lowOn*Math.log((goLow-x)/(goLow-knee))
  x=knee
 }
 return goHigh+(x-goHigh)*(t===dt?highAttack:Math.exp(-t/highOn))
}
function discharge(x,t){
 if(x>knee){
  const y=base+(x-base)*(t===dt?highRelease:Math.exp(-t/highOff))
  if(y>=knee)return y
  t-=highOff*Math.log((x-base)/(knee-base))
  x=knee
 }
 return x*(t===dt?lowRelease:Math.exp(-t/lowOff))
}
export class ShelvesDetector{
 constructor(){
  this.bias=0;this.reservoir=0;this.peak=0;this.index=0
  this.history=new Float32Array(48*4)
 }
 tick(volts){
  const ac=volts-this.bias,amp=Math.abs(ac)
  this.bias+=ac*(1-fall)
  const duration=amp<=shelvesThreshold?0:amp*fall>=shelvesThreshold?dt:senseRC*Math.log(amp/shelvesThreshold)
  const before=this.reservoir
  const high=duration?charge(before,duration):before
  const power=high>knee?Math.min(1,(high-knee)/(goHigh-knee)):0
  this.reservoir=duration<dt?discharge(high,dt-duration):high
  const i=this.index,h=this.history
  this.peak=i?Math.max(this.peak,power):power
  h[4*i]=ac;h[4*i+1]=this.reservoir;h[4*i+2]=power;h[4*i+3]=duration*fs
  this.index=i===47?0:i+1
 }
}
export function captureShelvesLamps(s,a,n,b){
 const c=s.circuit.engine.detector
 if(!b||c.peak>a[n])a[n]=c.peak
 if(b===47)a[n+1]=c.reservoir
}
// Single Studio packet. Keep one envelope pair per 32 samples and four
// summary values. The display never reads beyond the current audio sample.
export function recordShelves(a,s,k,t){
 const h=s.circuit.engine.detector.history,j=k*4
 const x=Math.abs(h[j]),power=h[j+2],i=4+(t>>5)
 if(!t){a[0]=0;a[2]=0;a[3]=0}
 if(power>a[0])a[0]=power
 a[1]=h[j+1]
 if(x>a[2])a[2]=x
 a[3]+=h[j+3]
 if(!(t&31)){a[i]=x;a[i+32]=power}
 else{if(x>a[i])a[i]=x;if(power>a[i+32])a[i+32]=power}
}
