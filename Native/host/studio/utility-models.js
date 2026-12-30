// D’APRÈS, voltage-domain reductions of MI Links v4.0, Kinks v4.1 and Ears
// v4.0b. Original circuits by Émilie Gillet. Ears also credits Tom Whitwell.
// Nominal high-impedance loads. See utility-notes.txt for the circuit model.
import {linksSpec,linksGain} from './links-load.js'
import {loaded,loadSpec,timingSpec} from './mix-load.js'
const dt=1/48000
const rail=(x,v)=>x>v?v:x< -v?-v:x
const at=(io,i)=>io.connected[i]?io.input[i]:0
const pole=tau=>1-Math.exp(-dt/tau)
const parallel=(r,s)=>r*s/(r+s)
const linksTau=100e3*10e-12
const linksPole=pole(linksTau),linksA=Math.exp(-dt/linksTau),linksB=linksTau/dt*linksPole
const ramp=(y,last,x)=>x+linksA*(y-last)-linksB*(x-last)

const links={
 labels:'Mult trim,Sum A,Sum B,Mix trim,Difference',
 values:[1,1,1,1,.35],
 modes:'Mult + sum + mix',
 description:'Three buffered copies, two identical sums and a three-input mixer. Difference fades the second sum from A plus B to A minus B.',
 inputs:[['Mult','Left'],['Sum A','Left'],['Sum B','Right'],['Mix A','Left'],['Mix B','Right'],['Mix C','Open']],
 outputs:['Mult 1','Mult 2','Mult 3','Sum 1','Sum 2','Mix'],
 monitor:[3,4],
 spec:[[0,'Mix A trim',1],[1,'Mix B trim',1],[2,'Mix C trim',1],loadSpec,...linksSpec,timingSpec],
 create:()=>({
  receivers:new Uint16Array(6),
  sum:0,mix:0,difference:0,lastSum:0,lastMix:0,lastDifference:0,
  tick(p,io){
   const v=p.v,e=p.extras,o=io.out
   // IC1 three independent OPA4171 followers. All six input switches go to GND.
   o[0]=o[1]=o[2]=rail(at(io,0)*v[0],11.3)
   const a=at(io,1)*v[1],b=at(io,2)*v[2]
   // IC2 and IC4 both invert twice. R15/R18 is 33k/100k.
   const mix=.33*v[3]*(at(io,3)*e[0]+at(io,4)*e[1]+at(io,5)*e[2])
   const plus=rail(a+b,10),minus=rail(a-b,10),combined=rail(mix,10)
   if(e[10]){
    this.sum=ramp(this.sum,this.lastSum,plus)
    this.mix=ramp(this.mix,this.lastMix,combined)
    this.difference=ramp(this.difference,this.lastDifference,minus)
   }else{
    this.sum+=linksPole*(plus-this.sum)
    this.mix+=linksPole*(combined-this.mix)
    this.difference+=linksPole*(minus-this.difference)
   }
   this.lastSum=plus;this.lastMix=combined;this.lastDifference=minus
   o[3]=this.sum
   o[4]=this.sum+io.extension*(this.difference-this.sum)
   o[5]=this.mix
   // Individual 51 Ω source resistors. Indicator taps precede these.
   const load=loaded(p,51)
   if(load!==1){
    if(e[11])for(let j=0;j<6;j++)o[j]*=linksGain(p,j,io.patched[j],this.receivers)
    else for(let j=0;j<6;j++)if(io.patched[j])o[j]*=load
   }
   io.info[0]=o[0];io.info[1]=o[3];io.info[2]=o[4];io.info[3]=o[5]
  }
 })
}

