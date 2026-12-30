// Rings / the two pre-monitor outputs in virtual jack volts, on one scale.
// The same playhead passes through Marbles and both resonator outputs.
import {ringAxis} from './rings-view.js'
const yellow='#f5ed59',red='#fe021e',silver='#e1e1e1'
export function drawOutputs(g,W,H,q,offset=0,shift=0){
 const {left:L,right:R,small:sz}=ringAxis(W,H)
 const span=1024,delta=(R-L)/span
 const x=i=>R+(i-1023)*delta
 let max=0
 for(let i=0;i<span;i++)max=Math.max(max,Math.abs(q.odd[i]),Math.abs(q.even[i]))
 // Keep a common vertical scale even when the two channels differ greatly.
 const step=Math.max(.0001,2**Math.ceil(Math.log2(max||1)))
 const rect=(a,b,w,h,c)=>{g.fillStyle=c;g.fillRect(a,b,w,h)}
 const text=(s,a,b,color,limit)=>{
  g.font='bold '+sz+'px Grotesk, sans-serif';g.textBaseline='middle';g.textAlign='left'
  g.fillStyle=color;g.fillText(s,a,b,limit)
 }
 g.save()
 const row=(H-2*sz)/2
 for(let j=0;j<=4;j++){
  const u=L+j*(R-L)/4
  rect(u,0,1,2*row,'#e1e1e155')
  g.textBaseline='middle';g.textAlign='center';g.font=sz+'px Grotesk, sans-serif';g.fillStyle=silver
  g.fillText(j===4&&!shift?'Now':(((j-4)*256-shift)/48).toFixed(shift&&W<420?1:2)+(W>=550?' ms':''),u,H-sz,(R-L)/4-2)
 }
 rect(0,row,W,1,'#e1e1e169')
 for(let j=0;j<2;j++){
  const a=j?q.even:q.odd,col=j?yellow:silver,y0=(j+.5)*row
  const v=a[1023-offset]
  text(j?'Even':'Odd',0,y0,col,L-4)
  text(v.toFixed(W-R<65?2:4)+(W-R>73?' V':''),R+6,y0,col,W-R-6)
  rect(L,y0,R-L,1,'#e1e1e155')
  g.beginPath()
  for(let i=0;i<span;i++){
   const y=y0-a[i]/step*.43*row
   if(i)g.lineTo(x(i),y)
   else g.moveTo(x(i),y)
  }
  g.strokeStyle=col;g.lineWidth=1.55;g.stroke()
 }
 for(let i=0;i<span;i++)if(q.strum[i])rect(x(i)-1.25,0,2.5,row*2,red)
 if(offset)rect(x(1023-offset)-1,0,2,row*2,red)
 g.restore()
 return {peak:max,limit:step}
}
