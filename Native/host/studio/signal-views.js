import {FlowView,flowTitles} from './flow-view.js'
import {AvrView} from './avr-view.js'
import {BraidsView} from './braids-view.js'
import {ElementsView} from './elements-view.js'
// D’APRÈS · measured signals. All graph coordinates come from the same
// worklet frame. The explanatory drawings in Studio are kept independent.
const S='#e1e1e1',Y='#f5ed59',R='#fe021e',B='#0048bd'
const cap=(x,l=0,h=1)=>Math.max(l,Math.min(h,x)),wrap=x=>x-Math.floor(x)
const grid=(g,W,H)=>{
 const phone=W<525,em=cap(Math.min(W/29,H/16),10.5,19)
 function text(s,x,y,col=S,size=em,align='left',width=W){
  g.fillStyle=col;g.textBaseline='middle';g.textAlign=align
  g.font='bold '+size+'px Grotesk, sans-serif'
  g.fillText(String(s),x,y,Math.max(2,width))
 }
 function rect(x,y,w,h,c=S,o=1){
  g.fillStyle=c;g.globalAlpha=o;g.fillRect(x,y,w,h);g.globalAlpha=1
 }
 function dot(x,y,r,c=S,o=1){
  g.fillStyle=c;g.globalAlpha=o;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();g.globalAlpha=1
 }
 const begin=(color=S,width=1.5,alpha=1)=>{g.strokeStyle=color;g.lineWidth=width;g.globalAlpha=alpha;g.beginPath()}
 const end=()=>{g.stroke();g.globalAlpha=1}
 function waveform(a,k,x,y,w,h,col,offset=0,n=1024,fs=1){
  rect(x,y,w,1,S,.28);begin(col,phone?1.3:1.6)
  for(let i=0;i<n;i++)g.lineTo(x+w*i/(n-1),y-h*.48*cap(a[k+offset+i]/fs,-1,1))
  end()
 }
 return {phone,em,text,rect,dot,begin,end,waveform}
}
export const studyTitles={
 ...flowTitles,
 grids:'Pattern   /   Drag the map or a fill line',
 branches:'32 draws   /   Threshold in yellow   ·   A above B',
 edges:'21.33 ms   /   Four jacks and the mix',
 braids:'Oscillator   /   Trigger, model and AD envelope',
 elements:'Resonance   /   Modes, strings and FM paths',
 beads:'Playback   /   Grain envelopes, delay and wavetable',
 clouds:'Memory   /   Read positions and stereo output',
 stages:'Six outputs   /   Tap a row to monitor it',
 warps:'Input pair   /   Main and auxiliary output'
}
export function studyView(id){
 if(flowTitles[id])return new FlowView(id)
 if(['branches','edges','grids'].includes(id))return new AvrView(id)
 if(id==='braids')return new BraidsView()
 if(id==='elements')return new ElementsView()
 if(id==='stages')return new SegmentView()
 if(id==='warps')return new ContactView()
 if(id==='clouds')return new FrostView()
}
function pack(...parts){
 const data=new Float32Array(parts.reduce((n,x)=>n+x.length,0))
 let k=0
 for(const x of parts){data.set(x,k);k+=x.length}
 return data
}
const points=1024
export class SegmentView{
 constructor(){
  this.min=new Float32Array(6*points);this.max=new Float32Array(6*points)
  this.gate=new Uint8Array(points);this.active=new Uint8Array(points)
  this.reset(96)
 }
 reset(stride){this.stride=stride;this.count=this.pos=this.phase=0;this.end=null}
 add(f){
  const t=f.stages;if(!t)return
  if(this.end!=null&&f.rendered!==this.end+1024)this.reset(this.stride)
  this.end=f.rendered
  this.data=t
  const {min,max,gate,active,stride}=this
  for(let i=0;i<1024;i++){
   const k=this.pos
   if(!this.phase){gate[k]=0;active[k]=0}
   gate[k]|=t.gates[i];active[k]|=t.active[i]
   for(let r=0;r<6;r++){
    const j=r*1024,v=t.jacks[j+i],o=j+k
    if(!this.phase)min[o]=max[o]=v
    else{min[o]=Math.min(min[o],v);max[o]=Math.max(max[o],v)}
   }
   if(++this.phase>=stride){this.phase=0;this.pos=(k+1)&1023;this.count=Math.min(1024,this.count+1)}
  }
 }
 print(){
  const t=this.data
  return pack([this.pos,this.count,this.phase,t.listen,t.count],t.groups,t.jacks,t.gates,t.active,this.min,this.max,this.gate,this.active)
 }
 restore(d){
  this.pos=d[0];this.count=d[1];this.phase=d[2]
  this.data={listen:d[3],count:d[4],groups:d.slice(5,11),jacks:d.slice(11,6155),gates:d.slice(6155,7179),active:d.slice(7179,8203)}
  this.min.set(d.subarray(8203,14347));this.max.set(d.subarray(14347,20491))
  this.gate.set(d.subarray(20491,21515));this.active.set(d.subarray(21515,22539))
  return {stages:this.data}
 }
 paint(g,W,H,p){
  const t=this.data;if(!t)return
  const {text,rect,begin,end,phone,em}=grid(g,W,H),u=em
  const right=W-u*4.65,left=phone?u*3.1:u*6,w=right-left
  const count=Math.min(this.count,points-(this.phase?1:0)),first=(this.pos-count+1024)&1023
  const row=(H-1.45*u)/6
  const dt=this.stride*points/48000
  for(let i=0;i<=4;i++){
   const x=left+i*w/4
   rect(x,0,1,6*row,S,.25)
   text(i===4?'Now':(dt>=1?(dt*(4-i)/4).toFixed(2)+' s':(250*dt*(4-i)).toFixed(1)+' ms'),x,H-.7*u,S,em*.9,i===4?'right':i?'center':'left')
  }
  const selected=p.stages?.listen??t.listen
  for(let r=0;r<6;r++){
   const c=selected===r?Y:S,mask=1<<r,y=r*row,v=t.jacks[r*1024+1023]
   const z=x=>y+row*(.57-.39*cap(x/8,-1,1))
   const group=t.groups[r]
   rect(0,y,W,1,S,.23)
   text('0'+(r+1),0,y+row*.49,c,Math.min(u*1.46,row*.57))
   if(!phone)text(group===r?'IN':group>=0?'G'+(group+1):'–',u*2.55,y+row*.49,c,u)
   text(r<t.count?(Math.abs(v)<.005?0:v).toFixed(2)+' V':'–',W-1,y+row*.49,c,u,'right',u*4.43)
   if(r>=t.count)continue
   rect(left,z(0),w,1,S,.23)
   for(let j=0;j<count;){
    const k=(first+j)&1023,flags=(this.gate[k]&mask?1:0)+(this.active[k]&mask?2:0)
    let to=j+1
    while(to<count){
     const b=(first+to)&1023
     if((this.gate[b]&mask?1:0)+(this.active[b]&mask?2:0)!==flags)break
     to++
    }
    const x=right-(count-j)*w/1024,span=Math.max(1,(to-j)*w/1024)
    if(flags&2)rect(x,y+1,span,row-1,c,.105)
    if(flags&1)rect(x,y+2,span,Math.max(2,row*.06),R)
    j=to
   }
   begin(c,selected===r?2.25:1.35)
   for(let i=0;i<count;i++){
    const k=r*1024+((first+i)&1023),x=right-(count-1-i)*w/1024
    g.lineTo(x,z(this.min[k]))
    if(this.max[k]!==this.min[k])g.lineTo(x,z(this.max[k]))
   }
   end()
  }
 }
}
const blends=['Crossfade','Fold','Diode','Digital ring','XOR','Compare','Pass']
export class ContactView{
 add(f){if(f.warps)this.data=f.warps}
 print(){const d=this.data;return pack(d.state.slice(-12),d.bands,d.jacks,d.probe||[])}
 restore(data){return {warps:this.data={state:data.slice(0,12),bands:data.slice(12,32),jacks:data.slice(32,8224),probe:data.length===8229?data.slice(8224):null}}}
 paint(g,W,H){
  const d=this.data;if(!d)return
  const {text,rect,begin,end,phone,em,waveform,dot}=grid(g,W,H)
  const a=d.jacks,m=d.state.subarray(d.state.length-12),shift=m[8]>=4
  const f=cap(m[0])*8,band=!shift&&m[9]>=.5,j=Math.min(5,Math.floor(f))
  const name=m[8]===4?'External shift':shift?'Shift  '+(m[10]>0?'+':'')+m[10].toFixed(1)+' Hz':band?'Vocoder':blends[j]+'  /  '+blends[j+1]
  const first=m[8]===4?'Phase   '+Math.round(m[7]*360)+'°':'Timbre   '+Math.round(100*m[1])+'%'
  const head=H*.19,top=head+(d.probe?em*1.84:0),base=H*.845
  text(name,0,head*.38,Y,Math.min(head*.65,em*1.7),'left',W*.7)
  text(first,W-1,head*.38,S,em,'right',W*.28)
  if(d.probe){
   const step=W/4,bar=step*.92
   for(let j=0;j<4;j++){
    const open=d.probe[0]&(1<<j),ink=open?Y:S
    const label=(j<2?'Level ':'In ')+(1+j%2)+(open?'  Open':'  Jack')
    text(label,step*j,head+em*.24,ink,em*.94,'left',bar)
    rect(step*j,head+em,bar,2,S,.22)
    rect(step*j,head+em,bar*cap(d.probe[j+1]),2,ink)
    rect(step*j+bar*.5,head+em-1,1,4,R)
   }
  }
  const side=Math.min(.42*W,base-top),cx=side/2,cy=(base+top)/2
  if(!band){
   // The two audio jack inputs form one measured XY path. Internal
   // carriers are intentionally not substituted for either input.
   const r=side*.43
   for(let k=-2;k<=2;k++){
    rect(cx+k*r/2,cy-r,1,r*2,S,k?.18:.52)
    rect(cx-r,cy+k*r/2,r*2,1,S,k?.18:.52)
   }
   let peak=.03
   for(let i=6144;i<8192;i++)peak=Math.max(peak,Math.abs(a[i]))
   for(let i=0;i<4;i++){
    begin(S,phone?1:1.5,.18+i*.23)
    for(let k=Math.max(0,i*256-1);k<256*(i+1);k++)g.lineTo(cx+r*a[k+6144]/peak,cy-r*a[k+7168]/peak)
    end()
   }
   dot(cx+r*a[7167]/peak,cy-r*a[8191]/peak,phone?3:4,R)
   text('1 × 2    ±'+peak.toFixed(2)+' V',cx,base+em*.38,S,em*.88,'center',side)
  }else{
   const k=Math.max(...d.bands,.00001)
   for(let i=0;i<20;i++){
    const v=Math.sqrt(cap(d.bands[i]/k)),h=v*(base-top)*.83
    rect(i*side/20,base-em-h,side*.038,Math.max(h,1),d.bands[i]===k?Y:S)
   }
   text('20 bands',cx,base+em*.38,S,em*.9,'center')
  }
  const x=side+W*.045,w=W-x
  let peak=.025
  for(let i=0;i<2048;i++)peak=Math.max(peak,Math.abs(a[i]))
  for(let i=0;i<2;i++){
   const y=top+(base-top)*i*.5
   text(i?'AUX':'MAIN',x,y+em*.55,i?S:Y,em)
   const channel=i*1024
   let rms=0
   for(let k=channel;k<channel+1024;k++)rms+=a[k]*a[k]
   text(Math.sqrt(rms/1024).toFixed(2)+' V rms',W-1,y+em*.55,S,em*.93,'right')
   waveform(a,channel,x,y+.295*(base-top),w,.34*(base-top),i?S:Y,0,1024,peak)
  }
  const y=H-4
  rect(0,y,W,2,S,.55)
  for(let i=0;i<=8;i++)rect((W-1)*i/8,y-em*.37,1,em*.4)
  rect(1+(W-8)*cap(shift?m[5]:m[0]),y-em*.84,6,em*1.1,R)
 }
}

