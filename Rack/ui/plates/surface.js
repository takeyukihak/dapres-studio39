// D’APRÈS / Imprint. GPL-3.0-or-later.
const yellow='#f5ed59',red='#fe021e',silver='#e1e1e1'
const unit=x=>Math.min(1,Math.max(0,x))
export function page(c,w,h,label,attack=1){
 const small=w<500
 function txt(str,x,y,color=silver,align='left',size=small?11:13){
  str=label(str)
  c.fillStyle=color;c.font='700 '+size+'px Inter, Grotesk, Arial, sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(str,x,y)
 }
 function rect(x,y,w,h,color=silver){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function dot(x,y,r,color=silver){c.beginPath();c.arc(x,y,Math.max(0,r),0,2*Math.PI);c.fillStyle=color;c.fill()}
 function poly(points,color=silver){
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y)
  c.closePath();c.fillStyle=color;c.fill()
 }
 function line(x,y,u,v,color=silver,width=1){
  // Accord's four red note marks follow the measured attack. Scale around
  // their own centres so the note positions remain at the original pitches.
  if(attack!==1&&color===red){
   const dx=(x-u)*(attack-1)*.5,dy=(y-v)*(attack-1)*.5
   x+=dx;y+=dy;u-=dx;v-=dy
  }
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 return {c,w,h,S:silver,R:red,Y:yellow,B:'#0048bd',small,unit,txt,rect,line,dot,poly}
}
// Two impressions of the same half-second. Column k is the peak of
// 48 samples. The register between the two bodies retains all contact bins.
export function drawContacts(c,w,h,s,cx,cy){
 const live=!!s.history,t=live?s:s.proof,m=t?.history
 const mid=Math.round(h*.51),gap=Math.max(12,h*(.055+.05*s.params[0]))
 const pad=Math.max(9,w*.02),run=w-2*pad,extent=Math.max(25,mid-gap-30)
 const skew=Math.tan(8.7*Math.PI/180)
 const X=i=>pad+(i+.5)*run/500
 const cell=(i,j)=>m?m[((t.cursor+i)%500)*3+j]:0
 c.save()
 c.font='700 '+(w<500?11:13)+'px Inter, Grotesk, Arial, sans-serif'
 c.textBaseline='middle'
 c.fillStyle=silver;c.fillText('Plate',0,11)
 c.fillText('Fitting',0,h-11)
 c.fillStyle=red;c.fillRect(w<500?43:51,h-16,12,10)
 c.fillStyle=yellow;c.textAlign='right'
 const title=live?'Rolling   /   500 ms':m?'First strike   /   500 ms':'First strike'
 c.fillText(title,w,11)
 c.fillStyle=silver;c.fillText(s.monitor===0?'Source':'Slack',w,h-11)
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

}
// Unstruck. The analyser retains magnitudes, not phase. Place all sixteen
// bands at a common origin and use one period of the fundamental.
const sineTable=Array.from({length:16},(_,k)=>Float32Array.from({length:513},(_,i)=>Math.sin(2*Math.PI*(k+1)*i/512)))
export function drawPartial(c,w,h,s,cx,cy,proof=false){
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
  c.fillText(f[38]?(s.preview?'At strike   /   ':'Previous   /   ')+num(pil):'First strike',0,edge*.46)
  c.fillText('Response   /   '+(s.ink[2*strongest]>0?num(strongest):'—'),0,h-edge*.43)
  c.textAlign='right';c.fillStyle=yellow
  c.fillText(selected.map(num).join('   /   '),w,edge*.46)
 }
 c.restore()
}