const noiseHP=pole(100e3*100e-9)
const triggerRC=(10e3+100e3)*100e-12
const comparator=11.7*10/1010
const pulseDecay=1-pole(triggerRC)
const kinks={
 labels:'Sign trim,Logic A,Logic B,Sample trim,Held fold',
 values:[1,1,1,1,.38],
 modes:'Sign + logic + hold',
 description:'Invert, rectify and compare two voltages. An open Sample jack takes internal noise. Held fold multiplies the full wave by the sampled voltage.',
 inputs:[['Sign','Left'],['Logic A','Left'],['Logic B','Right'],['Sample','Open'],['Trigger','Gate']],
 outputs:['Invert','Half wave','Full wave','Maximum','Minimum','Noise','Hold'],
 monitor:[0,2],
 spec:[[0,'Noise trim',1],[1,'Acquisition',0,'JFET aperture|Instant|Fractional JFET']],
 create:()=>({
  seed:0x6b696e6b,noiseDC:0,held:0,trig:0,cap:0,open:false,
  aperture:0,tracked:0,samplePlug:0,
  tick(p,io){
   const v=p.v,o=io.out
   // D3/D4 and IC1A create -0.5 max(x,0). IC1D and IC1C recombine it.
   const x=at(io,0)*v[0],half=Math.max(0,x)
   const a=at(io,1)*v[1],b=at(io,2)*v[2]
   o[0]=rail(-x,10);o[1]=rail(half,10)
   o[3]=rail(Math.max(a,b),10);o[4]=rail(Math.min(a,b),10)

   // A repeatable noise surrogate passes through the C10/R29 high-pass
   // and the -R27/R29 amplifier. J11 stays connected to J9's normal even
   // when the noise output itself has a cable inserted.
   let u=0
   for(let i=0;i<3;i++){
    let r=this.seed
    r^=r<<13;r^=r>>>17;r^=r<<5
    this.seed=r
    u+=r/2147483648
   }
   const raw=.11*u
   this.noiseDC+=noiseHP*(raw-this.noiseDC)
   o[5]=rail(-15*(raw-this.noiseDC)*p.extras[0],11.3)
   const src=io.connected[3]?io.input[3]:o[5]
   // C12/R30/R28 differentiate the trigger. D12 limits the negative
   // excursion. Q3 tracks while the comparator drives the gate high.
   const trig=at(io,4)
   const edge=Math.max(-.55,this.cap+trig-this.trig)
   this.trig=trig;this.cap=edge*pulseDecay
   const on=edge*(100/110)>comparator
   if(p.extras[1]===2){
    // A voltage step at J10, a continuous ramp at J9. If the previous
    // sample tracked and this one holds, solve the comparator crossing
    // in between. A falling edge can shut Q3 at this very boundary.
    const sample=src*v[3]
    if(on)this.held=rail(sample,11.3)
    else if(this.aperture>0&&this.samplePlug===io.connected[3]){
     const t=Math.min(1,triggerRC/dt*Math.log(this.aperture/comparator))
     this.held=rail(this.tracked+(sample-this.tracked)*t,11.3)
    }
    // Avoid interpolating across a change of normal or acquisition mode.
    this.aperture=on?edge*(100/110):0
    this.tracked=sample;this.samplePlug=io.connected[3]
   }else{
    this.aperture=0
    if(on&&(!this.open||!p.extras[1]))this.held=rail(src*v[3],11.3)
   }
   this.open=on
   o[6]=this.held
   const signed=rail(this.held/5,1)
   o[2]=rail(2*half-x,10)*(1+io.extension*(signed-1))
   io.info[0]=o[0];io.info[1]=o[3];io.info[2]=o[4];io.info[3]=o[6]
  }
 })
}

