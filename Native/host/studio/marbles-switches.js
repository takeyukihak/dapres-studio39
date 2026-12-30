import {scaleCode,powerDesk} from './marbles-power.js'
import {takeDisplay} from './marbles-capture.js'
// After Émilie Gillet, marbles/ui.cc and drivers/switches.{cc,h} (MIT).
// X EXT depends on the live recorder supplied by the host.
// Events from one Poll are drained together, in original GPIO order.
import {tAfter,memoryAfter} from './marbles-hidden.js'
import {learnedNotes} from './marbles.js'
export const switchSlots=[2,9,16,3,10,17]
export const withExt=[...switchSlots,18]
const titles=['T memory','T model','Clock range','X memory','X distribution','Voltage range','X EXT']
const scales=['Major','Minor','Pentatonic','Pelog','Bhairav','Shri']
const hues=['transparent','#69dc97','#f5ce39','#fd5044']
export class MarblesSwitches{
 constructor(p,t=0,take=null){
  this.take=take
  this.slots=take?withExt:switchSlots
  this.e=p.extras
  this.now=this.touch=Math.floor(t)
  this.byte=new Uint8Array(this.slots.length).fill(255)
  this.epoch=this.now;this.display=this.lamp=0
  this.start=new Float64Array(this.slots.length).fill(this.now)
  this.event=new Int32Array(this.slots.length)
  this.raw=this.ignore=this.mode=this.tail=0
  this.modified=false;this.last=-1;this.result='Hold Voltage range to select a scale'
 }
 set(n,high){
  const j=this.slots.indexOf(n)
  if(j<0)return
  if(high){this.raw|=1<<j;this.last=j}
  else this.raw&=~(1<<j)
  this.tail=8
 }
 get pending(){return !!(this.raw||this.tail||this.mode||this.display)}
 pressed(n){return this.byte[this.slots.indexOf(n)]===0}
 release(j,ms,unlock){
  this.last=j
  if(this.modified){
   this.modified=false;unlock?.()
   this.result='Dial released';return true
  }
  const e=this.e,long=ms>=2000
  if(j===2&&!this.byte[5]){
   // Stop before entering calibration. Neither range should advance.
   this.ignore|=36;this.mode=0
   this.result='Calibration unavailable';return this.take?.cancel()||false
  }
  if((j===1&&!this.byte[4])||(j===4&&!this.byte[1])){
   this.take?.cancel();this.ignore|=18;e[23]^=1;this.mode=7
   this.result='Jitter / Steps';return true
  }
  this.result=titles[j]+' · '+(long?'Hold':'Tap')
  switch(j){
   case 0:case 3:{
    const k=j===0?3:12
    e[k]=memoryAfter(e[k],long)
    this.result=titles[j]+' · '+['Knob','Off','Locked'][e[k]]
    break
   }
   case 1:e[0]=tAfter(e[0],long);break
   case 2:e[10]=(e[10]+1)%3;break
   case 4:e[9]=(e[9]+1)%3;break
   case 6:
    if(!this.take||this.take.stage===2)return false
    if(this.mode===2){
     this.mode=0
     this.result=long?'Factory scale':'Checking take'
     return this.take.stop(long)
    }
    if(long){
     if(this.take.begin()){this.mode=2;this.result='Recording';return true}
     return false
    }
    e[13]^=1;break
   case 5:
    if(long){if(!this.mode)this.mode=1;return false}
    if(this.mode===1)e[4]=(e[4]+1)%6
    else if(!e[13])e[8]=(e[8]+1)%3
    else{this.result='Range held by register';return false}
  }
  return true
 }
 tick(unlock){
  ++this.now
  if(this.tail)--this.tail
  let changed=false
  for(let j=0;j<this.slots.length;j++){
   const bit=1<<j,b=this.byte[j]=(this.byte[j]*2+Number(!(this.raw&bit)))&255
   this.event[j]=0
   if(b===128){
    this.touch=this.start[j]=this.now;this.ignore&=~bit
   }
   if(this.ignore&bit)continue
   const d=this.now-this.start[j]
   if((b===0&&d>2000&&!this.modified)||b===127){
    this.touch=this.now;this.event[j]=d+Number(b===127);this.ignore|=bit
   }
  }
  // UpdateLEDs precedes DoEvents. Keep the last polled display and
  // colour separate from the newly committed state for this tick.
  const k=this.e[4],ms=this.now-this.epoch
  this.display=this.mode
  this.visibleScale=k
  this.lamp=this.mode===1||this.mode===2?scaleCode(k,ms,this.e[15]===1):
   this.mode===7&&this.e[23]&&(ms&127)>64?2:0
  for(let j=0;j<this.slots.length;j++)if(this.event[j]&&this.release(j,this.event[j],unlock))changed=true
  const idle=this.now-this.touch
  if(this.mode===2){if(idle>1000)this.touch=this.now}
  else if(this.mode?idle>4000:idle>1000){
   if(this.mode)this.result='Returned to panel'
   this.mode=0;this.touch=this.now
  }
  return changed
 }
 advance(t,unlock,pots){
  const end=Math.floor(t)
  if(end<=this.now)return false
  let changed=false
  // At 6010 ms of steady contact all long presses and their timeout
  // have been delivered. Bound the cost after a background pause.
  const stop=Math.min(end,this.now+6500)
  while(this.now<stop&&this.pending){
   if(this.tick(unlock))changed=true
   if(pots&&pots(this.now))changed=true
  }
  this.now=end
  if(!this.mode&&this.display&&end>stop)this.display=this.lamp=0
  // A recording can outlast the bounded scan after a suspended display.
  if(end>stop&&this.e[15]===1&&this.mode===2&&this.display===2){
   this.visibleScale=this.e[4]
   this.lamp=scaleCode(this.visibleScale,this.now-this.epoch,true)
  }
  if(pots&&pots(end))changed=true
  return changed
 }
}

