// D’APRÈS / Utility instruments. All three plots use pre-monitor volts.
const silver='#e1e1e1',blue='#0048bd',yellow='#f5ed59',red='#fe021e'
const rule='rgba(225,225,225,.52)',grid='rgba(225,225,225,.22)'
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const volts=v=>(v<-.0049?'-':v>.0049?'+':'')+Math.abs(v).toFixed(2)+' V'

export function paintUtilities(g,W,h,H,f,p){
 if(!(W&&h&&f&&p))return
 const narrow=W<510,j=f.jack,last=H.at(-1)
 const small=clamp(Math.min(.033*W,.052*h),10,17)
 const title=clamp(Math.min(.06*W,.094*h),16,36)
 const u=clamp(h/240,.8,1.6)
 function text(s,x,y,size=small,color=silver,max=W,align='left',bold=true){
  g.font=(bold?'bold ':'')+size+'px Grotesk, sans-serif'
  g.fillStyle=color;g.textAlign=align;g.fillText(s,x,y,max)
 }
 function rect(x,y,w,d,c){g.fillStyle=c;g.fillRect(x,y,w,d)}
 function line(x,y,X,Y,c=grid,w=1){
  g.strokeStyle=c;g.lineWidth=w
  g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()
 }
 function dot(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill()}
 function end(channel,slot){return j?.[1024*channel+1023]??last?.[slot]??0}
 function time(i,x,w){return x+w*(i+1536-H.length)/1535}
 g.save()
 g.textBaseline='middle';g.lineCap='butt';g.lineJoin='round'

 if(p.id==='links'){
  // Each branch has a bipolar rail. The translucent interval is the
  // excursion in this packet. The solid bar ends at its final sample.
  const rows=['Mult','Sum','Mix'],start=.35*W,stop=.8*W,mid=(start+stop)/2
  const top=small*1.75,dy=(h-top)/6,r=3.5*u,scale=(stop-start)/24
  const y=i=>top+dy*(i+.5)
  text('Routing',0,small*.64)
  text('-12',start,small*.64,small,rule)
  text('0',mid,small*.64,small,silver,50,'center')
  text('+12',stop,small*.64,small,rule,50,'right')
  text('Volts',W,small*.64,small,silver,W*.18,'right')
  for(let k=-10;k<=10;k+=5)line(mid+k*scale,top,mid+k*scale,h,k===0?rule:grid)
  let base=0
  for(let m=0;m<3;m++){
   const n=m+1,out=3-m,cy=y(base+(out-1)/2)
   const a=.177*W,b=.242*W,c=.307*W
   const span=n===3?.29*dy:.59*dy
   const label=['1 × 3','2 × 2','3 × 1'][m]
   line(0,top+base*dy,W,top+base*dy,rule)
   const rowTitle=Math.min(title,dy*.55)
   text(rows[m],0,cy-small*.62,rowTitle,silver,W*.15)
   text(label,0,cy+rowTitle*.56,small,silver,W*.15,'left',false)
   for(let i=0;i<n;i++){
    const iy=cy+span*(i-(n-1)/2)
    line(a,iy,b,cy,silver,1.3*u);dot(a,iy,r,silver);dot(a,iy,r*.48,blue)
   }
   for(let i=0;i<out;i++){
    const ch=i+base,Y=y(ch),v=end(ch,Math.max(0,ch-2))
    const lit=f.mon?.includes(ch),col=lit?yellow:silver
    let lo=v,hi=v
    if(j)for(let t=1024*ch;t<1024*(ch+1);t++){
     lo=Math.min(lo,j[t]);hi=Math.max(hi,j[t])
    }
    line(b,cy,c,Y,col,1.3*u);dot(c,Y,r,col)
    line(c+r,Y,start,Y,rule);line(start,Y,stop,Y,grid)
    const depth=dy*.4
    rect(mid+lo*scale,Y-depth*.5,(hi-lo)*scale,depth,grid)
    rect(mid,Y-depth*.5,v*scale,depth,col)
    rect(mid+v*scale-u,Y-depth*.63,2*u,depth*1.26,col)
    // A second 100 kΩ receiver drops a 1 V drive by about 0.51 mV.
    // Show the calculated voltage at a precision that exposes this change.
    const precise=!p.original&&p.extras?.[11]&&p.extras[9]
    const reading=precise?(v>0?'+':'')+v.toFixed(narrow?4:5):volts(v).slice(0,-2)
    text(reading,W,Y,small*(precise?1.15:1.44),col,.18*W,'right')
   }
   dot(b,cy,r*.8,silver)
   base+=out
  }
 }else if(p.id==='kinks'){
  // Measured transfer at left. The min/max XY plane in the middle has
  // a strict diagonal boundary. The right trace is a zero-order hold.
  const gap=W*.035,w=(W-2*gap)/3,top=title+small*2.3,bt=h-small*2.3
  const py=(top+bt)/2,dh=(bt-top)*.47,dx=w*.46
  let range=6
  if(j)for(let i=0;i<5*1024;i++)if(Math.abs(j[i])>6){range=12;break}
  if(range===6)for(let i=0;i<H.length;i++)if(Math.abs(H[i][3])>6){range=12;break}
  const x=k=>k*(w+gap),y=v=>py-dh*clamp(v/range,-1,1)
  const X=(k,v)=>x(k)+w*.5+dx*clamp(v/range,-1,1)
  const signTitle=p.original||p.v[4]===0?'Full wave':'Held fold'
  const captions=[narrow?(signTitle==='Held fold'?'Half / fold':'Half / full'):'Half wave  /  '+signTitle,'Min × max','2.05 s']
  for(let k=0;k<3;k++){
   const left=x(k),right=left+w
   text(['Sign','Logic','Hold'][k],left,title*.55,title,silver,w)
   text(captions[k],left,title+small,small,silver,w,'left',false)
   if(k===2)text('±'+range+' V',right,title+small,small,silver,w*.44,'right',false)
   line(left,top,right,top,rule);line(left,bt,right,bt,rule)
   for(let t=1;t<=3;t++){
    line(left,top+(bt-top)*t/4,right,top+(bt-top)*t/4,t===2?rule:grid)
    line(left+w*t/4,top,left+w*t/4,bt,t===2&&k<2?rule:grid)
   }
   if(k<2)line(X(k,-range),y(-range),X(k,range),y(range),rule)
  }
  // Draw occupied points, never connect consecutive unrelated samples.
  if(j)for(let a=0;a<3;a++){
   const col=a===0?silver:yellow,sz=(a===0?3:1.85)*u
   g.fillStyle=col
   for(let i=0;i<1024;i++){
    const xx=a===2?X(1,j[4096+i]):X(0,-j[i])
    const yy=y(j[1024*(a+1)+i])
    g.fillRect(xx-sz/2,yy-sz/2,sz,sz)
   }
  }
  const v1=end(2,0),v2=end(3,1),v3=end(4,2),held=end(6,3)
  dot(X(0,-end(0,0)),y(v1),3*u,yellow)
  dot(X(1,v3),y(v2),3*u,yellow)
  const start=x(2)+3*u,span=w-6*u
  g.beginPath()
  for(let i=0;i<H.length;i++){
   const tx=time(i,start,span)
   if(i>0)g.lineTo(tx,y(H[i-1][3]))
   g.lineTo(tx,y(H[i][3]))
  }
  g.strokeStyle=yellow;g.lineWidth=2*u;g.stroke()
  for(let i=1;i<H.length;i++)if(H[i][3]!==H[i-1][3])dot(time(i,start,span),y(H[i][3]),2*u,silver)
  dot(start+span,y(held),3*u,yellow)
  const fs=small*1.32
  text(volts(v1),0,h-small,fs,yellow,w)
  text(v3.toFixed(1)+' / '+v2.toFixed(1)+' V',x(1),h-small,fs,yellow,w)
  text(volts(held),x(2),h-small,fs,yellow,w)
 }else if(p.id==='ears'){
  const rf=p.v[0]*50000,gain=1+rf*(1/10000+1/(50510-rf))
  const factor=2**(2*(p.v[3]-.5))/[14,6,4][p.extras[1]]
  const rise=21.9*factor,fall=11.72*factor
  const current=end(1,1),open=end(2,2)>4,clip=last?.[3]
  const head=title*1.38,top=head+small*1.7,bt=h-small*2.3
  const y=v=>bt-(bt-top)*clamp(v/11.5,0,1)
  const left=3*u,right=W-(narrow?small*6.6:small*8.4),span=right-left
  const tx=i=>time(i,left,span)
  text(current.toFixed(2)+' V',0,title*.55,title,yellow,W*.32)
  text((20*Math.log10(gain)).toFixed(1)+' dB',W*.35,title*.55,title*.72,silver,W*.26)
  text(open?'Gate high':'Gate low',W,title*.55,title*.78,open?yellow:silver,W*.35,'right')
  line(0,head,W,head,rule)
  const clipY=head+.8*small,gateY=h-small*.95
  line(left,clipY,right,clipY,grid);line(left,gateY,right,gateY,grid)
  for(let k=0;k<9;k++)line(left+span*k/8,top,left+span*k/8,bt,grid)
  for(let k=0;k<=10;k+=5)line(left,y(k),right,y(k),grid)
  // The shaded span is the comparator hysteresis band. A small separation
  // keeps the two numeric labels readable at the lowest JP2 setting.
  rect(left,y(rise),span,y(fall)-y(rise),'rgba(225,225,225,.10)')
  const bottomLabel=Math.min(bt+1,Math.max(y(fall),y(rise)+small*1.35))
  for(let k=0;k<2;k++){
   const val=k?fall:rise,cy=y(val),ty=k?bottomLabel:Math.min(cy,bottomLabel-small*1.35)
   const label=(k?'Off ':'On ')+val.toFixed(2)+(narrow?'':' V')
   line(left,cy,right,cy,rule,1.3*u)
   line(right,cy,right+4*u,ty,rule)
   text(label,W,ty,small,silver,W-right-6*u,'right')
  }
  if(clip)rect(right+6*u,clipY-small*.61,W-right-6*u,small*1.22,red)
  text('Clip',W-2*u,clipY,small,silver,W-right-8*u,'right')
  text('Gate',W-2*u,gateY,small,open?yellow:silver,W-right-8*u,'right')
  g.beginPath()
  for(let i=0;i<H.length;i++){
   const px=tx(i),step=Math.max(1,span/1535+.3)
   if(H[i][3])rect(px,clipY-2*u,step,4*u,red)
   if(H[i][2]>4)rect(px,gateY-3*u,step,6*u,yellow)
   g.lineTo(px,y(H[i][1]))
  }
  g.strokeStyle=yellow;g.lineWidth=2*u;g.stroke()
  dot(right,y(current),3.1*u,yellow)
 }
 g.restore()
}
