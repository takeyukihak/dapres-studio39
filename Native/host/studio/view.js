import {MapTime} from './map-time.js'
import {ringAxis} from './rings-view.js'
import {drawOutputs} from './resonance-time.js'
import {studyView} from './signal-views.js'
import {TidesView} from './tides2-view.js'
import {PlaitsView} from './plaits-view.js'
import {paintTides} from './tides-view.js'
import {YarnsView} from './yarns-view.js'
import {drawJack} from './jack-view.js'
import {paintFrames} from './frames-view.js'
import {paintBeads} from './beads-view.js'
import {paintBraids} from './braids-view.js'
import {RingsView} from './rings-view.js'
import {paintMap} from './map-view.js'
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e',blue='#0048bd'
const legends={spectrum:'L + R  /  47 Hz – 12 kHz',phase:'Left × Right  /  21 ms',decay:'Peak history  /  Left + right',grain:'Input above  /  Processed below',steps:'Triggers  /  Last 32 steps',stepscope:'L / R  ·  Sample detail',curve:'Control voltage  /  Time',levels:'Channel gains  /  I–IV',energy:'Input  /  Output peaks',tune:'Applied tuning  /  Cents',quad:'Four phase outputs'}
export class View{
 constructor(canvas,vis,id,get){
 this.detail=studyView(id)
 this.get=get
 this.canvas=canvas;this.vis=vis;this.id=id;this.history=[];this.steps=[];this.map=[];this.gates=[]
 if(id==='tides2')this.tide=new TidesView()
 if(id==='plaits')this.voice=new PlaitsView()
 if(id==='yarns')this.midi=new YarnsView()
 if(id==='rings')this.ring=new RingsView()
 if(id==='marbles')this.timeline=new MapTime()
 this.label=id==='beads'?'Playback phase   /   Input + output':id==='braids'?'Active model   /   Waveform   ·   AD history 2.05 s':id==='edges'?'I – III    /    Pulse widths    ·    IV    /    Digital voice':id==='marbles'?'T1–T3 gates   /   X1–X3 + Y voltages   ·   Dots mark repeats':id==='rings'?'Resonance decay   /   47 Hz – 12 kHz    ·    Stereo energy':id==='streams'?'In / Out    ·    L + R control':id==='peaks'?'Channel A / B    ·    Raw outputs':id==='tides2'?'I – IV    /    Live outputs':id==='branches'?'A + B  /  Last 32 decisions':legends[vis]
 }
 add(f){
 if(Number.isFinite(f.rendered)&&this.f&&f.rendered!==this.f.rendered+1024){
  this.history.length=0;this.steps.length=0;this.map.length=0;this.gates.length=0
 }
 this.detail?.add(f);this.f=f;this.midi?.add(f);this.voice?.add(f);if(f.tide)this.tide?.add(f)
 if(this.ring){this.ring.add(f);return}
 if(this.timeline)this.timeline.add(f)
 if(f.gates?.length){
  this.gates.push(...f.gates)
  if(this.gates.length>512)this.gates.splice(0,this.gates.length-512)
 }
 if(f.events?.length){
  this.map.push(...f.events)
  if(this.map.length>512)this.map.splice(0,this.map.length-512)
 }
 for(let i=0;i<128;i+=8){
 const data=f.stats.subarray(i,i+8)
 this.history.push(data)
 if(this.vis==='steps'&&this.id!=='marbles'){
 const s=this.steps.at(-1)
 if(!s||s[3]!==data[3])this.steps.push(data)
 if(this.steps.length>32)this.steps.shift()
 }
 }
 if(this.history.length>1536)this.history.splice(0,this.history.length-1536)
 }
 paint(){
 const {canvas:c,vis,id,history:H,f}=this
 if(!f)return
 const r=Math.min(devicePixelRatio,2),W=c.clientWidth,h=c.clientHeight
 if(!W||!h)return
 if(c.width!==Math.round(W*r)||c.height!==Math.round(h*r)){c.width=Math.round(W*r);c.height=Math.round(h*r)}
 const g=c.getContext('2d');g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,W,h)
 const rect=(x,y,w,t,k=silver)=>{g.fillStyle=k;g.fillRect(x,y,w,t)}
 const path=(length,point,col=silver,lw=2)=>{
 g.beginPath();for(let i=0;i<length;i++){const [x,y]=point(i);g.lineTo(x,y)}
 g.strokeStyle=col;g.lineWidth=lw;g.stroke()}
 const hist=(j,y,scale,col=silver)=>path(H.length,i=>[W*(i+1536-H.length)/1535,y-scale*H[i][j]],col,2)
 const last=H.at(-1),{a,b}=f
 let pk=0;for(let i=0;i<1024;i++)pk=Math.max(pk,Math.abs(a[i]),Math.abs(b[i]))
 if(this.detail?.data){this.detail.paint(g,W,h,this.get());return pk}
 if(this.tide&&f.tide){this.tide.paint(g,W,h);return pk}
 if(this.voice&&f.plaits){this.voice.paint(g,W,h,this.get());return pk}
 if(id==='tides'&&f.tides){paintTides(g,W,h,H,f,this.get());return pk}
 if(this.midi&&this.get?.()?.yarns?.enabled){this.midi.paint(g,W,h,this.get(),f.aligned?document.getElementById('scope').clientHeight:0);return pk}
 if(vis==='jacks'){drawJack(g,W,h,H,f,this.get?.());return pk}
 if(this.ring){
  if(this.showOutputs&&f.ringJacks){drawOutputs(g,W,h,this.pastJacks||f.ringJacks,this.inspectOffset,this.shiftSamples);return pk}
  const span=this.zoomSecond?1:4,value=this.ring.paint(g,W,h,span)
  if(this.markTime){
   const {left,right,frames,small}=ringAxis(W,h,span)
   const top=Math.max(20,Math.min(72,Math.floor(Math.min(W*.088,h*.155))))+Math.ceil(small*.8)+small
   rect(right-1-(right-left)*this.inspectOffset/frames,top,2,Math.max(0,h-Math.ceil(small*1.58)-top),red)
  }
  return value
 }
 if(this.timeline?.size()){
  this.timeline.draw(g,W,h,f,f.aligned?document.getElementById('scope').clientHeight:0)
  return pk
 }
 if(id==='braids'){paintBraids(g,W,h,H,f);return pk}
 if(id==='frames'){paintFrames(g,W,h,H,f);return pk}
 if(id==='beads'){paintBeads(g,W,h,H,f);return pk}
 if(id==='marbles'){paintMap(g,W,h,f,this.map,this.gates,f.aligned?document.getElementById('scope').clientHeight:0);return pk}
 const gain=.43*h/Math.max(.018,pk)
 for(let j=0;j<17;j++){rect(W*j/16,0,1,h,'#ffffff29');rect(W*j/16,0,1,7);rect(W*j/16,h-7,1,7)}
 if(vis==='grain'&&f.grains){
 let count=0
 for(let i=0;i<f.grains.length;i++){
 const phase=f.grains[i]
 if(phase<0)continue
 count++
 const y=.07*h+.84*h*(i%16)/16
 rect(phase*(W-18),y,16,Math.max(4,h/26),red)
 }
 g.fillStyle=silver;g.font='bold '+Math.max(20,h*.12)+'px Grotesk';g.fillText(count+(count===1?' grain':' grains'),6,h*.15)
 }
 if(vis==='spectrum'){
 const R=new Float32Array(1024),I=new Float32Array(1024)
 for(let i=0,j=0;i<1024;i++){
 R[j]=(a[i]+b[i])*.5*(.5-.5*Math.cos(i*2*Math.PI/1024))
 let k=512;while(j&k){j^=k;k>>=1}j^=k
 }
 for(let s=2;s<=1024;s*=2)for(let j=0;j<1024;j+=s)for(let k=0;k<s/2;k++){
 let t=-2*Math.PI*k/s,x=j+k,y=x+s/2,p=R[y]*Math.cos(t)-I[y]*Math.sin(t),q=R[y]*Math.sin(t)+I[y]*Math.cos(t)
 R[y]=R[x]-p;I[y]=I[x]-q;R[x]+=p;I[x]+=q
 }
 const z=i=>Math.hypot(R[i],I[i]),max=Math.max(.02,...Array.from({length:256},(_,j)=>z(j+1)))
 let best=1
 for(let j=2;j<=256;j++)if(z(j)>z(best))best=j
 for(let j=1;j<=256;j++){
 let x=W*Math.log(j)/Math.log(257),w=W*Math.log(1+1/j)/Math.log(257)
 const height=Math.max(1,h*.82*(1+Math.log10(Math.max(.00001,z(j)/max))/3))
 rect(x,h-height,Math.max(.9,w-1.75),height,silver)
  }
 const x=W*Math.log(best)/Math.log(257)
 rect(x,0,6,h,red)
 path(1024,i=>[i*W/1023,h*.38-a[i]*gain*.63],yellow,2.2)
 }else if(vis==='phase'){
 rect(0,h*.5,W,1,silver)
 for(let k=0;k<3;k++){
 const span=Math.min(W/3,h)*.44/Math.max(.025,pk)
 path(1024,i=>[W*(k+.5)/3+(k===0?a[i]:k===1?b[i]:(a[i]+b[i])*.5)*span,h*.5-(k===0?b[i]:k===1?a[(i+17)%1024]:(a[i]-b[i])*.5)*span],k===1?yellow:silver,1.4)}
 }else if(vis==='levels'||vis==='quad'){
 const n=id==='shades'?3:4
 for(let j=0;j<n;j++){
 const y=h*(j+.5)/n
 rect(0,y,W,1,'#ffffff75')
 hist(j,y,.44*h/n,j===0?yellow:silver)
 rect(.91*W,y,.085*W,-last[j]*.45*h/n,red)
 }
 }else if(vis==='steps'&&id!=='marbles'){
 const n=id==='branches'?2:3
 this.steps.forEach((v,j)=>{for(let k=0;k<n;k++){
 const on=v[k],w=W/32
 rect(w*j,(k+.5)*h/n-(on?.44*h/n:2),w*.88,on?.88*h/n:4,j===this.steps.length-1?red:on?k===1?yellow:silver:'#ffffff70')
 }})
 }else if(vis==='tune'){
 for(let j=0;j<4;j++){
 const y=h*(j+.5)/4
 rect(W*.5,y-12,W*.44*Math.tanh(last[j]/25),24,j===1?yellow:silver)
 g.fillStyle=silver;g.font='bold '+Math.min(30,W/25)+'px Grotesk';g.fillText((j+1)+'   '+last[j].toFixed(1)+' ¢',4,y-3)}
 rect(W*.5,0,3,h,red)
 }else if(id==='edges'&&f.tracks){
 for(let j=0;j<4;j++){
 const y=h*(j+.5)/4
 rect(0,y,W,1,'#ffffff50')
 path(464,i=>[W*i/463,y-f.tracks[512*j+((f.end-463+i)&511)]*h*.116],j===3?yellow:silver,1.9)
 }
 }else if(vis==='stepscope'){
 for(let j=0;j<2;j++)path(800,i=>[i*W/799,h*(.25+j*.5)-(j?b:a)[i>>1]*gain*.47],j?yellow:silver,2)
 }else if(id==='peaks'){
 for(let j=0;j<2;j++){
  const y=h*(.25+j*.5)
  rect(0,y,W,1,silver);hist(j,y,.22*h,j?yellow:silver)
 }
 }else if(vis==='curve'){
 if(id==='stages')H.forEach((v,i)=>{if(i&&H[i-1][2]!==v[2])rect((1536-H.length+i)*W/1536,0,3,h,red)})
 hist(0,h*.94,h*.87,yellow);path(1024,i=>[i*W/1023,h*.64-a[i]*h*.43],silver,1.1)
 }else{
 const grain=vis==='grain'||vis==='energy',step=Math.max(1,Math.floor(1536/W))
 for(let j=0;j<H.length;j+=step){
 const v=H[j],x=(1536-H.length+j)*W/1536
 const up=grain?v[6]:v[4],down=grain?v[4]:v[5]
 rect(x,h*.5,Math.max(1,W/1536),-h*.48*Math.sqrt(up),silver)
 rect(x,h*.5,Math.max(1,W/1536),h*.48*Math.sqrt(down),silver)
 }
 if(id==='streams'){hist(2,h*.49,h*.42,red);hist(3,h*.51,-h*.42,red)}
 if(vis==='grain')hist(0,h*.94,h*.81/(id==='beads'?32:64),red,2);rect(0,h*.5,W,1,red);path(1024,i=>[i*W/1023,h*.5-a[i]*gain*.76],yellow,1.6)
 }
 return pk
 }
}
