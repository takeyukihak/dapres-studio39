// Clouds UI switch scan after Émilie Gillet's ui.cc (MIT).
// PC11, PC10 and PB8 are sampled together, then events run in queue order.
import {validCloudsTrim,readCloudsPanel} from './clouds-trim.js'
const VU=0,METER=1,QUALITY=2,BLEND=3,PLAYBACK=4,LOAD=5,SAVE=6,PANIC=7,C1=8,C3=9
const formats=['16-bit stereo','16-bit mono','8-bit stereo','8-bit mono']
const destinations=['Dry / wet','Stereo spread','Feedback','Reverb']
const players=['Grains','Stretch','Loop delay','Spectral']
const prompt='Press for Blend. Hold 1 s for Quality or 4 s for Playback. Hold Mode first and add Write for Playback in 1 s.'
const writeHint='Tap for Load or hold for Save. Hold Write first and add Mode to calibrate. Shift-click Write to restore nominal calibration.'
export class CloudsMode{
 constructor(){
  this.mode=VU;this.ms=0;this.last=0;this.slot=0
  this.bits=[255,255,255];this.short=[0,0,0];this.long=[0,0,0]
  this.id=new Uint8Array(6);this.duration=new Uint16Array(6)
  this.first=null;this.request=null;this.notice=''
 }
 event(p,i,d,adc){
  this.last=this.ms;this.notice=''
  if(!d){
   if(i===2){p.freeze=!p.freeze;return true}
   return false
  }
  if(i===2)return false
  if(i===1){
   if(d>=1000&&!this.bits[0]){
    this.short[0]=0;this.first=null;this.mode=C1
   }else if(this.mode===C1||this.mode===C3){
    if(!adc||p.extras[5]===1){this.notice='Play a firmware response to read the ADC.';return false}
    if(this.mode===C1){
     this.first=Array.from(adc.slice(0,10));this.mode=C3
    }else{
     const words=[...this.first,adc[5]]
     this.first=null
     if(!validCloudsTrim(words))this.mode=PANIC
     else{p.cloudsTrim=words;this.mode=VU;return true}
    }
   }else if(this.mode===LOAD||this.mode===SAVE){
    this.request={index:this.slot,action:this.mode===SAVE?'save':'load'}
    this.slot=(this.slot+1)&3;this.mode=VU
   }else this.mode=d>=1000?SAVE:LOAD
   return false
  }
  if(d>=1000&&!this.bits[1]){
   this.short[1]=0;this.mode=PLAYBACK
  }else if(d>=4000)this.mode=PLAYBACK
  else if(d>=1000)this.mode=this.mode===QUALITY?VU:QUALITY
  else if(this.mode===VU||this.mode===METER)this.mode=BLEND
  else if(this.mode===LOAD||this.mode===SAVE)this.slot=(this.slot+1)&3
  else{
   if(this.mode===QUALITY)p.extras[0]=(p.extras[0]+1)&3
   else if(this.mode===BLEND)p.extras[7]=(p.extras[7]+1)&3
   else if(this.mode===PLAYBACK)p.mode=(p.mode+1)&3
   else{this.first=null;this.mode=VU;return false}
   return true
  }
  return false
 }
 scan(p,n,mask,adc){
  let edit=false
  for(let tick=0;tick<n;tick++){
   const t=++this.ms
   let k=0
   for(let i=0;i<3;i++){
    const bits=this.bits[i]=((this.bits[i]<<1)|+!(mask&(1<<i)))&255
    if(bits===128){
     this.short[i]=this.long[i]=t
     this.id[k]=i;this.duration[k++]=0
    }
    if(bits===0&&this.short[i]&&t-this.short[i]>1000){
     this.id[k]=i;this.duration[k++]=t-this.short[i];this.short[i]=0
    }
    if(bits===0&&this.long[i]&&t-this.long[i]>4000){
     this.id[k]=i;this.duration[k++]=t-this.long[i];this.long[i]=0
    }
    if(bits===127&&this.short[i]){
     this.id[k]=i;this.duration[k++]=t-this.short[i]+1;this.short[i]=0
    }
   }
   // An event already queued this poll survives clearing its timer.
   for(let j=0;j<k;j++)if(this.event(p,this.id[j],this.duration[j],adc))edit=true
   if(this.mode===PANIC&&t-this.last>1000){this.last=t;this.mode=VU}
   if(t-this.last>3000){this.last=t;if(this.mode<C1)this.mode=VU}
  }
  return edit
 }
 cancel(j){
  for(let i=0;i<3;i++)if(j==null||i===j){this.bits[i]=255;this.short[i]=this.long[i]=0}
 }
 touch(){
  if(this.mode===VU||this.mode===BLEND||this.mode===METER){
   this.mode=METER;this.last=this.ms
  }
 }
 light(p,i){
  const {mode}=this
  const blink=(this.ms&127)>64
  if(mode===LOAD||mode===SAVE)return blink&&i===this.slot?(mode===LOAD?255:0xff00):0
  if(mode===PANIC)return 0xff00
  if(mode===C1||mode===C3)return blink&&(i<2||mode===C3)?65535:0
  if(mode===QUALITY)return i===p.extras[0]?0xff00:0
  if(mode===BLEND)return i===p.extras[7]?255:0
  if(mode===PLAYBACK&&i===p.mode){
   let fade=(this.ms>>1)&255
   fade=fade<=127?fade*2:(255-fade*2)&255
   const level=(fade*fade)>>9
   return (128+level)*256+255-level
  }
  if(mode===METER){
   const v=Math.trunc(Math.fround(Math.fround(p.extras[1+i])*255))
   return v<128?2*v:v<192?((v-128)*4)*256+255:65535-4*(v-192)
  }
  return 0
 }
 menu(){
  return ['Blend','Blend','Quality','Blend','Playback','Load','Save','Calibration','Calibration','Calibration'][this.mode]
 }
 value(p){
  const n=this.mode
  if(n===LOAD||n===SAVE)return 'Memory 0'+(this.slot+1)
  if(n>=PANIC)return n===PANIC?'Invalid span':n===C1?'C1 · +1 V':'C3 · +3 V'
  return n===QUALITY?formats[p.extras[0]]:n===PLAYBACK?players[p.mode]:destinations[p.extras[7]]
 }
 caption(p){return this.menu()+' · '+this.value(p)}
 hint(held,rack=false){
  if(this.notice)return this.notice
  if(this.mode===LOAD||this.mode===SAVE)return rack?'Mode selects a slot. Open Clouds in Studio to use local memory.':'Press Mode for the next slot. Press Write to review the selection before confirming.'
  if(this.mode===PANIC)return 'Pitch interval rejected. Previous calibration kept.'
  if(this.mode>=C1)return 'Set V/oct to '+(this.mode===C1?'+1 V with other CVs at zero':'+3 V')+'. Allow live audio to update, then tap Write. Tap Mode to cancel.'
  if(this.mode===QUALITY)return held?'Keep holding for Playback. Release to stay in Quality.':'Press to change the format and reset live memory. Saved slots stay intact.'
  if(this.mode===PLAYBACK)return 'Press for the next player. Changing to or from Spectral resets live memory.'
  if(this.mode===BLEND)return 'Press for the next Blend destination. Hold 1 s for Quality or 4 s for Playback.'
  return prompt
 }
}
// One scanner per mounted panel. The front-end callbacks never write a
// sample. The host requires a separate, explicit dialog confirmation.
export function attachCloudsMode(el,get,commit,draw,select=()=>{},opt={}){
 let p=get(),ui=new CloudsMode(),timer=0,at=0,held=0,dirty=false,selected=0
 const keys=[el,opt.write,opt.freeze],active=[null,null,null],suppress=[-1,-1,-1]
 const raw=new Uint16Array(10),until=[0,0,0]
 let index=p.extras[7],lastKnob=p.extras[index+1],received=-Infinity,frozen=-1,lastPacket=null
 const now=()=>Math.floor(performance.now())
 function clear(){if(timer)clearTimeout(timer);timer=0}
 function cancel(){
  clear();held=0;active.fill(null);until.fill(0);ui.cancel();ui.request=null
 }
 function valid(){
  if(p===get()&&el.isConnected!==false&&!globalThis.document?.hidden)return true
  cancel();return false
 }
 function run(n){
  if(n>0&&ui.scan(p,Math.min(7010,n),held,now()-received<500?raw:null))dirty=true
 }
 function advance(t){run(t-at);at=t}
 function flush(){
  if(dirty){dirty=false;commit()}
  if(ui.request&&!held){
   const {index:i,action}=ui.request,target=ui,origin=p
   ui.request=null
   // Retain the proposed slot until the matching memory operation succeeds.
   ui.slot=i
   const opened=opt.bank?.(p,i,action,()=>{
    if(origin===get()&&target===ui)ui.slot=(i+1)&3
   })
   if(!opened)ui.notice=opt.rack?'Local sample slots are available in Studio.':'Open Clouds in Studio to use local sample memory.'
  }
 }
 function schedule(){
  clear()
  let next=Infinity
  if(ui.mode&&ui.mode<C1)next=(ui.mode===PANIC?1001:3001)-ui.ms+ui.last
  if(ui.mode>=PLAYBACK&&ui.mode!==PANIC)next=Math.min(next,32)
  for(let i=0;i<3;i++){
   const a=active[i]
   if(a){
    const n=ui.ms-a.start
    if(n<7)next=Math.min(next,7-n)
    else if(n<1008)next=Math.min(next,1008-n)
    else if(n<4008)next=Math.min(next,4008-n)
   }
   if(until[i]>ui.ms)next=Math.min(next,until[i]-ui.ms)
  }
  if(!Number.isFinite(next))return
  timer=setTimeout(()=>{
   timer=0
   if(!valid())return
   advance(now());flush();paint();schedule()
  },Math.max(1,next))
 }
 function hint(){return (selected===1&&ui.mode<QUALITY&&!ui.notice)?writeHint:ui.hint(!!active[0],opt.rack)}
 function paint(){
  for(let i=0;i<3;i++){
   const key=keys[i];if(!key)continue
   const tip=i===2?'Freeze · Toggle on press':i===1&&ui.mode<QUALITY?writeHint:ui.caption(p)+' · '+ui.hint(!!active[0],opt.rack)
   if(key.title!==tip){key.title=tip;key.setAttribute('aria-description',tip)}
   const on=i===2?(frozen>=0&&now()-received<500?!!frozen:!!p.freeze):!!active[i]
   key.classList.toggle('on',on);key.classList.toggle('rp-on',on)
   if(i===2)key.setAttribute('aria-pressed',String(on))
  }
  draw()
 }
 function sync(){
  if(p!==get()){
   cancel();p=get();ui=new CloudsMode();index=-1;suppress.fill(-1);received=-Infinity
  }
  if(held||ui.mode||until.some(t=>t>ui.ms))advance(now());else at=now()
  const j=p.extras[7],value=p.extras[1+j]
  if(index!==j){index=j;lastKnob=value}
  else if(Math.abs(lastKnob-value)>.02){ui.touch();lastKnob=value}
  flush();paint();schedule()
 }
 function begin(i,id){
  if(active[i]||!valid())return
  const t=now()
  if(held||ui.mode||until.some(t=>t>ui.ms))advance(t);else at=t
  if(until[i]>ui.ms)run(until[i]-ui.ms)
  held|=1<<i;active[i]={id,start:ui.ms};selected=i
  select(i);flush();paint();schedule()
 }
 function end(i,id,abort=false){
  const a=active[i];if(!a||a.id!==id||!valid())return
  const t=now()
  advance(t)
  if(!abort&&ui.ms-a.start<8)run(8-ui.ms+a.start)
  held&=~(1<<i);active[i]=null
  if(abort)ui.cancel(i)
  else until[i]=ui.ms+7
  // Settle a solitary release immediately. With another contact down,
  // leave its actual clock intact and sample both on the next shared tick.
  if(!held&&until.some(t=>t>ui.ms))run(7)
  suppress[i]=t+350;flush()
  if(valid()){paint();schedule()}
 }
 function reset(){
  const abort=ui.mode===C1||ui.mode===C3
  cancel();ui.mode=VU;ui.first=null
  if(!abort&&p.cloudsTrim){delete p.cloudsTrim;commit()}
  ui.notice=abort?'Calibration cancelled. Previous values kept.':'Nominal calibration.'
  suppress[1]=now()+350;paint()
 }
 keys.forEach((key,i)=>{
  if(!key)return
  key.disabled=false;key.classList.remove('rp-inert')
  key.style.touchAction='none';key.style.webkitTouchCallout='none'
  key.onpointerdown=e=>{
   if(e.button!==0||active[i])return
   if(i===1&&e.shiftKey){selected=1;select(i);reset();return}
   key.setPointerCapture(e.pointerId);begin(i,e.pointerId)
  }
  key.onpointerup=e=>end(i,e.pointerId)
  key.onlostpointercapture=key.onpointercancel=e=>end(i,e.pointerId,true)
  const which=e=>e.key==='Enter'||e.key===' '?i:/^m$/i.test(e.key)?0:/^w$/i.test(e.key)?1:-1
  key.onkeydown=e=>{
   const j=which(e)
   if(j<0||e.altKey||e.ctrlKey||e.metaKey||!keys[j])return
   e.preventDefault();e.stopPropagation()
   if(e.repeat)return
   if(e.shiftKey&&j===1){selected=j;select(j);reset();return}
   begin(j,e.key)
  }
  key.onkeyup=e=>{
   const j=which(e);if(j<0||!keys[j])return
   e.preventDefault();e.stopPropagation();end(j,e.key)
  }
  const blur=key.onblur
  key.onblur=e=>{
   for(let k=0;k<3;k++)if(typeof active[k]?.id==='string')end(k,active[k].id,true)
   blur?.call(key,e)
  }
  key.onclick=e=>{
   if(e?.detail>0||active[i]||now()<suppress[i])return
   begin(i,'tap');end(i,'tap');suppress[i]=-1
  }
  key.oncontextmenu=e=>e.preventDefault()
 })
 return {
  sync,cancel,
  feed(source,n){
   if(!source||p!==get())return
   const held=readCloudsPanel(source,raw,n)
   if(held<0||p.extras[5]===1){received=-Infinity;return}
   if(source!==lastPacket){received=now();lastPacket=source}
   frozen=held
   if(opt.freeze){
    opt.freeze.classList.toggle(opt.rack?'rp-on':'on',!!held)
    opt.freeze.setAttribute('aria-pressed',String(!!held))
   }
  },
  get mode(){return ui.mode},
  menu:()=>selected===1&&ui.mode<QUALITY?'Write':ui.menu(),
  value:()=>selected===1&&ui.mode<QUALITY?p.cloudsTrim?'Calibrated':'Memory':ui.value(p),
  caption:()=>ui.caption(p)+(opt.rack&&(ui.mode===LOAD||ui.mode===SAVE)?' · Studio only':''),
  hint,
  lamp(i,node,cap=null){
   const code=ui.light(p,i),rgb=code?'rgb('+(code>>8)+','+(code&255)+',0)':'#363839'
   if(cap){cap.style.backgroundColor=ui.mode?rgb:'';node.style.opacity=ui.mode?code?1:.62:''}
   else{node.style.setProperty('--led',rgb);node.style.opacity=code?1:.62}
  }
 }
}
