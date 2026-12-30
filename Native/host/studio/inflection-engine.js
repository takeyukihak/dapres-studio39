// D’APRÈS / Inflection. GPL-3.0-or-later.
import {Generator,clamp,valid} from './inflection-core.js'
import {Voice} from './inflection-voice.js'
const safe=x=>!Number.isFinite(x)?0:Math.abs(x)<=.8?x:Math.sign(x)*(.8+.175*Math.tanh((Math.abs(x)-.8)/.175))
export class Inflection{
 constructor({patch,loop,voice,modules,volume}){
  if(!valid(patch))throw Error('Invalid curve')
  this.g=new Generator(patch,loop)
  this.voices=[new Voice('rings',modules[0]),new Voice('tides2',modules[1])]
  this.mix=this.target=voice===1?1:0
  this.volume=clamp(volume);this.gain=0;this.tail=0;this.time=0
  this.p=patch;this.moving=false
  this.left=new Float32Array(48);this.right=new Float32Array(48)
 }
 configure(m){
  if(valid(m.patch)){this.p=m.patch;this.moving=true}
  if(typeof m.loop==='boolean')this.g.loop=m.loop
  if(m.voice===0||m.voice===1)this.target=m.voice
  if(Number.isFinite(m.volume))this.volume=clamp(m.volume)
  if(m.trigger||m.loop&&this.g.finished){this.g.reset();this.tail=0}
 }
 block(){
  const g=this.g,c=g.curve
  if(this.moving){
   const p=this.p
   // Slew the eight coordinates together. Keep their order while moving.
   let e=0
   for(let i=0;i<8;i++){
    const dy=p.h[i]-c.h[i],dx=p.t[i]-c.t[i]
    e=Math.max(e,Math.abs(dx),Math.abs(dy))
    c.h[i]+=.18*dy;c.t[i]+=.18*dx
   }
   e=Math.max(e,Math.abs(.01*p.art-c.a))
   if(e<.0001){c.configure(p);this.moving=false}
   else{
    c.period=Math.round(240000/p.bpm);c.root=p.root;c.span=p.span
    c.reshape(c.a+.18*(.01*p.art-c.a))
   }
  }
  g.tick()
  for(let j=0;j<2;j++)this.voices[j].block(g.cv,g.edge,g.level,g.note,g.slope)
  const a=this.voices[0],b=this.voices[1]
  if(g.finished)this.tail++
  const target=this.volume*clamp((2100-this.tail)/220)
  for(let i=0;i<48;i++){
   this.mix+=.0018*(this.target-this.mix)
   this.gain+=.003*(target-this.gain)
   const ga=(1-this.mix)*this.gain,gb=this.mix*this.gain
   this.left[i]=safe(a.left[i]*ga+b.left[i]*gb)
   this.right[i]=safe(a.right[i]*ga+b.right[i]*gb)
  }
  this.time++
 }
}
