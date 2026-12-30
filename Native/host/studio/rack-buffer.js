// Eight 48-frame graph blocks. A 48 ms display packet always ends on an
// exact page boundary, even if an edit restarts the display accumulation.
export const pageFrames=384
// Auto starts with eight pages and reacts at one quarter remaining.
// Allocate queue slots once. Only the renderer creates the extra PCM buffers.
export const AUTO=-1,maxReserve=32
export function pages(ms){
 if(ms===AUTO)return 8
 if(![32,64,160].includes(ms))throw RangeError('Select a 32, 64 or 160 ms buffer.')
 return ms*48/pageFrames
}

// Ownership of each stereo buffer alternates between render and playback.
// MessagePort FIFO keeps pages in order. Even on underflow the next page
// always begins at the next musical sample. Silence has no meter time.
export class PlaybackQueue{
 constructor(ms,port,notify,inspect=false){
  this.prefill=this.reserve=pages(ms)
  this.auto=ms===AUTO
  // Only one increase per sustained stall. The producer must first
  // rebuild three quarters of the new reserve before another warning.
  this.armed=false
  this.count=this.auto?maxReserve:this.prefill
  this.notify=notify;this.inspect=inspect;this.low=Infinity;this.reported=0
  this.port=port
  this.queue=new Array(this.count)
  this.gain=0;this.volume=.4;this.peak=0
  this.front=0;this.ready=0;this.index=0;this.expected=0
  this.running=false;this.gaps=0;this.lost=0
  port.onmessage=({data})=>this.push(data)
 }
 push(page){
  if(page.number!==this.expected||this.ready>=this.reserve||
   page.left?.length!==pageFrames||page.right?.length!==pageFrames)
   throw Error('Unexpected rack audio page.')
  this.expected++
  this.queue[(this.front+this.ready)%this.count]=page
  this.ready++
  if(this.auto&&this.ready*4>=3*this.reserve)this.armed=true
 }
 status(buffer){
  const data={buffer,gaps:this.gaps,lost:this.lost}
  if(this.auto)data.reserveMs=this.reserve*8
  this.notify(data)
 }
 pull(left,right){
  let offset=0
  while(offset<left.length){
   if(!this.ready&&this.running){
    this.running=false;this.gaps++
    this.status('refill')
   }
   if(!this.running){
    // Refill to the original 64 ms in Auto, then let the renderer
    // build additional headroom in parallel with playback.
    if(this.ready<this.prefill){
     left.fill(0,offset);right.fill(0,offset)
     if(this.gaps)this.lost+=left.length-offset
     return
    }
    this.running=true
    this.status('playing')
   }
   const p=this.queue[this.front],n=Math.min(left.length-offset,pageFrames-this.index)
   if(!this.index&&p.ack){
    if(p.restart)this.peak=0
    this.notify(p.ack)
   }
   // Avoid allocating fresh slices on every audio callback.
   for(let j=0;j<n;j++){
    this.gain+=.003*(this.volume-this.gain)
    const l=p.left[this.index+j]*this.gain,r=p.right[this.index+j]*this.gain
    left[offset+j]=l;right[offset+j]=r
    this.peak=Math.max(this.peak,Math.abs(l),Math.abs(r))
   }
   offset+=n;this.index+=n
   if(this.index===pageFrames){
    // Count only completed pages already waiting on this port. No
    // prediction of the next worker delivery or the device latency.
    const queued=(this.ready-1)*pageFrames
    if(queued<this.low)this.low=queued
    if(p.meter){
     if(this.inspect){
      p.meter.queuedFrames=queued
      p.meter.lowFrames=this.low
      p.meter.silenceFrames=this.lost-this.reported
      p.meter.silenceTotal=this.lost
      this.low=Infinity;this.reported=this.lost
     }
     if(this.auto)p.meter.reserveMs=this.reserve*8
     p.meter.peak=this.peak;this.peak=0
     this.notify(p.meter,offset-1)
    }
    this.index=0
    this.queue[this.front]=null
    this.front=(this.front+1)%this.count;this.ready--
    this.port.postMessage(p.left.buffer,[p.left.buffer])
    if(this.armed&&this.reserve<maxReserve&&this.ready*4<=this.reserve){
     this.armed=false
     this.reserve*=2
     this.port.postMessage({reserve:this.reserve})
     this.status('reserve')
    }
   }
  }
 }
}
