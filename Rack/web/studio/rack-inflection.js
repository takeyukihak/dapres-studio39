// SPDX-License-Identifier: AGPL-3.0-only
// The eight-knot clock is shared by the resonator, the print and all six jacks.
import {Generator,clamp} from './inflection-core.js'
import {Voice} from './inflection-voice.js'

const safe=x=>!Number.isFinite(x)?0:Math.abs(x)<=.8?x:Math.sign(x)*(.8+.175*Math.tanh((Math.abs(x)-.8)/.175))
export class RackInflection {
 constructor(p,modules){
  this.id='inflection';this.p=p;this.ms=0;this.g=new Generator(p.curve,true)
  this.voices=[new Voice('rings',modules.rings),new Voice('tides2',modules.tides2)]
  this.mix=p.mode;this.gain=0;this.forced=false;this.high=false;this.velocity=1
  this.left=new Float32Array(48);this.right=new Float32Array(48)
  this.cvOut=new Float32Array(288);this.info=new Float32Array(4)
 }
 resetSignal(samples){
  for(let i=0;i<48;++i){
   const rising=samples[i]>=(this.high?.5:1)
   if(rising&&!this.high)this.forced=true
   this.high=rising
  }
 }
 block(){
  const p=this.p,g=this.g,c=g.curve
  // Smooth edits to knot coordinates. Do not restart a phrase on a move.
  const art=p.v[0],span=Math.round(24*p.v[1]),root=Math.round(p.note)
  const period=Math.max(1,Math.round(240000/p.bpm))
  let changed=c.root!==root||c.span!==span||c.a!==art||period!==c.period
  for(let i=0;i<8;i++){
   const dh=p.curve.h[i]-c.h[i],dt=p.curve.t[i]-c.t[i]
   if(dh||dt){
    c.h[i]=Math.abs(dh)<1e-5?p.curve.h[i]:c.h[i]+.18*dh
    c.t[i]=Math.abs(dt)<1e-5?p.curve.t[i]:c.t[i]+.18*dt
    changed=true
   }
  }
  if(changed){
   c.period=period;c.bpm=p.bpm;c.root=root;c.span=span
   c.reshape(art)
  }
  if(this.forced){g.reset();this.forced=false}
  g.tick()
  const amp=clamp(g.level*(.5+p.v[3])*this.velocity)
  const pitch=c.notes[g.step]+p.note-root
  for(let n=0;n<2;++n)this.voices[n].block(g.cv,g.edge,amp,pitch,g.slope)
  const a=this.voices[0],b=this.voices[1],vol=p.v[2]*(.5+.5*this.velocity),out=this.cvOut
  const end=c.at(g.phase),width=p.v[4]
  const bank=globalThis.rackBus&&(this.pair??=globalThis.rackBus())
  if(bank){
   bank.x.set(a.left);bank.y.set(a.right);bank.u.set(b.left);bank.v.set(b.right)
   const t=bank.p
   t[0]=this.mix;t[1]=p.mode;t[2]=this.gain;t[3]=vol;t[4]=width
   t[5]=g.cv;t[6]=end;t[7]=g.gate?5:0;t[8]=g.edge?5:0;t[9]=(pitch-48)/12
   bank.run(3)
   this.mix=t[0];this.gain=t[2];this.left.set(bank.a);this.right.set(bank.b);out.set(bank.cv)
  }else for(let i=0;i<48;++i){
   this.mix+=.0018*(p.mode-this.mix)
   this.gain+=.003*(vol-this.gain)
   const ga=(1-this.mix)*this.gain,gb=this.mix*this.gain
   const l0=a.left[i]*ga+b.left[i]*gb,r0=a.right[i]*ga+b.right[i]*gb
   const mid=(l0+r0)*.5,side=(l0-r0)*.5*width
   this.left[i]=safe(mid+side);this.right[i]=safe(mid-side)
   out[i]=this.left[i]*5;out[i+48]=this.right[i]*5
   out[i+96]=5*(g.cv+(end-g.cv)*i/48)
   out[i+144]=g.gate?5:0
   out[i+192]=g.edge?5:0
   out[i+240]=(pitch-48)/12
  }
  this.info[0]=g.x;this.info[1]=g.cv;this.info[2]=+g.gate;this.info[3]=pitch
  this.ms++
 }
}
