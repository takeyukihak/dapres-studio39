// Voltage-domain models of Blades v4 and Ripples v9/v4. See filter-notes.txt
// for the board references, equations, assumptions and limits of these models.
const pi=Math.PI, fs=48000
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const unit=x=>clamp(x,0,1)
const mix=(a,b,t)=>a+t*(b-a)
const parallel=(a,b)=>a*b/(a+b)
import {bladesTaper,foldValue,foldSpec,ripplesGain,gainLaw,gainSpec,lpNormal,lpTransfer,curveRead} from './blades-curves.js'
export {bladesTaper,ripplesGain}
const lp=(r,c)=>1-Math.exp(-1/(fs*r*c))
const hz=(lo,hi,knob,cv)=>clamp(lo*2**(knob*Math.log2(hi/lo)+cv),2,21000)
const read=(io,j,normal=0)=>io.connected[j]?io.input[j]:normal
// Piecewise-linear centre and a smooth rail knee. Unity slope at both joins.
function limit(x,start=8,span=2.5){
 return x>start?start+span*Math.tanh((x-start)/span):
        x< -start?-start+span*Math.tanh((x+start)/span):x
}
// Passive antiparallel 1N4148 pair fed through 100k. Solve once for the
// shared curve of the four identical clamps, then interpolate at audio rate.
const diode=new Float64Array(4097)
for(let i=1;i<diode.length;i++){
 const u=i/512
 let a=0,b=Math.min(.8,u)
 for(let n=0;n<30;n++){
  const v=(a+b)*.5
  if(v+.000504*Math.sinh(v/.0453)>u)b=v
  else a=v
 }
 diode[i]=(a+b)*.5
}
function pair(x){
 const u=Math.min(Math.abs(x)*512,4095.99999),k=u|0
 return Math.sign(x)*mix(diode[k],diode[k+1],u-k)
}
const fold=x=>{
 // Non-inverting diode pair and inverting input share an op amp. First
 // stage has Rf/Rin = 30k/100k, the next is 100k/100k.
 const y=1.3*pair(x)-.3*x
 return 2*pair(y)-y
}
const freqSmooth=lp(31000,220e-12),resoSmooth=lp(20000,220e-12)
const blendSmooth=lp(62000,220e-12)
const v2164=Math.LN10/(20*.033)
const normalDrive=2
const driveScale=1/((.4*100/62+normalDrive/5-.01)*(120/62)*(200/62)*(parallel(10,62)/(30+parallel(10,62))))
class Blade{
 constructor(){
  this.bp=0;this.lo=0
  this.freq=0;this.k=0;this.g=0;this.drive=0
  this.settled=false;this.shapeSettled=false;this.den=1
  this.dry=0;this.wet=0;this.r=0;this.response=0;this.logHz=0
 }
 // Cross modulation can change cutoff at every sample while both
 // panel RCs are stationary. Reuse only the individual settled controls.
 track(freq){
  const before=this.logHz
  this.logHz+=freqSmooth*(Math.log2(freq)-before)
  this.settled=before===this.logHz
  if(this.settled)return
  this.freq=2**this.logHz
  this.g=Math.tan(pi*this.freq/(fs*2))
  this.den=1+this.g*(this.g+this.k)
 }
 control(freq,res,drive,taper,mode){
  const target=Math.log2(freq)
  if(!this.freq){this.logHz=target;this.r=res;this.response=mode}
  const prev=this.logHz,priorR=this.r,priorM=this.response
  this.logHz+=freqSmooth*(target-this.logHz)
  this.freq=2**this.logHz
  this.r+=resoSmooth*(res-this.r)
  this.response+=blendSmooth*(mode-this.response)
  this.shapeSettled=priorR===this.r&&priorM===this.response
  this.settled=prev===this.logHz&&this.shapeSettled
  this.g=Math.tan(pi*this.freq/(fs*2))
  // 15k BP feedback into a 30k integrator, with 300k positive feedback.
  this.k=2*Math.exp(-v2164*this.r)-.1
  this.den=1+this.g*(this.g+this.k)
  this.drive=Math.max(0,drive)*driveScale
  // R80/R81 have grounded wipers. Each end loads its own summing branch.
  const s=parallel(10*(1-taper),62),f=parallel(10*taper,5.1)
  this.dry=(200/62)*s/(30+s)
  this.wet=(200/5.1)*f/(5.1+f)
 }
 sample(u){
  const drive=limit(this.drive*u,4.5,1.2)
  const x=limit(this.dry*drive+(this.wet?this.wet*fold(drive):0))
  // Implicit trapezoidal pair. The BP zeners are in the loop, not an
  // output-only limiter. Their incremental conductance applies above 5.5 V.
  const g=this.g,den=this.den
  let b=(this.bp+g*(x-this.lo))/den
  if(Math.abs(b)>5.5)b=Math.sign(b)*(5.5+(Math.abs(b)-5.5)*den/(den+g*28))
  const l=this.lo+g*b
  this.bp=clamp(2*b-this.bp,-32,32)
  this.lo=clamp(2*l-this.lo,-32,32)
  // IC14/15 high-pass summer includes the fixed 0.1 BP path.
  const high=x-l+.1*b
  const m=this.response*2
  return limit((120/62)*(m<1?mix(l,b,m):mix(b,high,m-1)))
 }
}
class Blades{
 constructor(){
  this.a=new Blade();this.b=new Blade()
  this.lastA=0;this.lastB=0;this.oldInput=0;this.oldInput2=0
 }
 tick(p,io){
  const a=this.a,b=this.b,v=p.v,e=p.extras,x=io.extension
  const inA=read(io,0),inB=read(io,1)
  const route=unit(e[6]+e[11]*read(io,12)/5)
  const series=unit(2*route-1)
  // Cross FM and a changing jack move cutoff at audio rate. A fixed
  // control word can reuse coefficients only after the RC states stop
  // moving exactly. Every block starts with an unconditional read.
  if(!io.hold||x||!a.settled||!b.settled){
   const cvA=read(io,2)+e[7]*read(io,4)+x*this.lastB*.32
   const cvB=read(io,3)+e[8]*read(io,5)-x*this.lastA*.32
   const freqA=hz(8,18000,v[0],cvA)
   // Coupling sums the first cutoff control voltage before filter II's trim.
   const second=p.mode===1?hz(8,18000,v[0]+v[2]-.5,cvA+cvB):hz(8,18000,v[2],cvB)
   if(io.hold&&a.shapeSettled)a.track(freqA)
   else a.control(freqA,clamp(v[1]+e[9]*read(io,6)*.2,0,1.3),e[0]*100/62+read(io,8,normalDrive)*.2-.01,foldValue(p,0),unit(e[4]+read(io,10)*.2))
   if(io.hold&&b.shapeSettled)b.track(second)
   else b.control(second,clamp(v[3]+e[10]*read(io,7)*.2,0,1.3),e[1]*100/62+read(io,9,normalDrive)*.2-.01,foldValue(p,1),unit(e[5]+read(io,11)*.2))
  }
  // Self-excitation still checks both integrator states every sample.
  if(a.k<0&&Math.abs(a.bp)+Math.abs(a.lo)<1e-12)a.bp=1e-5
  if(b.k<0&&Math.abs(b.bp)+Math.abs(b.lo)<1e-12)b.bp=1e-5
  // Two substeps, interpolated input, triangular output decimator. A patched
  // second input breaks only the normal, never the main output crossfader.
  const halfA=(this.oldInput+inA)*.5
  const midA=a.sample(halfA),midB=b.sample(io.connected[1]?(this.oldInput2+inB)*.5:mix(halfA,midA,series))
  const endA=a.sample(inA),endB=b.sample(io.connected[1]?inB:mix(inA,endA,series))
  const outA=(this.lastA+2*midA+endA)*.25,outB=(this.lastB+2*midB+endB)*.25
  this.lastA=endA;this.lastB=endB;this.oldInput=inA;this.oldInput2=inB
  io.out[0]=mix(outA,outB,route);io.out[1]=outA;io.out[2]=outB
  if(io.info){io.info[0]=a.freq;io.info[1]=b.freq;io.info[2]=route;io.info[3]=series}
 }
}

