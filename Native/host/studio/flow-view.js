import {restoreFlow} from './flow-trace.js'
import {streamsNames} from './streams.js'
import {streamInk,streamsColourPacket} from './streams-colours.js'
import {paintStreamsTiming} from './streams-timing.js'
import {peaksFunctions} from './peaks.js'
import {frameTouch} from './frames-view.js'

export const flowTitles={
 peaks:'Triggers in yellow   /   Output in silver   ·   1.024 s',
 streams:'In · Out · Gain   /   Drag either channel   ·   1.024 s',
 frames:'Keyframes   /   Drag to scan the four gains'
}
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e',blue='#0048bd'
const bins=768,size=64,n=1024,stride=12,roman=['I','II','III','IV']
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const per=x=>Math.round(100*x)+'%'
const volts=x=>x.toFixed(2)+' V'
const hz=x=>x<1000?x.toFixed(x<10?2:0)+' Hz':(x*.001).toFixed(1)+' kHz'
const count=x=>String(x).padStart(2,'0')
const lengthOf=parts=>parts.reduce((s,a)=>s+a.length,0)
function describe(fn,a,b){
 switch(fn){
 case 0:return 'Stage '+a+'    '+per(b)
 case 1:case 2:return hz(b)+'    '+per(a)
 case 3:return 'Note '+a.toFixed(1)
 case 4:return 'Snappy '+a
 case 5:return 'Phase '+per(a)
 case 6:return 'AM '+per(a)+'   FM '+per(b)
 case 7:return count(a)+' pulses'
 case 8:return count(a)+' queued'
 case 9:return per(a)+'    '+b.toFixed(1)+'/s'
 case 10:return 'Step '+count(a+1)+(b?'   RST':'')
 case 11:return 'Digit '+a+(b?'   On':'   Off')
 }
 return 'Idle'
}
// One bin retains extrema, not a subsampled line. A pulse one sample wide
// or a narrow transient near Nyquist remains visible on a small display.
function capture(id,h,w,d,start){
 const a=d.jacks,t=d.trace
 if(id==='frames'){
  for(let k=0;k<8;k++)h[w+k]=t[k*n+start+size-1]
  let step=0
  for(let i=start;i<start+size;i++)step=Math.max(step,a[4*n+i])
  h[w+8]=step
  return
 }
 for(let j=0;j<2;j++){
  const q=j*n+start,l=w+j*6
  let lo=a[q],hi=lo,il=a[q+2*n],ih=il,gain=0,event=0
  for(let k=q;k<q+size;k++){
   lo=Math.min(lo,a[k]);hi=Math.max(hi,a[k])
   il=Math.min(il,a[k+2*n]);ih=Math.max(ih,a[k+2*n])
   if(id==='peaks'){gain|=t[k];event|=t[k+2*n]}
   else{gain+=t[k];event=Math.max(event,Math.abs(a[k+4*n]))}
  }
  h[l]=lo;h[l+1]=hi;h[l+2]=il;h[l+3]=ih
  h[l+4]=id==='peaks'?gain:gain/size;h[l+5]=event
 }
}
function paper(g,W,H,view){
 const u=clamp(Math.min(W/34,H/17),10,19),small=W<480
 function text(v,x,y,col=silver,sz=u,align='left',limit=W){
  g.fillStyle=col;g.font='bold '+sz+'px Grotesk, sans-serif'
  g.textAlign=align;g.textBaseline='middle'
  g.fillText(String(v),x,y,Math.max(1,limit))
 }
 function bar(x,y,w,h,c=silver,alpha=1){
  g.globalAlpha=alpha;g.fillStyle=c;g.fillRect(x,y,w,h);g.globalAlpha=1
 }
 function dot(x,y,r,c){
  g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
 }
 function at(i,k){return view.hist[(view.head+i)%bins*stride+k]}
 const first=bins-view.filled
 function line(x,w,y,h,k,c,width=1.7){
  g.lineWidth=width;g.beginPath()
  for(let i=first;i<bins;i++)g.lineTo(x+w*i/(bins-1),y-h*clamp(at(i,k)))
  g.strokeStyle=c;g.stroke()
 }
 function wave(x,w,y,h,k,c,scale,alpha=1){
  // Upper and lower envelopes form a continuous bipolar band at any zoom.
  g.beginPath()
  for(let i=first;i<bins;i++)g.lineTo(x+w*i/(bins-1),y-h*clamp(at(i,k+1)/scale,-1,1))
  for(let i=bins-1;i>=first;i--)g.lineTo(x+w*i/(bins-1),y-h*clamp(at(i,k)/scale,-1,1))
  g.globalAlpha=alpha;g.fillStyle=g.strokeStyle=c;g.lineWidth=1.1
  g.fill();g.stroke();g.globalAlpha=1
 }
 bar(0,0,W,H,blue)
 return {u,small,W,H,bar,dot,text,line,wave,at,first}
}
function dual(g,d,peaks){
 const {u,small,W,H,bar,dot,text,at,line,wave,first}=g
 const {state:s,config:e,leds}=d
 const h=H/2,w=W*.722,rail=w+.026*W,space=W-rail-2
 for(let j=0;j<2;j++){
  const y=j*h,q=j*(peaks?8:12),k=j*6,fn=s[q+(peaks?2:10)]
  const name=peaks?peaksFunctions[fn]?.[0]:streamsNames[fn]
  const zero=y+h*.535,scale=h*.27
  if(j)bar(0,y,W,1)
  text(peaks?(j?'B':'A'):roman[j],1,y+h*.125,yellow,u*1.32)
  text(name||'Idle',W*.062,y+h*.125,silver,u*1.12,'left',W*.40)
  const label=peaks?['Direct','I/O +8','DAC +9'][e[2]]:['Pair','Split','Link I','Link II'][e[0]]
  text(label,w,y+h*.125,silver,u*.88,'right',W*.21)
  let pk=0
  for(let i=first;i<bins;i++)pk=Math.max(pk,Math.abs(at(i,k)),Math.abs(at(i,k+1)))
  const fs=peaks?e[2]?8:5:Math.max(5,Math.ceil(pk))
  for(let i=0;i<=8;i++)bar(i*w/8,zero-scale,1,2*scale,silver,i%4?.15:.44)
  bar(0,zero,w,1,silver,.45)
  if(peaks){
   wave(0,w,zero,scale,k,silver,fs)
   const bottom=y+.904*h
   bar(0,bottom,w,1,silver,.45)
   for(let i=first;i<bins;i++){
    const x=i*w/(bins-1)
    if(at(i,k+4)&1)bar(x,bottom-.038*h,Math.max(1.1,w/bins+.35),.065*h,yellow)
    if(at(i,k+5)&2)bar(x-1,zero-scale-1,2,scale*2+1,red)
   }
   text('Peak',rail,y+h*.145,silver,u*.88)
   dot(W-u*.4,y+h*.145,.31*u,leds[j]?red:silver)
   text(volts(pk),rail,y+h*.37,silver,u*1.72,'left',space)
   text(describe(fn,s[q+6],s[q+7]),rail,y+h*.615,yellow,u,'left',space)
   text('DAC  '+s[q+4],rail,y+h*.87,silver,u*.9,'left',space)
  }else{
   wave(0,w,zero,scale,k+2,silver,fs,.76)
   wave(0,w,zero,scale,k,yellow,fs)
   line(0,w,zero+scale,scale*2,k+4,red,2.1)
   const v=(q,i)=>{bar(q,y+h*.90,u*.62,u*.45,i)}
   v(0,silver);text('In',u,y+h*.92,silver,u*.9)
   v(w*.22,yellow);text('Out',w*.22+u,y+h*.92,yellow,u*.9)
   v(w*.47,red);text('Gain',w*.47+u,y+h*.92,silver,u*.9)
   text('±'+fs+' V',w,y+h*.92,silver,u*.88,'right')
   const compressor=fn===3||fn===7
   text(compressor?'Reduction':'Gain',rail,y+h*.135,silver,u*.91,'left',space)
   text(compressor?s[q+7].toFixed(1)+' dB':per(s[q+5]),rail,y+h*.365,silver,u*1.6,'left',space)
   text(s[q+11]===1?'Filter open':hz(s[q+4]),rail,y+h*.60,yellow,u,'left',space)
   for(let m=0;m<4;m++){
    const f=leds[j*4+m]
    const rgb=streamsColourPacket(e,3)?streamInk(e[3+j*4+m]):null
    if(rgb)bar(rail+m*space/4,y+h*.835,space*.216,h*.084,rgb.v?rgb.color:silver,rgb.v?1:.26)
    else bar(rail+m*space/4,y+h*.835,space*.216,h*.084,f<0?red:f>0?yellow:silver,f?.55+.45*Math.abs(f):.26)
   }
  }
 }
}
function quartet(g,d,p){
 const {u,W,H,bar,dot,text,at,line,first}=g
 const {state:s,config:e,jacks:a}=d
 const h=H/4,x=.09*W,w=.71*W
 for(let j=0;j<4;j++){
  const top=h*j,b=top+h*.695,dy=h*.50,l=top+h*.85
  if(j)bar(0,top,W,1)
  text(roman[j],0,top+h*.475,silver,1.27*u,'left',x*.77)
  for(let i=0;i<=8;i++)bar(x+w*i/8,b-dy,1,dy,silver,i%4?.15:.45)
  bar(x,b,w,1,silver,.36)
  for(let i=first;i<bins;i++)if(at(i,8)>0)bar(x+w*i/(bins-1),b-dy,1.3,dy,red,.67)
  if(e[2])line(x,w,b,dy,4+j,yellow,1.7)
  line(x,w,b,dy,j,silver,2)
  const level=at(bins-1,j)
  dot(x+w,b-dy*clamp(level),.225*u,silver)
  text(per(level),W-1,top+h*.32,silver,1.32*u,'right',.168*W)
  text(volts(a[n*j+n-1]),W-1,top+h*.75,yellow,.92*u,'right',.168*W)
  bar(x,l,w,1,silver,.46)
  if(e[0]===4||e[0]===3){
   bar(x,l-1,w*clamp(level),3,yellow)
   if(e[0]===4)dot(x+w*clamp(p.v[j]),l,.3*u,red)
  }else{
   for(const key of p.keys||[]){
    const dh=2+.135*h*clamp(key[j+1])
    bar(x+w*key[0]-1.5,l-dh*.5,3,dh,yellow)
   }
   const pos=x+w*clamp(s[13]/60000)
   bar(pos-2,l-.09*h,4,.18*h,red)
  }
 }
}
export class FlowView{
 constructor(id){
  this.id=id;this.head=0;this.filled=0
  this.hist=new Float32Array(stride*bins)
 }
 add(f){
  if(!f.flow)return
  if(!Number.isFinite(this.last)||f.rendered!==this.last+n)this.head=this.filled=0
  this.data=f.flow;this.last=f.rendered
  for(let start=0;start<n;start+=size){
   capture(this.id,this.hist,this.head*stride,this.data,start)
   this.head=(this.head+1)%bins
   this.filled=Math.min(this.filled+1,bins)
  }
 }
 print(){
  const parts=Object.values(this.data),a=new Float32Array(lengthOf(parts)+1+this.hist.length)
  let i=0
  for(const x of parts){a.set(x,i);i+=x.length}
  a[i++]=this.filled
  for(let j=bins-this.filled;j<bins;j++){
   const k=(this.head+j)%bins*stride
   a.set(this.hist.subarray(k,k+stride),i+j*stride)
  }
  return a
 }
 restore(a){
  this.data=restoreFlow(this.id,a)
  const i=lengthOf(Object.values(this.data))
  this.filled=a[i];this.hist.set(a.subarray(i+1));this.head=0;this.last=null
  return {flow:this.data}
 }
 paint(ctx,W,H,p){
  if(!this.data||!this.filled||!W||!H)return
  if(this.id==='streams'&&this.data.timing&&p?.extras?.[12])return paintStreamsTiming(ctx,W,H,this.data)
  const g=paper(ctx,W,H,this)
  if(this.id==='frames')quartet(g,this.data,p)
  else dual(g,this.data,this.id==='peaks')
 }
 touch(p,x,y,W,H,first){
  if(this.id==='frames'){
   const [j,a]=frameTouch(x,y)
   if(first||this.lane==null)this.lane=j
   if(p.mode===4)p.v[this.lane]=a
   else if(p.mode===2&&!p.extras[10])p.v[3]=a
   else{p.v[0]=a;if(p.mode===3)p.v[1]=clamp(1-y)}
   return
  }
  if(first||this.lane==null)this.lane=+(y>=.5)
  const j=this.lane,a=clamp(x/.722),b=clamp(1-(y*2-j-.22)/.61)
  if(this.id==='peaks'&&p.peaks?.enabled){
   const ch=p.peaks.channels[j]
   if(ch.fn===5)return
   for(const c of p.peaks.plate===2?p.peaks.channels:[ch]){c.values[0]=a;c.values[1]=b}
  }else{
   p.v[j*2]=a;p.v[j*2+1]=b
  }
 }
}
