// D’APRÈS / Inflection. GPL-3.0-or-later.
import {Curve,clamp} from '../../web/studio/inflection-core.js'
const blue='#0048bd',silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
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
