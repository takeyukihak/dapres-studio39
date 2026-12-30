import {PlaybackQueue} from './rack-buffer.js'

// This worklet only hands off audio and meter packets. No synth code or
// model compilation runs on the audio thread in buffered mode.
class BufferedRack extends AudioWorkletProcessor{
 constructor(){
  super()
  this.port.onmessage=({data:{stream,ms,volume,snap,inspect}})=>{
   if(!this.queue&&stream)this.queue=new PlaybackQueue(ms,stream,(d,i)=>{
    // The worker does not know when the page will reach the speakers.
    // Stamp the last sample here, after prefill and any inserted silence.
    if(i!==undefined&&typeof currentFrame==='number')d.audibleFrame=currentFrame+i
    this.port.postMessage(d)
   },inspect===true)
   // Apply the level at playback, so pre-rendered pages cannot override
   // a mute performed during pause or delay a live fader move.
   if(this.queue&&Number.isFinite(volume)){
    this.queue.volume=Math.min(1,Math.max(0,volume))
    if(snap&&this.queue.volume===0)this.queue.gain=0
   }
  }
 }
 process(_,outputs){
  const [left,right]=outputs[0]
  if(this.queue)this.queue.pull(left,right)
  else{left.fill(0);right.fill(0)}
  return true
 }
}
registerProcessor('dapres-rack-buffer',BufferedRack)
