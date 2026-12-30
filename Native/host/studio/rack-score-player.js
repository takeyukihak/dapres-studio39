import {playedFrame} from './rack-display-clock.js'
// All tracks share the performance clock. Switching monitors must not move
// the cursor, restart an oscillator or trigger a second render.
const hz=48000,lead=288,fade=192
const bound=(k,n)=>Math.max(0,Math.min(n-1,Math.round(k)))
export function scorePlayer(score,paint,report,host=null){
 const make=host?.make||(()=>new AudioContext({sampleRate:hz}))
 const now=host?.now||(()=>performance.now())
 const request=host?.request||requestAnimationFrame,cancel=host?.cancel||cancelAnimationFrame
 const {tracks,n}=score
 let context,held=0,index=tracks.findIndex(t=>t.key===score.listen)
 let run=null,frame=null,epoch=0,closed=false,pending=false,token=0
 const changes=[]
 let buffer=null,last=-1
 const live=new Set()
 function future(){return Math.ceil(context.currentTime*hz)+lead}
 function get(i){
  if(!buffer||last!==i){
   const b=context.createBuffer(2,n,hz)
   b.copyToChannel(tracks[i].left,0)
   b.copyToChannel(tracks[i].right,1)
   buffer=b;last=i
  }
  return buffer
 }
 function launch(i,at,k,blend){
  const src=context.createBufferSource(),gain=context.createGain()
  const v={src,gain,start:at,base:at-k,index:i,blend}
  src.buffer=get(i);src.connect(gain);gain.connect(context.destination)
  if(blend){
   gain.gain.setValueAtTime(0,at/hz)
   gain.gain.linearRampToValueAtTime(1,(at+fade)/hz)
  }
  src.onended=()=>{live.delete(v);src.disconnect();gain.disconnect()}
  src.start(at/hz,k/hz);live.add(v)
  return v
 }
 function end(v,at,smooth){
  if(!live.has(v))return
  if(smooth){
   // Each hand-off starts after the previous 192-frame ramp.
   v.gain.gain.setValueAtTime(1,at/hz)
   v.gain.gain.linearRampToValueAtTime(0,(at+fade)/hz)
  }
  v.src.stop((at+(smooth?fade:0))/hz)
 }
 function silence(){
  for(const v of live){
   v.src.onended=null;v.src.stop();v.src.disconnect();v.gain.disconnect()
  }
  live.clear()
  if(frame!==null)cancel(frame)
  changes.length=0;run=frame=null
 }
 function cursor(){
  if(!run)return held
  const heard=playedFrame(context,now(),epoch)
  while(changes.length&&heard>=changes[0].at)index=changes.shift().index
  // held is the first offset of this play or seek. run may already
  // describe the next (still inaudible) crossfade on the same clock.
  return Math.max(held,Math.floor(heard)-run.base)
 }
 function draw(){
  frame=null
  if(closed)return
  const k=cursor()
  if(run&&k>=n){silence();held=n-1}
  paint(bound(k,n),index,!!run,pending)
  if(run&&frame===null)frame=request(draw)
 }
 function refresh(){
  if(frame!==null)cancel(frame)
  draw()
 }
 function pause(){
  ++token;pending=false
  held=bound(cursor(),n)
  // Cancel future starts but remember the user's latest selection.
  if(changes.length)index=changes.at(-1).index
  silence();refresh()
 }
 async function play(){
  if(closed||pending||run)return
  const id=++token
  pending=true;refresh()
  try{
   if(!context){
    context=make()
    context.onstatechange=()=>{
     if(!closed&&run&&context.state!=='running'){pause();report('Playback paused by the audio device.')}
    }
   }
   if(context.sampleRate!==hz)throw Error('Playback needs a 48 kHz audio context.')
   if(context.state!=='running')await context.resume()
   if(closed||id!==token)return
   if(context.state!=='running')throw Error('Audio is interrupted. Press Play to try again.')
   epoch=now()
   if(held>=n-1)held=0
   get(index)
   run=launch(index,future(),held,false)
  }catch(e){
   if(id===token&&!closed){silence();report(e.message||'Could not play this score.')}
  }finally{if(id===token&&!closed){pending=false;refresh()}}
 }
 function choose(i){
  if(closed||!Number.isInteger(i)||!tracks[i])return
  if(!run){index=i;refresh();return}
  // Queue rapid changes on the same timeline, including their display stamps.
  if(run.index===i)return
  get(i)
  const at=Math.max(future(),run.start+fade),k=at-run.base
  if(k>=n){pause();index=i;refresh();return}
  const next=launch(i,at,k,true)
  end(run,at,true);run=next;changes.push({at,index:i})
  refresh()
 }
 function seek(k){
  if(!Number.isFinite(k)||closed)return
  const on=!!run
  if(changes.length)index=changes.at(-1).index
  held=bound(k,n)
  silence()
  if(on){get(index);run=launch(index,future(),held,false)}
  refresh()
 }
 function close(){
  if(closed)return
  closed=true;++token
  silence()
  if(context){context.onstatechange=null;context.close().catch(()=>{})}
  buffer=context=null
 }
 return {play,pause,seek,choose,close,refresh}
}
