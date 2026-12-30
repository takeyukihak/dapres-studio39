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
// Each impression opens the seams a little further. Only the final
// envelope is in performance coordinates, at the eight editable knots.
export function atlas(c,w,h,p,proof=false){
 const f=new Curve(p),mobile=w<530,dw=mobile?6.5:9,dh=mobile?11:16
 const name=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1)
 const baseline=h*Y(0),at=t=>w*X(t)
 const line=(v,offset)=>{
  const path=new Path2D()
  for(let j=0;j<8;j++){
   const t=v.t[j],l=v.b[j],r=v.b[j+1]
   const n=Math.max(24,Math.round(w*(r-l)*.62))
   function point(x){
    const y=v.at(x,j)
    const height=offset===-1?0:(offset-1)*.28*h*y
    path.lineTo(at(x)+height*Math.min(.153,at(x)*.92/(h*.28)),h*Y(y)-height)
   }
   if(!v.h[j]){path.moveTo(at(r),baseline);continue}
   if(v.split[j])path.moveTo(at(l),baseline)
   for(let a=0;a<=n;a++)point(l+(t-l)*a/n)
   for(let a=1;a<=n;a++)point(t+(r-t)*a/n)
  }
  return path
 }
 c.save()
 c.lineJoin='round';c.lineCap='round'
 c.strokeStyle=silver;c.lineWidth=mobile?.79:1.12
 const v=new Curve(p)
 for(let j=0;j<=31;j++){
  const q=j/31
  v.reshape(p.art*.01*q)
  c.stroke(line(v,q))
 }
 const active=line(f,-1)
 c.lineWidth=mobile?4:5;c.strokeStyle=blue;c.stroke(active)
 c.lineWidth=mobile?1.8:2.3;c.strokeStyle=yellow;c.stroke(active)
 const kept=f.score()
 for(let i=0;i<32;i++){
  const x=at(i/32),right=at((i+1)/32),t=i%8?2:8
  c.fillStyle=i%8?silver:yellow
  c.fillRect(x-.6,h-t,1.2,t)
  const y=baseline+h*.07-h*.037*kept[i]
  c.fillStyle=silver;c.fillRect(x,y,right-x-.9,h*.037*kept[i])
 }
 c.textBaseline='middle';c.textAlign='center'
 c.font='700 '+(mobile?10:13)+'px Grotesk,Arial,sans-serif'
 for(let i=0,k;i<8;i=k){
  for(k=i+1;k<8&&!f.split[k];k++);
  if(!f.fired[i])continue
  const left=at(f.b[i]),right=at(f.b[k]-f.gap[k]*(f.b[k]-f.t[k-1])),span=right-left
  c.fillStyle=red;c.fillRect(left,baseline+2,Math.max(1,span-1),Math.max(2,h*.01))
  sliver(c,left,h*.044,Math.min(6,span*.16),Math.min(17,h*.062),red)
  if(!proof&&span>16){
   c.fillStyle=silver;c.fillText(name(f.notes[i]),(left+right)/2+1,h*.044,span-7)
  }
 }
 for(let i=0;i<8;i++){
  const x=at(p.t[i]),y=h*Y(p.h[i])
  sliver(c,x,y,dw+3,dh+3,blue)
  sliver(c,x,y,dw,dh,yellow)
 }
 c.restore()
}
export class Display{
 constructor(el,scope){
  this.el=el;this.scope=scope;this.art=document.createElement('canvas')
 }
 draw(p,sel,frame){
  const [c,w,h]=pen(this.el)
  if(!c)return
  const key=JSON.stringify([w,h,p.t,p.h,p.art,p.bpm,p.root,p.span,devicePixelRatio])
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
