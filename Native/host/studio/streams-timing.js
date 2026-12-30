// Eight host frames from the timed output model. No interpolation between
// snapshots. Timer count and reloads describe the complete PWM pulse train.
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const frames=8,ticks=1500,period=1024
const frequency=f=>f>=1000?(f/1000).toFixed(1)+' kHz':f.toFixed(f>=10?0:2)+' Hz'
export function paintStreamsTiming(g,W,H,data){
 const a=data.timing,pad=Math.max(7,W*.018),w=W-2*pad,step=w/(frames*ticks)
 const u=Math.max(10,Math.min(18,W/33,H/17.5)),h=(H-3.2*u)/2
 const mark=Math.max(1,Math.min(3,step*28))
 function text(txt,x,y,ink,align='left',limit=w){
  g.fillStyle=ink;g.textAlign=align;g.textBaseline='middle';g.fillText(txt,x,y,Math.max(1,limit))
 }
 function bar(x,y,b,d,ink){g.fillStyle=ink;g.fillRect(x,y,b,d)}
 g.font='bold '+u+'px Grotesk, sans-serif'
 const yh=1.08*u
 text('DMA',pad,yh,silver)
 text('DAC',pad+3*u,yh,red)
 text('PWM',pad+6*u,yh,yellow)
 text(W<480?'166.67 µs':'8 samples   /   166.67 µs',W-pad,yh,silver,'right',w-9*u)
 for(let j=0;j<2;j++){
  const top=2*u+h*j,y=top+h*.34,d=h*.48
  const z=32*(frames-1)+16*j
  const at=top+.13*h
  text((j?'II':'I')+'   '+frequency(a[z+13]),pad,at,silver,'left',.32*w)
  text((W<450?'':'DAC   ')+String(a[z+4]).padStart(5,'0'),pad+.5*w,at,silver,'center',.25*w)
  text('RC   '+a[z+7].toFixed(4)+' V',W-pad,at,yellow,'right',.34*w)
  bar(pad,y+d,w,1,silver)
  for(let i=0;i<frames;i++){
   const b=i*32+j*16,x=pad+i*ticks*step
   let now=0,counter=a[b+8],duty=a[b+9]
   // At most two reloads in a frame. Ignore anything beyond its right edge.
   for(let s=0;s<3&&now<ticks;s++){
    const next=Math.min(ticks,now+period-counter)
    const high=Math.min(next-now,duty-counter)
    if(high>0)bar(x+now*step,y+.27*d,high*step,.73*d,yellow)
    now=next;counter=0;duty=a[b+10+s]
   }
   if(a[b+1])bar(x+a[b+1]*step-mark*.5,y-.04*d,mark,.22*d,silver)
   if(a[b+2])bar(x+a[b+2]*step-mark*.5,y-.04*d,mark,1.04*d,red)
   bar(x,y+d,1,.07*h,silver)
  }
  bar(W-pad-1,y+d,1,.07*h,silver)
 }
 const labels=W>=640?8:4
 for(let t=0;t<=labels;t++){
  const x=pad+w*t/labels
  text(t?(frames*1e6*t/(48000*labels)).toFixed(1)+(t===labels?' µs':''):'0',
   x,H-.75*u,silver,t===labels?'right':t?'center':'left',w/labels*.88)
 }
}
