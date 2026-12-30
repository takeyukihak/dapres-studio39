// Quartet. History, measured gain and direct touch share the same rail.
const blue='#0048bd',silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
const roman=['I','II','III','IV'],left=.09,right=.80,capacity=1536
const clamp=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0
export function frameTouch(normX,normY){
 return [Math.min(3,Math.floor(clamp(normY)*4)),clamp((normX-left)/(right-left))]
}
export function paintFrames(g,W,h,H,f){
 if(!(W>0&&h>0))return
 const row=h/4,start=W*left,end=W*right,span=end-start
 const size=Math.min(.60*row,.065*W)
 const small=W<550||h<200
 const ticks=W<440?10:W<900?20:40
 const last=H.at(-1)??f?.stats?.subarray(-8)
 const n=Math.min(H.length,capacity)
 const pen=Math.max(1.35,Math.min(row*.035,2.8))
 const railH=Math.max(4,Math.floor(row*.135))
 const handle=Math.max(5,Math.round(.105*row))
 const draw=(x,y,w,height,c)=>{g.fillStyle=c;g.fillRect(x,y,w,height)}
 g.save()
 draw(0,0,W,h,blue)
 g.textBaseline='alphabetic'
 g.lineJoin='round'
 g.lineCap='butt'
 for(let j=0;j<4;j++){
  const v=clamp(last?.[j]),top=j*row
  const y0=top+.12*row,y1=top+.565*row,dy=y1-y0
  const rail=Math.round(top+row*.775)
  const gain=start+span*v
  const x=start+span*clamp(f?.frameControls?.[j]??v)
  if(j)draw(0,Math.round(top),W,1,silver)

  // Trace only measured points. A partial buffer grows in from the right,
  // so its speed is independent of the amount of history already captured.
  if(n>1){
   g.strokeStyle=silver;g.lineWidth=pen
   g.beginPath()
   const px=span/(capacity-1)
   for(let k=0;k<n;k++){
    const xx=end-(n-1-k)*px,yy=y1-clamp(H[H.length-n+k][j])*dy
    if(!k)g.moveTo(xx,yy)
    else g.lineTo(xx,yy)
   }
   g.stroke()
  }
  const dot=Math.round(pen*2.9)
  if(last)draw(end-dot/2,y1-v*dy-dot/2,dot,dot,yellow)

  // The thin rail extends to unity,
  // while the solid bar ends at the actual post-crossover level.
  draw(start,rail,span,1,silver)
  draw(start,rail-Math.floor(railH/2),gain-start,railH,silver)
  for(let k=0;k<=ticks;k++){
   const xx=Math.round(start+span*k/ticks)
   const major=k===0||k===ticks||k%(ticks===10?5:ticks/4)===0
   const ht=Math.round(railH*(major?1.75:.85))
   draw(xx,rail-Math.floor(ht/2),1,ht,silver)
   if(major&&xx>start&&xx<gain-1)draw(xx,rail-Math.floor(railH/2),1,railH,blue)
  }
  const thumbH=Math.round(row*.275)
  draw(x-handle/2,rail-thumbH/2,handle,thumbH,red)
  draw(x-.6,rail-thumbH*.31,1.2,thumbH*.62,blue)

  g.fillStyle=silver
  g.textAlign='left'
  const labelSize=Math.min(size*.86,W*.056)
  g.font='700 '+labelSize+'px Grotesk, sans-serif'
  g.fillText(roman[j],0,top+.5*row+.35*labelSize,W*.071)
  g.textAlign='right'
  const baseline=top+.5*row+.35*size
  const unitSize=Math.max(10,size*.43)
  g.font='400 '+unitSize+'px Grotesk, sans-serif'
  g.fillText('%',W-1,baseline)
  const edge=W-1-g.measureText('%').width-Math.max(2,size*.052)
  g.font='700 '+size+'px Grotesk, sans-serif'
  const digits=(v*100).toFixed(small||W<950?0:1)
  g.fillText(digits,edge,baseline,edge-end-handle)
 }
 g.restore()
}
