// D’APRÈS · Imprint · timing, memory and exchange. GPL-3.0-or-later.
export const rhythmNotes={
 grids:'Kick, snare and hat run in parallel. Contours connect points of equal wear across the three lanes. Red marks accents. The red cut below marks the last step. Yellow reads the displaced step.',
 branches:'A rejected toss opens a fan of lines to the opposite gate. Its spread records the remaining appeals. Higher pitches sit further from the centre. Red marks a sounding gate, yellow a reply still in flight.',
 edges:'Read the four bits downwards, lowest first. A high bit lifts a line. The sixteen addresses widen with the time spent at each one. Stronger gain spreads the lines. Follow the old widths at the back to the new ones at the front. Red cuts mark negative gain. Yellow follows the present address.',
 stages:'The upper edge is the last envelope. The lower edge turns it over and stretches its loud moments. Trace one fold backwards in yellow. Red follows the new take.',
 frames:'Each set of frames belongs to a channel. Gain opens a frame. A channel that has played more receives a penalty. Its stack tips back and the red edge lengthens. Yellow outlines the next solo. The red cut above locates the mix.',
 streams:'Read the two banks of pressure from left to right. Where the yellow cut meets the past, a rise in one channel pulls down the other. The threads open in proportion to the dip at the receiving end.',
 yarns:'At each chord, four red cuts mark the voices in semitones above the root, before tuning. Voice IV includes an extra octave. Yellow follows the chosen pivot.',
 tides:'The live and reversed cycles form the outer edges. Red follows the live cycle at the centre. Yellow traces the splice. The point travels with the phase.',
 tides2:'Trace each jack back from the right. At every exchange two bundles change places. Red marks only their actual crossing. The cut grows with the waiting time before they can swap again. Follow I in yellow.',
 marbles:'Three columns, one for each lane. Read down in the order of draws. A voltage runs horizontally from 0 to 2 V. Threads reach towards its reflection around 1 V. A deeper bend means the draw passed further beyond the exchange threshold. At a red cut the lane takes a voltage from another column. Yellow marks deposits still in the pool.'
}
const numeral=['I','II','III','IV']
const mix=(a,b,u)=>a+u*(b-a)
const skew=130/850
function cut(p,x,y,h,ink,width){
 const d=h*skew/2
 p.line(x+d,y-h/2,x-d,y+h/2,ink,width)
}
function trace(c,ink,width){c.strokeStyle=ink;c.lineWidth=width;c.stroke()}
// Grids writes a step only on a clock edge. Keep the contours for the
// intervening blocks. Treat time as periodic and the three lanes as open.
const maps=new WeakMap()
function relief(c,w,h,f,small){
 const previous=maps.get(c)
 if(previous&&w===previous.w&&h===previous.h&&previous.wear.every((v,i)=>v===f[i]))return previous.paths
 const nx=small?128:192,ny=small?54:78,d=nx+1
 const field=new Float32Array(d*(ny+1)),row=new Float32Array(d)
 for(let j=0;j<3;j++){
  for(let i=0;i<=nx;i++){
   const u=32*i/nx-.5,centre=Math.round(u)
   let z=0
   for(let k=centre-3;k<=centre+3;k++){
    const a=f[32*j+(k&31)]
    if(a>0)z+=a*Math.exp(-.68*(u-k)**2)
   }
   row[i]=z
  }
  for(let k=0;k<=ny;k++){
   const gain=Math.exp(-3.21*(k*3/ny-j-.5)**2)
   for(let i=0;i<=nx;i++)field[k*d+i]+=row[i]*gain
  }
 }
 const paths=[],l=small?9:14
 for(let j=0;j<l;j++){
  const level=.046+.89*(j/l)**1.32
  const pathsAtLevel=new Path2D(),segments=new Map()
  // Label each edge only once so contours remain continuous at high zoom.
  for(let k=0;k<ny;k++)for(let i=0;i<nx;i++){
   const a=k*d+i,b=a+1,e=a+d,g=e+1
   const A=field[a]>level,B=field[b]>level,E=field[e]>level,G=field[g]>level
   if(A===B&&A===E&&A===G)continue
   const cross=[]
   if(A!==B)cross.push(a*2)
   if(B!==G)cross.push(b*2+1)
   if(G!==E)cross.push(e*2)
   if(E!==A)cross.push(a*2+1)
   if(cross.length===4&&A!==((field[a]+field[b]+field[e]+field[g])*.25>level))cross.push(cross.shift())
   for(let k=0;k<cross.length;k+=2){
    const l=cross[k],r=cross[k+1]
    if(!segments.has(l))segments.set(l,[])
    if(!segments.has(r))segments.set(r,[])
    segments.get(l).push(r);segments.get(r).push(l)
   }
  }
  function follow(key){
   let prev
   while(key!==undefined){
    const a=key>>1,b=(key&1)?a+d:a+1,t=(level-field[a])/(field[b]-field[a])
    const x=w*(a%d+(key&1?0:t))/nx,y=22+(h-36)*(Math.floor(a/d)+(key&1?t:0))/ny
    if(prev===undefined)pathsAtLevel.moveTo(x,y)
    else pathsAtLevel.lineTo(x,y)
    const next=segments.get(key)
    if(!next)return
    segments.delete(key)
    const following=prev===next[0]?next[1]:next[0]
    prev=key;key=following
   }
  }
  for(const [key,sides] of segments)if(sides.length===1)follow(key)
  for(const key of segments.keys())follow(key)
  paths.push(pathsAtLevel)
 }
 maps.set(c,{w,h,wear:f.slice(0,96),paths})
 return paths
}
function grids(p,{frame:f}){
 const {w,h,c,txt,line,dot,S,R,Y,small}=p
 const dx=w/32,H=(h-36)/3
 txt('Kick   /   Snare   /   Hat',0,10)
 txt('Shift  +'+f[130],w-1,10,Y,'right')
 const contours=relief(c,w,h,f,small)
 c.strokeStyle=S
 for(let i=0;i<contours.length;i++){
  c.lineWidth=i%4===0?(small?1.08:1.51):(small?.69:.95)
  c.stroke(contours[i])
 }
 for(let lane=0;lane<3;lane++){
  const base=22+H*(lane+.5)
  for(let j=0;j<32;j++){
   const mask=f[96+j]?f[96+j]-1:0,x=(j+.5)*dx
   if(mask&(1<<lane)&&mask&(8<<lane))cut(p,x,base,H*.24,R,small?2.8:4.3)
   else dot(x,base,mask&(1<<lane)?1.65:.69,S)
  }
 }
 const x=(f[129]+.5)*dx
 line(x,23,x,h-13,Y,small?1.5:2.15)
 for(let i=0;i<3;i++)dot(x,22+(i+.5)*H,small?2.8:3.7,Y)
 const j=(f[128]+31)&31
 if(f[96+j])line(j*dx,h-5,(j+.93)*dx,h-5,R,5)
}
function branches(p,{frame:f,time}){
 const {w,h,c,txt,line,dot,S,R,Y,B,small}=p
 const start=Math.max(0,time-2000),span=time-start+448
 const X=t=>w*(.045+.935*(t-start)/span),H=h-27
 const pitch=(j,v)=>21+H*(.5+(j?1:-1)*(.17+.30*v))
 const events=[]
 for(let i=f[1];i>0;i--){
  const k=2+6*((f[0]+42-i)%42),t=f[k],j=f[k+1]
  if(t>=start)events.push({t,j,x:X(t),y:pitch(j,f[k+2]),depth:f[k+3],heard:f[k+4],gap:f[k+5]})
 }
 txt('Toss',0,10);txt('Reply',w-1,10,Y,'right')
 for(let j=0;j<2;j++){
  const y=pitch(j,.5)
  txt(numeral[j],0,y)
  c.globalAlpha=.46;line(X(start),y,w,y,S,.85);c.globalAlpha=1
 }
 // Pending replies end at the register until the receiving gate sounds.
 for(const a of events)if(a.gap){
  const t=a.t+a.gap,wait=t>=time,b=events.find(e=>e.t===t&&e.j!==a.j)
  const x=X(t),y=b?.y??pitch(1-a.j,.5),l=x-a.x,d=y-a.y
  const n=4+a.depth*(small?2:3)
  c.beginPath()
  for(let k=0;k<=n;k++){
   const u=k/n,q=.18+.86*u
   c.moveTo(a.x,a.y)
   c.bezierCurveTo(a.x-l*(1-u)*.57,a.y+d*q,x+l*u*.57,y-d*(1.22-q),x,y)
  }
  trace(c,wait?Y:S,small?.85:1.2)
  if(wait)dot(x,y,small?3.2:5,Y)
 }
 for(const a of events){
  if(a.heard)cut(p,a.x,a.y,H*.134,R,small?3.4:5)
  else{dot(a.x,a.y,small?4:5.7,S);dot(a.x,a.y,small?1.9:2.8,B)}
 }
}
function edges(p,{frame:f}){
 const {w,h,c,txt,line,S,R,Y,small}=p
 const H=h-30,dx=w*.955/16,D=H/4,N=small?10:14
 txt('−   /   +',0,10);txt('Bit shift   '+f[48],w-1,10,Y,'right')
 const old=[0],now=[0]
 for(let i=0;i<16;i++){
  old.push(old[i]+dx*(.28+11.52*f[i]))
  now.push(now[i]+dx*(.28+11.52*f[32+i]))
 }
 const X=(i,u)=>w*.0225+mix(old[i],now[i],u)
 const bit=(i,b)=>(i>>((b+4-f[48])&3))&1
 for(let b=0;b<4;b++){
  const y=(i,u)=>22+D*(b+.49+(.27+.24*Math.sqrt(Math.abs(f[16+i])))*(u-.5)+(bit(i,b)?-.233:.233))
  c.beginPath()
  for(let j=0;j<=N;j++){
   const u=j/N,d=(.5-u)*D*.52*skew
   for(let i=0;i<16;i++){
    const a=X(i,u),z=X(i+1,u)
    if(!i)c.moveTo(a+d,y(i,u))
    else c.lineTo(a+d+Math.min(dx*.135,(z-a)*.375),y(i,u))
    c.lineTo(z+d,y(i,u))
   }
  }
  trace(c,S,small?.78:1.03)
  for(let i=0;i<16;i++){
   const y0=y(i,0),y1=y(i,1)
   if(f[16+i]<0)line(X(i,0)+D*.04,y0,X(i,1)-D*.04,y1,R,1+3*Math.abs(f[16+i]))
   if(i===f[49]){
    const x=X(i,1)-D*.04,r=X(i+1,1)-D*.04
    line(x,y1,r,y1,Y,small?2.2:3.5)
   }
  }
 }
}
function stages(p,{frame:f}){
 const {w,h,c,txt,S,R,Y,B,small}=p
 const size=f[240],run=w*.958,edge=w*.021,live=size&&f[241]<=size
 const read=f[242]/Math.max(1,size-1),j0=Math.min(78,Math.floor(79*read))
 const H=h-44,X=i=>edge+run*i/79,T=i=>edge+run*f[80+i]
 const y1=a=>22+H*(.315-.31*a),y2=a=>22+H*(.685+.31*a)
 txt('Recorded',0,10);txt('Return',w-1,h-10,Y,'right')
 if(size){
  const N=small?2:3
  c.beginPath()
  for(let j=0;j<79*N;j++){
   const i=Math.floor(j/N),t=j/N-i,v=mix(f[i],f[i+1],t)
   const x=X(j/N),z=mix(T(i),T(i+1),t)
   c.moveTo(x,y1(v));c.bezierCurveTo(x,h*.52,z,h*.48,z,y2(v))
  }
  trace(c,S,small?.85:1.16)
 }
 if(live){
  const u=read*79-j0,amp=mix(f[j0],f[j0+1],u)
  const a=X(read*79),b=mix(T(j0),T(j0+1),u),r=(small?1.35:2)+run*.012*Math.sqrt(f[243])
  c.beginPath()
  c.moveTo(a,y1(amp));c.bezierCurveTo(a,h*.52,b,h*.48,b,y2(amp))
  trace(c,B,r+3);trace(c,Y,r)
 }
 const n=Math.min(80,Math.ceil(80*f[241]/(size||500)))
 if(n>1){
  c.beginPath()
  for(let i=0;i<n;i++)c.lineTo(X(i),y1(f[160+i]))
  trace(c,R,small?2.25:3.25)
 }
}
function frames(p,{frame:f,time}){
 const {w,h,c,txt,line,S,R,Y,B,small}=p
 const dx=w/4,seat=f[8],H=h-38,N=Math.min(59,Math.floor((time-1)/16))
 txt('I   /   II   /   III   /   IV',0,10)
 txt('Seat   '+numeral[seat],w-1,10,Y,'right')
 // Print the gain history in alternating frames on a 16 ms clock.
 for(let j=0;j<4;j++){
  const cost=3.8*f[13]*f[j],penalty=cost/(1+cost)
  const opening=k=>{
   const u=k/59,g=Math.sqrt(f[16+4*((f[12]+60-k)%60)+j])
   const x=dx*(j+.595-(.144+.32*penalty)*u),y=26+H*(.651-.297*u)
   const r=H*(.085+.24*g),d=dx*(.127+.13*g),s=Math.min(r*skew,.071*dx)
   c.moveTo(x-d+s,y-r);c.lineTo(x+d+s,y-r)
   c.lineTo(x+d-s,y+r);c.lineTo(x-d-s,y+r);c.closePath()
   return [x-d-s,y+r,d]
  }
  for(let i=N;i>0;i-=2){
   c.beginPath()
   opening(i)
   trace(c,S,small?.7:1.04)
  }
  c.beginPath()
  const [x,y,d]=opening(0)
  trace(c,B,4)
  trace(c,j===seat?Y:S,small?1.9:2.45)
  if(cost)line(x,y,x+2*d*penalty,y,R,small?3.6:5)
 }
 cut(p,dx*(.595+3*f[10]),29,H*.072,R,small?3:5)
}
function streams(p,{frame:f,time}){
 const {w,h,c,txt,line,dot,S,R,Y,small}=p
 const delay=f[240],head=f[243],t=time-1,bucket=Math.floor(t/17)
 const H=(h-48)*.80,pad=Math.min(w*.051,H*.10),end=w-pad
 const first=Math.max(0,119-bucket),read=119+Math.floor((t-delay)/17)-bucket
 const X=i=>pad+(end-pad)*i/119,x=X(read)
 txt('L',0,10);txt('R',0,h-10);txt(delay+' ms',w-1,10,Y,'right')
 // One side presses on the other only after the measured delay.
 for(let j=0;j<2;j++){
  const sign=j?-1:1,base=h*.5-sign*H*.5,N=small?14:21
  const loc=(i,u)=>base+sign*H*(.055*u+(.345-.345*u)*f[j*120+((i+head+1)%120)])
  c.beginPath()
  for(let k=0;k<=N;k++){
   const u=k/N,d=sign*H*skew*(u-.5)
   c.moveTo(X(first)+d,loc(first,u))
   for(let i=first+1;i<120;i++)c.lineTo(X(i)+d,loc(i,u))
  }
  trace(c,S,small?.8:1.05)
 }
 if(t<delay)return
 line(x,h*.5-H*.5,x,h*.5+H*.5,Y,small?1.5:2)
 for(let j=0;j<2;j++){
  const pressure=f[245-j],dip=1-f[242-j],sign=j?-1:1,base=h*.5-sign*H*.5
  const y=base+sign*H*.345*pressure,z=h-base,mid=h*.5
  if(pressure||dip>.0001){
   c.beginPath()
   for(let k=0;k<=14;k++){
    const u=k/14-.5,tip=H*.24*u*dip
    c.moveTo(x,y)
    c.bezierCurveTo(x+u*pad*2,mid+u*H*pressure,end-u*pad*2,mid+tip,end,z+sign*tip)
   }
   trace(c,S,small?.7:.95)
   c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x,mid,end,mid,end,z)
   trace(c,j?R:Y,small?1.9:2.6)
   dot(x,y,small?3.7:5,j?R:Y)
   cut(p,end,z,H*dip*.24,R,small?2.4:3.4)
  }
 }
}
function yarns(p,{frame:f}){
 const {w,h,c,txt,line,S,R,Y,small}=p
 const n=Math.min(f[1],8),dx=w/(Math.max(4,n)-.65),H=h-48
 const X=i=>w-dx*(n-1-i+.175)
 const pitch=(i,v)=>v+(i===3?12:0),P=v=>h-15-H*v/24
 txt('24 st',0,10);txt('Pivot   '+numeral[f[19]||0],w-1,10,Y,'right')
 for(let i=0;i<=24;i++)for(let d=0;d<=1;d++){
  const y=P(i)
  line(d*w,y,d*w+(d?-1:1)*(i%12?3:10),y,S,i%12?.8:1.55)
 }
 // Join consecutive voicings at each actual attack. The span between
 // root and upper pitch sets the spread of the unison at each end.
 const chords=[]
 for(let i=0;i<n;i++){
  const z=20+4*((f[0]-n+i+16)&15),pivot=f[z]
  const heights=[0,...[1,2,3].map(j=>pitch(j,f[z+j]))]
  chords.push({x:X(i),pivot,heights})
 }
 for(let i=1;i<n;i++){
  const a=chords[i-1],b=chords[i]
  for(let j=1;j<=3;j++){
   const start=P(a.heights[j]),end=P(b.heights[j])
   const N=small?13:21,reach=Math.min(a.heights[j],b.heights[j])*.78
   c.beginPath()
   for(let k=0;k<=N;k++){
    const u=k/N,shift=j===3?-u*.92*H*(26-Math.max(a.heights[j],b.heights[j]))/24:u*reach*H/24
    const x0=mix(a.x,b.x,.12+.36*u),x1=mix(a.x,b.x,.62+.32*u)
    c.moveTo(a.x,start)
    c.bezierCurveTo(x0,start+shift,x1,end+shift,b.x,end)
   }
   trace(c,S,small?.74:1)
  }
  line(a.x,P(0),b.x,P(0),S,1.2)
 }
 for(let i=0;i<n;i++){
  const {x,pivot,heights}=chords[i]
  if(i){
   const a=chords[i-1]
   line(a.x,P(a.heights[pivot]),x,P(heights[pivot]),Y,small?1.9:2.65)
  }
  for(let j=0;j<4;j++)cut(p,x,P(heights[j]),small?9:13,R,small?2.4:3.65)
 }
}
function tides(p,{frame:f}){
 const {w,h,c,txt,dot,S,R,Y,B,small}=p
 const n=f[240],z=f[242],N=small?28:40,H=h-30
 txt('Live',0,10);txt('Reverse   /   '+f[244],w-1,10,S,'right')
 if(n<2)return
 const a=H*.5*skew,X=(i,u)=>1+(w-2-2*a)*i/(n-1)+(1-u)*2*a
 const source=i=>f[z+i],past=i=>f[z+40+i],graft=i=>f[z+80+i]
 const y=(u,v)=>23+H*(.255+.49*u-.23*v)
 // Interpolate through the two periods on a common phase axis.
 function period(u,signal){
  c.moveTo(X(0,u),y(u,signal(0)))
  for(let i=1;i<n;i++)c.lineTo(X(i,u),y(u,signal(i)))
 }
 c.beginPath()
 for(let k=0;k<=N;k++){
  const u=k/N
  period(u,i=>u<.5?source(i)+2*u*graft(i):mix(source(i)+graft(i),past(i),2*u-1))
 }
 trace(c,S,small?.94:1.2)
 const result=i=>source(i)+graft(i)
 c.beginPath();period(.5,source);trace(c,R,small?2.5:3.8)
 c.beginPath();period(.5,result);trace(c,Y,small?1.8:2.5)
 const j=Math.min(n-1,Math.floor(n*f[241]))
 const x=X(j,.5),v=y(.5,result(j))
 dot(x,v,small?5.5:8,B);dot(x,v,small?3.5:5,Y)
}
function tides2(p,{frame:f}){
 const {w,h,c,txt,S,R,Y,small}=p
 const n=Math.min(f[5],Math.max(6,Math.min(21,Math.floor((w-48)/Math.max(32,h*.158)))))
 const dx=(w-48)/Math.max(1,n),y=i=>24+(h-24)*(.121+.25*i)
 const lanes=[f[0],f[1],f[2],f[3]],names=['+L','+R','−L','−R']
 const N=small?6:9,width=Math.min((h-23)*.137,dx*.68)
 const link=(x,r,a,b,j)=>{
  const top=y(a),end=y(b)
  c.beginPath()
  for(let k=0;k<=N;k++){
   const u=k/N-.5,v=u*width
   c.moveTo(x,top+v)
   c.bezierCurveTo(mix(x,r,.5+u*.43),top+v,mix(x,r,.5-u*.34),end+v,r,end+v)
  }
  trace(c,S,small?.76:1.04)
  if(!j){
   c.beginPath();c.moveTo(x,top);c.bezierCurveTo((x+r)/2,top,(x+r)/2,end,r,end)
   trace(c,Y,small?1.6:2.2)
  }
 }
 txt('Swaps',0,10)
 for(let j=0;j<4;j++)txt(numeral[j],w,y(f[j]),j?S:Y,'right')
 // Walk backwards over the exchange log. A third bundle can pass
 // through a crossing without taking part in the exchange.
 for(let i=0;i<n;i++){
  const z=16+3*((f[4]+79-i)%80),a=f[z],b=f[z+1]
  const x=w-24-(i+1)*dx,r=x+dx
  for(let j=0;j<4;j++)if(j!==a&&j!==b)link(x,r,lanes[j],lanes[j],j)
  link(x,r,lanes[b],lanes[a],a)
  link(x,r,lanes[a],lanes[b],b)
  const len=width*(.34+1.32*Math.sqrt(Math.min(1,f[z+2]/1508)))
  const cy=(y(lanes[a])+y(lanes[b]))*.5
  cut(p,x+dx*.5,cy,len,R,small?2.5:4)
  const u=lanes[a];lanes[a]=lanes[b];lanes[b]=u
 }
 if(!n)for(let j=0;j<4;j++)link(24,w-24,lanes[j],lanes[j],j)
 for(let j=0;j<4;j++)txt(names[j],0,y(j),S,'left',small?10:12)
}
function marbles(p,{frame:f}){
 const {w,h,c,txt,line,dot,S,R,Y,small,unit}=p
 const n=Math.min(f[65],small?12:18),dx=w/3,H=h-36
 const X=(lane,v)=>dx*(lane+.08+.84*unit(v*.5))
 const lanes=[[],[],[]],slots=new Map()
 // Keep each actual withdrawal attached to its deposit. Colour changes
 // only after this slot is written again, even when two voltages agree.
 for(let i=0;i<n;i++){
  const z=68+6*((f[64]+29-i)%30),slot=f[z+4],got=f[z+2]>=0
  const lane=f[z],x=X(lane,f[z+1]),a=X(lane,f[z+3]),r=X(lane,2-f[z+1])
  const event={x,a,r,got,margin:f[z+5],next:slots.get(slot)}
  lanes[lane].unshift(event)
  slots.set(slot,event)
 }
 txt('I    /    II    /    III',0,10);txt(f[66]+' stored',w-1,10,Y,'right')
 for(let j=0;j<3;j++){
  const events=lanes[j],N=events.length,step=H/Math.max(1,N)
  const ht=Math.min(step*.12,8)
  for(let i=0;i<N;i++)events[i].y=26+(i+.1)*step
  for(let i=0;i<N;i++){
   const e=events[i],q=events[i+1],end=q?.a??e.x
   const y=e.y,z=q?.y??h-8,t=Math.max(4,z-y)
   const n=small?17:31
   c.beginPath()
   for(let k=0;k<=n;k++){
    const u=k/n,a=mix(e.x,e.r,u),bend=.27+.47*unit(e.margin)
    c.moveTo(a,y)
    const seam=mix(e.x,e.r,.15*(1-u))
    c.bezierCurveTo(a,y+t*bend*.79,seam,y+t*bend*.4,seam,y+t*bend)
    const ref=mix(end,X(j,2)-(end-X(j,0)),u)
    c.bezierCurveTo(seam,z-t*.12,ref,z-t*.55*(1-bend),ref,z)
   }
   trace(c,S,small?.79:1.05)
   line(e.x,y,e.r,y,S,1)
   if(e.got){
    line(e.a,y,e.x,y,S,1.45)
    cut(p,e.a,y,ht*(1.5+unit(e.margin)),R,small?3.1:5)
   }
   if(!e.next)line(e.x,y,e.r,y,Y,small?2.3:3.55)
   dot(e.x,y,small?2.6:3.6,e.next?S:Y)
  }
 }
}
const plates={grids,branches,edges,stages,frames,streams,yarns,tides,tides2,marbles}
export function rhythm(p,s){
 const plate=plates[s.id]
 if(!plate||!s.frame)return false
 p.c.save()
 plate(p,s)
 p.c.restore()
 return true
}
