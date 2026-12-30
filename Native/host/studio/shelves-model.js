// D’APRÈS / Strata. Independent nominal transfer model of Shelves.
// See shelves-notes.txt and shelves-test.mjs for board references and limits.
import {ShelvesDetector} from './shelves-detector.js'
export {captureShelvesLamps} from './shelves-detector.js'
const unit=(x,a,b)=>x<a?a:x>b?b:x
const rail=v=>unit(v,-10.5,10.5)
const freq=knob=>20*1000**knob
const at=hz=>Math.log(hz/20)/Math.log(1000)
const k=Math.PI/48000
// The ten control summers have a 560 pF feedback capacitor. Work in
// control space (log frequency, dB, log Q) before applying the VCA law.
const pole=ohms=>Math.exp(-1/(48000*ohms*560e-12))
const pitchPole=pole(18000),gainPole=pole(12000),qPole=pole(22000)
const octaves=Math.log2(1000),lowPos=at(1),highPos=at(21400),maxQ=Math.log2(1000)
const smooth=(x,y,a)=>Math.abs(x-y)<1e-13?y:y+a*(x-y)
class ControlRC{
 constructor(){
  this.pitch=new Float64Array(4);this.db=new Float64Array(4)
  this.q=new Float64Array(2);this.active=false
 }
 seed(c,p,ext){
  // Prime the panel at DC on cold start. A live path change preserves
  // the actual control voltages at the preceding output sample.
  const e=p.extras,warm=c.freq[0]>0
  for(let i=0;i<4;i++){
   this.pitch[i]=warm?at(c.freq[i]):e[i]
   this.db[i]=warm?c.db[i]:unit((p.v[i]-.5)*30+(i===0?-1:i===3?1:0)*ext*9,-40,15)
  }
  for(let i=0;i<2;i++)this.q[i]=warm?Math.log2(c.q[i]):e[7]===1?Math.log2(40)*e[4+i]-1:Math.log2(10)*e[4+i]
 }
}
class Pole{
 constructor(){this.z=0}
 step(input,g){
  const v=(input-this.z)*g/(1+g),y=this.z+v
  this.z=rail(y+v)
  return rail(y)
 }
}
class Variable{
 constructor(){this.z1=0;this.z2=0;this.low=0;this.high=0;this.band=0}
 step(u,g,d){
  const b=(this.z1+g*(u-this.z2))/(1+g*(g+d)),l=this.z2+g*b
  this.z1=rail(2*b-this.z1);this.z2=rail(2*l-this.z2)
  this.low=rail(l);this.band=rail(b);this.high=rail(u-l-d*b)
  return this.band*d
 }
}
// 0..3 are ordered bottom to top in frequency. The two mid filters remain
// parallel even if their centre frequencies cross. Band taps precede gain.
class Shelves {
 constructor(){
  this.detector=new ShelvesDetector()
  this.cv=new ControlRC()
  this.lo=new Pole();this.hi=new Pole();this.a=new Variable();this.b=new Variable()
  this.coeff=new Float64Array(4);this.gain=new Float64Array(4)
  this.damp=new Float64Array(2)
  this.freq=new Float64Array(4);this.db=new Float64Array(4).fill(NaN)
  this.q=new Float64Array(2)
 }
 tick(p,io){
  const e=p.extras,x=io.input,o=io.out
  const wide=e[7]===1,cv=this.cv,on=e[8]===1
  if(on&&!cv.active)cv.seed(this,p,io.extension)
  cv.active=on
  const u=rail(x[0]*(e[6]?.25:.5))
  // The ten RC states must still settle at sample rate. With RC off,
  // recalculate only the first sample of a verified constant block.
  if(on||!io.hold){
   for(let i=0;i<4;i++){
    const shift=x[1]+x[3+2*i]
    let f,db=unit((p.v[i]-.5)*30+3*(x[2]+x[4+2*i])+(i===0?-1:i===3?1:0)*io.extension*9,-40,15)
    if(on){
     const goal=unit(e[i]+shift/octaves,lowPos,highPos)
     cv.pitch[i]=smooth(cv.pitch[i],goal,pitchPole)
     f=unit(freq(cv.pitch[i]),1,21400)
     db=cv.db[i]=smooth(cv.db[i],db,gainPole)
    }else f=unit(freq(e[i])*2**shift,1,21400)
    if(f!==this.freq[i]){this.freq[i]=f;this.coeff[i]=Math.tan(k*f)}
    if(db!==this.db[i]){this.db[i]=db;this.gain[i]=10**(db/20)-1}
    io.info[i]=db
   }
   for(let i=0;i<2;i++){
    let q
    if(on){
     const span=wide?Math.log2(40)*e[4+i]-1:Math.log2(10)*e[4+i]
     cv.q[i]=smooth(cv.q[i],unit(span+x[11+i]*.75,-2,maxQ),qPole)
     q=unit(2**cv.q[i],.25,1000)
    }else q=unit((wide?.5*40**e[4+i]:10**e[4+i])*2**(x[11+i]*.75),.25,1000)
    this.q[i]=q;this.damp[i]=1/q
   }
  }
  const l=this.lo.step(u,this.coeff[0]),h=u-this.hi.step(u,this.coeff[3])
  const b1=this.a.step(u,this.coeff[1],this.damp[0])
  const b2=this.b.step(u,this.coeff[2],this.damp[1])
  o[0]=rail(2*(u+this.gain[0]*l+this.gain[1]*b1+this.gain[2]*b2+this.gain[3]*h))
  this.detector.tick(o[0])
  o[1]=-this.a.high;o[2]=this.a.band;o[3]=-this.a.low
  o[4]=-this.b.high;o[5]=this.b.band;o[6]=-this.b.low
 }
}
export const shelvesModel={
 controlStart:1,
 labels:'Low shelf,Peak I,Peak II,High shelf,Tilt',
 values:[.63,.34,.74,.57,.13],modes:'Equalizer',
 description:'Tilt lowers the bass and lifts the treble. Drag a point to tune its frequency and gain. The six filter taps run before the gain controls.',
 inputs:[['Signal','Left'],['All · frequency','Open'],['All · gain','Open'],
  ['Low · frequency','Open'],['Low · gain','Open'],['I · frequency','Open'],['I · gain','Open'],
  ['II · frequency','Open'],['II · gain','Open'],['High · frequency','Open'],['High · gain','Open'],['Q I','Open'],['Q II','Open']],
 outputs:['EQ','HP I','BP I','LP I','HP II','BP II','LP II'],monitor:[0,0],
 spec:[[0,'Low · Hz',at(90)],[1,'Peak I · Hz',at(420)],[2,'Peak II · Hz',at(2260)],[3,'High · Hz',at(8800)],
  [4,'Q I',.42],[5,'Q II',.62],[6,'Input pad',0,'0 dB|−6 dB'],[7,'Q calibration',0,'Manual · 1–10|Spec · 0.5–20'],
  [8,'CV response',0,'Studio 18|Board RC']],
 display:(i,x,p)=>i<4?Math.round(freq(x))+' Hz':i<6?(p.extras[7]?.5*40**x:10**x).toFixed(2):'',
 create:()=>new Shelves()
}
