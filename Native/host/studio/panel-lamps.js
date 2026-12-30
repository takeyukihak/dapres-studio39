// Marbles ui.cc (MakeColor, DejaVuColor, UpdateLEDs) and Rings ui.cc,
// ui.h (Poll, set_strumming_flag). Keep timing on the audio clock. PWM
// becomes average brightness and short events persist for one display frame.
// See panel-lamps-notes.txt for timing, sign assumptions and references.
import {ringKnobs} from './ring-voices.js'
import {ringDuties} from './ring-model.js'
import {displayPulses} from './marbles-power.js'
const green='#69dc97',yellow='#f5ce39',red='#fd5044',off='#363839'
const hues=[green,yellow,red]
const slackBlue='#0048BD'
export const resonatorHue=mode=>mode===12?slackBlue:hues[mode%3]
export const clockLamps=id=>id==='rings'||id==='marbles'
export function lampMemory(){return {last:-9600,until:0,lock:false}}
function strike(m,at){
 const ms=Math.max(0,Math.min(50,Math.floor((at-m.last)/192)))
 m.last=at;m.until=at+48*ms
 return ms>0
}
function lock(m,deja){
 const d=Math.abs(deja-.5)
 if(d>.03)m.lock=false
 else if(d<.02)m.lock=true
 return +m.lock
}
function triangle(x){const ramp=x&31;return ramp<16?ramp:31-ramp}