// Ears. IC2 is on VCC/GND. IC1 and IC3 have bipolar supplies.
const vcc=11.7,high=vcc-1.5,low=.02
const attack=[parallel(100e3,2.7e3),parallel(100e3,20e3),100e3]
const release=[parallel(430e3,10e3),parallel(430e3,100e3),430e3]
const divider=[14,6,4] // R16/R17/R21 + R22, R20 or open
const inputHP=pole(4.7e-6*1e6),outHP=pole(4.7e-6*100510)
const detectorHP=pole(4.7e-6*100e3),rectLP=pole(200e3*1e-9)
const gateLP=pole(200e3*68e-12),slowPole=pole(.06)
const diode=.34
// Ears v40. R1 is outside IC1's feedback. Opening SJ2 inserts C16
// ahead of R1, while C15 continues to sense the unloaded amplifier.
const earsReceiver=[0,100e3,25e3,10e3].map(r=>r&&({
 gain:r/(r+510),pole:pole(4.7e-6*(r+510))
}))
const ears={
 labels:'Gain,Attack trim,Release trim,Threshold trim,Transient',
 values:[.15,.5,.5,.5,.32],
 modes:'Preamp + follower',
 description:'Open Input uses a simulated contact mic on each strike. Set the three jumpers in Panel. Transient emphasises attacks while reducing sustained sound.',
 inputs:[['Input','Left']],outputs:['Audio','Envelope','Gate'],monitor:[0,0],
 spec:[
  [0,'JP1 attack',0,'Fast · 1–2|Medium · 2–3|Slow · open'],
  [1,'JP2 threshold',0,'Low · 1–2|Medium · 2–3|High · open'],
  [2,'JP3 release',1,'Fast · 2–3|Medium · 1–2|Slow · open'],
  [3,'SJ1 input',0,'DC · closed|AC · open'],
  [4,'SJ2 output',0,'DC · closed|AC · open'],
  [5,'Piezo level',.65],[6,'Piezo decay',.38],
  [9,'J2 receiver',0,'Studio 18|100 kΩ|25 kΩ|10 kΩ'],
  [10,'J2 connection',0,'Virtual receiver|Cable only']
 ],
 create:()=>({
  sensor:0,phase:0,ring:0,decay:-1,dcIn:0,dcOut:0,dcDetector:0,j2Cap:0,
  rect:0,env:0,open:false,gate:low,slow:0,
  gain:-1,multiplier:1,feedback:1,boost:0,
  A:-1,R:-1,jA:-1,jR:-1,jT:-1,T:-1,
  attackK:0,attackGain:0,releaseK:0,releaseGain:0,
  up:0,down:0,
  tick(p,io){
   const v=p.v,e=p.extras,o=io.out
   if(e[6]!==this.decay){
    this.decay=e[6];this.ring=Math.exp(-dt/(.007+.19*e[6]*e[6]))
   }
   if(io.hit&&!this.contact?.active){this.sensor=1;this.phase=0}
   let raw
   if(io.connected[0]){
    if(this.contact?.active)this.contact.reset()
    raw=io.input[0]
   }else if(this.contact?.active)raw=this.contact.sample(e)
   else{
    const phi=this.phase
    raw=e[5]*this.sensor*(2.15*Math.cos(phi)+1.47*Math.cos(2.41*phi)+.9*Math.cos(4.17*phi))
   }
   this.sensor*=this.ring
   this.phase+=2*Math.PI*417*dt
   this.dcIn+=inputHP*(raw-this.dcIn)
   const signal=raw-(e[3]?this.dcIn:0)
   // R7 is a linear 50k divider. The wiper sees R6 in parallel with
   // the remaining track and R8. C7 bypasses the feedback resistance.
   if(v[0]!==this.gain){
    this.gain=v[0]
    const rf=50e3*this.gain
    this.multiplier=rf/parallel(10e3,50e3-rf+510)
    this.feedback=rf?pole(22e-12*rf):1
   }
   this.boost+=this.feedback*(this.multiplier*signal-this.boost)
   const amp=rail(signal+this.boost,10.6)
   this.dcOut+=outHP*(amp-this.dcOut)
   const receiver=!p.original&&earsReceiver[e[9]]
   const load=receiver&&(!e[10]||io.patched?.[0])?receiver:null
   // Keep the previous 100 kΩ path warm for exact bypass. A disconnected
   // virtual C16 retains charge until shorted by SJ2 or reconnected.
   if(!e[4])this.j2Cap=0
   else if(load)this.j2Cap+=load.pole*(amp-this.j2Cap)
   else if(!receiver)this.j2Cap=this.dcOut
   const main=amp-(e[4]?(load?this.j2Cap:this.dcOut):0)

   // C15 feeds two 200k inverting inputs in parallel. R33, R34 and R35
   // give full-wave unity gain. C14 filters the rectifier before D5/D6.
   this.dcDetector+=detectorHP*(amp-this.dcDetector)
   this.rect+=rectLP*(Math.abs(amp-this.dcDetector)-this.rect)
   if(this.jA!==e[0]||this.A!==v[1]){
    this.jA=e[0];this.A=v[1]
    const r=attack[this.jA]*2**(4*(this.A-.5))
    this.attackK=pole(parallel(1e6,r)*1e-6);this.attackGain=1e6/(1e6+r)
   }
   if(this.jR!==e[2]||this.R!==v[2]){
    this.jR=e[2];this.R=v[2]
    const r=release[this.jR]*2**(4*(this.R-.5))
    this.releaseK=pole(parallel(1e6,r)*1e-6);this.releaseGain=1e6/(1e6+r)
   }
   if(this.jT!==e[1]||this.T!==v[3]){
    this.jT=e[1];this.T=v[3]
    const scale=2**(2*(this.T-.5))/divider[this.jT]
    this.up=(vcc+high)*scale;this.down=(vcc+low)*scale
   }
   if(this.rect>this.env+diode)
    this.env+=this.attackK*((this.rect-diode)*this.attackGain-this.env)
   else if(this.rect<this.env-diode)
    this.env+=this.releaseK*((this.rect+diode)*this.releaseGain-this.env)
   else this.env*=1-leak
   this.open=this.env>(this.open?this.down:this.up)
   // Invert !GATE with the R12 + R13 offset and C10/R14 feedback.
   const drive=this.open?vcc*2/3-low:low
   this.gate+=gateLP*(drive-this.gate)
   this.slow+=slowPole*(this.rect-this.slow)
   const edge=Math.max(0,this.rect-this.slow)
   const accent=.18+1.82*edge/(this.rect+.08)
   o[0]=rail(main*(1+io.extension*(accent-1)),11.3)
   if(load)o[0]*=load.gain
   o[1]=this.env;o[2]=this.gate
   io.info[0]=o[0];io.info[1]=o[1];io.info[2]=o[2];io.info[3]=+(this.rect>vcc*5/6)
  }
 })
}
const leak=pole(1e6*1e-6)
export const utilityModels={links,kinks,ears}
