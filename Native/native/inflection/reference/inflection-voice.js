// D’APRÈS / Inflection. GPL-3.0-or-later.
// One 1 kHz control interval drives 48 audio frames. No allocation in block().
import {catalog,settings} from './catalog.js'
import {Instrument} from './engine.js'

const unit=x=>Math.min(1,Math.max(0,x))
const buffer=()=>new Float32Array(48)

export class Voice{
 constructor(id,mod){
  if(id!=='rings'&&id!=='tides2')throw new Error('Choose Resonance or Current.')
  const p=settings(catalog.find(r=>r[0]===id))
  p.original=true
  this.id=id
  this.synth=new Instrument(p,mod)
  this.synth.manual=true
  this.synth.forced=false
  this.left=buffer();this.right=buffer()
  this.last=0;this.motion=0;this.strike=0
  if(id==='rings'){
   // Excite the physical model only through its external audio input.
   p.extras[5]=2
   p.extras[10]=0
   p.v[0]=.31
   this.press=0;this.grain=11037;this.low=0;this.turn=0;this.l=0;this.r=0
   const contact=buffer()
   this.synth.feed={left:contact,right:contact};this.synth.feedGain=1
  }else{
   // Loop, audio range, phases. The four output jacks remain independent.
   p.mode=0;this.volts=buffer();p.note=48
   this.dcL=0;this.dcR=0;this.amp=0
   // Let the firmware settle from its power-up pitch before opening the VCA.
   for(let t=0;t<320;t++)this.phases(0)
  }
 }
 block(cv,edge,level,note,slope){
  const w=this.synth
  const a=unit(cv),h=unit(level)
  const pitch=Math.min(78,Math.max(30,note))
  if(this.id==='rings')w.p.note=pitch
  else{
   // The panel pitch control slews over multiple notes. Feed the faster
   // 1 V/oct jack and leave the coarse control at middle C minus an octave.
   this.volts.fill((pitch-48)/12)
   w.tide.patch(2,this.volts)
  }
  w.forced=!!edge
  // The soft knee gives a slow ramp room to speak alongside a fast step.
  const u=135*slope
  this.motion+=.14*(u/(1+Math.abs(u))-this.motion)
  if(edge)this.strike=h
  if(this.id==='rings'){if(edge)this.press=h;this.bow(a)}
  else this.phases(a)
  this.last=a
 }
 bow(a){
  const w=this.synth,p=w.p.v,contact=w.feed.left
  const speed=Math.abs(this.motion)
  p[1]=.49+.20*a+.16*speed
  p[2]=.47+.17*a
  p[3]=.32-.19*this.motion+.07*a
  // A new segment taps the resonator. Between taps, the moving contact
  // keeps rubbing the surface. Its pressure and velocity are independent.
  const cut=.14+.13*a+.18*speed
  const inc=2*Math.PI*(440*2**((w.p.note-69)/12))/48000
  const drive=.0095*Math.pow(2,(48-w.p.note)/23)*(1+.009*Math.max(0,48-w.p.note))
  // A slow rise mutes its own tap. A steep edge releases the full impulse.
  const tap=.68*unit(4*a+1.4*Math.max(0,this.motion))
  const gain=.083+.08*speed
  for(let i=0;i<48;i++){
   this.grain=(Math.imul(1664525,this.grain)+1013904223)>>>0
   this.low+=cut*(this.grain/2147483648-1-this.low)
   const pressure=this.last+(a-this.last)*(i+1)/48
   this.turn+=inc
   if(this.turn>=2*Math.PI)this.turn-=2*Math.PI
   contact[i]=(this.low*gain+drive*(1+4*this.press)*Math.sin(this.turn))*pressure+tap*this.low*this.strike
   this.strike*=.9982;this.press*=.99927
  }
  w.block()
  // Treat the odd bank as centre and the even bank as side.
  // A small even component stays audible when the mix folds to mono.
  for(let i=0;i<48;i++){
   this.l+=.36*(w.left[i]-this.l);this.r+=.36*(w.right[i]-this.r)
   this.left[i]=1.77*this.l+1.45*this.r
   this.right[i]=1.77*this.l-1.08*this.r
  }
 }
 phases(a){
  const w=this.synth,p=w.p,motion=this.motion
  p.v[0]=.26+.51*a+.12*this.strike
  p.v[1]=.525+.10*a+.05*motion
  p.extras[1]=.69-.29*motion
  p.extras[3]=.36+.29*a+.10*this.strike
  w.block()
  this.strike*=.951
  // Preserve a common centre while the outer phase pair slides apart.
  const out=w.slopeOutputs
  for(let i=0;i<48;i++){
   const l=.75*out[i]+.25*out[48+i],r=.75*out[144+i]+.25*out[96+i]
   this.dcL+=.0013*(l-this.dcL);this.dcR+=.0013*(r-this.dcR)
   const target=this.last+(a-this.last)*(i+1)/48
   this.amp+=.024*(target-this.amp)
   this.left[i]=.066*this.amp*(l-this.dcL)
   this.right[i]=.066*this.amp*(r-this.dcR)
  }
 }
}