// Sixteen scalars per rack instance. T masks and CV peaks accumulate
// across the whole packet. X1,X2,X3,Y use final post-edit jack volts.
// Rings uses the actual strum flags, independent of the requested strikes.
export function captureClockLamps(s,a,n,b){
 const m=s.lampMemory
 if(!m)return
 if(s.id==='rings'){
  if(!b){a[n]=0;a[n+2]=0}
  // Retain the strongest real contact across the 48 one-ms rack blocks.
  if(s.p?.mode===12&&s.slackContact>a[n+2])a[n+2]=s.slackContact
  if(b===47)a[n+1]=+(s.ringInput?.knobs?.[1]===2)
  if(s.info[2])for(let k=0;k<48;k++){
   if(s.strums[k]&&strike(m,(s.ms-1)*48+k))a[n]=1
  }
  if(b===47&&m.until>=s.ms*48)a[n]=1
 }else{
  const tr=s.trace
  if(!b)a.fill(0,n,n+10)
  let gates=a[n],changed=a[n+5]
  for(let i=0,k=0;i<48;i++,k+=5){
   gates|=s.gateBits[i];changed|=tr[k]
   for(let j=0;j<4;j++){
    const x=tr[k+1+j]
    if(Math.abs(x)>=Math.abs(a[n+6+j]))a[n+6+j]=x
   }
  }
  a[n]=gates;a[n+5]=changed
  if(b===47)for(let j=0;j<4;j++)a[n+1+j]=tr[47*5+1+j]
  const r=s.randomPanel
  a[n+10]=lock(m,s.p.v[2]+(r?.mask&32?r.value[5]:0))
 }
 if(b===47)a[n+14]=s.id==='rings'&&s.p.extras[15]===1?s.ms%3072:s.ms&1023
}
function mapPacket(a,f){
 const q=f.samples
 let gates=f.gateBits||0,changed=0
 if(q?.gates){
  for(let i=0;i<q.gates.length;i++)gates|=q.gates[i]
 }else if(f.gates){
  for(let i=0;i<f.gates.length;i++)gates|=f.gates[i][1]
 }
 if(q?.changed)for(let i=0;i<q.changed.length;i++)changed|=q.changed[i]
 else if(f.events)for(let i=0;i<f.events.length;i++)changed|=f.events[i][1]
 a[0]=gates;a[5]=changed
 for(let j=0;j<4;j++){
  const out=q?.out
  const v=a[1+j]=out?out[1024*j+1023]:f.volts?.[j]||0
  let peak=v
  if(out)for(let i=j*1024;i<(j+1)*1024;i++){
   const x=out[i]
   if(Math.abs(x)>=Math.abs(peak))peak=x
  }
  a[6+j]=peak
 }
}
function glow(light,color,power=1){
 const lit=power>0&&color
 const ink=lit?color:off
 if(ink!==light.color){
  light.cap.backgroundColor=ink
  light.el.setProperty('--led',ink)
  light.color=ink
 }
 const opacity=lit?.16+.84*power:1
 if(opacity!==light.power){light.cap.opacity=opacity;light.power=opacity}
}
function memory(light,mode,locked,ms){
 const v=mode===1?0:mode===2?(1+triangle(ms>>4))/16:
  locked?(1+triangle(ms>>5))/16:1
 glow(light,green,v)
}
function model(light,value,ms){
 const bank=value>=3
 glow(light,hues[bank?value-3:value],bank&&(ms&255)<=128?0:1)
}
export class PanelLamps{
 constructor(){
  this.parts=[]
  this.packet=new Float32Array(16)
  this.m=lampMemory()
  this.end=-1
  this.last=null;this.offset=0
 }
 attach(c,el,cap){
  if(c.kind==='led'||c.key==='e3'&&c.slot===2||c.key==='e12'&&c.slot===3)
   this.parts[c.slot]={el:el.style,cap:cap.style}
 }
 single(p,f){
  if(!f){
   this.end=-1;this.m.last=-9600;this.m.until=0
   this.paint(p,null,0)
   return
  }
  const a=this.packet,end=(f.sample??f.rendered??f.time??1023)+1
  if(end<this.end){this.m.last=-9600;this.m.until=0;this.m.lock=false}
  a[14]=p.id==='rings'&&p.extras[15]===1?Math.floor(end/48)%3072:Math.floor(end/48)&1023
  if(p.id==='marbles'){
   mapPacket(a,f)
   a[10]=lock(this.m,p.v[2])
  }else if(end!==this.end){
   a[1]=f.ringKnobs||0
   a[2]=f.slackContact||0
   const times=f.strikes,bits=f.ringJacks?.strum
   let flag=false
   if(times){
    for(let i=0;i<times.length;i++){
     const k=end-1024+times[i]
     if(k>this.m.last&&strike(this.m,k))flag=true
    }
   }else if(bits){
    for(let i=0;i<bits.length;i++){
     const k=end-1024+i
     if(bits[i]&&k>this.m.last&&strike(this.m,k))flag=true
    }
   }
   a[0]=+(flag||this.m.until>=end)
  }
  this.end=end
  this.paint(p,a,0)
 }
 paint(p,a=this.last,n=this.offset){
  if(!a||a.length<n+16)a=null
  this.last=a;this.offset=n
  const l=this.parts,e=p.extras,ms=a?a[n+14]:511
  if(p.id==='rings'){
   const mode=p.mode%6
   ringKnobs(p,a===this.packet?a[1]:a?1+Number(!!a[n+1]):0,ms)
   if(e[15]===1){
    const [pr,pg,mr,mg]=ringDuties(p,ms,a&&a[n])
    glow(l[3],pr&&pg?yellow:pr?red:green,Math.max(pr,pg)/16)
    if(p.mode!==12){
     const lamp=l[4]
     clearTimeout(lamp.timer)
     lamp.contactStamp=null
     lamp.cap.backgroundImage=''
     glow(lamp,mr&&mg?yellow:mr?red:green,Math.max(mr,mg)/16)
     return
    }
   }else{
    // Three voices: red stays on, the green PWM follows a 32-step triangle.
    const poly=e[0]===3?'rgb(253,'+Math.round(80+126*triangle(ms>>5)/16)+',68)':hues[e[0]]
    glow(l[3],poly,a&&a[n]?0:1)
   }
   const lamp=l[4]
   glow(lamp,resonatorHue(p.mode),mode>=3?triangle(ms>>5)/16:1)
   // The blue field stays lit. Keep even a single sample of contact
   // visible at video frame rates, and let the centre clear on pause.
   if(p.mode===12&&a&&a[n+2]>0){
    if(lamp.contactStamp!==ms){
     lamp.contactStamp=ms
     lamp.cap.backgroundImage='radial-gradient(circle closest-side, #F5ED59 0 51%, transparent 59%)'
     clearTimeout(lamp.timer)
     lamp.timer=setTimeout(()=>{lamp.cap.backgroundImage=''},62)
    }
   }else if(!a||p.mode!==12){
    clearTimeout(lamp.timer)
    lamp.contactStamp=null
    lamp.cap.backgroundImage=''
   }
   return
  }
  const locked=a?a[n+10]:lock(this.m,p.v[2])
  memory(l[2],e[3],locked,ms);memory(l[3],e[12],locked,ms)
  if(e[15]===1)displayPulses(l,p,a?ms:null,glow,hues)
  else{
   model(l[5],e[0],ms);model(l[6],e[9],ms);model(l[12],e[10],ms)
   glow(l[13],hues[e[8]],e[13]?0:1);glow(l[21],green,e[13]?1:0)
  }
  for(let j=0;j<3;j++)glow(l[31+j],green,a&&a[n]&(1<<j)?1:0)
  for(let j=0;j<4;j++){
   const value=a?a[n+1+j]:0,peak=a?a[n+6+j]:0
   // Retain the final polarity whenever present. Keep short, completed
   // pulses visible even when the DAC has already returned to zero.
   const v=value||peak
   const mag=a&&a[n+5]&(1<<j)&&peak*v>0?Math.abs(peak):Math.abs(v)
   glow(l[34+(j+1)%4],v<0?red:green,Math.sqrt(Math.min(1,mag/5)))
  }
 }
}