// Override seven control lamps only while firmware owns the temporary
// display. Audio-derived T/X/Y LEDs continue to use the live packet.
export function contactLamps(at){
 let last=0
 return s=>{
  const mode=s?.display||0,code=mode*4+(s?.lamp||0)
  if(last===code)return
  last=code
  for(const n of [2,3,5,6,12,13,21]){
   const b=at(n)
   if(!b)continue
   if(!mode)delete b.dataset.marblesScan
   else if(mode===2&&n!==13&&n!==21)delete b.dataset.marblesScan
   else if(mode===2)b.dataset.marblesScan=String(n===13?s.lamp:1)
   else b.dataset.marblesScan=String((mode===1?n===13:n===5||n===6)?s.lamp:0)
  }
 }
}

export function contactStrip(parent,part){
 const strip=part(parent,'section','marbles-contact'),toggle=part(strip,'button','mc-toggle')
 toggle.type='button';strip.hidden=true
 const details=part(strip,'div','mc-details'),line=part(details,'div','mb-line')
 const text=part(line,'span',''),time=part(line,'span','')
 const progress=part(details,'div','mc-track'),fill=part(progress,'i','')
 const dots=part(details,'div','mc-bank')
 const lamps=scales.map(()=>part(dots,'i',''))
 const result=part(details,'div','mc-result'),take=takeDisplay(details,part)
 const power=powerDesk(strip,part)
 result.setAttribute('aria-live','polite')
 function draw(p,s){
  if(details.hidden!==!s){
   toggle.setAttribute('aria-pressed',String(!!s))
   toggle.textContent=s?'Switch scan · 1 kHz':'Switch scan · Off'
   details.hidden=!s
  }
  power.draw(p,s)
  take(s?.take)
  if(!s)return
  const j=s.last,k=p.extras[4],holding=!!(s.raw&(1<<j)),select=s.mode===1,rec=s.mode===2
  const ms=holding?(s.byte[j]===0?s.now-s.start[j]:0):s.mode?Math.max(0,4000-s.now+s.touch):0
  text.textContent=holding?titles[j]:rec?'Recording':select?'Scale':s.mode?'Jitter / Steps':'Contacts'
  time.textContent=rec&&!holding?'Slot '+(k+1):holding||s.mode?ms+' ms':'1 kHz'
  fill.style.width=rec&&!holding?'100%':Math.min(100,100*ms/(holding?2001:4000))+'%'
  const next=rec?'Spread and X clock':select?(k+1)+' · '+(learnedNotes(p)?'Learned':scales[k]):s.mode?(p.extras[23]?'T / X reset':'CV'):s.result
  if(result.textContent!==next)result.textContent=next
  for(let i=0;i<6;i++){
   const light=lamps[i]
   light.style.backgroundColor=rec||select?i===k?hues[s.lamp]:'transparent':
    s.mode?((i===1||i===4)&&s.lamp?'#f5ce39':'transparent'):
    s.byte[i]===0?'#f5ed59':s.byte[i]!==255?'#e1e1e1':'transparent'
   light.dataset.selected=String((rec||select)&&i===k)
  }
 }
 details.hidden=false;draw(null,null)
 return {draw,open(fn,start,restore){strip.hidden=false;toggle.onclick=fn;power.open(start,restore)},
  close(){strip.hidden=true;toggle.onclick=null;draw(null,null);power.close()}}
}