// Ripples. State variables are the four LP nodes with alternating inversions
// removed. The OTA sees the AC-coupled input and LP4 simultaneously.
const poleSmooth=lp(18000,560e-12)
const oldSense=lp(301000,220e-9),newSense=lp(34700,4.7e-6)
const oldAC=lp(101000,4.7e-6),newAC=lp(101500,4.7e-6)
const oldComp=23/(301*.33)
class Ripples{
 constructor(){
  this.a=0;this.b=0;this.c=0;this.d=0
  this.old=0;this.oldSense=0;this.dcSense=0;this.dcAmp=0
  this.hp=0;this.bp=0;this.lp=0;this.four=0
  this.prevHP=0;this.prevBP=0;this.prevLP=0;this.prevFour=0
  this.freq=0;this.logHz=0;this.q=0;this.gain=0;this.scale=0;this.settled=false;this.G=0
  this.P=1;this.G2=0;this.G3=0;this.G4=0;this.kt=0;this.qk=0;this.qt=0;this.knee=0
 }
 run(x,ac,G,q,legacy,poles){
  const p=this.P
  const A=p*this.a,B=p*this.b+G*A,C=p*this.c+G*B,D=p*this.d+G*C
  // Exact affine expression for the feedback tap D + G^4 * excitation.
  // Differential pair scale 2*Vt referred through the feedback divider.
  const knee=this.knee,t=this.G4
  const delta=(legacy?oldComp:1)*ac-D-t*x
  let feedback=0
  if(q>0){
   const qk=this.qk
   let lo=-qk,hi=qk
   feedback=qk*Math.tanh(delta/this.kt)
   for(let n=0;n<6;n++){
    const y=Math.tanh((delta-t*feedback)/knee),err=feedback-qk*y
    if(Math.abs(err)<1e-11)break
    if(err>0)hi=feedback
    else lo=feedback
    const next=feedback-err/(1+this.qt*(1-y*y))
    feedback=next>lo&&next<hi?next:.5*(lo+hi)
   }
  }
  const a=A+G*(x+feedback),b=B+this.G2*(x+feedback)
  const c=C+this.G3*(x+feedback),d=D+t*(x+feedback)
  this.a=2*a-this.a;this.b=2*b-this.b;this.c=2*c-this.c;this.d=2*d-this.d
  // The original 33k/100k input and 100k/39k & 100k/33k taps.
  // In the 2020 board SW1 selects both a BP sum and the LP sent to IC5.
  const two=legacy?-33/39*b:b
  const four=legacy?-d:d
  const bp2=legacy?33/39*(a-b):-(100/33.2)*(a-b)
  const bp4=(100/16.2)*(b-2*c+d)
  this.hp=limit(legacy?two:51/33.2*(x-2*a+b))
  this.bp=limit(legacy?bp2:mix(bp2,bp4,poles))
  this.four=legacy?limit(four):0
  this.lp=mix(two,four,poles)
 }
 tick(p,io){
  const v=p.v,legacy=p.mode===2
  if(!io.hold||!this.settled){
   const cv=read(io,2)+(2*v[3]-1)*read(io,3)
   const freq=legacy?hz(18,18000,v[0],cv):hz(20,20000,v[0],cv)
   const res=Math.max(0,v[1]*(legacy?5:4/.75)+read(io,4))
   const q=res<=5?res:5+.75*Math.tanh((res-5)/.75)
   const e=p.extras,law=e?.[13]&&!p.original?gainLaw(e,legacy):0
   const gain=lpTransfer(e,read(io,5,lpNormal(legacy,law)),legacy,law)
   // The v4 drawing gives 1k at R21. Preserve Studio's fitted
   // scale in the default profile and explicit Original bypass.
   this.scale=legacy?(law?.0517*101:.0517*101/.33):.0517*101.5/1.5
   if(!this.freq){this.logHz=Math.log2(freq);this.q=q;this.gain=gain}
   const prev=this.logHz,priorQ=this.q,priorGain=this.gain
   this.logHz+=poleSmooth*(Math.log2(freq)-this.logHz)
   this.freq=2**this.logHz
   this.q+=(legacy?.547:.518)*(q-this.q)
   this.gain+=(legacy?.55:.615)*(gain-this.gain)
   const g=Math.tan(pi*this.freq/(fs*2))
   this.G=g/(1+g)
   // The two implicit substeps have the same four poles and feedback
   // parameters. Preserve multiplication order and the nonlinear solver.
   const G=this.G
   this.P=1-G;this.G2=G*G;this.G3=this.G2*G;this.G4=this.G3*G
   this.knee=legacy?.0517*23/.33:.0517*34.7/1.5
   this.qk=this.q*this.knee;this.qt=this.q*this.G4
   this.kt=this.knee*(1+this.qt)
   this.settled=prev===this.logHz&&priorQ===this.q&&priorGain===this.gain
  }
  if(this.q>4&&Math.abs(this.a)+Math.abs(this.b)+Math.abs(this.c)+Math.abs(this.d)<1e-12)this.a=1e-5
  const G=this.G
  const inA=read(io,0)
  const x=legacy?inA:limit(limit(5*v[2]*inA,2.9,1.05)+read(io,1))
  this.dcSense+=(legacy?oldSense:newSense)*(x-this.dcSense)
  const sense=x-this.dcSense
  const poles=p.mode===1?io.extension:1-io.extension
  this.run((this.old+x)*.5,(this.oldSense+sense)*.5,G,this.q,legacy,poles)
  const mHP=this.hp,mBP=this.bp,mLP=this.lp,mFour=this.four
  this.run(x,sense,G,this.q,legacy,poles)
  this.old=x;this.oldSense=sense
  const l=(this.prevLP+2*mLP+this.lp)*.25
  this.dcAmp+=(legacy?oldAC:newAC)*(l-this.dcAmp)
  // The LM13700 VCA pair receives the LP node through its own divider.
  const scale=this.scale
  io.out[0]=limit(this.gain*scale*Math.tanh((l-this.dcAmp)/scale))
  io.out[1]=(this.prevBP+2*mBP+this.bp)*.25
  io.out[2]=(this.prevHP+2*mHP+this.hp)*.25
  io.out[3]=(this.prevFour+2*mFour+this.four)*.25
  this.prevLP=this.lp;this.prevHP=this.hp;this.prevBP=this.bp;this.prevFour=this.four
  if(io.info){io.info[0]=this.freq;io.info[1]=this.q;io.info[2]=this.gain;io.info[3]=poles}
 }
}
export const filterModels={
 blades:{
  controlStart:2,
  labels:'Cutoff I,Resonance I,Cutoff II,Resonance II,Cross FM',
  values:[.54,.42,.63,.46,.14],modes:'Independent|Coupled',
  description:'Two DC-coupled filters. Routing moves from I through parallel to series. Patching In II leaves a crossfade. Cross FM sends each output to the opposite cutoff.',
  spec:[[0,'Drive I',.4],[1,'Drive II',.4],[2,'Fold I',0],[3,'Fold II',.16],[4,'LP · BP · HP I',.08],[5,'LP · BP · HP II',.43],[6,'Routing',.5],[7,'Frequency CV I',.5,null,-1],[8,'Frequency CV II',.5,null,-1],[9,'Resonance CV I',.5,null,-1],[10,'Resonance CV II',.5,null,-1],[11,'Routing CV',1,null,-1],...foldSpec],display:curveRead,
  inputs:[['In I','Left'],['In II','Open'],['V/oct I','Open'],['V/oct II','Open'],['Frequency I','Open'],['Frequency II','Open'],['Resonance I','Open'],['Resonance II','Open'],['Drive I','Open'],['Drive II','Open'],['Mode I','Open'],['Mode II','Open'],['Routing','Open']],
  outputs:['Main','Out I','Out II'],monitor:[0,0],create:()=>new Blades()
 },
 ripples:{
  controlStart:2,
  labels:'Cutoff,Resonance,In I gain,FM depth,Pole blend',
  values:[.55,.47,.24,.5,.18],modes:'2020 · 4-pole|2020 · 2-pole|Original · v4',
  description:'2020 mixes a driven input with clean In II. Original uses In I at fixed gain and exposes LP2 and LP4. Pole blend moves the selected slope toward its alternate.',
  spec:gainSpec,display:curveRead,inputs:[['In I','Left'],['In II · 2020','Open'],['V/oct','Open'],['FM','Open'],['Resonance','Open'],['LP gain','Open']],
  outputs:['LP VCA','BP','HP / LP2','LP4 · v4'],monitor:[0,0],create:()=>new Ripples()
 }
}
