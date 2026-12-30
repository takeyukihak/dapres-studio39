// Virtual PC1 front switch. The three qualifier bits and all ADC words
// originate in the running firmware's CvScaler, never in knob CSS values.
// See elements-play-notes.txt for the browser and storage boundaries.
const pressed=new WeakSet()
const players=['Modal','String','Strings','Ominous','Ominous · Studio 10']
export const elementsLive=p=>pressed.has(p)?{...p,elementsPress:true}:p
export function validElementsControls(p){
 if(p.elementsPress!==undefined)return false
 if(p.elementsBase!==undefined&&(p.id!=='elements'||![0,1,2].includes(p.elementsBase)))return false
 const c=p.elementsTrim
 if(c===undefined)return true
 if(p.id!=='elements'||!Array.isArray(c)||c.length!==14)return false
 for(let i=0;i<14;i++)if(!Number.isInteger(c[i])||c[i]<0||c[i]>65520||c[i]%16)return false
 const d=(c[13]-c[0])/65536
 return d>-.4&&d<-.1
}
const base=p=>p.extras[0]<3?p.extras[0]:p.elementsBase||0
const flags=raw=>(raw?.[0]&16)?raw[0]:0
export class ElementsPlay{
 constructor(){
  this.ms=0;this.idle=0;this.phase=0;this.gate=false;this.contact=255
  this.start=0;this.first=null;this.saved=0
 }
 down(raw){
  const measured=flags(raw)
  if(this.phase===1){
   if(measured){this.first=Array.from(raw.slice(1,14));this.phase=2}
   return
  }
  if(this.phase!==2)this.gate=true
 }
 tick(p,low,raw){
  const t=++this.ms,f=flags(raw)
  this.contact=((this.contact<<1)|+!low)&255
  let event=0
  if(this.contact===128){
   this.start=this.idle=t;this.extremes=0;this.lastLive=-1
   if(this.phase===2&&f){
    const trim=[...this.first,raw[1]]
    if(validElementsControls({id:'elements',elementsTrim:trim})){
     p.elementsTrim=trim;this.phase=0;this.saved++;event=4
    }else{this.phase=4;event=5}
    this.first=null
   }else this.down(raw)
  }
  // Elements Live / boourns, using the virtual Geometry pot before ADC smoothing.
  if(!this.contact&&this.start&&!p.original&&this.phase!==1&&this.phase!==2){
   const g=p.v?.[0]
   if(g<.1)this.extremes|=1
   if(g>.9)this.extremes|=2
   if(this.extremes===3){
    const model=Math.min(3,Math.floor(g*4))
    if(model!==this.lastLive){
     this.lastLive=model;p.extras[0]=model
     if(model===3)p.elementsBase=0
     else delete p.elementsBase
     this.idle=t;this.phase=3;this.saved++;event=6
    }
   }
  }
  if(!this.contact&&this.start&&this.extremes!==3&&t-this.start>=3000){
   if(f&1)event=1
   else if(f&2)event=f&4?2:3
   if(event){
    this.start=0;this.idle=t
    if(event===1){this.phase=1;this.first=null}
    else{
     const e=p.extras
     if(event===2){
      if(e[0]>=3){e[0]=base(p);delete p.elementsBase}
      else{p.elementsBase=e[0];e[0]=3}
     }else{
      const next=(base(p)+1)%3
      if(e[0]>=3)p.elementsBase=next
      else e[0]=next
      this.phase=3
     }
     this.gate=false;this.saved++
    }
   }
  }
  if(this.contact===127&&this.start){this.idle=t;this.gate=false}
  if(this.phase===3){
   if(t-this.idle>4000){this.phase=0;this.idle=t}
  }else{
   if(t-this.idle>800&&this.phase===4)this.phase=0
   if(t-this.idle>1000)this.idle=t
  }
  return event
 }
 scan(p,n,low,raw){
  let change=0
  for(let i=0;i<n;i++)change=this.tick(p,low,raw)||change
  return change
 }
 // Return one gate bit and two 8-bit duty values in a compact integer.
 lamps(p,raw){
  const f=flags(raw),blink=(this.ms&127)>64
  if(f&32)return 0x1ffff
  if(this.phase===3)return (this.ms&255)>128&&((this.ms>>8)&3)<=base(p)?0x1ffff:0
  if(this.phase===4)return blink?0x1ff00:255
  if(this.phase===1||this.phase===2)return blink?(this.phase===1?0xff00:255):0x10000
  return f?((f&8)<<13)|(raw[14]<<8)|raw[15]:0
 }
}
const instructions='Elements Live · Hold Play and sweep Geometry to both ends, then choose a quarter. Hold Play for 3 s with the five resonator trims, Damping, Position and Space high.'
export function attachElementsPlay(get,piece,send,select,notify,rack=false){
 const el=piece(9),leds=[piece(14),piece(15)],raw=new Float32Array(16)
 const now=()=>Math.floor(performance.now())
 let p=get(),ui=new ElementsPlay(),at=now(),received=-Infinity,active=null,job=0,releaseJob=0,suppress=-1,last=''
 function hint(){
  if(!p.extras[28])return 'Play gate only. Select Firmware or Power-on for model holds.'
  if(ui.phase===1)return 'Virtual calibration · Set V/oct to +1 V with other CVs at zero. Press Play. Shift-click to cancel.'
  if(ui.phase===2)return 'Virtual calibration · Set V/oct to +3 V. Press Play. Shift-click to cancel.'
  if(ui.phase===4)return 'Pitch interval rejected. Previous calibration kept.'
  if(ui.phase===3)return 'Resonator · '+players[base(p)]+' · '+(base(p)+1)+' flashes'
  if(active&&ui.ms-ui.start>=3000&&ui.start)return flags(raw)?'Holding · Waiting for the panel thresholds.':'Holding · Waiting for live controls.'
  return instructions+' Lower the five exciter trims and all three timbres as well to toggle Ominous.'+(p.elementsTrim?' Shift-click to restore nominal calibration.':'')
 }
 function caption(){
  if(ui.phase===1)return 'C1 · +1 V'
  if(ui.phase===2)return 'C3 · +3 V'
  if(ui.phase===4)return 'Invalid span'
  return players[p.extras[0]]
 }
 function render(){
  const info=hint(),name=caption(),msg='Play · '+name+' · '+info
  if(el.title!==msg){el.title=msg;el.setAttribute('aria-description',msg)}
  if(last!==msg){last=msg;notify(name,info,!!ui.phase||!!active)}
  const code=ui.lamps(p,raw)
  const gate=ui.phase||flags(raw)?!!(code&65536):!!active
  el.classList.toggle(rack?'rp-on':'on',gate)
  for(let j=0;j<2;j++){
   const l=leds[j],v=(code>>(j?0:8))&255,color=v?'#fe021e':'#363839'
   if(rack)l.children[0].style.backgroundColor=color
   else l.style.setProperty('--led',color)
   l.style.opacity=v ? .15+.85*v/255 : .62
  }
 }
 function gate(value){
  if(pressed.has(p)===value)return
  if(value)pressed.add(p);else pressed.delete(p)
  send(value?'elementsDown':'elementsUp')
 }
 function cancel(){
  clearTimeout(job);clearTimeout(releaseJob);job=releaseJob=0
  active=null;ui.start=0;ui.gate=false;ui.contact=255
  if(pressed.delete(p))send('elementsUp')
 }
 function valid(){
  if(get()===p&&el.isConnected!==false&&!globalThis.document?.hidden)return true
  cancel();return false
 }
 function advance(t){
  const n=Math.min(7200,Math.max(0,t-at))
  at=t
  const f=p.extras[28]&&t-received<500?raw:null
  return ui.scan(p,n,!!active,f)
 }
 function process(event){
  if(event===1||event===2||event===3)gate(false)
  if(event===6||event>=2&&event<=4)send()
 }
 function schedule(){
  clearTimeout(job);job=0
  if(!active&&!ui.phase)return
  let delay=ui.phase===3?32:ui.phase?16:100
  if(active&&ui.start)delay=Math.min(delay,Math.max(1,3000-ui.ms+ui.start))
  if(active&&ui.start&&ui.ms-ui.start>=3000)delay=24
  job=setTimeout(()=>{
   if(!valid())return
   process(advance(now()));render();schedule()
  },delay)
  job.unref?.()
 }
 function feed(a,index=0){
  if(!a||get()!==p)return
  for(let j=0;j<16;j++)raw[j]=a[index+j]||0
  received=now()
  render()
 }
 function sync(){
  if(p!==get()){
   cancel();p=get();ui=new ElementsPlay()
   raw.fill(0);received=-Infinity;at=now();suppress=-1;last=''
  }
  if(!p.extras[28]){ui.phase=0;ui.first=null;raw.fill(0)}
  render()
 }
 function reset(){
  const abort=ui.phase===1||ui.phase===2
  cancel();ui=new ElementsPlay();at=now();last=''
  if(!abort)delete p.elementsTrim
  send();render()
 }
 function begin(id){
  if(active||!valid())return
  clearTimeout(releaseJob)
  const t=now()
  advance(t);select?.()
  active={id,time:t}
  // Browsers report a debounced contact. Count seven raw low polls in
  // the model and account for them when the remaining hold is scheduled.
  const event=ui.scan(p,7,true,p.extras[28]&&t-received<500?raw:null)
  at=t+7
  process(event)
  if(ui.gate&&(!ui.phase||ui.phase>=3))gate(true)
  last='';render();schedule()
 }
 function end(id,abort=false){
  if(!active||id!==active.id||!valid())return
  const elapsed=now()-active.time
  if(!abort)process(advance(now()))
  active=null
  if(!abort)ui.scan(p,7,false,raw)
  ui.contact=255;ui.start=0;ui.gate=false;at=now()
  const release=()=>{releaseJob=0;gate(false)}
  if(!abort&&elapsed<36&&pressed.has(p))releaseJob=setTimeout(release,36-elapsed)
  else release()
  suppress=now()+350
  last='';render();schedule()
 }
 el.style.touchAction='none';el.style.webkitTouchCallout='none'
 el.onpointerdown=e=>{
  if(e.button!==0||active)return
  if(e.shiftKey){select?.();reset();suppress=now()+350;return}
  el.setPointerCapture(e.pointerId);begin(e.pointerId)
 }
 el.onpointerup=e=>end(e.pointerId)
 el.onlostpointercapture=el.onpointercancel=e=>end(e.pointerId,true)
 el.oncontextmenu=e=>e.preventDefault()
 el.onclick=e=>{
  if(e?.detail>0||active||now()<suppress)return
  if(e?.shiftKey){reset();return}
  begin('click');end('click');suppress=-1
 }
 el.onkeydown=e=>{
  if(![' ','Enter'].includes(e.key))return
  e.preventDefault();e.stopPropagation()
  if(e.repeat)return
  if(e.shiftKey){reset();suppress=now()+350;return}
  begin(e.key)
 }
 el.onkeyup=e=>{
  if(![' ','Enter'].includes(e.key))return
  e.preventDefault();e.stopPropagation();end(e.key)
 }
 el.onblur=()=>{if(active&&typeof active.id==='string')end(active.id,true)}
 return {sync,cancel,feed,hint,caption,reset,get calibrating(){return ui.phase===1||ui.phase===2}}
}
