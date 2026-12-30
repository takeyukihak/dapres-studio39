// GPL-3.0-or-later
import {Listener} from './listening.js'
import {validPosition} from './motion.js'
import {inImprint} from './endpoints.js'
import {Pair} from './imprint-engine.js'
export class ImprintProcessor extends AudioWorkletProcessor{
 constructor({processorOptions:o}){
  super()
  this.host=new Pair(o.id,o.mod,o.state);this.pos=48;this.alive=true
  this.listener=inImprint(o.id)?new Listener():null
  this.binaural=o.state?.binaural===true
  this.position=this.listener&&o.state?.position!==undefined&&validPosition(o.state.position)?o.state.position:undefined
  this.ring=new Float32Array(512);this.head=0;this.show=new Float32Array(512)
  this.rec=false;this.peak=0;this.filled=0
  this.delta=0;this.contact=0
  // A half-second figure in one-millisecond cells. Odd, Even and impact.
  this.history=o.id==='rings'?new Float32Array(500*3):null
  this.cursor=0
  // Four measured VCA gains, one sample per ms, half a second of history.
  this.aperture=o.id==='veils'?new Float32Array(2000):null
  this.port.onmessage=({data:m})=>{
   if(m.exit){this.alive=false;return}
   if(m.rec===true){this.rec=true;this.audio=new Float32Array(16384);this.filled=0;this.frames=0}
   if(m.rec===false&&this.rec)this.end()
   if(this.history&&((m.resonator!=null&&m.resonator!==this.host.resonator)||
      (m.mode!=null&&m.mode!==this.host.mode))){
    this.contact=0;this.cursor=0;this.history.fill(0)
    this.host.contacts=0
   }
   if(typeof m.binaural==='boolean')this.binaural=m.binaural
   if(this.listener&&'position' in m&&(m.position===undefined||validPosition(m.position)))this.position=m.position
   if(this.aperture&&m.complement!==undefined&&m.complement!==this.host.complement){
    this.cursor=0;this.aperture.fill(0)
   }
   this.host.configure(m)
   if(m.keep)this.port.postMessage({captured:this.host.trace})
  }
 }
 chunk(){
  const a=this.audio
  this.port.postMessage({pcm:a,count:this.filled},[a.buffer]);this.filled=0
 }
 end(){
  if(this.filled)this.chunk()
  this.rec=false;this.port.postMessage({done:true})
 }
 process(input,out){
  if(!this.alive)return false
  const h=this.host,[l,r]=out[0]
  for(let i=0;i<l.length;i++){
   if(this.pos===48){
    h.block();this.pos=0
    // Compare the two models before taking the single headphone position.
    this.output=this.listener?this.listener.render(h,this.binaural,this.position):h
    this.delta=Math.max(this.delta,h.delta)
    if(h.resonator===12){
     this.contact=Math.max(this.contact,h.contact)
     const a=(h.mode===0?h.dry:h.wet).ringsOutputs
     let plate=0,metal=0
     for(let j=0;j<48;j++){
      plate=Math.max(plate,Math.abs(a[j]))
      metal=Math.max(metal,Math.abs(a[j+48]))
     }
     const k=3*this.cursor
     this.history[k]=plate;this.history[k+1]=metal;this.history[k+2]=h.contact
     this.cursor=(this.cursor+1)%500
    }
    if(this.aperture&&h.complement){
     const gain=h.wet.circuit.io.info
     for(let i=0;i<4;i++)this.aperture[this.cursor*4+i]=gain[i]
     this.cursor=(this.cursor+1)%500
    }
    if(!(h.time%40)){
     for(let k=0;k<512;k++)this.show[k]=this.ring[(k+this.head)&511]
     const packet={overlap:h.overlap,complement:h.complement,trace:h.trace,ink:h.ink,value:h.value,index:h.index,time:h.time,wave:this.show,peak:this.peak,
      model:h.resonator,monitor:h.mode,delta:this.delta,contact:this.contact,contacts:h.contacts,
      history:h.resonator===12?this.history:h.complement?this.aperture:null,cursor:this.cursor}
     this.listener?.stamp(packet)
     this.port.postMessage(packet)
     this.contact=this.delta=0
     this.peak=0
    }
   }
   const a=l[i]=this.output.left[this.pos],b=r[i]=this.output.right[this.pos++]
   this.peak=Math.max(this.peak,Math.abs(a),Math.abs(b))
   this.ring[this.head]=.67*a+.33*b;this.head=(this.head+1)&511
   if(this.rec){
    this.audio[this.filled++]=a;this.audio[this.filled++]=b;this.frames++
    if(this.frames>=2880000)this.end()
    else if(this.filled===this.audio.length){this.chunk();this.audio=new Float32Array(16384)}
   }
  }
  return true
 }
}
registerProcessor('imprint-player',ImprintProcessor)
