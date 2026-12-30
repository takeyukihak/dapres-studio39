// GPL-3.0-or-later. One shared control stream for both listening patches.
import {Inflection} from './inflection-engine.js'
export class InflectionPlayer extends AudioWorkletProcessor{
 constructor({processorOptions:o}){
  super()
  this.host=new Inflection(o)
  this.pos=48;this.alive=true;this.recording=false;this.ring=new Float32Array(512)
  this.head=0;this.wave=new Float32Array(512)
  this.port.onmessage=({data:m})=>{
   if(m.exit){this.alive=false;return}
   if(m.rec===true&&!this.recording)this.begin()
   if(m.rec===false&&this.recording)this.finish()
   this.host.configure(m)
  }
  if(o.rec)this.begin()
 }
 begin(){this.recording=true;this.frames=0;this.pcm=new Float32Array(16384);this.count=0}
 flush(){
  const pcm=this.pcm
  this.port.postMessage({pcm,count:this.count},[pcm.buffer]);this.count=0
 }
 finish(){
  if(this.count)this.flush()
  this.recording=false;this.port.postMessage({done:true})
 }
 process(_,outputs){
  if(!this.alive)return false
  const h=this.host,g=h.g,l=outputs[0][0],r=outputs[0][1]
  for(let j=0;j<l.length;j++){
   if(this.pos===48){
    h.block();this.pos=0
    if(h.time%24===1||g.edge){
     for(let k=0;k<512;k++)this.wave[k]=this.ring[(k+this.head)&511]
     this.port.postMessage({x:g.finished?1:g.x,step:g.step,edge:g.edge,note:g.note,cv:g.cv,gate:g.gate,wave:this.wave})
    }
    if(h.tail>=2120){
     if(this.recording)this.finish()
     this.port.postMessage({ended:true});this.alive=false;return false
    }
   }
   const a=l[j]=h.left[this.pos],b=r[j]=h.right[this.pos++]
   this.ring[this.head]=.55*a+.45*b;this.head=(this.head+1)&511
   if(this.recording){
    this.pcm[this.count++]=a;this.pcm[this.count++]=b
    if(++this.frames===2880000)this.finish()
    else if(this.count===16384){this.flush();this.pcm=new Float32Array(16384)}
   }
  }
  return true
 }
}
registerProcessor('inflection',InflectionPlayer)
