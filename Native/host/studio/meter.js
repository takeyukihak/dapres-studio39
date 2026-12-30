import {flowNames} from './flow-trace.js'
import {avrNames} from './avr-trace.js'
// A switchable two-channel bench instrument. All samples already exist in
// the host. Marbles and Rings send one extra raw lane only on request.
import {models} from './circuits.js'
const $=id=>document.getElementById(id)
const N=1024,rate=48000,ink='#0048bd',light='#e1e1e1',red='#fe021e',yellow='#f5ed59'
export class Analyzer{
 constructor(){
  this.a=new Float64Array(N);this.b=new Float64Array(N)
  this.win=new Float64Array(N);this.rev=new Uint16Array(N)
  this.x=new Float64Array(N/2);this.y=new Float64Array(N/2)
  this.power=new Float64Array(N/2+1)
  for(let i=0;i<N;i++){
   this.win[i]=.5-.5*Math.cos(2*Math.PI*i/N)
   this.rev[i]=(this.rev[i>>1]>>1)|((i&1)<<9)
   if(i<N/2){this.x[i]=Math.cos(2*Math.PI*i/N);this.y[i]=-Math.sin(2*Math.PI*i/N)}
  }
 }
 spectrum(l,r){
  const {a,b,win,rev,power}=this
  // Pack the stereo pair into a complex transform. Sum opposite bins
  // so anti-phase stereo material is never lost.
  let dl=0,dr=0
  for(let i=0;i<N;i++){dl+=l[i];dr+=r[i]}
  for(let i=0;i<N;i++){a[rev[i]]=(l[i]-dl/N)*win[i];b[rev[i]]=(r[i]-dr/N)*win[i]}
  for(let n=2;n<=N;n*=2)for(let i=0;i<N;i+=n){
   for(let j=i,k=0;j<i+n/2;j++,k+=N/n){
    const q=j+n/2,x=this.x[k]*a[q]-this.y[k]*b[q],y=this.x[k]*b[q]+this.y[k]*a[q]
    a[q]=a[j]-x;b[q]=b[j]-y;a[j]+=x;b[j]+=y
   }
  }
  let high=0
  for(let i=1;i<=N/2;i++){
   const mag=a[i]*a[i]+b[i]*b[i]+a[N-i]*a[N-i]+b[N-i]*b[N-i]
   power[i]=mag*(i===N/2?1:4)/(N*N)
   if(power[i]>power[high])high=i
  }
  this.bin=power[high]>1e-9?high:0
  return power
 }
}
export function edge(a,count){
 let peak=0
 for(let j=0;j<a.length;j++)peak=Math.max(peak,Math.abs(a[j]))
 if(peak<1e-6)return a.length-count
 let armed=false
 for(let i=0;i<=a.length-count;i++){
  if(a[i]<-peak*.04)armed=true
  if(armed&&a[i]>=0)return i
 }
 return a.length-count
}
// Downsample only for display. Keep the extrema of each 2 ms interval so
// short gate pulses remain visible. Discard data across gaps and jack changes.
export class ScopeHistory{
 constructor(){
  this.data=new Float32Array(4004);this.reset()
 }
 reset(){this.phase=this.pos=this.count=0;this.end=null}
 add(l,r,end){
  if(!Number.isFinite(end)||end===this.end)return
  if(this.end!==null&&end!==this.end+1024)this.reset()
  this.end=end
  const a=this.data
  for(let i=0;i<1024;i++){
   const j=this.pos*4,x=l[i],y=r?r[i]:0
   if(!this.phase){a[j]=a[j+1]=x;a[j+2]=a[j+3]=y}
   else{
    a[j]=Math.min(x,a[j]);a[j+1]=Math.max(x,a[j+1])
    a[j+2]=Math.min(y,a[j+2]);a[j+3]=Math.max(y,a[j+3])
   }
   if(++this.phase===96){this.phase=0;this.pos=(this.pos+1)%1001;this.count=Math.min(1000,this.count+1)}
  }
 }
}
const portNames={
 ...avrNames,...flowNames,
 elements:['Aux · L','Main · R','Blow in','Strike in'],
 braids:['Out','Trigger','V/oct','FM','Timbre','Colour'],
 beads:['Out L','Out R / Gate'],
 stages:['Out 1','Out 2','Out 3','Out 4','Out 5','Out 6'],
 warps:['Main','Aux','Level 1 CV','Level 2 CV','Algorithm CV','Timbre CV','In 1','In 2'],
 clouds:['Out L','Out R','In L','In R'],
 rings:['Odd','Even'],marbles:['X1','X2','X3','Y','T1','T2','T3'],plaits:['OUT','AUX'],
 tides:['High','Low','Uni','Bi'],tides2:['I','II','III','IV','Trigger','Clock'],
 yarns:['CV 1','CV 2','CV 3','CV 4','Gate 1','Gate 2','Gate 3','Gate 4']
}
export function createMeter(){
 const src=$('probeSrc'),gain=$('probeGain'),c=$('probeCanvas'),pick=$('probeMode'),caption=$('probeNote'),hold=$('probeHold'),scale=$('probeTime')
 let prev=-Infinity,analyzer,latest,still=false,kind='off'
 function enabled(){return kind!=='off'&&document.body.classList.contains('hardware')}
 const history=new ScopeHistory()
 let source,channel='',requested=-1,send=()=>{}
 function request(force=false){
  const scoped=enabled()&&src.options.length>1
  $('probeTap').hidden=!scoped
  const i=scoped&&src.value!==''?Number(src.value):-1
  const lane=still||i<0?-1:source==='marbles'?i:source==='rings'?7+i:-1
  mark(scoped,i)
  if(force||requested!==lane){send(lane);requested=lane}
 }
 function signal(f){
  if(!f?.a)return null
  if(src.value==='')return [f.a,f.b]
  const i=+src.value
  if(source==='marbles'||source==='rings')return f.probeLane===(source==='rings'?i+7:i)&&f.probe?[f.probe,null]:null
  const series=f.flow?.jacks||f.avr?.jacks||f.element?.jacks||f.braids?.jacks||f.beadsJacks||f.stages?.jacks||f.cloud?.jacks||f.warps?.jacks||f.jack||f.tides||f.tide?.jacks||f.plaits?.jacks||f.midi?.jacks
  return series?.length>=(i+1)*1024?[series.subarray(i*1024,(i+1)*1024),null]:null
 }
 function capture(f){
  if(kind!=='scope'||still||!enabled())return
  const pair=signal(f)
  if(pair)history.add(pair[0],pair[1],f.rendered)
 }
 function draw(f,force=false){
  if(!enabled()||still&&!force)return
  const now=performance.now()
  if(!force&&now-prev<50)return
  prev=now
  const w=c.clientWidth,h=c.clientHeight
  if(!w||!h)return
  const r=Math.min(devicePixelRatio,2)
  if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
  const g=c.getContext('2d')
  g.setTransform(r,0,0,r,0,0);g.fillStyle=ink;g.fillRect(0,0,w,h)
  const text=(s,x,y,col=light,align='left')=>{g.font='bold 12px Grotesk,sans-serif';g.fillStyle=col;g.textAlign=align;g.fillText(s,x,y)}
  const box=(x,y,W,H,col=light)=>{g.fillStyle=col;g.fillRect(Math.round(x),Math.round(y),W,H)}
  const l=kind==='scope'?43:29,t=13,b=h-23,W=w-l-9,H=b-t
  if(kind==='scope'){
   const key=$('probeKey'),label=src.value===''?'L / R':source==='plaits'||source==='rings'||source==='clouds'||source==='elements'?'FS':'Volts'
   if(key.textContent!==label){
    if(label==='L / R')key.innerHTML='<b>L</b> / <b class="rightTrace">R</b>'
    else key.textContent=label
   }
  }
  if(!f?.a||!Number.isFinite(f.rendered)){latest=null;caption.textContent='Press Play';return}
  latest=f
  if(kind==='scope'){
   const pair=signal(f)
   if(!pair){if(!still)latest=null;caption.textContent='Awaiting signal';return}
   const [A,B]=pair,volts=!B&&source!=='plaits'&&source!=='rings'&&source!=='clouds'&&source!=='elements'
   const n=+scale.value,slow=n>1024,m=(b+t)*.5
   const count=history.count,at=j=>((history.pos+1001-count+j)%1001)*4
   let pk=0
   if(slow){
    for(let i=0;i<count;i++)for(let j=0;j<4;j++)pk=Math.max(pk,Math.abs(history.data[at(i)+j]))
   }else for(let j=0;j<N;j++)pk=Math.max(pk,Math.abs(A[j]),Math.abs(B?.[j]||0))
   const cap=+gain.value||[.01,.025,.05,.1,.25,.5,1,2.5,5,10,12,16].find(v=>v>=pk)||16
   const y=v=>m-Math.max(-1,Math.min(1,v/cap))*H*.5
   for(let j=0;j<=8;j++)box(l+j*W/8,t,1,H,'#ffffff40')
   for(let j=0;j<=4;j++)box(l,t+H*j/4,W,1,'#ffffff55')
   text(String(cap),l-6,t+5,light,'right');text('0',l-6,m+4,light,'right');text('−'+cap,l-6,b+4,light,'right')
   const span=slow?2:n/48
   for(let j=0;j<=4;j++)text(j===4?span+(slow?' s':' ms'):String(span*j/4),l+W*j/4,h-5,light,j===4?'right':'center')
   const start=slow?0:edge(A,n)
   for(const [a,col,th,off] of [[A,light,B?2.5:1.8,0],[B,yellow,1.25,2]]){
    if(!a)continue
    g.lineWidth=th;g.strokeStyle=col;g.beginPath()
    if(slow){
     const d=history.data
     g.globalAlpha=.76
     for(let j=0;j<count;j++){
      const x=l+W*(1-(count-j)/1000),k=at(j)+off
      g.lineTo(x,y(d[k]));g.lineTo(x,y(d[k+1]))
     }
    }else for(let j=0;j<n;j++)g.lineTo(l+j*W/(n-1),y(a[start+j]))
    g.stroke();g.globalAlpha=1
   }
   if(slow&&count){
    // Keep time and level references visible even if the full audio
    // envelope spans the entire vertical axis at this zoom.
    for(let j=1;j<8;j++)box(l+j*W/8,t,1,H,'#0048bd66')
    for(let j=1;j<4;j++)box(l,t+H*j/4,W,1,'#0048bd66')
   }
   box(l-2,m-5,5,10,red)
   caption.textContent=slow&&!count?'Waiting for Play':volts?A[slow?1023:start+n-1].toFixed(3)+' V':pk>1e-6?(20*Math.log10(pk)).toFixed(1)+' dBFS peak':'Silence'
  }else{
   const pair=signal(f)
   if(!pair){latest=null;caption.textContent='Awaiting signal';return}
   const [A,B]=pair,volts=!B&&!['plaits','rings','clouds','elements'].includes(source)
   const unit=volts?'dBV':'dBFS',top=volts?20:0
   const label=(B?'L + R':unit)+'   ·   46.875 Hz / bin'
   if($('probeKey').textContent!==label)$('probeKey').textContent=label
   analyzer??=new Analyzer()
   // A mono tap shares the FFT's two lanes. A 1 V peak sinusoid is
   // 0.707 Vrms, i.e. -3.01 dBV. FS uses a peak-normalized reference.
   const p=analyzer.spectrum(A,B||A),bin=analyzer.bin
   const level=k=>10*Math.log10(Math.max(1e-12,p[k]*(volts?.5:1)))
   const X=k=>l+W*Math.log2(k)/9
   for(let j=0;j<5;j++){
    const y=t+H*j/4
    box(l,y,W,1,'#ffffff40');text(String(top-20*j).replace('-','−'),0,y+4)
   }
   for(const hz of [50,200,1000,5000,20000]){
    const x=X(hz*N/rate)
    box(x,t,1,H,'#ffffff40')
    text(hz>=1000?hz/1000+'k':hz,x,h-5,light,hz===20000?'right':'center')
   }
   for(let k=1;k<=N/2;k++){
    const v=Math.max(0,Math.min(1,1+(level(k)-top)/80))
    if(v>0)box(X(k),b-v*H,Math.max(1,Math.ceil(X(k+1)-X(k))-1),v*H,k===bin?yellow:light)
   }
   if(bin)box(X(bin)-1,1,3,9,red)
   caption.textContent=bin?Math.round(bin*rate/N)+' Hz  /  '+level(bin).toFixed(1)+' '+unit:volts?'No AC signal':'Silence'
  }
 }
 function freeze(v){
  still=v;caption.classList.toggle('held',v);hold.setAttribute('aria-pressed',v);hold.textContent=v?'Resume':'Hold'
 }
 function sync(id,f,force=false,patch){
  const key=id+':'+(id==='yarns'?!!patch?.yarns?.enabled:id==='ripples'?patch?.mode:'')
  if(channel!==key){
   channel=key;source=id;latest=null;freeze(false);force=true;history.reset()
   const taps=id==='yarns'&&!patch?.yarns?.enabled?[]:id==='ripples'?[...models[id].outputs.slice(0,2),...(patch?.mode===2?['LP2','LP4']:['HP'])]:portNames[id]||models[id]?.outputs||[]
   $('probeTap').textContent=flowNames[id]?'Tap any input or output to measure it. Routing stays fixed.':'Tap an output to measure it. Routing stays fixed.'
   src.replaceChildren(new Option('Monitor out',''),...taps.map((name,i)=>new Option(name,i)))
  }
  request()
  if(!enabled()){if(!still)history.reset();return}
  if(force)draw(still?latest:f,true)
 }
 function mode(){
  for(const btn of pick.children)btn.setAttribute('aria-pressed',btn.dataset.probe===kind)
  $('probeBox').hidden=kind==='off'
  src.hidden=false;gain.hidden=scale.hidden=kind!=='scope'
  $('probeMonitor').hidden=true
  request()
  $('probeKey').textContent=kind==='scope'?'L / R    ·    48 kHz':'L + R power    ·    46.875 Hz / bin'
  if(kind==='off'){latest=null;freeze(false);history.reset()}
  else draw(still?latest:sourceFrame(),true)
 }
 let sourceFrame=()=>null,mark=()=>{}
 function tap(i){
  if(!enabled()||i<0||i+1>=src.options.length)return false
  if(String(i)!==src.value){src.value=String(i);src.onchange()}
  return true
 }
 for(const btn of pick.children)btn.onclick=()=>{if(kind===btn.dataset.probe)return;kind=btn.dataset.probe;if(!still)history.reset();mode()}
 hold.onclick=()=>{if(!latest)return;freeze(!still);request();if(!still)draw(sourceFrame(),true)}
 gain.onchange=scale.onchange=()=>draw(still?latest:sourceFrame(),true)
 src.onchange=()=>{history.reset();freeze(false);request();draw(sourceFrame(),true)}
 return {draw,sync,capture,tap,reconnect:()=>{history.reset();latest=null;freeze(false);request(true)},bind:(get,wire,light)=>{sourceFrame=get;send=wire;mark=light},enabled}
}
