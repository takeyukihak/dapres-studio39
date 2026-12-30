// Convert output-device timestamps to the same 48 kHz frame numbers
// emitted by the final worklet. No independent animation timeline.
export function playedFrame(context,now,epoch=0,reading=null){
 const current=context.currentTime,stamp=context.getOutputTimestamp?.()
 if(!Number.isFinite(current)){if(reading)reading.head=NaN;return Infinity}
 // Some drivers retain a positive timestamp from before a suspension.
 // Projecting across the stopped interval can jump to the render head.
 const valid=Number.isFinite(stamp?.contextTime)&&stamp.contextTime>=0&&
  Number.isFinite(stamp?.performanceTime)&&stamp.performanceTime>0&&stamp.performanceTime>=epoch
 if(reading){
  reading.head=current*48000
  reading.source=valid?'Timestamp':context.outputLatency?'Output latency':context.baseLatency?'Base latency':'Render clock'
 }
 const time=valid?stamp.contextTime+(now-stamp.performanceTime)/1000
  :current-(context.outputLatency||context.baseLatency||0)
 return Math.max(0,Math.min(current,time))*48000
}
export function displayClock(context,display,request=requestAnimationFrame,cancel=cancelAnimationFrame,observer=null,batch=false){
 const packets=[]
 const reading=observer?{}:null
 let tick=null,epoch=performance.now(),discarded=0
 function resumed(){epoch=performance.now()}
 function pump(){
  tick=null
  if(context.state!=='running')return
  const frame=playedFrame(context,performance.now(),epoch,reading)
  while(packets.length&&packets[0].audibleFrame<=frame){
   // Consume every event. Only the final eligible trace can reach the
   // next screen refresh. Leave future traces on the output clock.
   const packet=packets.shift()
   const more=batch&&packets.length>0&&packets[0].audibleFrame<=frame
   const accepted=display(packet,more)
   if(observer&&accepted!==false&&Number.isFinite(frame)){
    if(Number.isFinite(packet.queuedFrames)){
     observer(packet.audibleFrame,frame,reading.head,reading.source,packets.length,discarded,more,packet.reserveMs,packet)
    }else observer(packet.audibleFrame,frame,reading.head,reading.source,packets.length,discarded,more,packet.reserveMs)
    discarded=0
   }
  }
  if(packets.length)tick=request(pump)
 }
 function clear(){
  if(tick!==null)cancel(tick)
  tick=null;packets.length=0;discarded=0;resumed()
 }
 function receive(d){
  if(!Number.isFinite(d.audibleFrame)){display(d);return}
  if(context.state!=='running')return
  if(packets.length>=32){packets.shift();discarded++}
  packets.push(d)
  if(tick===null){
   if(batch)tick=request(pump)
   else pump()
  }
 }
 return {receive,clear,resumed}
}
