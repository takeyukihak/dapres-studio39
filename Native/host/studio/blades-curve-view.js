// Optional diagnostic chart. Blades is a static calculation at the two
// physical trims. Ripples overlays the latest smoothed VCA control sample.
import {foldTrack,bladesTaper,lpTransfer,lpNormal,gainLaw,curveState} from './blades-curves.js'
const white='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const branch=(x,a,b)=>200*x/(a*b+(a+b)*x)
const dry=x=>branch(10*(1-x),30,62),wet=x=>branch(10*x,5.1,5.1)
export function controlChart(g,W,h,p,now,f){
 const e=p.extras,blades=p.id==='blades',n=Math.max(9,Math.min(18,Math.floor(h/15),Math.floor(W/31)))
 const small=W<540,top=n*4.85,bottom=h-1.83*n,span=bottom-top
 const ink=(text,x,y,size=n,c=white,align='left',width=W)=>{
  g.fillStyle=c;g.textAlign=align;g.textBaseline='middle';g.font='650 '+size+'px Grotesk, sans-serif'
  g.fillText(text,x,y,width)
 }
 const rect=(x,y,w,h,color=white,alpha=1)=>{
  g.fillStyle=color;g.globalAlpha=alpha;g.fillRect(x,y,w,h);g.globalAlpha=1
 }
 const draw=(a,b,fn,color)=>{
  g.lineWidth=Math.max(1.6,n*.17);g.strokeStyle=color;g.beginPath()
  const count=Math.min(460,Math.ceil(b-a))
  for(let i=0;i<=count;i++){
   const t=i/count,x=a+(b-a)*t,y=bottom-span*fn(t)
   if(i)g.lineTo(x,y);else g.moveTo(x,y)
  }
  g.stroke()
 }
 const rule=(a,b,t,label)=>{
  const x=a+(b-a)*t
  rect(x,top,1,span,white,.28)
  ink(label,x,bottom+n,n,white,t===0?'left':t===1?'right':'center')
 }
 const mark=(x,y,size=n*.53,c=red)=>rect(x-size/2,y-size/2,size,size,c)
 g.save()
 if(blades){
  const gap=n*1.6,w=(W-gap)/2
  for(let i=0;i<2;i++){
   const a=i*(w+gap),b=a+w,k=14+3*i,t=e[2+i],curve=e[13]===1&&!p.original?u=>foldTrack(u,e,k):bladesTaper
   const x=curve(t),cursor=a+t*w
   ink((i?'II  R81':'I  R80')+'   '+Math.round(t*100)+'%',a,n*.66,n,white,'left',w*.59)
   ink(Math.round(x*1e4)+' Ω',b,n*.66,n,yellow,'right',w*.41)
   ink(curveState(p,k),a,n*2.1,n*1.2,white,'left',w)
   ink('Dry '+dry(x).toFixed(2),a,n*3.58,n,white,'left',w*.46)
   ink('Fold '+wet(x).toFixed(2),b,n*3.58,n,yellow,'right',w*.54)
   for(let j=0;j<=4;j++)rule(a,b,j/4,small&&j%2?'':j*25+'%')
   rect(a,bottom,w,1);rect(a,top,w,1,white,.45)
   draw(a,b,u=>dry(curve(u))/dry(0),white)
   draw(a,b,u=>wet(curve(u))/wet(1),yellow)
   rect(cursor-1,top,2,span,red)
   mark(cursor,bottom-span*dry(x)/dry(0),n*.55,white)
   mark(cursor,bottom-span*wet(x)/wet(1),n*.55,yellow)
  }
 }else{
  const v4=p.mode===2,law=p.original?0:gainLaw(e,v4),open=lpNormal(v4,law)
  const value=x=>lpTransfer(e,x,v4,law)
  const live=f.jackIn&&Number.isFinite(now[2]),yMax=Math.max(1.6,value(10)*1.08,live?now[2]:0)
  const a=2.9*n,b=W-1,width=b-a,openX=a+width*open/10
  ink((v4?'v4':'v9')+'   /   '+curveState(p,v4?17:14),0,n*.65,n,white,'left',W*.69)
  ink(live?'Smoothed':'Model',W,n*.65,n,white,'right',W*.29)
  ink('Open   '+open.toFixed(3)+' V',0,n*2.46,n*1.49,yellow,'left',W*.63)
  ink(live?'×'+now[2].toFixed(3):'×'+value(open).toFixed(3),W,n*2.46,n*1.49,white,'right',W*.36)
  ink('LP gain',0,n*3.92,n)
  ink('Open ×'+value(open).toFixed(3),W,n*3.92,n,yellow,'right')
  for(let j=0;j<=Math.floor(yMax);j++){
   const y=bottom-span*j/yMax
   rect(a,y,width,1,white,j?.3:.75);ink('×'+j,0,y)
  }
  for(const u of [0,2,5,7,10])rule(a,b,u/10,u+' V')
  rect(openX-1,top,2,span,yellow,.62)
  draw(a,b,t=>value(10*t)/yMax,white)
  mark(openX,bottom-span*value(open)/yMax,n*.67,yellow)
  if(live)rect(a,bottom-span*now[2]/yMax-1,width,2,red)
 }
 g.restore()
}
