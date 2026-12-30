// D’APRÈS / Imprint. GPL-3.0-or-later.
import {voices,voiceNotes} from './print-voices.js?plate=39c'
import {rhythm,rhythmNotes} from './print-rhythm.js?plate=39c'
import {circuit,circuitNotes} from './print-circuit.js?plate=39c'
export const descriptions={...voiceNotes,...rhythmNotes,...circuitNotes}
const yellow='#f5ed59',red='#fe021e',silver='#e1e1e1'
const unit=x=>Math.min(1,Math.max(0,x))
function start(el,preserve=false){
 const w=el.clientWidth,h=el.clientHeight,d=Math.min(2.5,devicePixelRatio||1)
 if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
 const c=el.getContext('2d');c.setTransform(d,0,0,d,0,0);if(!preserve)c.clearRect(0,0,w,h)
 return [c,w,h]
}
function page(c,w,h,proof=false){
 const small=w<500
 function txt(str,x,y,color=silver,align='left',size=small?11:13){
  if(proof)return
  c.fillStyle=color;c.font='700 '+size+'px Grotesk, Arial, sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(str,x,y)
 }
 function rect(x,y,w,h,color=silver){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function dot(x,y,r,color=silver){c.beginPath();c.arc(x,y,Math.max(0,r),0,2*Math.PI);c.fillStyle=color;c.fill()}
 function poly(points,color=silver){
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y)
  c.closePath();c.fillStyle=color;c.fill()
 }
 function line(x,y,u,v,color=silver,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 return {c,w,h,S:silver,R:red,Y:yellow,B:'#0048bd',small,unit,txt,rect,line,dot,poly}
}
// The index reuses opening measurements. It never starts another player.
export function specimen(c,w,h,id,data){
 const shown={...data,id,preview:true,press:false,monitor:1,x:.68,y:.58,resonator:0}
 if(id==='rings')return drawPartial(c,w,h,shown,0,0,true)
 const paint=Object.hasOwn(voiceNotes,id)?voices:Object.hasOwn(rhythmNotes,id)?rhythm:circuit
 c.save();paint(page(c,w,h,true),shown);c.restore()
}
export function plot(surface,score,s,focus){
 // Keep the last complete exposure while an edited score is being measured.
 // Never carry a different voice or patch across a page turn.
 const identity=s.id+'/'+s.resonator+'/'+Number(!!s.complement)
 const waiting=!s.wave&&!s.paper&&!s.proof&&!s.proofError&&s.resonator!==12
 const retain=waiting&&surface.dataset.study===identity
 const [c,w,h]=start(surface,retain)
 if(!retain)surface.dataset.study=identity
 if(w<1||h<1)return
 const cx=s.x*w,cy=(1-s.y)*h
 // Keep preview data apart from the edited score and the running instrument.
 const shown=s.wave?s:s.paper?{...s,...s.paper,preview:true}:null
 c.save()
 if(s.id==='rings'&&s.resonator===12){
  drawContacts(c,w,h,s,cx,cy)
 }else if(shown){
  if(s.complement&&shown.history)drawAperture(c,w,h,shown,cx,cy)
  else if(s.id==='rings'){
   drawPartial(c,w,h,shown,cx,cy)
   if(s.press||surface.matches(':focus-visible'))cursor(c,w,h,s,cx,cy)
  }
  else if(!s.complement&&shown.frame){
   const paint=Object.hasOwn(voiceNotes,s.id)?voices:Object.hasOwn(rhythmNotes,s.id)?rhythm:circuit
   c.save()
   paint(page(c,w,h),shown)
   c.restore()
   if(s.press||surface.matches(':focus-visible')){
    c.beginPath();c.arc(cx,cy,8,0,2*Math.PI)
    c.strokeStyle='#0048bd';c.lineWidth=5;c.stroke()
    c.strokeStyle=yellow;c.lineWidth=2.6;c.stroke()
   }
  }
 }
 c.restore()
 const [b,bw,bh]=start(score),d=bw/32
 for(let j=0;j<32;j++){
  const a=unit(s.trace[j]),m=Math.max(3,a*(bh-6)),x=j*d
  b.fillStyle=j===(focus??s.index)?red:s.held?yellow:silver
  b.fillRect(x,bh-m,d-Math.max(1,d*.12),m)
  if(j%8===0){b.fillStyle=yellow;b.fillRect(x,0,d-1,2)}
 }
}

// Two impressions of the same half-second. Column k is the peak of
// 48 samples. The register between the two bodies retains all contact bins.
function drawContacts(c,w,h,s,cx,cy){
 const live=!!s.history,t=live?s:s.proof,m=t?.history
 const mid=Math.round(h*.51),gap=Math.max(12,h*(.055+.05*s.params[0]))
 const pad=Math.max(9,w*.02),run=w-2*pad,extent=Math.max(25,mid-gap-30)
 const skew=Math.tan(8.7*Math.PI/180)
 const X=i=>pad+(i+.5)*run/500
 const cell=(i,j)=>m?m[((t.cursor+i)%500)*3+j]:0
 c.save()
 c.font='700 '+(w<500?11:13)+'px Grotesk, Arial, sans-serif'
 c.textBaseline='middle'
 c.fillStyle=silver;c.fillText('Plate',0,11)
 c.fillText('Fitting',0,h-11)
 c.fillStyle=red;c.fillRect(w<500?43:51,h-16,12,10)
 c.fillStyle=yellow;c.textAlign='right'
 const title=live?'Rolling   /   500 ms':m?'First strike   /   500 ms':'First strike'
 c.fillText(title,w,11)
 c.fillStyle=silver;c.fillText(s.monitor===0?'Source':'Imprint',w,h-11)
 c.lineWidth=1
 for(let j=0;j<2;j++){
  const sign=j?1:-1,base=mid+sign*gap
  const ink=j?red:silver
  c.fillStyle=ink
  // Preserve the maximum within each printed column at small dimensions.
  const stride=w<500?4:2
  const dx=stride*run/500,half=dx*.43
  c.beginPath()
  for(let k=0;k<500;k+=stride){
   let a=0
   for(let i=0;i<stride;i++)a=Math.max(a,cell(k+i,j))
   const len=Math.max(1,extent*Math.tanh(1.45*Math.sqrt(a)))
   const x=X(k+(stride-1)/2),end=x-sign*len*skew
   c.moveTo(x-half,base);c.lineTo(x+half,base)
   c.lineTo(end+half,base+sign*len);c.lineTo(end-half,base+sign*len);c.closePath()
  }
  c.fill()
 }
 // Every tick is a ms in which the simulation registered a collision.
 c.fillStyle=yellow;c.beginPath()
 for(let k=0;k<500;k++){
  const v=cell(k,2)
  if(v<=0)continue
  const x=X(k),r=gap*(.38+.62*Math.sqrt(v)),d=r*skew,b=Math.max(1,run/500*.72)
  c.moveTo(x+d-b,mid-r);c.lineTo(x+d+b,mid-r);c.lineTo(x-d+b,mid+r);c.lineTo(x-d-b,mid+r);c.closePath()
 }
 c.fill()
 for(let i=0;i<=5;i++){const x=pad+i*run/5;c.fillRect(Math.round(x),mid-2,1,4)}
 c.restore()
 cursor(c,w,h,s,cx,cy)
}
function cursor(c,w,h,s,x,y){
 c.save();c.strokeStyle=yellow;c.lineWidth=1;c.globalAlpha=s.press?.9:.56
 c.setLineDash([2,4]);c.beginPath()
 c.moveTo(x,0);c.lineTo(x,h);c.moveTo(0,y);c.lineTo(w,y);c.stroke()
 c.setLineDash([]);c.globalAlpha=1;c.fillStyle=yellow
 c.beginPath();c.arc(x,y,s.press?10:6,0,2*Math.PI);c.fill()
 c.strokeStyle='#0048bd';c.lineWidth=2;c.stroke();c.restore()
}
// Unstruck. The analyser retains magnitudes, not phase. Place all sixteen
// bands at a common origin and use one period of the fundamental.
const sineTable=Array.from({length:16},(_,k)=>Float32Array.from({length:513},(_,i)=>Math.sin(2*Math.PI*(k+1)*i/512)))
function drawPartial(c,w,h,s,cx,cy,proof=false){
 const f=s.frame,small=w<500,n=512,edge=proof?5:small?18:21
 if(!f?.[39])return
 const selected=Array.from(f.slice(32,35),Math.round),gain=f.slice(35,38)
 const previous=new Float32Array(n+1),current=new Float32Array(n+1),drive=new Float32Array(n+1)
 let pil=0,strongest=0
 for(let j=0;j<16;j++){
  const a=f[38]?unit(f[j]):0,b=unit(s.ink[2*j]),k=selected.indexOf(j)
  const d=k<0?0:gain[k]
  if(a>f[pil])pil=j
  if(b>s.ink[2*strongest])strongest=j
  const basis=sineTable[j]
  for(let i=0;i<=n;i++){
   previous[i]+=a*basis[i];current[i]+=b*basis[i];drive[i]+=d*basis[i]
  }
 }
 let peak=1e-7
 for(let i=0;i<=n;i++)peak=Math.max(peak,Math.abs(previous[i]),Math.abs(drive[i]),Math.abs(current[i]))
 const inner=h-2*edge,spread=inner*.455,scale=inner*.265/peak
 const shift=spread*Math.tan(8.7*Math.PI/180),width=w-shift-2
 const lines=32,blue='#0048bd'
 const pos=(t,u)=>1+width*t+(1-u)*shift
 const val=(i,u)=>{
  if(u<=.5)return (1-u*2)*previous[i]+u*2*drive[i]
  return (2-u*2)*drive[i]+(u*2-1)*current[i]
 }
 const level=(i,u,v=u)=>h*.5+(u-.5)*spread-scale*val(i,v)
 const path=(u)=>{
  c.beginPath()
  const v=.5-.5*Math.cos(Math.PI*u)
  for(let i=0;i<=n;i++)c.lineTo(pos(i/n,u),level(i,u,v))
 }
 c.save()
 c.lineCap='round';c.lineJoin='round'
 for(let r=0;r<lines;r++){
  const u=r/(lines-1)
  path(u);c.strokeStyle=silver;c.lineWidth=small?.94:1.58;c.stroke()
 }
 path(.5)
 c.lineWidth=small?3.7:5;c.strokeStyle=blue;c.stroke()
 c.lineWidth=small?1.7:2.4;c.strokeStyle=yellow;c.stroke()
 const marks=(j,u)=>{
  const d=small?3.3:5
  c.fillStyle=red
  for(let i=0;i<=j;i++){
   const t=(i+(u?.75:.25))/(j+1),x=pos(t,u),y=level(Math.round(n*t),u)
   c.beginPath();c.moveTo(x-.25*d,y-d);c.lineTo(x+.5*d,y-d)
   c.lineTo(x+.2*d,y+d);c.lineTo(x-.55*d,y+d);c.closePath();c.fill()
  }
 }
 if(f[38])marks(pil,0)
 if(s.ink[2*strongest]>0)marks(strongest,1)
 if(!proof){
  c.textBaseline='middle';c.textAlign='left'
  c.font='700 '+(small?10:13)+'px Grotesk,Arial,sans-serif'
  c.fillStyle=silver
  const num=k=>String(k+1).padStart(2,'0')
  c.fillText(f[38]?'At strike   /   '+num(pil):'First strike',0,edge*.46)
  c.fillText('Response   /   '+(s.ink[2*strongest]>0?num(strongest):'—'),0,h-edge*.43)
  c.textAlign='right';c.fillStyle=yellow
  c.fillText(selected.map(num).join('   /   '),w,edge*.46)
 }
 c.restore()
}

// Two sums. Each pair shares a zero line. Stroke heights are the actual
// gains from the circuit, not a reconstruction from the position of the pad.
function drawAperture(c,w,h,s,x,y){
 const a=s.history, columns=Math.min(250,Math.floor(w/3.6)), step=w/columns
 c.save()
 c.lineWidth=Math.max(1,step*.53)
 for(let j=0;j<columns;j++){
  const t=(j+.5)*step,k=4*((s.cursor+Math.floor(j*500/columns))%500)
  for(let pair=0;pair<2;pair++){
   const mid=h*(.27+.46*pair)
   for(let arm=0;arm<2;arm++){
    const size=h*.187*unit(a[k+pair*2+arm])
    c.strokeStyle=arm?red:silver
    c.beginPath();c.moveTo(t,mid+(arm?1:-1));c.lineTo(t,mid+(arm?1:-1)*(size+1));c.stroke()
   }
  }
 }
 c.font='700 '+(w<500?11:13)+'px Grotesk, Arial, sans-serif'
 c.fillStyle=silver;c.fillText('I    /    II',0,12)
 c.fillText('III    /    IV',0,h-3)
 c.textAlign='right';c.fillStyle=yellow;c.fillText('Gain    /    500 ms',w,12)
 // The yellow cursor belongs to the hand. The two traces keep moving if
 // the score is still changing the CV with the hand held motionless.
 c.strokeStyle=yellow;c.lineWidth=1.2
 c.setLineDash([2,4]);c.globalAlpha=.83
 c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.moveTo(0,y);c.lineTo(w,y);c.stroke()
 c.setLineDash([]);c.globalAlpha=1;c.fillStyle=yellow;c.strokeStyle='#0048bd';c.lineWidth=2
 c.beginPath();c.arc(x,y,s.press?11:7,0,2*Math.PI);c.fill();c.stroke();c.restore()
}
