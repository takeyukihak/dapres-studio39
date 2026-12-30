import {shelvesThreshold} from './shelves-detector.js'
// Frozen-control, small-signal response. Evaluate the complex parallel sum
// independently of the integrator recurrence, at bilinear-warped frequencies.
export function response(hz,eq,solo=-1){
 const w=Math.tan(Math.PI*hz/48000)
 let real=1,imag=0
 for(let j=0;j<4;j++){
  if(solo>=0&&j!==solo)continue
  const r=w/Math.tan(Math.PI*eq[j]/48000),d=10**(eq[j+4]/20)-1
  if(j===0||j===3){
   const u=d/(1+r*r)
   real+=u*(j?r*r:1);imag+=u*(j?r:-r)
  }else{
   const a=1-r*r,b=r/eq[j+7]
   const u=d*b/(a*a+b*b)
   real+=u*b;imag+=u*a
  }
 }
 return [real,imag]
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const hz=n=>20*1000**n
const pos=f=>Math.log10(f/20)/3
const blue='#0048bd',silver='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const names=['Low','I','II','High']
function layout(w,h){
 const tiny=w<550,size=tiny?11:Math.round(clamp(w*.012,12,18))
 const x0=tiny?27:42,x1=w-(tiny?13:30),y0=Math.max(h*.19,38),y1=h-size*4.25
 return {x0,x1,y0,y1,size,tiny}
}
export function shelfTouch(p,x,y,w,h,selected){
 const {x0,x1,y0,y1}=layout(w,h)
 if(selected==null&&y*h>y1+(h-y1)*.52)return null
 const u=clamp((x*w-x0)/(x1-x0),0,1),v=clamp(1-(y*h-y0)/(y1-y0),0,1)
 let index=selected
 if(index==null){
  let best=Infinity
  for(let i=0;i<4;i++){
   const distance=Math.hypot((u-p.extras[i])*(x1-x0),(v-(.5+(p.v[i]-.5)*.75))*(y1-y0))
   if(distance<best){best=distance;index=i}
  }
 }
 p.v[index]=clamp(.5+(v-.5)/.75,0,1)
 p.extras[index]=u
 return index
}
export function paintShelves(g,W,h,f,p){
 const {x0,x1,y0,y1,size,tiny}=layout(W,h)
 const e=p.extras,eq=f.eq||[...e.slice(0,4).map(hz),...p.v.slice(0,4).map((v,i)=>clamp(30*v-15+(p.original?0:p.v[4]*9)*(i===3?1:i===0?-1:0),-40,15)),...e.slice(4,6).map(x=>e[7]?.5*40**x:10**x)]
 const x=n=>x0+n*(x1-x0),y=db=>y1-(db+20)/40*(y1-y0)
 function txt(v,a,b,s=size,col=silver,align='left',bold=false){
   g.fillStyle=col;g.textAlign=align;g.font=(bold?'700 ':'')+s+'px Grotesk,sans-serif';g.fillText(v,a,b)
 }
 g.save();g.textBaseline='middle'
 for(let i=0;i<4;i++){
  const hz=eq[i],name=(hz>=1000?(hz/1000).toFixed(1)+'k':Math.round(hz))+''
  const a=i*W/4,s=Math.min(W/24,y0*.5)
  txt(names[i],a,y0*.44,size)
  txt(name+(tiny?'':' Hz'),a+(tiny?size*2.25:size*3),y0*.44,s,silver,'left',true)
 }
 for(const db of [-18,-12,-6,0,6,12,18]){
  txt(db>0?'+'+db:db,x0-6,y(db),size,silver,'right')
  g.fillStyle=db?'#ffffff32':silver;g.fillRect(x0,y(db),x1-x0,1)
 }
 for(let decade=10;decade<=10000;decade*=10)for(let i=1;i<10;i++){
  const freq=i*decade
  if(freq<20||freq>20000)continue
  const xx=x(pos(freq)),major=[20,100,1000,10000,20000].includes(freq)
  g.fillStyle=major?'#ffffff70':'#ffffff29';g.fillRect(xx,y0,1,y1-y0)
  if(major&&!(tiny&&freq===10000))txt(freq>=1000?freq/1000+'k':freq,xx,y1+size*1.32,size,silver,'center')
 }
 const n=Math.min(1000,Math.floor(x1-x0))
 for(let j=3;j>=-1;j--){
  g.beginPath()
  for(let i=0;i<=n;i++){
   const [a,b]=response(hz(i/n),eq,j)
   const db=10*Math.log10(Math.max(1e-7,a*a+b*b))
   g.lineTo(x(i/n),y(clamp(db,-20,20)))
  }
  g.strokeStyle=j===-1?yellow:silver;g.globalAlpha=j===-1?1:.68;g.lineWidth=j===-1?(tiny?2.4:3.8):1.25;g.stroke()
 }
 for(let i=0;i<4;i++){
  const xx=x(e[i]),yy=y(30*p.v[i]-15)
  g.fillStyle=red;g.fillRect(xx-1,y0,2,y1-y0)
  const fx=x(clamp(pos(eq[i]),0,1)),fy=y(clamp(eq[i+4],-20,20))
  if(Math.hypot(fx-xx,fy-yy)>size){
   g.beginPath();g.lineTo(xx,yy);g.lineTo(fx,fy);g.strokeStyle=silver;g.lineWidth=1;g.stroke()
   g.beginPath();g.arc(fx,fy,tiny?3.3:5,0,2*Math.PI);g.fillStyle=yellow;g.fill()
  }
  const r=tiny?8:12
  g.beginPath();g.arc(xx,yy,r,0,Math.PI*2);g.fillStyle=silver;g.fill();g.strokeStyle=blue;g.lineWidth=1.3;g.stroke()
  txt(['L','I','II','H'][i],xx,yy+.5,r+2,blue,'center',true)
 }
 // The lower strip covers one 1,024-sample packet. Silver is the
 // AC detector input. Red appears only as the reservoir drives Q1.
 const t=f.shelves,yc=h-size*1.03
 const left=size*3.7,right=W-size*(tiny?6:16.5)
 const cell=(right-left)/32,depth=size*1.24
 txt('CLIP',0,yc,size,t?.[0]>0?red:silver,'left',true)
 if(t){
  const label=t[2].toFixed(1)+' V AC'
  txt(tiny?label:label+'    '+(t[3]/48).toFixed(2)+' ms',W,yc,size,silver,'right',true)
  for(let i=0;i<32;i++){
   const level=Math.min(1.65,t[i+4]/shelvesThreshold)
   const xpos=left+i*cell,base=yc+depth*.72
   g.fillStyle=silver;g.globalAlpha=.74
   g.fillRect(xpos,base-depth*level,cell*.83,depth*level)
   g.globalAlpha=1;g.fillStyle=red
   if(t[i+36]>0)g.fillRect(xpos,base-depth*t[i+36],cell*.83,depth*t[i+36])
  }
 }else txt('±7.86 V AC',W,yc,size,silver,'right')
 g.fillStyle=yellow;g.fillRect(left,yc-depth*.28,right-left,1)
 g.restore()
}
