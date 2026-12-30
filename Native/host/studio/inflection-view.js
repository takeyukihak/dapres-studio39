// D’APRÈS / Inflection. GPL-3.0-or-later.
import {Curve,clamp} from './inflection-core.js'
const blue='#0048bd',silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
function pen(el,w=el.clientWidth,h=el.clientHeight){
 const d=Math.min(devicePixelRatio||1,2.5)
 if(!w||!h)return []
 const W=Math.round(w*d),H=Math.round(h*d)
 if(el.width!==W||el.height!==H){el.width=W;el.height=H}
 const c=el.getContext('2d')
 c.setTransform(W/w,0,0,H/h,0,0);c.clearRect(0,0,w,h)
 return [c,w,h]
}
const X=t=>.023+.954*t,Y=v=>.888-.77*v
export const project=(x,y)=>[clamp((x-.023)/.954),clamp((.888-y)/.77)]
function sliver(c,x,y,w,h,fill){
 c.fillStyle=fill
 c.beginPath();c.moveTo(x-w*.5+h*.076,y-h*.5);c.lineTo(x+w*.5+h*.076,y-h*.5)
 c.lineTo(x+w*.5-h*.076,y+h*.5);c.lineTo(x-w*.5-h*.076,y+h*.5);c.closePath();c.fill()
}
function atlas(c,w,h,p){
 const f=new Curve(p),art=p.art/100,mobile=w<530,n=mobile?38:54
 const path=(a,d)=>{
  f.reshape(a)
  c.beginPath()
  // Sample each half separately so a narrow attack always has a visible edge.
  const plot=(x,i)=>{
   const v=f.at(x,i),z=X(x)
   const ax=z+.075*d*(.42+.58*Math.sin(z*Math.PI))
   const ay=Y(v)+d*(.26-.199*v)
   c.lineTo(ax*w,h*ay)
  }
  for(let i=0;i<8;i++){
   const b=f.b[i],t=f.t[i],r=f.b[i+1],m=mobile?24:42
   for(let j=0;j<m;j++)plot(b+(t-b)*j/m,i)
   for(let j=0;j<=m;j++)plot(t+(r-t)*j/m,i)
  }
 }
 c.lineJoin='round'
 for(let j=n;j>=0;j--){
  const a=j/n,d=(a-art)*.89
  path(a,d)
  c.lineWidth=mobile?.82:1.02
  c.strokeStyle=(j>=Math.round(n*.72)&&j<=Math.round(n*.88))?red:silver
  c.globalAlpha=.99-.35*Math.abs(d)
  c.stroke()
 }
 c.globalAlpha=1;path(art,0)
 c.strokeStyle=blue;c.lineWidth=mobile?4:6;c.stroke()
 c.strokeStyle=yellow;c.lineWidth=mobile?2.2:3.15;c.stroke()
 const dw=mobile?8:11,dh=mobile?14:20
 for(let i=0;i<8;i++){
  const x=w*X(p.t[i]),y=h*Y(p.h[i])
  sliver(c,x,y,dw+3,dh+3,blue)
  sliver(c,x,y,dw,dh,yellow)
 }
 c.fillStyle=silver
 for(let i=0;i<=32;i++){
  const x=w*X(i/32),s=i%8?i%2?2:4:8
  c.fillRect(x-.5,.049*h-s,1,s)
 }
 for(let i=0;i<8;i++)if(f.fired[i]){
  const x=w*X(f.b[i])
  sliver(c,x,.035*h,mobile?5:7,Math.max(11,h*.05),red)
 }
}
export class Display{
 constructor(el,scope){
  this.el=el;this.scope=scope;this.art=document.createElement('canvas')
 }
 draw(p,sel,frame){
  const [c,w,h]=pen(this.el)
  if(!c)return
  const key=JSON.stringify([w,h,p.t,p.h,p.art,p.bpm,devicePixelRatio])
  if(this.key!==key){
   this.key=key
   const [a]=pen(this.art,w,h)
   atlas(a,w,h,p)
  }
  c.drawImage(this.art,0,0,w,h)
  if(frame&&frame.x<1){
   const x=w*X(frame.x),y=h*Y(frame.cv)
   c.fillStyle=red;c.fillRect(x-1.1,.06*h,2.2,.91*h)
   c.beginPath();c.arc(x,y,w<480?6:8,0,2*Math.PI);c.fill()
   c.lineWidth=2;c.strokeStyle=yellow;c.stroke()
  }
  if(sel!==null){
   const x=X(p.t[sel])*w,y=Y(p.h[sel])*h
   c.strokeStyle=yellow;c.lineWidth=1.6;c.beginPath();c.arc(x,y,13,0,2*Math.PI);c.stroke()
  }
  const [s,W,H]=pen(this.scope)
  if(!s)return
  const curve=new Curve(p)
  s.lineWidth=1.2;s.strokeStyle=silver;s.beginPath()
  for(let j=0;j<W;j++){
   const v=curve.at(j/W)
   s.lineTo(j,H*(.82-.72*v))
  }
  s.stroke()
  for(let i=0;i<8;i++){
   if(!p.h[i])continue
   const end=curve.b[i+1],start=curve.b[i],gap=curve.split[i+1]?curve.gap[i+1]*(end-p.t[i]):0
   s.fillStyle=red
   s.fillRect(W*start,.91*H,W*(end-start-gap),Math.max(2,H*.06))
  }
  if(frame){
   s.beginPath();s.lineWidth=1.42;s.strokeStyle=yellow
   const a=frame.wave
   for(let i=0;i<a.length;i++)s.lineTo(i*W/(a.length-1),H*(.45-.44*Math.tanh(4*a[i])))
   s.stroke()
   s.fillStyle=yellow;if(frame.x<1)s.fillRect(frame.x*W,0,1.8,H)
  }
 }
}
