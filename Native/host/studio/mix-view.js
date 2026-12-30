// D’APRÈS / mixer view. Faders show physical settings. Traces show
// effective gains after CV and extensions, before output clipping.
const blue='#0048bd',silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
const names=['I','II','III','IV']
const top=.255,bottom=.686
const count=p=>p.id==='shades'?3:4
const unit=x=>Number.isFinite(x)?Math.min(1,Math.max(0,x)):0
export function mixTouch(x,y,p){
 const n=count(p)
 return [Math.min(n-1,Math.floor(n*unit(x))),unit((bottom-y)/(bottom-top))]
}
export function paintMix(g,W,h,H,f,p){
 if(!(W>0&&h>0&&p))return
 const n=count(p),w=W/n, tight=w<125, joints=f?.patched??p.wires?.patched
 const size=Math.min(.123*h,.22*w),small=Math.min(.067*h,.125*w)
 const y0=h*top,y1=h*bottom,span=y1-y0, rail=h*.81
 const rect=(x,y,b,a,c=silver)=>{g.fillStyle=c;g.fillRect(x,y,b,a)}
 const text=(s,x,y,d,align,limit,c=silver,bold=700)=>{
  g.fillStyle=c;g.font=bold+' '+d+'px Grotesk, sans-serif'
  g.textAlign=align;g.fillText(s,x,y,limit)
 }
 const disk=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
 const cap=1536,from=Math.max(0,H.length-cap),last=H.at(-1)
 // One common scale keeps cross-channel gain comparisons valid.
 let max=1
 for(let i=from;i<H.length;i++){
  for(let j=0;j<n;j++)max=Math.max(max,Math.abs(H[i][j]))
 }
 const range=max<=1.05?1.05:max<=2.1?2.1:Math.min(64,2**Math.ceil(Math.log2(max)))
 const unipolar=p.id==='veils',mid=unipolar?y1:(y0+y1)/2
 const pos=v=>mid-(mid-y0)*Math.max(unipolar?0:-1,Math.min(1,v/range))
 const pen=Math.max(1.5,Math.min(3,w*.013)),r=Math.min(.037*h,w*.075)
 g.save()
 g.textBaseline='middle';g.lineJoin='round'
 rect(0,0,W,h,blue)
 for(let i=0;i<n;i++){
  const a=i*w,c=a+w*.5, left=a+w*.065,right=a+w*.935
  const v=last?.[i]??0
  if(i)rect(Math.round(a),0,1,h*.737)
  text(names[i],left,h*.108,size*.85,'left',w*.20)
  const gain=(v>.00499?'+':'')+(Math.abs(v)<.005?0:v).toFixed(2)
  text(gain+'×',right,h*.108,size,'right',w*.608)
  // Physical control and bipolar history occupy independent axes.
  const x=a+w*.17, start=a+w*.342,end=a+w*.89
  rect(x-1,y0,2,span)
  for(let k=0;k<=10;k++){
   const len=w*(k%5===0?.12:.05)
   rect(x-len/2,Math.round(y0+span*k/10),len,1)
  }
  const y=y1-unit(p.v[i])*span,hh=Math.max(11,h*.067)
  rect(x-w*.105,y-hh/2,w*.21,hh,red)
  rect(x-w*.076,y-.8,w*.152,1.6)
  rect(start,Math.round(mid),end-start,1)
  if(H.length){
   g.beginPath();g.lineWidth=pen;g.strokeStyle=silver
   for(let k=from;k<H.length;k++){
    const u=end-(H.length-1-k)*(end-start)/(cap-1),v=pos(H[k][i])
    if(k===from)g.moveTo(u,v)
    else g.lineTo(u,v)
   }
   g.stroke()
   disk(end,pos(v),Math.max(2.8,pen*1.9),yellow)
  }
  // A continuous link denotes an intact switched normal into the next stage.
  if(i<n-1&&!joints?.[i])rect(c,rail-pen*.75,w,pen*1.5)
  const l=f?.mon?.[0]===i, rr=f?.mon?.[1]===i,mon=l||rr
  disk(c,rail,r,mon?yellow:silver)
  disk(c,rail,r*.5,blue)
  let peak=0
  if(f?.jack)for(let t=i*1024;t<(i+1)*1024;t++)peak=Math.max(peak,Math.abs(f.jack[t]))
  const label=(l&&rr?'LR  ':l?'L  ':rr?'R  ':'')+(f?.jack?peak.toFixed(2)+' V':'—')
  text(label,c,h*.924,small*(tight?1.12:1.18),'center',w*.91,mon?yellow:silver,mon?700:500)
 }
 g.restore()
}