import {Analyzer} from './meter.js'
export class FrostView{
 add(f){if(f.cloud)this.data=f.cloud}
 print(){const d=this.data;return pack(d.state.slice(-32),d.grains,d.jacks,d.wave||[])}
 restore(data){
  return {cloud:this.data={state:data.slice(0,32),grains:data.slice(32,544),jacks:data.slice(544,4640),wave:data.slice(4640)}}
 }
 paint(g,W,H){
  const d=this.data;if(!d)return
  const {phone,text,dot,rect,em,waveform,begin,end}=grid(g,W,H)
  const s=d.state.slice(-32),mode=s[0],a=d.jacks,frozen=s[2],q=d.grains
  const head=s[15],top=.177*H,h=.48*H,center=top+h/2
  const name=mode===0?s[17]+' / '+s[18]+' grains':mode===1?Math.round(1000*s[20])+' ms window':mode===2?(1000*(frozen?s[22]:s[20])).toFixed(1)+' ms '+(frozen?'loop':'delay'):s[25]+' spectra'
  text(name,0,H*.064,Y,Math.min(.101*H,em*1.75),'left',W*.56)
  text((frozen?'Frozen':'Live')+'   /   '+(mode===3?'Hop '+Math.round(s[24]*100)+'%':s[16].toFixed(2)+' s'),W-1,H*.064,S,em,'right',W*.42)
  for(let k=0;k<=8;k++)rect((W-1)*k/8,top,1,h,S,k%4?.17:.43)
  rect(0,center,W,1,S,.36)
  if(mode!==3){
   const wave=d.wave
   if(wave?.length){
    let peak=.03;for(const v of wave)peak=Math.max(peak,Math.abs(v))
    const n=wave.length
    for(let i=0;i<n;i++){
     const y=Math.abs(wave[i])/peak*h*.41
     rect(W*i/n,center-y,Math.max(.9,W/n*.92),y*2,S,.47)
    }
   }
   const line=(pos,length,y,th,c,alpha=1)=>{
    if(length<=0)return
    const a=wrap(pos),right=Math.min(length,1-a)
    rect(a*W,y,right*W,th,c,alpha)
    if(length>right)rect(0,y,Math.min(1,length-right)*W,th,c,alpha)
   }
   if(!mode){
    for(let i=0;i<q.length;i+=8){
     if(q[i]<0)continue
     const y=center+cap(q[i+4],-1,1)*h*.44
     const x=wrap(q[i])*W,t=cap(q[i+1])
     line(q[i+5],wrap(q[i]-q[i+5]),y,1.4,S,.32+.68*t)
     dot(x,y,2+em*.29*t,Y,.32+.68*t)
    }
   }else if(mode===1){
    for(const [j,c] of [[19,Y],[23,S]]){
     if(s[j]<0)continue
     const x=s[j]*W
     rect(x-1,top,2,h,c)
     dot(x,center,em*.41,c)
    }
   }else if(frozen&&s[16]>0){
    line(s[21],s[22]/s[16],top,h,Y,.15);line(s[21],s[22]/s[16],top,3,Y)
   }
   if(mode===2&&s[19]>=0)rect(s[19]*W-1.5,top,3,h,Y)
   if(head>=0){rect(head*W-1,top,2,h,R);dot(head*W,top,4,R)}
  }else{
   // Spectral mode stores frequency frames. Compare measured stereo input
   // and output powers rather than drawing a sample buffer that doesn't exist.
   this.analyzer??=new Analyzer()
   const count=phone?40:72
   for(let lane=1;lane>=0;lane--){
    const pos=lane*2048
    const power=this.analyzer.spectrum(a.subarray(pos,pos+1024),a.subarray(pos+1024,pos+2048))
    for(let i=0;i<count;i++){
     let level=1e-9
     for(let j=Math.floor(2**(9*i/count));j<Math.ceil(2**(9*(i+1)/count));j++)level=Math.max(level,power[j])
     const v=h*.45*cap(1+Math.log10(level)/8)
     rect(W*i/count,center+(lane?-v:1),W/count*.81,v,lane?S:Y)
    }
   }
   text('IN',4,top+em*.5);text('OUT',4,top+h-em*.5,Y)
  }
  const msg=mode===0?'Pan   L / R':mode===1?'Two read heads':mode===2?(s[24]?'Clock sync':'Free time'):'47 Hz – 24 kHz'
  text(msg,0,top+h+.81*em,S,em*.92)
  text(mode===3?'Warp  '+Math.round(s[22]*100)+'%':mode===0?'Grain positions':mode===1?'Window position':'Read head',W-1,top+h+.81*em,Y,em*.92,'right')
  const x=em*2.55
  let max=.02
  for(let i=0;i<2048;i++)max=Math.max(max,Math.abs(a[i]))
  for(let j=0;j<2;j++){
   const y=H*(.82+.117*j)
   text(j?'R':'L',0,y,j?Y:S,em)
   waveform(a,j*1024,x,y,W-x,.112*H,j?Y:S,0,1024,max)
  }
 }
}
