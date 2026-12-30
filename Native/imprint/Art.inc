static const char drawing[] = R"S39("use strict";
const {voices}=(()=>{
// D’APRÈS / Imprint · 01–07. GPL-3.0-or-later.
const voiceNotes={
 plaits:'Each crest measures agreement between OUT and AUX over 15 ms. The 32 slices run in time order at the top and by agreement at the bottom. Both begin at your starting offset. Yellow traces the mix you hear. Red marks the slice playing.',
 braids:'The twelve models run from smooth to rough in their initial order. Each of the 18 lines takes a 5 ms reading from every attack. Unheard models keep their estimated slope. Red sets the target. Yellow marks the chosen model.',
 elements:'The previous attack sits above the new recording. The yellow cut is read from right to left. The silver fan opens to the part left to play. The red bow joins the two heads.',
 clouds:'Read from the newest sound at the top left. The equally spaced regions open out below to match the distance each takes on the pad. Four successive peak averages bend each strand. Yellow follows the chosen region, red the playback position.',
 beads:'Each group remembers one step. Count the arcs for its peak number of simultaneous grains. The yellow step sets a limit on the seeds available to the red step. Each mark below tracks a live grain.',
 warps:'Read the last 120 carrier cycles in four rows. Width follows the square root of duration. Live cycles open upwards. Tape cycles open downwards, with their crests displaced by Slip. Red marks each change of source.',
 peaks:'The kick leaves a set of equal-energy divisions. The far side of the sheet holds their reflection in time. The yellow line cuts the two orders at the chosen mix. Red marks a reply that has sounded. Crosses mark merged replies.'
}
function voices(p,s){
 switch(s.id){
  case 'plaits':return anagram(p,s)
  case 'braids':return byEar(p,s)
  case 'elements':return backbow(p,s)
  case 'clouds':return unequal(p,s)
  case 'beads':return vacancy(p,s)
  case 'warps':return splice(p,s)
  case 'peaks':return halfLife(p,s)
 }
}


const lean=130/850
const blend=(a,b,t)=>a+(b-a)*t
const width=w=>Math.min(1.55,.76+w*.00091)
function cut(c,ink,d){
 c.strokeStyle=ink;c.lineWidth=d;c.stroke()
}
function anagram({c,w,h,S,Y,R,B,txt,line},s){
 const f=s.frame,k=f[97],mix=f[99],dx=width(w)
 const top=23,H=h-top-6
 const start=f[98],from=[],to=[]
 const active=!!f[100],n=active?32:f[96]
 txt(active?'Last attack':'Recording',6,11)
 txt('15 ms',w-6,11,S,'right')
 if(!n)return
 if(n===1){line(0,h*.5,8,h*.5,S,dx);return}
 let hi=.04,lo=-.04
 for(let i=0;i<n;i++){
  const j=(i+start)&31
  const a=active?f[j]:Math.tanh(4*f[64+i]),b=active?f[f[32+j]]:a
  from.push(a);to.push(b)
  hi=Math.max(a,b,hi);lo=Math.min(a,b,lo)
 }
 const shift=H*.54*lean,span=(w-3*dx-shift)/31
 const X=(i,t)=>1.5*dx+shift*(1-t)+span*i
 const Yp=(i,t)=>top+H*(.54*t+.46*(hi-blend(from[i],to[i],t))/(hi-lo))
 function pass(t,selected){
  c.beginPath()
  let last=Yp(0,t)
  c.moveTo(X(0,t),last)
  for(let i=1;i<n;i++){
   const x=X(i,t),y=Yp(i,t)
   c.bezierCurveTo(x-.56*span,last,x-.44*span,y,x,y)
   last=y
  }
  if(selected)cut(c,B,dx*3.25)
  cut(c,selected?Y:S,dx*(selected?2.1:1))
 }
 for(let j=0;j<32;j++)pass(j/31,false)
 if(active){
  c.beginPath()
  for(let i=0;i<32;i++)c.lineTo(X(k,i/31),Yp(k,i/31))
  cut(c,R,dx*2.7)
  pass(mix,true)
  const x=X(k,mix),y=Yp(k,mix)
  line(x-lean*4,y+5,x+lean*4,y-5,R,dx*4.8)
 }
}

function byEar({w,h,c,S,R,Y,B,line,txt,small},s){
 const f=s.frame,dx=width(w),low=h-22,H=low-25,dy=.95*H
 const L=H*lean*.42,step=(w-L-6)/12,chosen=f[36]
 const pos=(i,t)=>3+L*(1-t)+(i+.5)*step
 const at=(i,t)=>{
  const a=f[38+18*i+t]
  return a<0?(f[i+24]?f[12+i]:i/11):a
 }
 const edge=(i,j)=>low-dy*(.66*at(i,j)+.34*j/17)
 txt('First 90 ms',5,11);txt('Model '+s.value,w-6,11,Y,'right')
 // An unmeasured point stays at its prior rank until its first reading.
 for(let j=0;j<18;j++){
  const t=j/17
  c.beginPath()
  for(let i=0;i<12;i++){
   const x=pos(i,t),y=edge(i,j)
   c.lineTo(x-step*.39,y+step*.072)
   c.lineTo(x+step*.39,y-step*.072)
  }
  cut(c,S,dx)
 }
 const y=low-dy*(.66*f[37]+.17)
 line(0,y,w,y,B,dx*3.8);line(0,y,w,y,R,dx*1.9)
 for(let j=0;j<18;j++){
  const x=pos(chosen,j/17),v=edge(chosen,j)
  line(x-step*.39,v+step*.072,x+step*.39,v-step*.072,Y,dx*1.78)
 }
 for(let i=0;i<12;i++){
  const x=pos(i,.5)
  txt(String(f[i]+1).padStart(2,'0'),x,h-8,i===chosen?Y:S,'center',small?10:13)
 }
}

function backbow({c,w,h,S,Y,R,txt,line},s){
 const f=s.frame,mid=h*.5,dx=width(w),height=mid-31
 const x=n=>n*w/24000
 let max=1e-6
 for(let j=0;j<240;j++)max=Math.max(max,f[j])
 txt('Reverse',6,11);txt('500 ms',w-6,11,S,'right')
 txt('Recording',6,h-11)
 function tape(off,size,t){
  const d=off?1:-1
  c.beginPath()
  for(let j=0;j<Math.ceil(size/200);j++){
   const a=f[off+j]/max,b=mid+d*(8+height*(.12+.88*a)*t)
   c.lineTo(x(200*j),b)
   if(200*(j+1)>=size)c.lineTo(x(size),b)
  }
 }
 const write=x(f[241]),n=Math.min(24,Math.ceil(height/5.9))
 for(let j=0;j<=n;j++){
  const t=(j/n)**.83
  tape(0,f[240],t);cut(c,S,dx*.95)
  tape(120,f[241],t);cut(c,S,dx*.95)
 }
 if(f[243]){
  const end=x(f[242]),start=x(f[242]-f[243]),head=x(f[242]-Math.min(f[244],f[243]))
  c.save();c.beginPath();c.rect(start,0,end-start,mid);c.clip()
  tape(0,f[240],1);cut(c,Y,dx*2.4);c.restore()
  line(start,mid-8,end,mid-8,Y,dx*1.8)
  if(f[244]<f[243]){
   // Every third 200-sample window remaining in the cut. All converge
   // on the present write head. None are projected into the future.
   const bow=(from,amount)=>{
    const rise=height*(.34+.66*amount)
    c.beginPath();c.moveTo(from,mid-8)
    c.bezierCurveTo(from,mid-9-rise,write,mid+9+rise,write,mid+8)
   }
   for(let j=Math.ceil((f[242]-f[243])/600)*3;j*200<f[242]-f[244];j+=3){
    bow(x(j*200),f[j]/max);cut(c,S,dx*.9)
   }
   bow(head,1);cut(c,R,dx*2.15)
  }
 }
 line(write,mid+7,write,mid+21,R,dx*4)
}

function unequal({c,w,h,S,Y,R,txt,line},s){
 const f=s.frame,v=s.ink,top=25,H=h-top-4,dx=width(w)
 const cols=w<500?2:4,W=w-H*lean-2
 const actual=Math.min(.999999,f[33])*32,from=Math.min(.999999,f[32])*32
 let sum=0,max=1e-9
 for(let i=0;i<32;i++)sum+=v[i]
 for(let i=34;i<162;i++)max=Math.max(max,f[i])
 if(sum<=0)return
 txt('Recent',6,11);txt('Position '+s.value+'%',w-6,11,Y,'right')
 const trace=(i,t,a,b)=>{
  c.beginPath()
  let last=1+H*lean+W*(i+t)/32
  c.moveTo(last,top)
  for(let j=0;j<4;j++){
   const y=top+(j+1)*H/4,u=(j+1)/4,v=u*u*(3-2*u)
   const offset=H*lean*(1-u)
   const z=f[34+i*4+j]/max
   const position=blend((i+t)/32,a+b*t,v)
   const bend=.18*z*Math.sin(position*Math.PI)
   const x=1+offset+W*(position+bend*Math.sin(u*Math.PI*2))
   c.bezierCurveTo(last,y-H*.11,x+W*bend*.13,y-H*.14,x,y)
   last=x
  }
 }
 let a=0,xf=0,xt=0
 for(let i=0;i<32;i++){
  const b=v[i]/sum
  for(let j=0;j<cols;j++){
   trace(i,(j+.5)/cols,a,b);cut(c,S,dx)
  }
  if(i===Math.floor(from)){xf=a;xt=b}
  a+=b
 }
 trace(Math.floor(from),from%1,xf,xt);cut(c,Y,dx*2.7)
 const x=1+H*lean+W*actual/32
 line(x+2,top-6,x-1,top+9,R,dx*4.2)
}

function vacancy({c,w,h,S,Y,R,txt,line},s){
 const f=s.frame,dx=width(w),parent=f[64],slot=s.index
 const H=h-54,margin=H*lean*.59,d=(w-margin*2)/32,base=23+.53*H
 txt('Parent '+(parent+1)+' / Peak '+f[32+parent],6,11,Y);txt('Seed quota '+f[65],w-6,11,S,'right')
 let max=1
 const num=i=>Math.min(32,Math.max(0,Math.round(i===slot?f[66]:f[32+i])))
 for(let i=0;i<32;i++)max=Math.max(max,num(i))
 const sy=H*.92/Math.sqrt(max+2)
 // The two halves of a grain meet on the centre line. Vacancies stay open.
 function grain(i){
  const n=num(i),hot=i===slot||i===parent
  const x=margin+(i+.5)*d,ink=i===slot?R:i===parent?Y:S
  if(!n){line(x-d*.32,base,x+d*.32,base,ink,hot?dx*3:dx);return}
  for(let j=1;j<=n;j++){
   const r=sy*Math.sqrt(j),a=x+r*lean*.5,b=x-r*lean*.5
   const t=d*(.22+j/max*.36)
   c.beginPath()
   c.moveTo(a,base-r*.55)
   c.bezierCurveTo(a+t*2,base-r*.3,b+t,base+r*.28,b,base+r*.45)
   c.bezierCurveTo(b-t*2,base+r*.3,a-t,base-r*.28,a,base-r*.55)
   cut(c,ink,dx*.81)
  }
 }
 for(let i=0;i<32;i++)if(i!==slot&&i!==parent)grain(i)
 if(slot!==parent)grain(parent)
 grain(slot)
 if(slot===parent){const x=margin+(slot+.5)*d;line(x-3,base,x+3,base,Y,dx*3)}
 for(let i=0;i<32;i++){
  const x=margin+(i+.5)*d,t=f[i]
  if(t<0)continue
  const y=h-5-18*t
  line(x,h-4,x+lean*t*18,y,S,dx)
  line(x-2+lean*t*18,y,x+2+lean*t*18,y,Y,dx*1.8)
 }
}

function splice({w,h,S,Y,R,txt,c,line},s){
 const f=s.frame,dx=width(w),rows=4,per=30,dy=(h-29)/rows,slip=f[242]?f[243]/f[242]:0
 const index=i=>(f[240]+i)%120
 const length=i=>Math.sqrt(f[120+index(i)])
 txt('Live',6,11);txt('Past',w-6,11,Y,'right')
 for(let j=0;j<rows;j++){
  const from=j*per,to=from+per,y=23+(j+.5)*dy
  let sum=0
  for(let i=from;i<to;i++)sum+=length(i)
  if(!sum)continue
  let x=0
  for(let i=from;i<to;i++){
   const d=length(i)*w/sum
   if(d===0)continue
   const past=f[index(i)],a=past?1:-1
   const tip=x+d*(past?slip:.5),count=Math.max(1,Math.min(11,Math.round(d/4)))
   for(let k=0;k<count;k++){
    const r=dy*a*(.17+.31*(k+1)/count)
    c.beginPath();c.moveTo(x,y)
    c.bezierCurveTo(tip,y+r*1.33,tip,y+r*1.33,x+d,y)
    cut(c,past&&k===count-1?Y:S,dx*.93)
   }
   if(i&&past!==f[index(i-1)])line(x-.5,y+3,x+.5,y-3,R,dx*1.7)
   x+=d
  }
 }
}

function halfLife({w,h,c,S,Y,B,R,line,txt,dot},s){
 const f=s.frame,n=f[32],top=29,bottom=h-27,H=bottom-top,dx=width(w)
 const x=ms=>w*ms/480,mid=top+f[33]*H
 txt('Kick',6,11);txt('480 ms',w-6,11,S,'right');txt('Mirror',6,h-11)
 let max=1e-9
 for(let i=0;i<32;i++)max=Math.max(max,f[i])
 // Two pressure contours describe the same 32 energy slices in reverse.
 for(let j=0;j<2;j++){
  const n=w<500?16:24
  for(let k=1;k<=n;k++){
   c.beginPath()
   for(let i=0;i<32;i++){
    const r=Math.log1p(220*f[i]/max)/Math.log(221)
    const q=H*.61*r*k/n
    const u=x(15+.93*15*i)+q*lean
    const xx=j?w-u:u,yy=j?bottom-q:top+q
    c.lineTo(xx,yy)
   }
   cut(c,S,dx*.9)
  }
 }
 for(let i=0;i<n;i++){
  const l=x(15+.93*f[34+i]),r=x(15+.93*(480-f[34+n-1-i]))
  line(l,top,r,bottom,B,dx*3)
  line(l,top,r,bottom,S,dx*1.45)
 }
 line(0,mid,w,mid,B,dx*4);line(0,mid,w,mid,Y,dx*1.6)
 const time=x(Math.min(480,f[52]))
 line(time+1,mid-7,time-1,mid+7,R,dx*3)
 for(let i=0;i<n;i++){
  const xx=x(f[40+i]),free=f[46+i],r=Math.min(w/86,7)
  if(free){
   dot(xx,mid,r+1.2,B);dot(xx,mid,r,f[52]>=f[40+i]?R:Y)
  }else{
   line(xx-r,mid-r,xx+r,mid+r,B,4);line(xx-r,mid+r,xx+r,mid-r,B,4)
   line(xx-r,mid-r,xx+r,mid+r,Y,2);line(xx-r,mid+r,xx+r,mid-r,Y,2)
  }
 }
}

return {voices}})();
const {voiceMeter,voiceLabel}=(()=>{
// D’APRÈS / Imprint · 01–07. GPL-3.0-or-later.
// One packet is one millisecond of the stereo signal leaving this instance.
// The ink is a reading of that signal. It does not feed the audio path.
function voiceMeter(n,s){
 const f=s.frame
 const unit=x=>Math.max(0,Math.min(1,x))
 const level=x=>Math.sqrt(unit(x))
 if(n===1){
  // Energy-weighted correlation is zero in silent cells and remains
  // sensitive to the contour of an attack even with a mono patch.
  let cell=0,ms=0,left=0,right=0,cross=0,mean=0
  for(let i=0;i<32;i++)f[32+i]=i
  return m=>{
   left+=m.a*m.a;right+=m.b*m.b;mean+=m.corr;cross+=m.corr*m.a*m.b
   ms++
   const power=left+right
   f[cell]=Math.sqrt(Math.tanh(12*Math.sqrt(power/(2*ms))))*mean/ms
   f[97]=cell
   f[99]=unit(.5-cross/(power+1e-20))
   f[100]=1
   // Reinsert only the cell whose correlation just changed.
   let at=0
   while(f[32+at]!==cell&&at<31)at++
   while(at>0&&f[f[31+at]]>f[cell]){f[32+at]=f[31+at];at--}
   while(at<31&&f[f[33+at]]<f[cell]){f[32+at]=f[33+at];at++}
   f[32+at]=cell
   if(ms===15){cell=(cell+1)&31;ms=left=right=cross=mean=0}
  }
 }
 if(n===2){
  // Twelve successive windows. No assumed slope for absent models.
  let slot=0,row=0,ms=0,diff=0,power=0,total=0,energy=0
  for(let i=0;i<12;i++)f[i]=i
  const roughness=(a,b)=>unit(Math.log1p(32*Math.sqrt(a/(1e-15+b)))/3.4)
  return m=>{
   if(!row&&!ms){f.fill(0,38+18*slot,56+18*slot);total=energy=0}
   diff+=m.rough*m.rough;power+=m.a*m.a
   total+=m.rough*m.rough;energy+=m.a*m.a
   f[38+18*slot+row]=roughness(diff,power)
   f[36]=slot;f[37]=roughness(total,energy)
   s.value=m.mode+1
   if(++ms===5){
    ms=diff=power=0
    if(++row===18){row=0;slot=(slot+1)%12}
   }
  }
 }
 if(n===3){
  // Compare two consecutive half-seconds. The bow joins equal distances
  // on opposite sides of their common boundary.
  let ms=0
  return m=>{
   if(ms===500){
    f.copyWithin(0,120,240)
    f.fill(0,120,240)
    f[240]=f[242]=f[243]=24000
    ms=0
   }
   const bin=120+Math.floor(ms*120/500)
   f[bin]=Math.max(f[bin],m.peak)
   f[241]=f[244]=++ms*48
  }
 }
 if(n===4){
  // The position setting selects a region of the measured output history.
  // The red cut locates its loudest 16 ms. No access to frozen memory.
  let ms=0,max=0
  return m=>{
   if(!ms)f.copyWithin(35,34,161)
   max=f[34]=ms?Math.max(max,m.peak):m.peak
   const pos=unit(m.p[0])
   f[32]=pos
   s.value=Math.round(100*pos)
   if(!ms||ms===15){
    let best=0
    for(let i=0;i<32;i++){
     let power=0
     for(let j=4*i;j<4*i+4;j++){
      const v=f[34+j]
      if(v>f[34+best])best=j
      power+=v*v
     }
     s.ink[i]=.075+Math.sqrt(Math.sqrt(power*.25))
    }
    f[33]=(best+.5)/128
   }
   ms=(ms+1)&15
  }
 }
 if(n===5){
  // The four granular programs report simultaneous voices. Other
  // programs are read through local maxima of the output envelope.
  let slot=-1,v=0,rising=false,count=0,grain=null
  f.fill(-1,0,32)
  return m=>{
   const direct=m.mode<4&&!!m.info
   if(grain!==direct){
    grain=direct;slot=-1;v=0;rising=false
    f.fill(-1,0,32);f.fill(0,32,64)
   }
   if(slot!==s.index){
    slot=s.index;count=0;f[32+slot]=0
    f[64]=(slot+31)&31
   }
   if(grain){
    count=Math.max(count,Math.min(32,Math.round(m.info[0])))
   }else{
    const now=Math.sqrt(.5*(m.a*m.a+m.b*m.b))
    if(now>v*1.015&&now>1e-6)rising=true
    if(now<v*.985&&rising){count++;rising=false}
    v=now
   }
   f[slot]=level(m.peak)
   f[66]=f[32+slot]=count
   // Encode the unit as well as the count for the shared caption.
   f[65]=grain?-1-count:count
  }
 }
 if(n===6){
  // Four rows of thirty stereo observations each. The sign selects the
  // side of the crease. Energy apportions its width.
  let cursor=0,power=0,right=0
  return m=>{
   const sign=Math.abs(m.l)>=Math.abs(m.r)?m.l:m.r
   f[cursor]=sign<0?1:0
   f[120+cursor]=m.a*m.a+m.b*m.b
   cursor=(cursor+1)%120;f[240]=cursor
   power=.96*power+m.a*m.a+m.b*m.b
   right=.96*right+m.b*m.b
   f[242]=power;f[243]=right
  }
 }
 if(n===7){
  // Every line divides the measured energy in seven equal parts.
  // Intersections nearer than 13 ms share one mark.
  let slot=0,ms=0,left=0,right=0
  const energy=new Float32Array(32)
  return m=>{
   left+=m.a*m.a;right+=m.b*m.b
   f[52]=slot*15+(++ms)
   if(ms<15&&!(ms===1&&!f[32]))return
   f[slot]=(left+right)/ms
   energy[slot]=right/ms
   let sum=0,b=0
   for(let i=0;i<32;i++){sum+=f[i];b+=energy[i]}
   const mix=sum?unit(b/sum):.5
   f[32]=sum>1e-16?6:0;f[33]=mix
   for(let j=0;j<f[32];j++){
    let i=0,a=(j+1)*sum/7
    while(i<31&&a>f[i])a-=f[i++]
    f[34+j]=15*(i+unit(a/(1e-20+f[i])))
   }
   let last=-20
   for(let j=0;j<f[32];j++){
    const stamp=15+.93*((1-mix)*f[34+j]+mix*(480-f[39-j]))
    f[40+j]=stamp
    f[46+j]=stamp-last>=13?1:0
    if(f[46+j])last=stamp
   }
   if(ms===15){ms=left=right=0;slot=(slot+1)&31}
  }
 }
}
function voiceLabel(n,str){
 const t=String(str)
 if(n===1&&t==='Last attack')return 'L × R   /   Correlation'
 if(n===2){
  if(t==='First 90 ms')return '12 × 90 ms'
  if(t.startsWith('Model '))return 'Program '+t.slice(6)
 }
 if(n===3){
  if(t==='Reverse')return 'Previous'
  if(t==='Recording')return 'Current'
 }
 if(n===4&&t==='Recent')return 'Output   /   2.048 s'
 if(n===5){
  if(t.startsWith('Parent '))return t.replace('Parent ','Previous ').replace(' / Peak ','  /  ')
  if(t.startsWith('Seed quota ')){
   const count=Number(t.slice(11))
   return count<0?'Grains   '+(-1-count):'Peaks   '+count
  }
 }
 if(n===6){
  if(t==='Live')return 'Polarity'
  if(t==='Past')return '120 ms'
 }
 if(n===7&&t==='Kick')return 'Energy'
 return t
}

return {voiceMeter,voiceLabel}})();
const {circuit}=(()=>{
// D’APRÈS · Imprint · Circuit prints 19–28 · GPL-3.0-or-later
const tau=Math.PI*2, lean=130/850
const col=(f,i)=>16+4*((f[0]-f[1]+1+i+60)%60)
const lerp=(a,b,t)=>a+(b-a)*t
function ink(c,color,width){
  c.strokeStyle=color
  c.lineWidth=width
  c.stroke()
}
function rule(c,points,color,width){
  if(!points.length)return
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  ink(c,color,width)
}
function cut(line,x,y,d,ink,width){
  line(x+d*lean,y-d,x-d*lean,y+d,ink,width)
}
function blades({c,w,h,S,R,Y,B,line,txt,unit},{frame:f}){
  const F=hz=>w*(.04+.92*unit(Math.log(Math.max(8,hz)/8)/Math.log(2500)))
  const j=col(f,f[1]-1),a=F(f[j]),b=F(f[j+1]),m=h*(.29+.42*f[j+2])
  // The two cuts face one another. Each sweep keeps the cutoff measured
  // at its own instant. Opposite feedback pulls their slopes apart.
  for(let s=0;s<2;s++){
    const x=s?w:0,y=s?h*.9:h*.1
    for(let i=0;i<f[1];i++){
      const k=col(f,i),t=(i+1)/f[1],tip=F(f[k+s]),v=lerp(y,m,t)
      const d=(s?-1:1)*h*(.12+.38*f[k+3])
      const start=lerp(m,h-y,t),reach=lerp(x,tip,.54)
      c.beginPath()
      c.moveTo(x,start)
      c.bezierCurveTo(reach,start-d*t,lerp(x,tip,.81),v+d*(1-t),tip,v)
      ink(c,S,.66+.65*t)
    }
  }
  const depth=f[j+3]*h*.132
  c.beginPath();c.moveTo(a,m)
  c.bezierCurveTo(lerp(a,b,.4),m-depth,lerp(a,b,.6),m+depth,b,m)
  ink(c,B,5);ink(c,Y,2.5)
  for(const x of [a,b])cut(line,x,m,h*.046,R,4.5)
  txt('I   '+Math.round(f[j])+' Hz',0,10)
  txt('II   '+Math.round(f[j+1])+' Hz',w,h-10,S,'right')
}
function ripples({c,w,h,S,R,Y,B,unit,txt,line,small},{frame:f}){
  // Centres keep their release times even when a new ring meets an older one.
  const drops=[]
  // A single pressure across the sheet at the time of reading.
  const swell=.76+.34*f[2]/(f[2]+f[3])
  const radius=age=>(.023+.15*age)*w*swell
  for(let n=0;n<80;n++){
    const k=16+3*((f[4]+n)%80),age=(f[0]-f[k])/1600,charge=f[k+2]
    if(!charge||age<0||age>=1)continue
    const x=w*(.96-.92*age),y=h*(.47-.215*Math.tanh(Math.log2(f[k+1]/450)*.81))
    drops.push({x,y,age,charge})
  }
  c.save()
  c.beginPath();c.rect(0,h*.082,w,h*.76);c.clip()
  for(const {x,y,age,charge} of drops){
    const rx=radius(age),ry=h*(.045+.17*age+.014*charge)
    const rings=2+Math.floor(1.65*charge+age*7)
    c.beginPath()
    for(let j=1;j<=rings;j++){
      const t=(j/rings)**.8
      c.moveTo(x+rx*t,y);c.ellipse(x,y,rx*t,ry*t,0,0,tau)
    }
    c.fillStyle=B
    c.fill()
    c.globalAlpha=1-.18*age
    ink(c,S,small?.8:1)
  }
  c.globalAlpha=1
  for(const {x,y,charge} of drops){
    cut(line,x,y,2+charge*1.3,B,6)
    cut(line,x,y,2+charge*1.3,R,3.8)
  }
  // The most recent excitation has a distinct trailing edge.
  if(drops.length){
    const {x,y,age,charge}=drops.at(-1)
    c.beginPath();c.ellipse(x,y,radius(age),h*(.045+.17*age+.014*charge),0,0,tau)
    ink(c,Y,2)
  }
  c.restore()
  const scale=v=>v/(v+.075),limit=w*.88*scale(f[3]),end=w*.88*scale(f[2]),base=h*.875
  line(0,base,end,base,S,1.6)
  cut(line,limit,base,6,Y,3)
  const n=f[1].toFixed(2)
  txt('Debt   '+n,0,10)
  txt(f[2]>=f[3]?'Ringing':'Clear',w,h-10,Y,'right')
}
function shelves({c,w,h,S,R,Y,B,txt,line,small},{frame:f}){
  // Read the four columns from high band to low.
  // The offset at mid-stroke follows the requested gain in that band.
  const hop=Math.floor(f[2]),t=f[2]-hop,d=w/4,dy=h*.748/31
  const reg=[]
  for(let n=0;n<4;n++){
    const band=3-n,x=d*(n+.50),gain=Math.tanh(f[4+band]/8)
    for(let i=0;i<32;i++){
      const k=16+4*i,a=f[k+band],b=lerp(f[k+((band-hop)&3)],f[k+((band-hop-1)&3)],t)
      if(!a&&!b)continue
      const y=h*.126+dy*i
      const left=d*(.135+.45*Math.sqrt(a)),right=d*(.135+.45*Math.sqrt(b))
      const cut=d*gain*.62
      const bend=(b-a)*h*.48
      const draw=(color,width)=>{
        c.beginPath()
        c.moveTo(x-left,y)
        c.bezierCurveTo(x-left*.39+cut,y+bend,x+.28*right+cut,y-bend,x+right,y)
        ink(c,color,width)
      }
      draw(S,small?.96:1.13)
      if(i===f[1])reg.push([draw,x-left,y])
    }
  }
  for(const [draw,x,y] of reg){
    draw(B,4.5);draw(Y,2)
    line(x,y-4,x-1.22,y+4,R,3.4)
  }
  txt('High',0,10);txt('Low',w,10,S,'right')
  txt('Shift   '+f[2].toFixed(2),w,h-10,Y,'right')
}
function blinds({c,w,h,S,R,Y,B,txt,line,small},{frame:f}){
  const angle=f[2],a=Math.cos(angle),b=Math.sin(angle)
  let peak=.04
  const points=[]
  for(let i=0;i<f[1];i++){
    const k=col(f,i)
    const u=f[k+2]*a+f[k+3]*b,v=f[k+3]*a-f[k+2]*b
    peak=Math.max(peak,Math.hypot(f[k],f[k+1]),Math.hypot(u,v))
    points.push([f[k],f[k+1],u,v])
  }
  // Undo the requested rotation, interpolate the remaining analogue error,
  // then turn the sheet. Both endpoints retain the measured phase portrait.
  const radius=Math.min(w*.217,h*.375),scale=radius/peak
  const plates=small?14:24
  for(let i=0;i<=plates;i++){
    const q=i/plates,D=Math.cos(q*angle)*scale,E=Math.sin(q*angle)*scale
    const origin=lerp(radius,w-radius,q)
    c.beginPath()
    let x,y
    const turn=[]
    for(const [l,r,u,v] of points){
      const X=lerp(l,u,q),Y=lerp(r,v,q)
      x=origin+D*X-E*Y;y=h*.5-E*X-D*Y
      turn.push([x,y])
    }
    if(turn.length>1){
      c.moveTo(...turn[0])
      for(let k=1;k<turn.length-1;k++){
        const [a,b]=turn[k],m=turn[k+1]
        c.quadraticCurveTo(a,b,(a+m[0])/2,(b+m[1])/2)
      }
      c.lineTo(x,y)
    }
    c.fillStyle=B
    c.fill()
    ink(c,B,i===plates?5:2.6)
    ink(c,i===plates?Y:S,i===0||i===plates?2.3:.81)
    if(points.length)cut(line,x,y,3.2,R,2)
  }
  txt('In',0,10);txt('Out',w,10,Y,'right')
  txt(Math.round(angle*360/tau)+'°',w,h-10,S,'right')
}
function shades({c,w,h,S,R,Y,B,txt,line,unit,small},{frame:f}){
  let peak=.02
  const samples=[]
  for(let i=0;i<f[1];i++){
    const k=col(f,i),v=f[k]+f[k+2],u=f[k+3]
    samples.push([v,u])
    peak=Math.max(peak,Math.abs(v),Math.abs(u))
  }
  const gap=w*.125*unit(f[2]/1140),count=small?12:18
  const height=v=>h*(.5-.365*v/peak)
  for(let j=0;j<=count;j++){
    const q=j/count
    c.beginPath()
    for(let i=0;i<samples.length;i++){
      const [v,u]=samples[i],y=height(lerp(v,u,q))
      const x=gap*q+(w-gap)*i/59
      c.lineTo(x,y)
    }
    if(j===count)ink(c,B,5)
    ink(c,j===count?Y:S,j===count?2.2:j===0?1.55:.8)
  }
  for(let i=1;i<samples.length;i++){
    const [v,u]=samples[i]
    if(u*v<0&&samples[i-1][0]*samples[i-1][1]>=0)
      cut(line,gap*v/(v-u)+(w-gap)*i/59,h*.5,h*.025,R,3.5)
  }
  txt('I + III',0,10);txt('Sum',w,10,Y,'right')
  txt((f[2]/48).toFixed(1)+' ms',0,h-10)
}
function veils({c,w,h,S,R,Y,B,txt,line,small},{frame:f}){
  if(!f[1])return
  const iv=['I','II','III','IV'],lead=f[2]
  // At each moment the four channels occupy a single, fixed span.
  const columns=[],changes=[]
  let prev=-1
  for(let i=0;i<f[1];i++){
    const k=col(f,i),sum=f[k]+f[k+1]+f[k+2]+f[k+3]||1
    const edges=[.093*h]
    let high=0
    for(let j=0;j<4;j++){
      if(f[k+j]>f[k+high])high=j
      edges.push(edges[j]+h*.809*f[k+j]/sum)
    }
    if(i&&prev!==high)changes.push([w*i/59,(edges[high]+edges[high+1])*.5])
    prev=high
    columns.push(edges)
  }
  const rows=small?9:14
  function fold(band,t,inkColor,size){
    c.beginPath()
    const get=i=>lerp(columns[i][band],columns[i][band+1],t)
    c.moveTo(0,get(0))
    for(let i=1;i<columns.length;i++){
      const u=(i-.5)*w/59,a=get(i-1),b=get(i)
      c.bezierCurveTo(u,a,u,b,i*w/59,b)
    }
    ink(c,inkColor,size)
  }
  for(let band=0;band<4;band++){
    for(let j=0;j<rows;j++){
      const t=(j+1)/(rows+1)
      fold(band,t,S,.78)
    }
  }
  fold(lead,.5,B,5);fold(lead,.5,Y,2.25)
  for(const [x,y] of changes)cut(line,x,y,h*.033,R,4.5)
  txt('I   II   III   IV',0,10)
  txt('Lead   '+iv[lead],w,h-10,Y,'right')
}
function kinks({c,w,h,S,R,Y,B,txt,line,small},{frame:f}){
  const d=w/60,top=h*.11,base=h*.89
  let peak=.03
  for(let i=0;i<f[1];i++){
    const k=col(f,i)
    peak=Math.max(peak,Math.abs(f[k]),Math.abs(f[k+1]),Math.abs(f[k+2]))
  }
  const V=z=>h*(.5-.28*z/peak),path=[],marks=[]
  let held
  for(let i=0;i<f[1];i++){
    const k=col(f,i),x=i*d,u=x+(f[k+3]?d*(f[k+3]-1)/48:0),y=V(f[k+2])
    if(i)path.push([u,held])
    path.push([u,y],[x+d,y])
    if(f[k+3])marks.push([u,y])
    held=y
  }
  for(let side=0;side<2;side++){
    const edge=side?base:top,sign=side?1:-1
    const weight=side?1-f[2]:f[2],rows=8+Math.round(14*weight)
    for(let j=1;j<=rows;j++){
      const q=(j/rows)**(1.18-.71*weight)
      c.beginPath()
      for(let i=0;i<f[1];i++){
        const k=col(f,i),to=V(f[k+side])+sign*h*.032
        const x=(i+.5)*d+sign*h*.072*(1-q)
        c.lineTo(x,lerp(edge,to,q))
      }
      ink(c,S,j===rows?1.55:.78)
    }
  }
  rule(c,path,B,6);rule(c,path,Y,2.2)
  for(const [x,y] of marks)cut(line,x,y,5,R,small?2.5:4)
  txt('Max',0,10);txt('Min',0,h-10);txt('Hold',w,10,Y,'right')
}
function links({c,w,h,S,R,Y,B,txt,line,small},{frame:f}){
  const X=i=>w*(.153+.347*i),V=v=>h*(.135+.45*v/53200)
  const output=[w*.255,w*.745],foot=h*.87
  const n=small?11:19,width=w*.105
  // Received peak values, newest first. Both sums read the same history.
  for(let j=0;j<=1;j++){
    for(let i=0;i<2+j;i++){
      const x=X(i),y=V(f[2+i]),end=output[j],count=j?n:Math.round(n*.65)
      const path=[]
      for(let t=0;t<80;t++){
        const q=t/79,z=q*q*(3-2*q),offset=16+3*((f[0]-t+80)%80)+i
        const peak=t<f[1]?Math.tanh(f[offset]*.162):0
        path.push([lerp(x,end,z),lerp(y,foot,q),width*(.34+.62*peak)*(.8+.20*Math.sin(q*Math.PI))])
      }
      for(let k=0;k<count;k++){
        c.beginPath()
        const d=(k/(count-1)-.5)*(j?1:.65)
        for(const [x0,y0,a] of path)c.lineTo(x0+d*a,y0)
        ink(c,S,k===count-1?1.4:.83)
      }
    }
  }
  for(let i=0;i<3;i++){
    const x=X(i),y=V(f[2+i]),v=V(f[5+i])
    txt(Math.round(f[2+i]/48)+' ms',x,10,S,'center')
    line(x,h*.084,x,y,S,.98)
    line(x-.18*width,v,x+.18*width,v,Y,1.8)
    cut(line,x,y,7,R,4)
  }
  txt('L   1+2',output[0],h-10,S,'center')
  txt('R   1+2+3',output[1],h-10,S,'center')
}
function ears({c,w,h,S,R,Y,B,txt,line,unit,small},{frame:f,trace:t}){
  const back=f[1]>0,sign=back?-1:1
  // At the seam the stylus exits one edge and enters at the other.
  const next=f[0]+sign
  const pos=next<0||next>31?(f[2]<.5?f[0]:(next+32)%32):lerp(f[0],next,f[2])
  const recent=i=>f[16+i]?unit(1-(f[6]-f[16+i])/950):0
  const dent=i=>recent(i)*Math.tanh(4*f[48+i])
  const pressure=f[3],shear=Math.min(w*.083,h*lean)
  const spine=u=>.49-.58*(u-.5)+.048*Math.sin(tau*u)
  const on=i=>(i+.5)/32
  function mark(i,v){
    const j=Math.floor(i),k=lerp(t[j],t[(j+1)%32],i-j)
    const u=on(i),a=v*1.39
    const q=Math.sin(a),curve=1-Math.cos(a)
    const y=spine(u)+v*(.124+.236*Math.pow(Math.sin(Math.PI*u),.86))
    const D=Math.exp(-v*v*8)
    const x=w*(.125+.712*u+(.31-u)*curve*.66+.14*q)+shear*(.5-y)+w*D*(.031*sign*pressure*(1-.44*k))
    return [x,h*(y*.864+.075)]
  }
  for(let i=0;i<32;i++){
    const k=t[i],r=dent(i)
    const width=(small?.87:1.14)+(small?1.9:3.9)*k
    function segment(l,r,s,n){
      c.beginPath()
      for(let j=0;j<=n;j++)c.lineTo(...mark(i,lerp(l,r,j/n)))
      ink(c,s,s===R?width+Math.max(1,w*.011*pressure):width)
    }
    segment(-.66-.34*t[(i+31)%32],.66+.34*t[(i+1)%32],S,64)
    if(r>0)segment(-.655*r,.655*r,R,28)
  }
  const [x,y]=mark(pos,0)
  cut(line,x,y,h*(.037+.103*f[3]),B,6.3)
  cut(line,x,y,h*(.037+.103*f[3]),Y,3.5)
  txt(back?'Reverse  '+f[1]:'Forward',0,h-10,Y)
  txt(f[5]?'Gate open':'Gate shut',w,h-10,S,'right')
}
function volts({c,w,h,S,R,Y,B,txt,line,small},{frame:f}){
  const k=col(f,f[1]-1),cents=f[k],ratio=2**(cents/1200)
  const cycles=Math.max(3,f[2]),phase=f[k+2]-f[k+1]
  // Interference of the two tones, frozen at the measured phase difference.
  // Intermediate lines change only the contribution of the second tone.
  const rows=small?23:37,n=Math.ceil(cycles*28),columns=[]
  for(let i=0;i<=n;i++){
    const p=i/n,t=p*cycles
    columns.push([p*w,Math.sin(tau*t),Math.sin(tau*(t*ratio+phase))])
  }
  for(let j=0;j<=rows;j++){
    if(j===(rows-1)/2)continue
    const q=j===rows ? .5 : j/(rows-1)
    c.beginPath()
    for(const [x,a,b] of columns)c.lineTo(x,h*(.28+.44*q-.18*lerp(a,b,q)))
    const selected=j===rows
    if(selected)ink(c,B,5)
    ink(c,selected?Y:S,selected?2.25:.7)
  }
  for(let i=0;i<cycles;i++){
    const p=(i+.25)/cycles,x=p*w
    cut(line,x,h*.10,3.25,R,3.4)
  }
  txt('Equal',0,10)
  txt('Partial '+f[2],w,10,S,'right')
  txt((cents>0?'+':'')+cents.toFixed(1)+' cents',w,h-10,Y,'right')
}
const drawings={blades,ripples,shelves,blinds,shades,veils,kinks,links,ears,volts}
function circuit(p,s){
  p.c.save()
  p.c.lineJoin='round'
  drawings[s.id](p,s)
  p.c.restore()
}
const circuitNotes={
  blades:'Read the two cutoffs at the ends of the yellow thread. It falls as filter II takes over. The return from the opposite filter bends each silver line.',
  ripples:'Each drop opens a ring around a red mark. Read time across the field and cutoff upwards. The last drop is edged in yellow. As the ringing rises past the yellow threshold below, the rings spread sideways.',
  shelves:'Each stroke joins the original band on the left to its shifted copy on the right. The difference bends the stroke. Read the active impression in yellow from the red cuts.',
  blinds:'The left and right signals draw a single figure. Follow it through the requested rotation from input to output. The last sample leaves a red trail. Yellow traces the measured output.',
  shades:'Read from the outer pair to the yellow sum as the middle tap enters. A red mark shows where adding that tap starts to reverse the sign.',
  veils:'Read four voices from top to bottom, past to present across the page. They divide the available space in proportion to their gains. Red marks a change of lead. Follow the current leader in yellow.',
  kinks:'The upper lines gather at the maximum, the lower lines at the minimum. The favoured side collects more lines. Each red cut starts a new held voltage in yellow.',
  links:'Three taps lead to two sums. The third tap reaches only the right sum. Each thread spreads with the measured peak. Red marks the current delay, yellow the target.',
  ears:'Read the 32 ridges from left to right. Each step sets the weight of a ridge. The steps on either side set its length. Each impulse leaves a red impression. Stronger impulses reach farther. Pressure lengthens the yellow cut at the stylus.',
  volts:'Each red cut marks a crest of the equal-tempered tone. The second tone drifts with the score. Read their equal blend along the yellow line.'
}

return {circuit}})();
const {circuitMeter,circuitLabel}=(()=>{
// D’APRÈS · Imprint · Circuit readouts 19–28 · GPL-3.0-or-later
// One tick per millisecond of rendered audio. No clock or generator here.
function circuitMeter(n,s){
 const f=s.frame
 const limit=x=>Math.max(0,Math.min(1,x))
 const press=v=>Math.tanh(7*Math.abs(v))
 // Ring of the sixty most recent observations. f[0] is the newest column.
 function record(a,b,c,d,advance=true){
  const at=f[1]?(f[0]+Number(advance))%60:0
  f[0]=at;if(advance||!f[1])f[1]=Math.min(60,f[1]+1)
  const k=16+4*at
  f[k]=a;f[k+1]=b;f[k+2]=c;f[k+3]=d
 }
 if(n===19){
  // In the native filter route is fixed. Let the audience see the
  // response of the output around the instantaneous cutoff readings.
  let level=0
  return m=>{
   level=Math.max(m.peak,.965*level)
   const z=press(level)
   record(m.info[0],m.info[1],.24+.52*z,z*(.25+.75*m.p[4]),s.time%3===1)
  }
 }
 if(n===20){
  // Retain a real maximum, including its time and cutoff, in each
  // 96 ms interval. A flat sustain is never reported as a retrigger.
  let slot=-1,top=0,cell=-1,peak=0
  const threshold=10**(-30/20)
  return m=>{
   const t=s.time,j=Math.floor((t-1)/96)
   if(j!==slot){slot=j;top=0;cell=-1}
   peak=Math.max(m.peak,.98*peak)
   f[0]=t;f[1]=peak;f[2]=peak;f[3]=threshold
   if(m.peak<=Math.max(1e-7,top))return
   if(cell<0){cell=16+3*f[4];f[4]=(f[4]+1)%80}
   top=m.peak
   f[cell]=t;f[cell+1]=Math.max(1,m.info[0]);f[cell+2]=.3+4*press(top)
  }
 }
 if(n===21){
  // Equalizer dB weighting on a common output envelope. This is a
  // drawing of gain distribution, not a spectral measurement.
  let slot=-1,peak=0
  return m=>{
   if(slot!==s.index){slot=s.index;peak=0}
   peak=Math.max(peak,m.peak)
   f[1]=slot
   f[2]=limit(m.p[4])
   for(let i=0;i<4;i++){
    const db=f[4+i]=m.info[i]
    f[16+4*slot+i]=.56*press(peak*10**(db/20))
   }
  }
 }
 if(n===22){
  // The signed angle is fitted to the two complete phase portraits.
  // Each displayed endpoint is an input or output sample.
  let dot=0,cross=0
  return m=>{
   if(f[1]===60){
    const k=16+4*((f[0]+1)%60)
    dot-=f[k]*f[k+2]+f[k+1]*f[k+3]
    cross-=f[k]*f[k+3]-f[k+1]*f[k+2]
   }
   // Apply the native small-signal monitor gain to the input pair.
   record(m.il*.3828,m.ir*.3828,m.l,m.r)
   const k=16+4*f[0]
   dot+=f[k]*f[k+2]+f[k+1]*f[k+3]
   cross+=f[k]*f[k+3]-f[k+1]*f[k+2]
   if(Math.abs(dot)+Math.abs(cross)>1e-10)f[2]=Math.atan2(cross,dot)
  }
 }
 if(n===23){
  return m=>{
   // Inputs I and III share the left bus in the native patch. Compare
   // the matrix sum ahead of the analogue poles to the monitored output.
   const a=m.il*m.info[0],b=m.ir*m.info[1],c=m.il*m.info[2]
   record(.3828*a,.3828*b,.3828*c,m.r)
   f[2]=1140*limit(m.p[4])
  }
 }
 if(n===24){
  let top=0
  const weight=new Float64Array(4)
  return m=>{
   // One left pair, one right pair. The displayed shares use branch
   // magnitudes before clipping, the sum pole and common output trim.
   for(let i=0;i<4;i++){
    const v=Math.abs(m.info[i]*(i<2?m.il:m.ir))
    weight[i]=Math.max(v,.96*weight[i])
    if(weight[i]>weight[top])top=i
   }
   record(weight[0],weight[1],weight[2],weight[3])
   f[2]=top
  }
 }
 if(n===25){
  let held=null,pos=0,neg=0
  return m=>{
   const v=m.info
   // Record at millisecond precision. No invented sub-sample offset.
   record(v[1],v[2],v[3],held!==null&&held!==v[3]?1:0)
   held=v[3]
   pos=Math.max(.965*pos,Math.abs(v[1]))
   neg=Math.max(.965*neg,Math.abs(v[2]))
   f[2]=(pos+neg>0)?pos/(pos+neg):.5
  }
 }
 if(n===26){
  // A and B feed the left sum. The right sum is that same value
  // plus the actual difference between the two native outputs.
  const recent=new Float64Array(3),local=new Float64Array(3)
  let block=-1
  f[5]=f[6]=f[7]=48000
  return m=>{
   const bin=Math.floor((s.time-1)/12)
   if(block!==bin){
    block=bin;local.fill(0)
    f[0]=f[1]?(f[0]+1)%80:0;f[1]=Math.min(80,f[1]+1)
   }
   for(let i=0;i<3;i++){
    const v=Math.abs(i===0?m.il*m.p[1]:i===1?m.ir*m.p[2]:(m.info[2]-m.info[1])*.2)
    recent[i]=Math.max(v,recent[i]*.978)
    local[i]=Math.max(v,local[i])
    f[16+3*f[0]+i]=local[i]*22
    // Vertical scale spans -60 to 0 dB relative to a unit signal.
    f[2+i]=48000*limit(-Math.log10(Math.max(1e-5,recent[i]))/3)
    f[5+i]=Math.min(f[2+i],f[5+i]+84)
   }
  }
 }
 if(n===27){
  let open=false
  return m=>{
   const t=s.time,i=s.index,gate=m.info[2]>2
   f[0]=i;f[1]=0;f[2]=((t-1)/62.5)%1
   f[3]=Math.tanh(Math.abs(m.info[1])*.33)
   f[4]=m.info[1];f[5]=gate?1:0;f[6]=t
   if((gate&&!open)||m.hit){
    f[16+i]=t
    f[48+i]=Math.max(f[3],press(m.peak))
   }
   open=gate
  }
 }
 // The native reference is one oscillator. Compare its pitch to the
 // nearest tempered semitone. Integrate the offset only, over audio time.
 let slip=0,prior=null
 return m=>{
  const offset=m.info[0]*5-2.5,semitones=12*offset
  const key=Math.round(semitones),cents=100*(semitones-key)
  const hz=440*2**((m.note+key-69)/12)
  if(prior!==key){slip=0;prior=key}
  slip=(slip+hz*(2**(cents/1200)-1)*.001)%1
  record(cents,0,slip,hz)
  f[2]=Math.max(3,Math.min(17,Math.round(hz*.032)))
 }
}
function circuitLabel(n,str){
 const v=String(str)
 if(n===22&&v==='In')return 'In × 0.383'
 if(n===20){
  if(v==='Ringing')return 'Above −30 dB'
  if(v==='Clear')return 'Below −30 dB'
  return v.replace(/^Debt/,'Peak')
 }
 if(n===21&&v.startsWith('Shift'))return 'Tilt   '+Math.round(parseFloat(v.slice(5))*100)+'%'
 if(n===23){
  if(v==='I + III')return '(I + III) × 0.383'
  if(v==='Sum')return 'Out'
  if(v.endsWith(' ms'))return 'Null   '+Math.round(parseFloat(v)/23.75*100)+'%'
 }
 if(n===26){
  if(v==='L   1+2')return 'L   A + B'
  if(v==='R   1+2+3')return 'R   L + Δ'
  if(v.endsWith(' ms')){
   const d=Math.round(parseInt(v,10)*.06)
   return d>=60?'≤ −60 dB':d?'−'+d+' dB':'0 dB'
  }
 }
 if(n===27&&v==='Forward')return 'Output   /   2 s'
 if(n===28&&v.startsWith('Partial '))return v.slice(8)+' cycles'
 return v
}

return {circuitMeter,circuitLabel}})();
const {rhythm}=(()=>{
// D’APRÈS · Imprint · timing, memory and exchange. GPL-3.0-or-later.
const rhythmNotes={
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
 if(c.contours){const paths=c.contours(w,h,f,small);maps.set(c,{w,h,wear:f.slice(0,96),paths});return paths}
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
  for(let j=0;j<4;j++)cut(p,x,P(heights[j]),(small?9:13)*(f[85]?(.4+f[84]):1),R,small?2.4:3.65)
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
function rhythm(p,s){
 const plate=plates[s.id]
 if(!plate||!s.frame)return false
 p.c.save()
 plate(p,s)
 p.c.restore()
 return true
}

return {rhythm}})();
const {rhythmMeter,rhythmLabel}=(()=>{
// Imprint / rhythm. GPL-3.0-or-later.
// The capture clock advances once per millisecond of processed audio.
// These readers never write back to the instrument or schedule a trigger.
function rhythmMeter(n,s){
 const f=s.frame,clip=x=>Math.max(0,Math.min(1,x))
 const strength=x=>Math.sqrt(clip(x/(x+.047)))
 const audible=m=>m.peak>1e-7
 if(n===8){
  // Take a single impression on a sequencer edge, even when a gate
  // remains high. The mask includes the three original accent bits.
  let last=-1,mask0=0,phase=1,peakL=0,peakR=0,peakD=0
  function strike(i,mask){
   for(let j=0;j<3;j++){
    const k=32*j+i
    f[k]=.38*f[k]+.62*(mask&(1<<j)?(mask&(8<<j)?1:.67):0)
   }
   f[96+i]=1+mask;f[128]=(i+1)&31;f[129]=i;f[130]=i+1
   last=i
  }
  return m=>{
   const v=m.info
   const alt=s.rhythmAlt=m.mode>=2&&m.mode<=8
   if(alt){
    // The map banks replace the drum jacks. Aggregate only their
    // measured stereo output and high-frequency content.
    if(!audible(m)&&last<0)return
    peakL=Math.max(peakL,m.pl);peakR=Math.max(peakR,m.pr);peakD=Math.max(peakD,m.rough)
    if(phase>=1){
     phase-=1
     const i=(last+1)&31
     let bits=0
     for(let j=0;j<3;j++){
      const z=32*j+i,level=strength(j===0?peakL:j===1?peakR:peakD)
      f[z]=.38*f[z]+.62*level
      if(level>.01)bits|=1<<j
      if(level>.75)bits|=8<<j
     }
     f[96+i]=1+bits;f[128]=(i+1)&31;f[129]=i;f[130]=i+1
     last=i;peakL=peakR=peakD=0
    }
    phase+=Math.max(30,m.bpm)/15000
   }else if(v[1]===-1){
    if(v[3]>=0)strike(v[3]&31,v[0]&63)
   }else{
    const pos=v[3]&31,bits=+(v[0]>0)+2*(v[1]>0)+4*(v[2]>0)
    if(last!==pos||bits&~mask0)strike(pos,bits)
    mask0=bits
   }
  }
 }
 if(n===9){
  // Link two successive observed gate states. In particular no drawing
  // predicts a gate on the opposite lane before an observation arrives.
  let old=-1,at=-1,flip=0,energy=0
  return m=>{
   const alt=s.rhythmAlt=m.mode>=4&&m.mode<=7
   const t=s.time,bits=alt?+(m.a>.005)+2*(m.b>.005):+(m.info[0]>0)+2*(m.info[1]>0)
   energy=Math.max(energy,m.peak)
   if(!audible(m)&&!m.hit)return
   if(!m.hit&&t-at<(old===bits?125:16))return
   const level=strength(energy),depth=Math.round(5*level)
   for(let j=0;j<2;j++){
    if(f[1]>=2&&j===flip&&t-at<600){
     const previous=2+6*((f[0]+41-2*j)%42)
     f[previous+5]=t-f[previous]
    }
    const k=2+6*f[0]
    f[k]=t;f[k+1]=j;f[k+2]=clip(j?strength(m.b):strength(m.a))
    f[k+3]=depth;f[k+4]=(bits>>j)&1;f[k+5]=0
    f[0]=(f[0]+1)%42;f[1]=Math.min(42,f[1]+1)
   }
   old=bits;at=t;energy=0;flip^=1
  }
 }
 if(n===10){
  // Four signed oscillator taps, sampled at the end of each block.
  const count=new Uint32Array(16)
  let size=0
  return m=>{
   const v=m.info,k=+(v[0]>0)+2*(v[1]>0)+4*(v[2]>0)+8*(v[3]>0)
   if(size>0&&(m.hit||size===240)){
    for(let j=0;j<16;j++)f[j]=count[j]/size
    size=0;count.fill(0)
   }
   size++;count[k]++
   f[16+k]=Math.tanh(7*m.l)
   f[49]=k
   if(size===1||size%8===0){
    for(let j=0;j<16;j++)f[32+j]=count[j]/size
    if(!f[50]){f.set(f.subarray(32,48));f[50]=1}
   }
  }
 }
 if(n===11){
  // Eighty 5 ms peaks. The lower coordinate is the integral of the
  // captured contour, not a second oscillator or a second audio pass.
  let pos=0,peak=0
  return m=>{
   const v=(m.mode<16?Math.abs(m.info[0]):0)
   peak=Math.max(peak,m.mode<16?.74*clip(v)+.26*strength(m.peak):strength(m.peak))
   const slot=Math.floor(pos/5)
   f[160+slot]=peak
   if(!f[245]){
    f[slot]=peak
    for(let i=slot+1;i<80;i++)f[i]=peak
   }
   if((pos%5===4&&!f[245])||pos===399||pos===0){
    if(pos===399){f.set(f.subarray(160,240),0);f[245]=1}
    let sum=0
    for(let i=0;i<80;i++){
     f[80+i]=sum
     if(i<79)sum+=.06+.5*(f[i]+f[i+1])
    }
    for(let i=0;i<80;i++)f[80+i]/=sum
   }
   f[240]=400;f[241]=pos+1;f[242]=pos;f[243]=peak
   if(++pos%5===0)peak=0
   if(pos===400)pos=0
  }
 }
 if(n===12){
  let top=0
  return m=>{
   const tick=s.time-1,col=Math.floor(tick/16)%60
   const pressure=strength(m.peak)
   let total=0,centre=0
   for(let j=0;j<4;j++){
    const k=16+4*col+j
    const g=clip(Math.abs(m.info[j])*(m.mode===5||m.mode===6?.2:1))
    const contribution=g*pressure
    f[k]=tick%16?Math.max(f[k],contribution):contribution
    f[j]+=.003*(contribution*contribution-f[j])
    if(f[j]>f[top])top=j
    total+=contribution;centre+=j*contribution
   }
   f[8]=top;f[10]=total>0?centre/(3*total):0
   f[12]=col;f[13]=1
  }
 }
 if(n===13){
  // The read head tracks the strongest pair in the last two seconds.
  // A comparison of two instants, never a claim about sidechain routing.
  let hi=0
  return m=>{
   const t=s.time-1,k=Math.floor(t/17)%120
   for(let j=0;j<2;j++){
    const z=k+120*j
    const level=clip(-m.info[j+2]),p=strength(j?m.pr:m.pl)
    const current=.55*level+.45*p
    f[z]=t%17?Math.max(current,f[z]):current
    f[241+j]=1-current
   }
   if(t%17===0||t%17===16){
    hi=k
    for(let j=0;j<120;j++)if(f[j]+f[j+120]>f[hi]+f[hi+120])hi=j
   }
   f[240]=17*((k+120-hi)%120);f[243]=k
   f[244]=f[hi+120];f[245]=f[hi]
  }
 }
 if(n===14){
  let at=-500,note=-1,old=-1
  return m=>{
   const peak=strength(m.peak)
   f[84]+=(peak>f[84]?.24:.017)*(peak-f[84]);f[85]=1
   if(!audible(m))return
   const alt=s.rhythmAlt=m.mode>=6
   const base=!alt,a=Math.round(12*m.p[0]),b=Math.round(12*m.p[1]),c=Math.round(12*m.p[2])
   const code=base?a+16*b+256*c:0
   if(!m.hit&&old===code&&note===m.note&&s.time-at<125)return
   const z=20+4*f[0],prev=20+4*((f[0]+15)&15)
   if(base){
    f[z+1]=a;f[z+2]=b;f[z+3]=c
   }else{
    f[z+1]=12*strength(m.a);f[z+2]=12*strength(m.b);f[z+3]=12*strength(m.peak)
   }
   let pivot=1
   for(let j=2;j<4;j++)if(Math.abs(f[z+j]-f[prev+j])<Math.abs(f[z+pivot]-f[prev+pivot]))pivot=j
   f[z]=f[19]=pivot;f[0]=(f[0]+1)&15;f[1]=Math.min(16,f[1]+1)
   old=code;note=m.note;at=s.time
  }
 }
 if(n===15){
  // Two scope traces on one time axis, with a moving zero crossing.
  let last=-1
  return m=>{
   const n=f[240]
   if(n===40){
    f.copyWithin(0,1,40);f.copyWithin(40,41,80);f.copyWithin(80,81,120)
   }
   const j=Math.min(n,39),left=Math.tanh(6*m.l),right=Math.tanh(6*m.r)
   f[j]=left;f[40+j]=right;f[80+j]=.5*(right-left)
   f[240]=j+1
   if(m.z>0)last=s.time
   f[241]=last<0?1:clip((j-s.time+last)/Math.max(1,j))
   f[244]=j+1
  }
 }
 if(n===16){
  // Compare the order of the four measured outputs every 16 ms.
  // Each adjacent transposition updates the permutation in the plate.
  const order=[0,1,2,3],values=new Float32Array(4)
  f[1]=1;f[2]=2;f[3]=3
  let initialized=false,previous=0
  return m=>{
   if((s.time-1)%16)return
   if(s.rhythmAlt=m.mode>=4&&m.mode<15){
    values[0]=m.l;values[1]=m.r;values[2]=-m.l;values[3]=-m.r
   }else for(let i=0;i<4;i++)values[i]=m.info[i]
   for(let i=1;i<4;i++){
    let j=i
    while(j>0&&values[order[j]]>values[order[j-1]]){
     const a=order[j-1],b=order[j]
     if(initialized){
      const z=16+3*f[4]
      f[z]=a;f[z+1]=b;f[z+2]=s.time-previous
      f[4]=(f[4]+1)%80;f[5]=Math.min(80,f[5]+1)
      previous=s.time
     }
     order[j-1]=b;order[j]=a;j--
    }
   }
   for(let j=0;j<4;j++)f[order[j]]=j
   initialized=true
  }
 }
 if(n===18){
  const prior=[null,null,null],drum=[0,0,0],levels=[0,0,0]
  let last=-125
  return m=>{
   const alt=s.rhythmAlt=m.mode>=4
   if(alt){
    levels[0]=Math.max(levels[0],m.a);levels[1]=Math.max(levels[1],m.b);levels[2]=Math.max(levels[2],m.rough)
    if(s.time-last<125&&!m.hit)return
    last=s.time
   }
   for(let j=0;j<3;j++){
    const v=alt?2*strength(levels[j]):m.voltages[j],change=prior[j]!==v
    levels[j]=0
    const attack=alt||m.info[j]>drum[j]+.01
    drum[j]=m.info[j]
    if(!change&&!attack)continue
    const z=68+6*f[64],x=2*clip(v*.5)
    f[z]=j;f[z+1]=x;f[z+2]=prior[j]===null||!change?-1:j
    f[z+3]=prior[j]===null?x:2*clip(prior[j]*.5)
    f[z+4]=j;f[z+5]=.5*Math.abs(f[z+3]-x)
    f[64]=(f[64]+1)%30;f[65]=Math.min(30,f[65]+1)
    if(prior[j]===null)f[66]++
    prior[j]=v
   }
  }
 }
}
function rhythmLabel(n,str,s){
 const t=String(str)
 const alt=s&&s.rhythmAlt
 if(n===8){
  if(t.startsWith('Shift'))return 'Step   '+t.split('+').pop()
  return alt?'L   /   R   /   Edge':s?t:'I   /   II   /   III'
 }
 if(n===9)return t==='Toss'?(alt?'L   /   R':'I   /   II'):t==='Reply'?'2 s':t
 if(n===10&&t.startsWith('Bit shift'))return '16 states'
 if(n===11)return t==='Recorded'?'400 ms':t==='Return'?'Area':t
 if(n===12&&t.startsWith('Seat'))return t.replace('Seat','Lead')
 if(n===13&&t.endsWith(' ms'))return 'Peak   /   '+t
 if(n===14)return t==='24 st'?(alt?'L   /   R   /   Peak':'Intervals'):t.startsWith('Pivot')?t.replace('Pivot','Common'):t
 if(n===15&&t.startsWith('Reverse'))return 'L   /   R     '+t.split('   ').pop()+' ms'
 if(n===16){
  if(t==='Swaps')return 'Rank'
  if(!alt&&['+L','+R','−L','−R'].includes(t))return ['I','II','III','IV'][['+L','+R','−L','−R'].indexOf(t)]
 }
 if(n===18&&t.endsWith(' stored'))return alt?'L   /   R   /   Edge':s?'0–2 V':'Reflection'
 return t
}

return {rhythmMeter,rhythmLabel}})();
const {first}=(()=>{
// D’APRÈS / Imprint. GPL-3.0-or-later. Generated by print-cache.mjs.
const first={"plaits":{"time":1220,"index":19,"frame":[0.04275428131222725,0.2151108980178833,-0.007178345695137978,0.05798051506280899,-0.02867414429783821,0.025510352104902267,0.45918697118759155,0.7721189260482788,0.4509164094924927,-0.02862018160521984,0.016991205513477325,-0.02150028385221958,0.11489731818437576,0.4839789569377899,0.24877968430519104,0.09102338552474976,0.05134331434965134,0.13138718903064728,0.18843701481819153,0.19584329426288605,0.20530328154563904,0.17635434865951538,0.10803713649511337,0.14589332044124603,0.19450607895851135,0.22548556327819824,0.18936505913734436,0.20367871224880219,0.16254648566246033,0.051838669925928116,0.03873174265027046,-0.037231042981147766,31,4,9,11,2,10,5,30,0,16,29,3,15,22,12,17,23,28,21,18,26,24,19,27,20,1,25,14,8,6,13,7,0.07176271826028824,0.023421278223395348,0.03094344586133957,0.0003108526871073991,-0.00748680392280221,0.005232676863670349,0.040895555168390274,0.017955616116523743,0.02982821688055992,0.00947324838489294,0.06332484632730484,0.07797429710626602,0.03412676602602005,0.061176691204309464,0.06352788954973221,0.02281900681555271,0.01284712553024292,0.033037785440683365,0.04767903685569763,0.04960159212350845,0.05206574499607086,0.04455437511205673,0.0271151103079319,0.03673546388745308,0.049254048615694046,0.05735701695084572,0.047919631004333496,0.05164187774062157,0.04100029543042183,0.012971295043826103,0.009687782265245914,-0.009312065318226814,14,14,21,0.5799999833106995,32,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.5934411883354187,0.57948237657547,0.5897043943405151,0.6003842353820801,0.6097341179847717,0.6051574945449829,0.6149186491966248,0.664900541305542,0.6440503597259521,0.6484875679016113,0.7160959839820862,0.49818140268325806,0.5368577837944031,0.4901926815509796,0.505940854549408,0.49189671874046326,0.5102846026420593,0.6038272380828857,0.6733771562576294,0.6070911884307861,0.5088793039321899,0.5186013579368591,0.5122992992401123,0.5505252480506897,0.6329663395881653,0.5855639576911926,0.5572171807289124,0.5530911684036255,0.5747298002243042,0.5907145142555237,0.5957738161087036,0.5980295538902283],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":12,"history":null,"cursor":0},"braids":{"time":2640,"index":10,"frame":[11,21,38,32,26,25,3,24,17,30,14,28,0,0,0,0,0,0,0.5468006134033203,0.6323874592781067,0.9623460173606873,0.8830886483192444,0.8644692301750183,0,0,0,0,0,0,0,1,1,1,1,1,0,7,0.7030228972434998,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,0.5719203352928162,0.5438522100448608,0.5384631752967834,0.5597460269927979,0.5327197909355164,0.5597860813140869,0.5435191988945007,0.5306291580200195,0.5684860348701477,0.5215107798576355,0.571783185005188,0.5264214277267456,0.5379717350006104,0.5605636835098267,0.5278035998344421,0.5635507106781006,0.5352503061294556,0.5373663306236267,0.8863843679428101,0.59900963306427,0.5966533422470093,0.5939807891845703,0.5829187631607056,0.6024413108825684,0.5921288728713989,0.5850505232810974,0.5820333957672119,0.5769630670547485,0.5797961950302124,0.5779203772544861,0.5729023814201355,0.5699589848518372,0.5738562345504761,0.5613247752189636,0.5642848610877991,0.5616796016693115,0.976067304611206,0.9602818489074707,0.9497560262680054,0.9349449276924133,0.9240507483482361,0.9772156476974487,0.9890403747558594,0.9712855219841003,0.9650293588638306,0.9667126536369324,0.9712458252906799,0.9624383449554443,0.9546096920967102,0.9476411938667297,0.9424293041229248,0.9492200613021851,0.9814569354057312,0.9816374182701111,0.753375768661499,0.8941813111305237,0.9280221462249756,0.9250096678733826,0.9381413459777832,0.9378578066825867,0.9247910380363464,0.9092686176300049,0.9055521488189697,0.8892577290534973,0.8790066242218018,0.8941477537155151,0.8684468269348145,0.8719603419303894,0.8391377925872803,0.862563967704773,0.8470692038536072,0.8626573085784912,0.7618187665939331,0.9252881407737732,0.8963968753814697,0.8896335959434509,0.8796504139900208,0.9125829935073853,0.8716601133346558,0.8198577761650085,0.9024463295936584,0.8581607937812805,0.881691038608551,0.9039880037307739,0.8114175200462341,0.9104548096656799,0.9110274314880371,0.8781734108924866,0.9130624532699585,0.8832595348358154,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,-1,0,0],"ink":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.4647805094718933,0.4647805094718933,0.4647805094718933,1,1,1,0.8179941177368164,0.8179941177368164,0.7506253719329834,0.7506253719329834,0.7506253719329834,0.7347988486289978,0.7347988486289978,0.7347988486289978,0,0],"trace":[0.9666417837142944,0.8227146863937378,0.8087186217308044,0.7936640977859497,0.8355005979537964,0.8947528600692749,0.7969266176223755,0.8086479306221008,1,0.8818007707595825,0.8079048991203308,0.784977912902832,0.8156455159187317,0.8959624171257019,0.8679723739624023,0.8860888481140137,0.9405085444450378,0.7919856905937195,0.8452177047729492,0.8015367388725281,0.8270754814147949,0.7680052518844604,0.8155133128166199,0.7819815874099731,0.7898474335670471,0.7574507594108582,0.7852874398231506,0.8006814122200012,0.7771245241165161,0.8143700957298279,0.7937706708908081,0.8368977308273315],"value":25,"history":null,"cursor":0},"elements":{"time":1090,"index":17,"frame":[0.17178773880004883,0.16747364401817322,0.1370794177055359,0.1627545803785324,0.15748679637908936,0.15161152184009552,0.15551140904426575,0.14776825904846191,0.15018358826637268,0.13874982297420502,0.15106061100959778,0.13491928577423096,0.1297118365764618,0.1381947547197342,0.13831108808517456,0.13081854581832886,0.12929701805114746,0.1384703367948532,0.13172830641269684,0.12929978966712952,0.1337817907333374,0.1219555139541626,0.12190919369459152,0.12161096930503845,0.14129827916622162,0.11418021470308304,0.12497036159038544,0.1181856021285057,0.11209075152873993,0.09402984380722046,0.10691594332456589,0.1069604679942131,0.12200435996055603,0.10519836097955704,0.10714740306138992,0.10498132556676865,0.11564716696739197,0.10700400918722153,0.11905579268932343,0.08864591270685196,0.10957837849855423,0.0945349931716919,0.09885025024414062,0.09629539400339127,0.09869846701622009,0.07978032529354095,0.08699323236942291,0.07411091774702072,0.06684371083974838,0.06038942188024521,0.05572968348860741,0.05656621977686882,0.06117290258407593,0.061934176832437515,0.06044276803731918,0.0533689484000206,0.06086850166320801,0.0578959695994854,0.038598909974098206,0.05305251479148865,0.049501556903123856,0.03839258849620819,0.044060058891773224,0.04386196285486221,0.03044905886054039,0.03879803419113159,0.03242933005094528,0.026243122294545174,0.02261238545179367,0.023495523259043694,0.01985948719084263,0.017119647935032845,0.018919914960861206,0.01873650588095188,0.01993212103843689,0.015114502049982548,0.01796329952776432,0.015274856239557266,0.016853565350174904,0.015035504475235939,0.014066612347960472,0.012720650993287563,0.012082304805517197,0.012185761705040932,0.012085504829883575,0.009335808455944061,0.011102321557700634,0.010664347559213638,0.0076225693337619305,0.010492517612874508,0.011394170112907887,0.0068974969908595085,0.010253649204969406,0.00905981007963419,0.008551698178052902,0.007307672873139381,0.008459779433906078,0.008244376629590988,0.004932309966534376,0.007914314977824688,0.007655153516680002,0.005229811649769545,0.006899941246956587,0.0061531574465334415,0.004341514315456152,0.005398061126470566,0.0047913785092532635,0.004101031459867954,0.0038321265019476414,0.0034341050777584314,0.0033996235579252243,0.0030331634916365147,0.0029077164363116026,0.002696250332519412,0.0022645266726613045,0.002393870148807764,0.0021476726979017258,0.0020130514167249203,0.0019378812285140157,0.002032301854342222,0.17178875207901,0.16747039556503296,0.13702155649662018,0.16276222467422485,0.15749861299991608,0.1515219807624817,0.15561546385288239,0.1478465050458908,0.14943927526474,0.13838663697242737,0.15058448910713196,0.13376988470554352,0.13009892404079437,0.13723944127559662,0.1375981718301773,0.13046769797801971,0.12756527960300446,0.13822658360004425,0.13318830728530884,0.12830984592437744,0.13192814588546753,0.12336699664592743,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,24000,4320,22016,13593,5451.83984375,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.5166305899620056,0.48024782538414,0.406862735748291,0.3066282868385315,0.139712393283844,0.06934303790330887,0.030157241970300674,0.012106326408684254,0.516605019569397,0.48886555433273315,0.9426549077033997,0.9717221260070801,0.17757931351661682,0.08507516980171204,0.0337044782936573,0.012284905649721622,0.5166130065917969,0.47742557525634766,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":283,"history":null,"cursor":0},"clouds":{"time":3190,"index":19,"frame":[0.22023773193359375,0.25664710998535156,0.3157691955566406,0.3923320770263672,0.5437908172607422,0.25243568420410156,0.11046218872070312,0.11059761047363281,0.11181640625,0.11687660217285156,0.1256389617919922,0.1279754638671875,0.14275169372558594,0.15180015563964844,0.16637802124023438,0.19542694091796875,0.23578262329101562,0.2793750762939453,0.3358268737792969,0.42777061462402344,0.5641059875488281,0.10441780090332031,0.11033248901367188,0.111083984375,0.11141586303710938,0.1140289306640625,0.12452507019042969,0.13538360595703125,0.13861083984375,0.15754127502441406,0.17505264282226562,0.20438003540039062,0.6479966044425964,0.5831969380378723,0.19881439208984375,0.20619964599609375,0.2151641845703125,0.260772705078125,0.249603271484375,0.24428558349609375,0.259674072265625,0.2730255126953125,0.286773681640625,0.32715606689453125,0.3160400390625,0.33310699462890625,0.35828399658203125,0.3798065185546875,0.39928436279296875,0.43195343017578125,0.46335601806640625,0.5212020874023438,0.5611724853515625,0.6294326782226562,0.6904525756835938,0.10462188720703125,0.10703277587890625,0.107635498046875,0.107757568359375,0.106903076171875,0.12009429931640625,0.10709381103515625,0.109954833984375,0.1105194091796875,0.1097259521484375,0.11219024658203125,0.110107421875,0.11074066162109375,0.1138458251953125,0.11257171630859375,0.1131744384765625,0.1199798583984375,0.1154937744140625,0.11885833740234375,0.12017059326171875,0.118865966796875,0.1271820068359375,0.1363372802734375,0.12413787841796875,0.12827301025390625,0.13014984130859375,0.12934112548828125,0.142578125,0.1476593017578125,0.137939453125,0.14282989501953125,0.145904541015625,0.14597320556640625,0.16016387939453125,0.15515899658203125,0.15948486328125,0.1660003662109375,0.16707611083984375,0.17295074462890625,0.19542694091796875,0.18746185302734375,0.19603729248046875,0.20278167724609375,0.206787109375,0.247711181640625,0.24762725830078125,0.24100494384765625,0.2520751953125,0.26389312744140625,0.2724151611328125,0.3291168212890625,0.3123626708984375,0.32470703125,0.34381103515625,0.3624267578125,0.37751007080078125,0.42236328125,0.4417266845703125,0.469482421875,0.513916015625,0.5430450439453125,0.68963623046875,0.50982666015625,0.1040496826171875,0.1041717529296875,0.10388946533203125,0.105560302734375,0.12409210205078125,0.1055450439453125,0.10569000244140625,0.1060028076171875,0.10646820068359375,0.11090087890625,0.118743896484375,0.10822296142578125,0.1089019775390625,0.1096954345703125,0.11041259765625,0.1166534423828125,0.112396240234375,0.1133575439453125,0.11456298828125,0.1157989501953125,0.1183013916015625,0.1367950439453125,0.12033843994140625,0.1226654052734375,0.12453460693359375,0.126556396484375,0.1390228271484375,0.15142059326171875,0.13326263427734375,0.1373291015625,0.14019775390625,0.14365386962890625,0.162841796875,0.1537017822265625,0.15362548828125,0.15999603271484375,0.16493988037109375,0.17009735107421875,0.1854248046875,0.17974853515625,0.189422607421875,0.19637298583984375,0.2040863037109375,0.22763824462890625,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.44663962721824646,0.20237161219120026,0.20224033296108246,0.821976363658905,1,0.6956473588943481,0.5706323385238647,0.3884502947330475,0.40362346172332764,0.4706016778945923,0.44252005219459534,0.6324496865272522,0.718414306640625,0.6817241907119751,0.570533812046051,0.582251787185669,0.5189917087554932,0.4732063412666321,0.5610191822052002,0.6960710883140564,0.9079449772834778,0.2778661549091339,0.44595614075660706,0.5544286370277405,0.484965980052948,0.4657353162765503,0.16557112336158752,0.6780877709388733,0.8413703441619873,0.41163015365600586,0.36745768785476685,0.5953760743141174],"trace":[0.35213518142700195,0.013911320827901363,0.0019503512885421515,0.725396990776062,0.8516637682914734,0.6604747176170349,0.6370696425437927,0.3537159264087677,0.3759518563747406,0.4734900891780853,0.42060330510139465,0.7048924565315247,0.8109443187713623,0.7441468834877014,0.5663285851478577,0.5553135275840759,0.43943163752555847,0.35571742057800293,0.4393879771232605,0.5599915981292725,0.7418609857559204,0.1867116540670395,0.44341516494750977,0.6109336018562317,0.5026297569274902,0.4695013165473938,0.0013569641159847379,0.7622440457344055,1,0.3456870913505554,0.27020007371902466,0.5656347274780273],"value":58,"history":null,"cursor":0},"beads":{"time":4280,"index":4,"frame":[0.8986085057258606,0.673999547958374,0.7560304999351501,-1,0.7755617499351501,-1,-1,-1,-1,-1,-1,-1,-1,-1,0.9376710057258606,-1,-1,-1,-1,-1,0.8790772557258606,0.6935304999351501,0.9181397557258606,-1,0.9806397557258606,-1,-1,0.7950929999351501,-1,0.8146242499351501,0.8595460057258606,-1,10,10,12,13,0,0,0,0,1,1,1,0,0,1,3,6,7,10,12,13,14,12,10,9,9,8,9,11,12,12,10,10,14,2,14,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[1,1,1,1,1,0,0,0,0.10000000149011612,0.10000000149011612,0.10000000149011612,0,0,0.10000000149011612,0.30000001192092896,0.6000000238418579,0.699999988079071,1,1,1,1,1,1,0.8999999761581421,0.8999999761581421,0.800000011920929,0.8999999761581421,1,1,1,1,1],"trace":[0.5354732871055603,0.910743772983551,1,0.7401354312896729,0.6560076475143433,0.5422289371490479,0.4968101382255554,0.6018630862236023,0.49122074246406555,0.9231723546981812,0.7295762300491333,0.7561514973640442,0.47441500425338745,0.5315225720405579,0.4330531358718872,0.4720340371131897,0.5274917483329773,0.61555415391922,0.7535423636436462,0.7509378790855408,0.6359555721282959,0.5228267312049866,0.529676079750061,0.5780551433563232,0.5134137868881226,0.8116235733032227,0.8407451510429382,0.6155996918678284,0.650489091873169,0.5465903282165527,0.47293004393577576,0.5510749220848083],"value":12,"history":null,"cursor":0},"warps":{"time":1120,"index":17,"frame":[1,1,0,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,0,1,1,0,1,0,1,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,36,3,4,2,107,3,2,12,3,6,2,4,3,109,132,2,2,107,2,4,3,4,2,25,48,109,3,25,3,246,107,6,3,2,2,2,24,162,275,117,191,273,118,2,190,273,118,190,275,118,190,274,118,191,273,119,190,274,118,62,115,191,276,116,191,275,116,191,276,116,191,275,117,190,276,116,191,275,117,190,275,118,190,275,117,191,274,118,190,275,117,129,12,48,3,9,14,3,2,3,4,100,4,129,4,4,104,5,3,4,2,6,2,5,7,2,2,2,3,2,60,120,24000,15014,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.8270540833473206,0.7232275009155273,0.7220197916030884,0.23749865591526031,0.029863186180591583,0.7102503180503845,0.6932692527770996,0.0532275065779686,0.7670894265174866,0.7272302508354187,0.010550896637141705,0.06041130796074867,0.20045003294944763,0.02080252766609192,0.032378725707530975,0.7009179592132568,0.7295698523521423,0.7409988641738892,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":61,"history":null,"cursor":0},"peaks":{"time":1230,"index":19,"frame":[51.28243637084961,25.11046600341797,20.37000846862793,9.581493377685547,6.412703514099121,3.601682662963867,2.7883028984069824,1.7290095090866089,2.3686397075653076,1.0860363245010376,0.9546322226524353,0.40232959389686584,0.4503161609172821,0.23750366270542145,0.20607571303844452,0.12962502241134644,0.17985735833644867,0.14252065122127533,0.06155413016676903,0.06212327629327774,0.026192039251327515,0.022520940750837326,0.01385833416134119,0.00994268711656332,0.012841379269957542,0.005413834936916828,0.005327275022864342,0.0023638620041310787,0.0025094279553741217,0.0012998637976124883,0.0009716967470012605,0.0008173697278834879,4,0.6800000071525574,7.444734573364258,14.889469146728516,29.97844886779785,52.899898529052734,0,0,287,304,318,330,0,0,1,1,1,0,0,0,229,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":3,"history":null,"cursor":0},"grids":{"time":2050,"index":0,"frame":[0.8555999994277954,0,0,0,0,0,0,0,0.4153999984264374,0,0.4153999984264374,0,0,0,0,0,0.6200000047683716,0,0,0,0.4153999984264374,0,0,0,0,0,0,0,0,0,0,0,0.15785199403762817,0,0,0,0,0,0,0,0.6200000047683716,0,0,0,0,0,0,0,0,0,0.4153999984264374,0,0,0,0,0,0.6200000047683716,0,0.4153999984264374,0,0.4153999984264374,0,0.4153999984264374,0,0.6510000228881836,0,0.4153999984264374,0,0.6200000047683716,0,0,0,0.4153999984264374,0,0.4153999984264374,0,0.6200000047683716,0,0.4153999984264374,0,0.4153999984264374,0,0.4153999984264374,0,0.4153999984264374,0,0,0,0.4153999984264374,0,0.4153999984264374,0,0.4153999984264374,0,0.4153999984264374,0,14,1,5,1,37,1,1,1,24,1,6,1,37,1,5,1,14,1,7,1,6,1,1,1,23,1,7,1,7,1,7,1,1,22,11,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.8555999994277954,0,0.4153999984264374,0,0.6200000047683716,0,0,0,0.6200000047683716,0,0.4153999984264374,0,0.6200000047683716,0,0.4153999984264374,0,0.6200000047683716,0,0.4153999984264374,0,0.4153999984264374,0,0,0,0.6200000047683716,0,0.4153999984264374,0,0.4153999984264374,0,0.4153999984264374,0],"trace":[0.8775286674499512,0.42958930134773254,0.5167719721794128,0.10196927934885025,0.5999152064323425,0.024734171107411385,0.5069172382354736,0.006074889097362757,1,0.4665735960006714,0.5207022428512573,0.12170170247554779,0.7892942428588867,0.3683243989944458,0.742320716381073,0.3673182725906372,0.8706133961677551,0.41966763138771057,0.209981307387352,0.10704709589481354,0.9499767422676086,0.47261443734169006,0.7270458340644836,0.37590742111206055,0.8336125016212463,0.40440699458122253,0.6924988627433777,0.3443639576435089,0.735502302646637,0.34915265440940857,0.7023411989212036,0.35179945826530457],"value":0,"history":null,"cursor":0},"branches":{"time":1880,"index":30,"frame":[14,14,0,0,0.2631680369377136,5,0,340,0,1,0.2940728962421417,5,0,276,276,0,0.5019627213478088,4,1,0,340,1,0.6959271430969238,4,0,251,500,0,0.2713848650455475,5,1,0,500,1,0.3386290967464447,5,0,299,591,0,0.2636728882789612,3,1,0,799,0,0.6655271053314209,4,1,0,1000,0,0.24966366589069366,5,1,0,1000,1,0.2778840661048889,5,0,267,1267,0,0.42079243063926697,4,1,0,1500,0,0.2601383328437805,5,0,280,1500,1,0.35897910594940186,5,1,0,1780,1,0.2863980531692505,4,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.03999999910593033,0.03999999910593033,0.03999999910593033,0.03999999910593033,0.4339102506637573,0.10710307955741882,0.025846604257822037,0.019999999552965164,0.24132423102855682,0.4643012285232544,0.1120474562048912,0.027656899765133858,0.7291220426559448,0.17997044324874878,0.043431300669908524,0.010720230638980865,0.24132423102855682,0.05956655368208885,0.019999999552965164,0.019999999552965164,0.3541606366634369,0.08741821348667145,0.021096181124448776,0.005207207053899765,0.24132423102855682,0.05956655368208885,0.019999999552965164,0.019999999552965164,0.4748973846435547,0.11722010374069214,0.1047133281826973,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":0,"history":null,"cursor":0},"edges":{"time":1120,"index":17,"frame":[0.18470832705497742,0.12133333086967468,0.07112500071525574,0.005541666876524687,0,0.02133333310484886,0,0.10487499833106995,0.17262500524520874,0.045916665345430374,0.07333333045244217,0.0767500028014183,0,0.1224583312869072,0,0,-0.40160009264945984,0.029935158789157867,-0.48591315746307373,0.1411948800086975,-0.5268174409866333,0.2236754596233368,-0.4310261309146881,0.22670777142047882,-0.18740297853946686,0.36993318796157837,-0.18524077534675598,0.402005672454834,-0.14365224540233612,0.38725534081459045,-0.04786095395684242,0.7183998227119446,0.17499999701976776,0.10347222536802292,0.07309027761220932,0.02239583246409893,0,0.04461805522441864,0,0.0842013880610466,0.18107639253139496,0.03871527686715126,0.06822916865348816,0.08489583432674408,0,0.12430555373430252,0,0,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.7388333082199097,0.48533332347869873,0.28450000286102295,0.022166667506098747,0,0.08533333241939545,0,0.4194999933242798,0.690500020980835,0.1836666613817215,0.2933333218097687,0.3070000112056732,0,0.4898333251476288,0,0,0.29919999837875366,0.5149776935577393,0.2570416331291199,0.5706110596656799,0.23658666014671326,0.6118485331535339,0.2844800055027008,0.6133601665496826,0.4062933325767517,0.6849725246429443,0.4073706567287445,0.7010063529014587,0.42816001176834106,0.6936291456222534,0.4760533273220062,0.8592000007629395],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":18,"history":null,"cursor":0},"stages":{"time":1220,"index":19,"frame":[0.0004029383708257228,0.007965781725943089,0.018690140917897224,0.0307163018733263,0.047174785286188126,0.07711620628833771,0.12212131917476654,0.21743173897266388,0.7056690454483032,0.9327713251113892,0.850106954574585,0.7678765654563904,0.6715742945671082,0.5893438458442688,0.5066484808921814,0.41034623980522156,0.3281158208847046,0.4310200810432434,0.558379590511322,0.6198121905326843,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6177974939346313,0.6121253967285156,0.6059263348579407,0.5978675484657288,0.5901807546615601,0.5815640687942505,0.5702198147773743,0.5591544508934021,0.5464774370193481,0.5293680429458618,0.5120106935501099,0.49167779088020325,0.46269723773002625,0.4318259656429291,0.39351582527160645,0.33446985483169556,0.265474408864975,0.16765335202217102,0.00003099525929428637,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.0009369368199259043,0.006560379173606634,0.01313490979373455,0.018795352429151535,0.024507762864232063,0.03132639080286026,0.037471599876880646,0.04460514336824417,0.061543285846710205,0.10866329818964005,0.14865978062152863,0.1792193204164505,0.20876723527908325,0.22829210758209229,0.24388156831264496,0.25849249958992004,0.26843777298927307,0.2783741354942322,0.29526105523109436,0.31303465366363525,0.33350953459739685,0.3615032732486725,0.38549789786338806,0.4074583351612091,0.4326041638851166,0.45342132449150085,0.47276571393013,0.4953341484069824,0.5136591196060181,0.5317900776863098,0.5497633218765259,0.5705894827842712,0.5881190299987793,0.6056125164031982,0.625618577003479,0.6421080827713013,0.6579373478889465,0.6757681369781494,0.6896256804466248,0.702890932559967,0.7240503430366516,0.7445619106292725,0.7628271579742432,0.7787529826164246,0.789775013923645,0.7980517745018005,0.8051174879074097,0.8107391595840454,0.8163607716560364,0.8229192495346069,0.8285408616065979,0.8341625332832336,0.8397841453552246,0.8463426232337952,0.8519642353057861,0.8575859069824219,0.8641443848609924,0.8697659969329834,0.8753876090049744,0.8819462060928345,0.8875677585601807,0.8931893706321716,0.8997479677200317,0.9053695797920227,0.9109911322593689,0.917549729347229,0.92317134141922,0.9287929534912109,0.9353514909744263,0.9409731030464172,0.9465947151184082,0.9522163271903992,0.9587748646736145,0.9643964767456055,0.9700180888175964,0.9765766263008118,0.9821982383728027,0.9878198504447937,0.994378387928009,1,0.00815175287425518,0.016365496441721916,0.025850046426057816,0.03775222599506378,0.05656634643673897,0.07999876141548157,0.11660416424274445,0.18138425052165985,0.3748566806316376,0.9864241480827332,0.903759777545929,0.8215293288230896,0.7252270579338074,0.6425317525863647,0.5603013038635254,0.4776369333267212,0.3817686140537262,0.30217278003692627,0.4786907732486725,0.5722654461860657,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.6198741793632507,0.614047110080719,0.6080030202865601,0.6014010310173035,0.5940551161766052,0.5845085978507996,0.5752410292625427,0.5648266077041626,0.5629048943519592,0.5370238423347473,0.5210303068161011,0.5022161602973938,0.4799925982952118,0.44806745648384094,0.4138796925544739,0.3703933358192444,0.3139199912548065,0.2211201786994934,0.10188141465187073,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,500,220,194,0.37292537093162537,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.0814400464296341,0.1686761975288391,0.30400151014328003,0.2399342954158783,0,0,0,0,0.4320894181728363,0.43905502557754517,0.48183879256248474,0.43188920617103577,0.19278086721897125,0.15933284163475037,0.2871103584766388,0.000445121550001204,0.4932120740413666,0.4129512310028076,0.4804576337337494,0.4679151177406311,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":80,"history":null,"cursor":0},"frames":{"time":1330,"index":21,"frame":[0.0440097376704216,0.18237537145614624,0.24892207980155945,0.08606096357107162,0.20662130415439606,0.4701497554779053,0.027887580916285515,5.975559957960286e-8,0,0.15332038700580597,0.18217922747135162,0.7526132464408875,23,0.5799999833106995,0,0,5.975559957960286e-8,0.8237021565437317,0.13668757677078247,0.0008112085051834583,0.09352582693099976,0.6209943294525146,0.04509769007563591,5.975559957960286e-8,0.19976823031902313,0.4781460464000702,0.02872290275990963,5.975559957960286e-8,0.05338233336806297,0.7077032923698425,0.05521361902356148,5.975559957960286e-8,5.975559957960286e-8,0.757091760635376,0.15775597095489502,0.0016265269368886948,5.975559957960286e-8,0.18595075607299805,0.49246808886528015,0.03034118562936783,0.000014469334018940572,5.975559957960286e-8,0.9791395664215088,0.09837949275970459,0.014085603877902031,5.975559957960286e-8,0.37600088119506836,0.3313266336917877,0.03652583435177803,5.975559957960286e-8,0.14078181982040405,0.5472114682197571,0.04180178791284561,5.975559957960286e-8,0.11024115234613419,0.5928513407707214,0.03714706376194954,5.975559957960286e-8,0.13726508617401123,0.551845371723175,0.028481723740696907,5.975559957960286e-8,0.20231106877326965,0.4741310477256775,0.0179878119379282,5.975559957960286e-8,0.3163110911846161,0.37284356355667114,0.008245709352195263,5.975559957960286e-8,0.49663835763931274,0.2616470158100128,0.0016060826601460576,5.975559957960286e-8,0.757091760635376,0.15709222853183746,5.975559957960286e-8,0.002959884935989976,0.9269163012504578,0.0834626853466034,5.975559957960286e-8,0.06399323791265488,0.6813518404960632,0.05226875841617584,5.975559957960286e-8,0.21102336049079895,0.4642404019832611,0.02742120437324047,5.975559957960286e-8,0.4488428235054016,0.28707772493362427,0.010310393758118153,5.975559957960286e-8,0.7699683904647827,0.15381522476673126,0.0014515160582959652,0.00586017407476902,0.8999594449996948,0.0796801969408989,5.975559957960286e-8,0.06991765648126602,0.6671385765075684,0.05074865370988846,5.975559957960286e-8,0.18831776082515717,0.4883328974246979,0.029959822073578835,5.975559957960286e-8,0.20662130415439606,0.4701497554779053,0.027887580916285515,5.975559957960286e-8,0.5659835934638977,0.22862361371517181,0.005786514841020107,5.975559957960286e-8,0.655981719493866,0.19232983887195587,0.0034305418375879526,5.975559957960286e-8,0.7017606496810913,0.17603296041488647,0.002511091297492385,5.975559957960286e-8,0.6288989782333374,0.20231106877326965,0.004043664317578077,5.975559957960286e-8,0.34269285202026367,0.3529576361179352,0.01618829369544983,5.975559957960286e-8,0.06372400373220444,0.6813518404960632,0.05226875841617584,5.975559957960286e-8,5.975559957960286e-8,0.7106934189796448,0.17236079275608063,0.0023275716230273247,5.975559957960286e-8,0.5335420966148376,0.24354951083660126,0.00682070292532444,5.975559957960286e-8,0.5115143656730652,0.25511103868484497,0.007675376255065203,5.975559957960286e-8,0.4721362292766571,0.27406758069992065,0.00923989899456501,5.975559957960286e-8,0.42311573028564453,0.3019760549068451,0.011553527787327766,5.975559957960286e-8,0.3666083514690399,0.3369617760181427,0.014630365185439587,5.975559957960286e-8,0.3084096610546112,0.3791848421096802,0.018526604399085045,5.975559957960286e-8,0.25190451741218567,0.42490342259407043,0.023263460025191307,5.975559957960286e-8,0.19976823031902313,0.4781460464000702,0.02872290275990963,5.975559957960286e-8,0.15316805243492126,0.5312973260879517,0.03472379222512245,5.975559957960286e-8,0.11450473964214325,0.587873101234436,0.040929775685071945,5.975559957960286e-8,0.0834626853466034,0.6395952701568604,0.04723850637674332,5.975559957960286e-8,0.06032521650195122,0.6900248527526855,0.05338233336806297,5.975559957960286e-8,0.04397115483880043,0.731981098651886,0.058570828288793564,5.975559957960286e-8,0.03357210010290146,0.7635029554367065,0.062394678592681885,5.975559957960286e-8,0.028242558240890503,0.7830638885498047,0.06480781733989716,5.975559957960286e-8,0.02606835402548313,0.7896950244903564,0.06591005623340607,5.975559957960286e-8,0.013447251170873642,0.8483748435974121,0.07292857766151428,5.975559957960286e-8,0.000886309368070215,0.9627648591995239,0.0881650447845459,0.0006853135419078171,5.975559957960286e-8,0.8377115726470947,0.13327310979366302,0.004362490493804216,5.975559957960286e-8,0.6157798767089844,0.20749428868293762,0.011456509120762348,5.975559957960286e-8,0.42490342259407043,0.30070555210113525,0.02102462761104107,5.975559957960286e-8,0.27638840675354004,0.403940349817276,0.03124999813735485,5.975559957960286e-8,0.17827367782592773,0.5008439421653748,0.03923995420336723,5.975559957960286e-8,0.12405496090650558,0.5707764029502869,0.04215576499700546,5.975559957960286e-8,0.10839754343032837,0.5953561067581177,0.030086403712630272,5.975559957960286e-8,0.18831776082515717,0.4903961718082428,0.009009085595607758,5.975559957960286e-8,0.4781460464000702,0.27176618576049805,5.975559957960286e-8,0.0028376842383295298,0.9308326244354248,0.0838153213262558,5.975559957960286e-8,0.22575001418590546,0.4507392346858978,0.02584945596754551],"ink":[0.22864677011966705,0.5179372429847717,0.6036626696586609,0.48961973190307617,0.3016281723976135,0.12964574992656708,0.05403526872396469,0.42195767164230347,0.45291298627853394,0.5191300511360168,0.5850100517272949,0.6122677326202393,0.7301331162452698,0.876836895942688,0.6974887847900391,0.17454984784126282,0.5888745188713074,0.886969268321991,0.7523787021636963,0.5049982666969299,0.2416432499885559,0.18217922747135162,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":1,"history":null,"cursor":0},"streams":{"time":1900,"index":30,"frame":[1,1,1,1,1,1,1,0.8985773921012878,0.7955994009971619,0.680637776851654,0.5852976441383362,0.5105844140052795,0.4192677438259125,0.3511212170124054,0.2919214963912964,0.20740579068660736,0.14417941868305206,0.09170674532651901,0.05232230946421623,0,0,0,0,0,0,0,0,0,0,0.6055055856704712,0.7007837891578674,0.6820918321609497,0.6179463267326355,0.5568174123764038,0.4636648893356323,0.3860846757888794,0.3138478100299835,0.24903754889965057,0.19112980365753174,0.11920317262411118,0.07818479090929031,0.036394644528627396,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.10056093335151672,0.734954833984375,0.7211077809333801,0.6738102436065674,0.5933014750480652,0.5075844526290894,0.41977787017822266,0.3734525740146637,0.3045656681060791,0.23099033534526825,0.18285821378231049,0.12682092189788818,0.08223974704742432,0.019522592425346375,0,0,0,0,0,0,0,0,0.8400346636772156,0.7501294612884521,0.6051958203315735,0.48546817898750305,0.3767978847026825,0.2893608510494232,0.20224891602993011,0.06820283085107803,1,1,1,0.9128506183624268,0.6179124116897583,0.3731635808944702,0.2060099095106125,0.05144834145903587,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.28402018547058105,0.2420947551727295,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0.9170275926589966,0.8141632676124573,0.6982903480529785,0.6019532680511475,0.5262342095375061,0.43510860204696655,0.36622923612594604,0.30591320991516113,0.2203243374824524,0.15731440484523773,0.10485461354255676,0.06450969725847244,0,0,0,0,0,0,0,0,0,0,0.6425867080688477,0.7102872133255005,0.6737470030784607,0.6024410128593445,0.5410312414169312,0.45020362734794617,0.3745814561843872,0.3036935329437256,0.24103696644306183,0.1847858726978302,0.11329501867294312,0.07325585186481476,0.032566484063863754,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.1501649022102356,0.7393763065338135,0.724548876285553,0.6669769883155823,0.5861606001853943,0.5024099946022034,0.41571545600891113,0.3701664209365845,0.30201053619384766,0.22984592616558075,0.1823270171880722,0.12661787867546082,0.08264387398958206,0.02044239453971386,0,0,0,0,0,0,0,0,0.8901141881942749,0.7989721298217773,0.6506861448287964,0.527355432510376,0.41548940539360046,0.3231263756752014,0.2339058518409729,0.0954277366399765,1,1,1,0.9138669371604919,0.6147320866584778,0.3686947524547577,0.19994598627090454,0.043195903301239014,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.31642282009124756,0.2742365598678589,0,0,0,0,0,0,0,0,1366,0.595461368560791,0.5931596159934998,111,0.6671714186668396,0.6820918321609497,0,0,0,0,0,0,0,0,0,0],"ink":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.5523073673248291,0.6065999865531921,0.5059341788291931,0.2953296899795532,0.12943167984485626,0.005620604380965233,9.368328335312981e-11,9.2148511043888e-15,0.20991109311580658,0.4056895077228546,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":41,"history":null,"cursor":0},"yarns":{"time":2080,"index":1,"frame":[5,5,0,10,12,2,0,2.156994104385376,2.592006206512451,1.9513295888900757,1.554429531097412,1.157529592514038,0.6469470262527466,1.407576560974121,0.8800469636917114,1.6299999952316284,0.6299999952316284,0,0,3,3,1,8,2,3,3,6,2,3,1,10,2,3,5,9,2,3,10,12,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0,0,0,0,0,0,0,0,0.8333333134651184,0.8333333134651184,0.8333333134651184,0.8333333134651184,0.8333333134651184,0.8333333134651184,0.8333333134651184,0.8333333134651184,1,1,1,1,1,1,1,1,0.1666666716337204,0.1666666716337204,0.1666666716337204,0.1666666716337204,0.1666666716337204,0.1666666716337204,0.1666666716337204,0.1666666716337204],"trace":[0.9880696535110474,0.9899073243141174,0.9809285402297974,0.9963334798812866,0.9660492539405823,0.9956491589546204,0.9829270243644714,0.9872313737869263,0.9879602789878845,0.9810487031936646,0.9960493445396423,0.9526830315589905,0.998134970664978,0.9906843900680542,0.980929434299469,0.9947450160980225,0.980854332447052,1,0.9573098421096802,0.9927404522895813,0.9926548600196838,0.9710098505020142,0.9975163340568542,0.9762941002845764,0.9998777508735657,0.9690909385681152,0.9938505291938782,0.9888944625854492,0.9531489610671997,0.994621217250824,0.976360559463501,0.9897671937942505],"value":14,"history":null,"cursor":0},"tides":{"time":260,"index":4,"frame":[-0.959869384765625,-0.859130859375,-0.756256103515625,-0.59429931640625,-0.42108154296875,-0.296051025390625,-0.151397705078125,-0.046173095703125,0.00140380859375,0.074951171875,0.194732666015625,0.308563232421875,0.47906494140625,0.652069091796875,0.771087646484375,0.90081787109375,0.985260009765625,0.9786376953125,0.915557861328125,0.850067138671875,0.799072265625,0.74884033203125,0.621124267578125,0.51922607421875,0.383148193359375,0.255767822265625,0.17132568359375,0.07958984375,0.016632080078125,-0.0150146484375,-0.07684326171875,-0.142303466796875,-0.2508544921875,-0.376800537109375,-0.4774169921875,-0.612213134765625,-0.738922119140625,-0.823211669921875,-0.91546630859375,-0.966552734375,-0.893673837184906,-0.7584491968154907,-0.635208785533905,-0.45758599042892456,-0.28482264280319214,-0.17185702919960022,-0.0570281557738781,0.010921530425548553,0.06901362538337708,0.1904497593641281,0.3501574397087097,0.4838353097438812,0.6626051664352417,0.8211603164672852,0.9144237041473389,0.9897444248199463,0.9579622745513916,0.9072470664978027,0.8190044164657593,0.7400546073913574,0.6825644969940186,0.46403366327285767,0.3433953523635864,0.25849777460098267,0.15815050899982452,0.07731849700212479,0.03195043280720711,-0.009033624082803726,-0.059693433344364166,-0.11374638229608536,-0.20454375445842743,-0.2841428518295288,-0.40083280205726624,-0.5234023332595825,-0.6148052215576172,-0.7302972078323364,-0.8322792053222656,-0.8966110944747925,-0.9625381231307983,-0.9920201897621155,0.00027584360213950276,0.0021582194603979588,0.005069354083389044,0.010571443475782871,0.016377566382288933,0.01937665417790413,0.01955249346792698,0.014882725663483143,0.02037224732339382,0.04100969806313515,0.06326615810394287,0.07784730941057205,0.08997397869825363,0.08987277001142502,0.08010103553533554,0.052453238517045975,-0.01676442101597786,-0.04480821266770363,-0.06171161308884621,-0.07071150839328766,-0.07488637417554855,-0.18019849061965942,-0.1711668223142624,-0.1562241017818451,-0.12830612063407898,-0.09544868022203445,-0.07031865417957306,-0.040733881294727325,-0.03133482486009598,-0.03669160231947899,-0.04059901088476181,-0.03929108381271362,-0.03341396898031235,-0.024983534589409828,-0.01832554116845131,-0.010450078174471855,-0.004720642231404781,-0.002051977440714836,-0.00034847998176701367,-0.000012290493032196537,-0.96893310546875,-0.876495361328125,-0.77978515625,-0.625,-0.45587158203125,-0.331024169921875,-0.182464599609375,-0.068756103515625,-0.012847900390625,0.04864501953125,0.15313720703125,0.257354736328125,0.419158935546875,0.5904541015625,0.713134765625,0.8543701171875,0.95648193359375,0.992462158203125,0.94482421875,0.886322021484375,0.785858154296875,0.6656494140625,0.56732177734375,0.43310546875,0.303741455078125,0.21533203125,0.115081787109375,0.040618896484375,0.003997802734375,-0.043792724609375,-0.11962890625,-0.19329833984375,-0.309173583984375,-0.43798828125,-0.537811279296875,-0.66790771484375,-0.786407470703125,-0.8629150390625,-0.943450927734375,-0.985443115234375,-0.9046363234519958,-0.7677215337753296,-0.6406797766685486,-0.45628294348716736,-0.27750301361083984,-0.16173918545246124,-0.047083187848329544,0.020157277584075928,0.08739272505044937,0.22269804775714874,0.3953171968460083,0.5359323620796204,0.7175560593605042,0.8695860505104065,0.9519983530044556,0.986706018447876,0.9327083230018616,0.8754841089248657,0.7809471487998962,0.698868453502655,0.5794481039047241,0.4552169144153595,0.36351117491722107,0.2491072565317154,0.14947468042373657,0.08789773285388947,0.02648298628628254,-0.013594954274594784,-0.05166437849402428,-0.1239212229847908,-0.21755772829055786,-0.2986864149570465,-0.41675809025764465,-0.5397230386734009,-0.6307722330093384,-0.7449098229408264,-0.844818115234375,-0.9070602059364319,-0.9697068929672241,-0.9924293160438538,0.0002679312019608915,0.002331684110686183,0.005825608968734741,0.013046152889728546,0.02143891341984272,0.026411712169647217,0.0280497707426548,0.023176848888397217,0.030204592272639275,0.061800431460142136,0.09858015179634094,0.1237305998802185,0.14627842605113983,0.14835993945598602,0.13348506391048431,0.07805821299552917,-0.014600127004086971,-0.07342106848955154,-0.104741171002388,-0.12048742920160294,-0.13227373361587524,-0.13283123075962067,-0.12617798149585724,-0.10976798087358475,-0.08749839663505554,-0.06893952190876007,-0.04438968002796173,-0.02472495287656784,-0.023357484489679337,-0.02950957790017128,-0.030832931399345398,-0.02889811061322689,-0.023712558671832085,-0.017142632976174355,-0.012255601584911346,-0.006732049863785505,-0.0029165165033191442,-0.0012182616628706455,-0.00019179820083081722,-0.000003325815669086296,40,0.5136986374855042,120,0,43,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.72515869140625,0.01751708984375,0.5010833740234375,0.4756011962890625,0.8995361328125,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":43,"history":null,"cursor":0},"tides2":{"time":400,"index":6,"frame":[0,1,2,3,24,80,-2.4315009117126465,-0.30102407932281494,1.8205262422561646,4.0345659255981445,0,0,0,0,0,0,0,1,172,0,2,181,2,3,443,1,2,186,0,1,172,0,2,181,0,3,338,1,2,186,1,3,191,0,2,338,2,3,354,0,3,272,1,2,186,1,3,191,0,1,181,0,2,338,1,2,186,1,3,191,0,3,272,2,3,354,0,1,181,1,3,191,0,2,338,1,2,186,0,1,185,1,2,215,2,3,153,0,3,181,1,3,186,0,1,185,1,2,215,2,3,153,0,3,181,1,3,186,0,2,172,1,2,215,0,1,185,0,3,181,1,3,186,0,2,172,1,2,215,0,1,172,0,3,338,2,3,443,0,2,181,1,2,186,0,1,172,1,3,186,0,3,338,1,2,186,0,2,181,1,3,186,0,1,172,1,2,186,2,3,443,0,3,338,1,3,186,0,2,181,1,2,186,1,3,186,0,1,172,0,2,181,1,2,186,2,3,443,1,3,186,0,1,172,0,3,338,1,2,186,1,3,186,0,1,172,0,2,181,2,3,443,0,3,338,1,3,186,0,1,172,1,2,186,0,2,181,1,3,186,0,3,338,1,2,186],"ink":[0.5,0.5,0.25,0.25,0.5,0.75,0.25,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":264,"history":null,"cursor":0},"rings":{"time":645,"index":10,"frame":[0.04760801047086716,0.039561692625284195,0.06124239042401314,0.08121738582849503,0.060683608055114746,0.1346920281648636,0.1073746606707573,0.19824089109897614,1,0.23175828158855438,0.6228349208831787,0.1470947563648224,0.08059486001729965,0.05708729103207588,0.045094165951013565,0.0397883802652359,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,12,8,1,0.7886399626731873,0.7332292199134827,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.035828348249197006,0.058889854699373245,0.03461725264787674,0.0533079095184803,0.04751738905906677,0.050970226526260376,0.06793917715549469,0.05382419377565384,0.05896139144897461,0.09950578957796097,0.1286078244447708,0.09203387796878815,0.10602504760026932,0.10933687537908554,0.19770242273807526,0.1273181438446045,1,0.16484136879444122,0.2104913592338562,0.22481560707092285,0.10921423882246017,0.14706559479236603,0.09298105537891388,0.1526307910680771,0.22473490238189697,0.17729857563972473,0.10144534707069397,0.11469271034002304,0.042685456573963165,0.0877000018954277,0.034159205853939056,0.06930426508188248],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":10,"history":null,"cursor":0},"rings-1":{"time":645,"index":10,"frame":[0.04952080920338631,0.05847855284810066,0.07318636029958725,0.06382765620946884,0.09617549926042557,0.11269199103116989,0.13237865269184113,0.27196455001831055,1,0.9827818870544434,0.8511719107627869,0.19588831067085266,0.1124279648065567,0.0810641422867775,0.06269815564155579,0.05466068908572197,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,12,8,11,1,0.9451985955238342,0.8529524207115173,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.08626289665699005,0.05883217602968216,0.14202813804149628,0.05279375612735748,0.1541125327348709,0.050657957792282104,0.08936140686273575,0.054308533668518066,0.14489929378032684,0.09770050644874573,0.14140772819519043,0.09309560805559158,0.13062189519405365,0.1079220250248909,0.2705759108066559,0.12239055335521698,0.8408493399620056,0.16484136879444122,0.22329573333263397,0.14448761940002441,0.21272584795951843,0.12802158296108246,0.6772719025611877,0.14875376224517822,1,0.17439866065979004,0.1951066553592682,0.11328589171171188,0.10337327420711517,0.08691168576478958,0.07603330165147781,0.06877841800451279],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":13,"history":null,"cursor":0},"rings-2":{"time":645,"index":10,"frame":[0.04815184697508812,0.06706830114126205,0.08087402582168579,0.05725402757525444,0.10749880224466324,0.10396166145801544,0.12782399356365204,0.28975650668144226,0.7110756039619446,1,0.939115047454834,0.19239072501659393,0.12209798395633698,0.08233953267335892,0.06125955283641815,0.05742989853024483,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,8,12,11,1,0.8783265948295593,0.7543491721153259,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.12139453738927841,0.05887345224618912,0.1951257288455963,0.052561186254024506,0.21971876919269562,0.05045752227306366,0.07749315351247787,0.05449224263429642,0.20007532835006714,0.09712835401296616,0.1536443680524826,0.09351878613233566,0.14664742350578308,0.1081789955496788,0.31533628702163696,0.12121741473674774,0.7014850974082947,0.19756083190441132,0.1557382047176361,0.1428804099559784,0.17508910596370697,0.12108848243951797,0.19308286905288696,0.14902985095977783,1,0.1735229343175888,0.1900637149810791,0.11321132630109787,0.09641052782535553,0.08697596192359924,0.06993576139211655,0.06868074834346771],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":9,"history":null,"cursor":0},"marbles":{"time":2750,"index":11,"frame":[1.7278480529785156,0.0725124254822731,0.6532353162765503,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,9,9,3,0,1,0.47108569741249084,-1,0.47108569741249084,0,0.4828018248081207,1,0.0725124254822731,-1,0.0725124254822731,1,0.5172799229621887,2,1.453791856765747,-1,1.453791856765747,2,0.5342633724212646,0,1.7497233152389526,1,0.47108569741249084,0,0.4833996891975403,1,0.3801983892917633,0,1.7497233152389526,0,0.5854411125183105,1,0.495668888092041,2,1.453791856765747,2,0.5072252750396729,2,1.021744966506958,1,0.3801983892917633,0,0.495043009519577,1,1.7278480529785156,2,1.021744966506958,0,0.34973064064979553,2,0.6532353162765503,1,0.495668888092041,2,0.6277164220809937,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.8639240264892578,0.03625621274113655,0.32661765813827515,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0,0,0,0,0,0,0,0,0.792839527130127,0.3947765827178955,0.1962222158908844,0.09836069494485855,0.04815524443984032,0.023584211245179176,0.011893564835190773,0.33526936173439026,1,0.48811691999435425,0.24936749041080475,0.11970667541027069,0.057283587753772736,0.02863890677690506,0.014518684707581997,0.2367423176765442,0.9629294872283936,0.5248446464538574,0.253530889749527,0.11324682831764221,0.06438320130109787,0.029458651319146156,0.014197226613759995,0.4840250611305237],"value":3,"history":null,"cursor":0},"blades":{"time":1100,"index":17,"frame":[4,60,0,0,0,0,0,0,0,0,0,0,0,0,0,0,145.9602813720703,3664.365966796875,0.9952812194824219,0.5799999833106995,144.01470947265625,3713.869873046875,0.9995577335357666,0.5799999833106995,152.93624877929688,3497.220947265625,0.881491482257843,0.5799999833106995,160.26510620117188,3337.294677734375,0.8290746212005615,0.5799999833106995,161.66549682617188,3308.385986328125,0.8246733546257019,0.5799999833106995,150.2543182373047,3559.643798828125,0.956534206867218,0.5789468884468079,150.81793212890625,3546.341552734375,0.9563612937927246,0.5796321630477905,156.78591918945312,3411.351318359375,0.836077868938446,0.5798715353012085,159.6404571533203,3350.35302734375,0.8060241341590881,0.5799551010131836,160.27793884277344,3337.02734375,0.803207516670227,0.5799843072891235,160.41909790039062,3334.091064453125,0.8029435276985168,0.5799944996833801,263.5118713378906,2029.7069091796875,0.15277926623821259,0.5799980759620667,298.01470947265625,1794.71630859375,0.08164285123348236,0.5799993276596069,306.22528076171875,1746.5960693359375,0.07497601956129074,0.5799997448921204,298.4720153808594,1791.966552734375,0.07742772251367569,0.5799999237060547,285.9753723144531,1870.2724609375,0.08013978600502014,0.5799999833106995,283.28643798828125,1888.02490234375,0.0803939551115036,0.5799999833106995,282.6959228515625,1891.9688720703125,0.08041777461767197,0.5799999833106995,277.3763732910156,1928.253173828125,0.05639030411839485,0.5799999833106995,274.56329345703125,1948.00927734375,0.04919220134615898,0.5799999833106995,273.94580078125,1952.4002685546875,0.04851760342717171,0.5799999833106995,273.8096008300781,1953.3714599609375,0.04845437780022621,0.5799999833106995,261.2436218261719,2047.3299560546875,0.08594546467065811,0.5799999833106995,258.2191467285156,2071.309814453125,0.09004759043455124,0.5799999833106995,257.55584716796875,2076.644287109375,0.09043204039335251,0.5799999833106995,249.75692749023438,2141.48974609375,0.13876718282699585,0.5799999833106995,236.33460998535156,2263.11279296875,0.1974852979183197,0.5799999833106995,233.46852111816406,2290.89501953125,0.20298829674720764,0.5799999833106995,232.8401641845703,2297.077392578125,0.2035040259361267,0.5799999833106995,192.45953369140625,2779.035400390625,0.6239970326423645,0.5799999833106995,173.53500366210938,3082.097900390625,0.7499495148658752,0.5799999833106995,169.612548828125,3153.37451171875,0.7617536187171936,0.5799999833106995,168.7581787109375,3169.339111328125,0.7628598809242249,0.5799999833106995,179.7075958251953,2976.234130859375,0.5988492965698242,0.5799999833106995,182.9016876220703,2924.2587890625,0.5778403282165527,0.5799999833106995,183.6148223876953,2912.9013671875,0.5758714079856873,0.5799999833106995,189.67837524414062,2819.783203125,0.49383991956710815,0.5799999833106995,200.9952392578125,2661.017578125,0.39432552456855774,0.5799999833106995,203.58457946777344,2627.1728515625,0.3849991261959076,0.5799999833106995,204.16099548339844,2619.75537109375,0.3841250538825989,0.5799999833106995,241.15576171875,2217.868896484375,0.1384260207414627,0.5799999833106995,268.0450439453125,1995.380615234375,0.04945329204201698,0.5799999833106995,274.3774719238281,1949.3287353515625,0.041114866733551025,0.5799999833106995,275.7962341308594,1939.3009033203125,0.040333397686481476,0.5799999833106995,255.07107543945312,2096.8740234375,0.1341160088777542,0.5799999833106995,249.551025390625,2143.256591796875,0.1461295634508133,0.5799999833106995,248.34796142578125,2153.63916015625,0.14725546538829803,0.5799999833106995,242.32933044433594,2207.128173828125,0.1840282380580902,0.5799999833106995,228.19338989257812,2343.853515625,0.2481166124343872,0.5799999833106995,225.18394470214844,2375.177734375,0.25412291288375854,0.5799999833106995,224.5245819091797,2382.15283203125,0.25468581914901733,0.5799999833106995,221.10154724121094,2419.03271484375,0.2604823112487793,0.5799999833106995,219.00950622558594,2442.14013671875,0.2625677287578583,0.5799999833106995,218.55007934570312,2447.273681640625,0.2627631425857544,0.5799999833106995,218.44874572753906,2448.4091796875,0.2627814710140228,0.5799999833106995,224.8430938720703,2378.7783203125,0.19531592726707458,0.5799999833106995,226.90237426757812,2357.189453125,0.18516995012760162,0.5799999833106995,227.35975646972656,2352.447265625,0.18421907722949982,0.5799999833106995,204.20697021484375,2619.165771484375,0.46275028586387634,0.5799999833106995,155.1026611328125,3448.37353515625,0.9496495127677917,0.5799999833106995],"ink":[0.9999226331710815,0.9563512206077576,0.8029400110244751,0.07441623508930206,0.08041930943727493,0.04845352843403816,0.09046529233455658,0.2035372406244278,0.762887716293335,0.575701117515564,0.38406434655189514,0.04031375050544739,0.147355318069458,0.25472491979599,0.26278212666511536,0.18413475155830383,0.999873697757721,0.8246733546257019,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":162,"history":null,"cursor":0},"ripples":{"time":1160,"index":18,"frame":[1159,1.9903374910354614,0.20353150367736816,0.06780000030994415,14,0,0,0,0,0,0,0,0,0,0,0,0,520.807373046875,6.825000286102295,95,440.8599548339844,4.117252349853516,190,372.3575439453125,3.2810394763946533,285,382.02197265625,2.878948211669922,380,505.5101318359375,2.471500873565674,475,423.976806640625,2.5333240032196045,500,387.9419860839844,5.604584217071533,595,387.8526611328125,3.2091102600097656,690,379.15997314453125,2.5704267024993896,785,350.7989807128906,2.569870948791504,880,651.7269287109375,2.5151805877685547,975,561.2409057617188,2.327601909637451,1000,491.7103271484375,6.383462429046631,1095,423.5042724609375,3.822087287902832,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.668116569519043,0.6743662357330322,0.8600000143051147,0.7836441397666931,0.560256838798523,0.8031890988349915,0.6024528741836548,0.4092274308204651,0.44801294803619385,0.37666645646095276,0.6633333563804626,0.47679945826530457,0.38046860694885254,0.5440795421600342,0.35134801268577576,0.21626612544059753,0.5884846448898315,0.6276893615722656,0.8558451533317566,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":14,"history":null,"cursor":0},"shelves":{"time":1960,"index":31,"frame":[32,30,2.359999895095825,0,-5.413440704345703,-2.884394645690918,3.8504037857055664,4.447431564331055,0,0,0,0,0,0,0,0,0.5712484121322632,0.2693595290184021,0.0849001407623291,0.07449188083410263,0.6103857159614563,0.2936055362224579,0.07237206399440765,0.023636680096387863,0.6148033142089844,0.28911009430885315,0.07246387749910355,0.023622721433639526,0.6128388047218323,0.291024774312973,0.07261762022972107,0.02351878397166729,0.6164223551750183,0.28897446393966675,0.07145107537508011,0.023152140900492668,0.6159828901290894,0.2903529703617096,0.07074815779924393,0.022916000336408615,0.6157523393630981,0.29128262400627136,0.07025725394487381,0.022707786411046982,0.6180976033210754,0.28822311758995056,0.07077989727258682,0.022899366915225983,0.5670815706253052,0.26877060532569885,0.08669844269752502,0.07744941115379333,0.6170862317085266,0.28806859254837036,0.07155360281467438,0.023291533812880516,0.6170623302459717,0.2891937494277954,0.07075922191143036,0.02298472821712494,0.6159147620201111,0.2906988561153412,0.07059608399868011,0.02279028668999672,0.6205365657806396,0.2871740162372589,0.06975263357162476,0.022536758333444595,0.6193479299545288,0.28743839263916016,0.07042834162712097,0.02278529480099678,0.6177501082420349,0.28757739067077637,0.07144291698932648,0.023229552432894707,0.6190456748008728,0.28619831800460815,0.07156141102313995,0.023194609209895134,0.5758110880851746,0.2710109353065491,0.08025068044662476,0.07292726635932922,0.6224352717399597,0.2847151756286621,0.07004975527524948,0.022799761965870857,0.6191721558570862,0.2873287498950958,0.070649154484272,0.022849956527352333,0.6159194707870483,0.28965261578559875,0.07143326848745346,0.02299465797841549,0.619785726070404,0.2855427861213684,0.07139284163713455,0.02327868528664112,0.6161609292030334,0.2874125838279724,0.07280229032039642,0.02362418919801712,0.6196279525756836,0.284009724855423,0.07269157469272614,0.02367074228823185,0.6127296090126038,0.291562557220459,0.07238179445266724,0.023326050490140915,0.5622261166572571,0.2737496495246887,0.08722060173749924,0.07680361717939377,0.6203837990760803,0.2850618362426758,0.07135111838579178,0.023203276097774506,0.6115155816078186,0.2932571470737457,0.07184737920761108,0.02337988279759884,0.6137063503265381,0.29032182693481445,0.07244803756475449,0.023523753508925438,0.6120246648788452,0.2915830910205841,0.07272609323263168,0.023666132241487503,0.6191635727882385,0.28651490807533264,0.07127844542264938,0.02304304763674736,0.6170833110809326,0.29016822576522827,0.07004109770059586,0.022707367315888405,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0,0.5270494818687439,0.5078325271606445,0.45299530029296875,0.3853611350059509,0.33850112557411194,0.3221631348133087,0.33183830976486206,0.524873673915863,0.39503541588783264,0.3744921386241913,0.3395957350730896,0.3380267322063446,0.3486514091491699,0.3325566053390503,0.3003140687942505,0.6530599594116211,0.4983986020088196,0.4930194616317749,0.4361615478992462,0.3731112480163574,0.3311919569969177,0.31564226746559143,0.3311645984649658,0.4544888138771057,0.35022249817848206,0.3481711447238922,0.31493791937828064,0.32307472825050354,0.3311764597892761,0.32554852962493896,0.30074670910835266],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":5.4,"history":null,"cursor":0},"blinds":{"time":1100,"index":17,"frame":[19,60,1.8331528902053833,0.781560480594635,0,0,0,0,0,0,0,0,0,0,0,0,-0.38515207171440125,-0.4233076572418213,0.4833469092845917,-0.2907443344593048,-0.6624222993850708,-0.13202321529388428,0.24827443063259125,-0.6552323698997498,-0.42229408025741577,0.16413970291614532,-0.08233774453401566,-0.48379185795783997,-0.10168181359767914,0.3979426920413971,-0.3703492283821106,-0.197180837392807,-0.22973644733428955,0.5378066897392273,-0.4891064465045929,-0.3472267687320709,-0.7020878195762634,0.5472537875175476,-0.4194534718990326,-0.836577832698822,-0.9117758870124817,0.42660143971443176,-0.26418203115463257,-1.0403577089309692,-0.6488872170448303,0.18897125124931335,-0.07601895183324814,-0.7244995832443237,-0.38157498836517334,-0.12660567462444305,0.18594355881214142,-0.37136080861091614,-0.5620700716972351,-0.46349021792411804,0.5461485385894775,-0.47298046946525574,-0.9401057958602905,-0.7642654180526733,0.9087488055229187,-0.8025778532028198,-0.9141007661819458,-0.9776185750961304,1.117403268814087,-0.7433542609214783,-0.3794202506542206,-1.052334189414978,1.102418303489685,-0.18194130063056946,0.12026765197515488,-0.9706494808197021,0.9381586313247681,0.3271962106227875,0.1904723346233368,-0.727062463760376,0.6872345805168152,0.3577905595302582,0.12813477218151093,-0.3516731858253479,0.33000534772872925,0.20867879688739777,0.46884211897850037,0.11638650298118591,-0.18466034531593323,0.44781291484832764,1.1542850732803345,0.6059462428092957,-0.7818880677223206,1.0516612529754639,1.5859954357147217,1.0603399276733398,-1.3041590452194214,1.4146500825881958,1.4311347007751465,1.40412437915802,-1.6206378936767578,1.1930997371673584,-0.45052018761634827,-0.320326030254364,0.3961930572986603,-0.3821466267108917,-0.8452042937278748,-0.6768778562545776,0.8199276924133301,-0.6941933631896973,-1.0842957496643066,-0.9608760476112366,1.1478317975997925,-0.8831018209457397,-0.7117401361465454,-1.1144556999206543,1.2312122583389282,-0.4787188172340393,-0.07153735309839249,-1.112483263015747,1.104158639907837,0.17990468442440033,0.21954169869422913,-0.9373488426208496,0.876701295375824,0.4513871371746063,0.13786309957504272,-0.5945100784301758,0.5595986247062683,0.2881300449371338,0.2610878646373749,-0.12945173680782318,0.08467759191989899,0.291770339012146,0.889470636844635,0.39561930298805237,-0.5458686947822571,0.8059282898902893,1.5686779022216797,0.915013313293457,-1.1853629350662231,1.3915995359420776,1.6859405040740967,1.3529919385910034,-1.639530897140503,1.424743890762329,1.3225549459457397,1.6437983512878418,-1.858657956123352,0.9865010976791382,1.084289312362671,1.7263362407684326,-1.8936060667037964,0.7171613574028015,1.220515489578247,1.6077572107315063,-1.8041924238204956,0.8785995244979858,1.23103928565979,1.2799365520477295,-1.4900422096252441,0.9772312641143799,0.638798713684082,0.779062807559967,-0.8942248821258545,0.4990217089653015,-0.282105028629303,0.17124319076538086,-0.1278970092535019,-0.3103714883327484,-0.856012225151062,-0.46356603503227234,0.6036552786827087,-0.7721502780914307,-0.9268436431884766,-1.0585834980010986,1.201674222946167,-0.7154962420463562,-0.9967934489250183,-1.523926854133606,1.6716644763946533,-0.6729186177253723,-1.4501280784606934,-1.7974462509155273,2.0208206176757812,-1.0724003314971924,-1.9418911933898926,-1.8575756549835205,2.174734354019165,-1.5750985145568848,-1.8708982467651367,-1.7014451026916504,2.0131747722625732,-1.5538512468338013,-1.2363518476486206,-1.3380072116851807,1.5469821691513062,-0.9906657934188843,-0.6714332103729248,-0.8257691860198975,0.9406742453575134,-0.5159459114074707,-0.5489133596420288,-0.24589039385318756,0.34725725650787354,-0.5099297761917114,-0.4750116467475891,0.34799373149871826,-0.24697215855121613,-0.5757788419723511,0.04101122170686722,0.8615936040878296,-0.8430999517440796,-0.17197325825691223,0.8416691422462463,1.2322251796722412,-1.3521391153335571,0.5741093754768372,1.2847150564193726,1.4317443370819092,-1.6320149898529053,1.0026839971542358,1.1287418603897095,1.4357259273529053,-1.6136044263839722,0.8530141115188599,0.8598812818527222,1.2550945281982422,-1.3899509906768799,0.6104695200920105,0.9719263911247253,0.927532434463501,-1.0864479541778564,0.7903580665588379,1.26026451587677,0.515860915184021,-0.7339962720870972,1.1833082437515259,1.1416140794754028,0.08186507225036621,-0.2894708812236786,1.172973394393921,0.5384522676467896,-0.3107753396034241,0.20273610949516296,0.6437175273895264,0.024734603241086006,-0.6075974702835083,0.5883776545524597,0.1677987277507782,0.03767577186226845,-0.768470823764801,0.7479748725891113,0.20463405549526215,0.26041334867477417,-0.7800630331039429,0.7227843999862671,0.4394121766090393,0.11501803249120712,-0.6566175818443298,0.6259568333625793,0.27517542243003845],"ink":[0.8435510993003845,0.9510510563850403,0.5765243768692017,0.6949019432067871,0.710059404373169,0.7284660935401917,0.8065856695175171,0.8876428604125977,0.9983474612236023,0.984592616558075,0.6742643117904663,0.7482263445854187,0.8504409790039062,0.9008349776268005,0.8844922780990601,0.8377518653869629,0.9310327768325806,0.9828907251358032,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":105,"history":null,"cursor":0},"shades":{"time":1100,"index":17,"frame":[19,60,404.5040283203125,-0.3870353400707245,0,0,0,0,0,0,0,0,0,0,0,0,-0.1381702423095703,-0.04040752723813057,-0.7397077679634094,-0.9182855486869812,-0.24051132798194885,-0.10377095639705658,-0.7621187567710876,-1.106400966644287,-0.1547461897134781,-0.32875970005989075,-0.5322281718254089,-1.015734076499939,-0.03747214376926422,-0.5320074558258057,-0.2864801287651062,-0.8559597134590149,-0.08241117000579834,-0.5333765149116516,-0.2180883288383484,-0.8338760137557983,-0.25368040800094604,-0.4038950204849243,-0.20039820671081543,-0.8579736351966858,-0.33139750361442566,-0.3542502522468567,-0.012885088101029396,-0.6985328793525696,-0.2368992120027542,-0.40757977962493896,0.3074656128883362,-0.3370133638381958,-0.13889682292938232,-0.3789665102958679,0.5016832947731018,-0.016180001199245453,-0.20297779142856598,-0.1461883932352066,0.44928988814353943,0.10012370347976685,-0.34077098965644836,0.1475873440504074,0.3434130549430847,0.15022939443588257,-0.33307188749313354,0.29312223196029663,0.3835750222206116,0.34362536668777466,-0.13980285823345184,0.29539185762405396,0.4987999200820923,0.6543889045715332,0.04272456839680672,0.34452253580093384,0.44568949937820435,0.8329365849494934,0.06942620873451233,0.5175971388816833,0.20348061621189117,0.790503978729248,0.04635459557175636,0.6468852162361145,0.005990456789731979,0.6992302536964417,0.1684693843126297,0.5631170868873596,0.020607609301805496,0.7521941065788269,0.4172399938106537,0.33837729692459106,0.10334188491106033,0.8589591979980469,0.57562255859375,0.19412417709827423,0.026065420359373093,0.79581218957901,0.5209996700286865,0.17969124019145966,-0.1732650250196457,0.5274258852005005,-0.16308507323265076,-0.4016236662864685,0.5020087957382202,-0.06269993633031845,-0.30551427602767944,-0.13077837228775024,0.5321285128593445,0.09583590924739838,-0.39388707280158997,0.17965669929981232,0.400604248046875,0.18637387454509735,-0.26071685552597046,0.31845030188560486,0.38310006260871887,0.4408334791660309,-0.027613770216703415,0.3194938004016876,0.5127773284912109,0.8046573400497437,0.07971013337373734,0.3888448476791382,0.5365982055664062,1.0051531791687012,0.050321754068136215,0.5814664363861084,0.32106807827949524,0.9528563022613525,0.09358562529087067,0.7060562968254089,0.05180901288986206,0.8514509201049805,0.32072219252586365,0.5910841226577759,-0.003570335218682885,0.908236026763916,0.568506121635437,0.34601229429244995,0.09750977903604507,1.0120282173156738,0.613029956817627,0.20633383095264435,0.07793062925338745,0.8972944021224976,0.48175403475761414,0.19595934450626373,-0.12416163831949234,0.5535517334938049,0.3940480351448059,0.11774216592311859,-0.2846968472003937,0.22709335386753082,0.4427654445171356,-0.1332450658082962,-0.2080639898777008,0.10145638883113861,0.4480503797531128,-0.38923370838165283,-0.05493572726845741,0.003880944801494479,0.23496077954769135,-0.44688260555267334,-0.0794350877404213,-0.2913568913936615,-0.09971239417791367,-0.344497948884964,-0.2811231017112732,-0.7253334522247314,-0.3101687431335449,-0.30557215213775635,-0.38536545634269714,-1.0011063814163208,-0.33684632182121277,-0.3994496762752533,-0.2801715135574341,-1.0164674520492554,-0.3614155650138855,-0.4524344503879547,-0.16043829917907715,-0.974288284778595,-0.5248023867607117,-0.3090458810329437,-0.23371273279190063,-1.0675610303878784,-0.7046062350273132,-0.08070962131023407,-0.3990030884742737,-1.1843189001083374,-0.6808323860168457,0.009330399334430695,-0.38163334131240845,-1.0531352758407593,-0.45164090394973755,-0.06067559868097305,-0.14772756397724152,-0.6600440740585327,-0.24523688852787018,-0.08709012717008591,0.05639421567320824,-0.27593278884887695,-0.1993604302406311,0.05179736390709877,0.07218209654092789,-0.07538097351789474,-0.1734737753868103,0.2117009162902832,0.05356718599796295,0.09179432690143585,0.01239656563848257,0.20456193387508392,0.22500061988830566,0.44195911288261414,0.3032812178134918,0.07233157753944397,0.5226706862449646,0.8982834815979004,0.46615177392959595,0.0391278974711895,0.6743232607841492,1.179602861404419,0.4111374616622925,0.1774614453315735,0.5774039030075073,1.166002869606018,0.312899649143219,0.3132422864437103,0.440523236989975,1.0666651725769043,0.3522047698497772,0.2755335867404938,0.4557323753833771,1.0834707021713257,0.45725157856941223,0.15375973284244537,0.5055376887321472,1.116549015045166,0.4160470962524414,0.15360724925994873,0.34580013155937195,0.9154545068740845,0.19777217507362366,0.28735700249671936,-0.01004637498408556,0.47508278489112854,0.009919953532516956,0.349251925945282,-0.2981739044189453,0.06099797412753105,0.0130678815767169,0.20870475471019745,-0.3616615831851959,-0.1398889422416687,0.09410069137811661,0.001927861012518406,-0.37382906675338745,-0.2778005301952362,0.04293667525053024,-0.07056237757205963,-0.5238099098205566,-0.5514355897903442],"ink":[0.38695189356803894,0.37612369656562805,0.33571866154670715,0.2970984876155853,0.2564603388309479,0.2235535979270935,0.2097584307193756,0.21265794336795807,0.31208282709121704,0.2869952321052551,0.24681484699249268,0.22214394807815552,0.21783111989498138,0.22019831836223602,0.21288689970970154,0.19592107832431793,0.37506940960884094,0.3548280894756317,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":8.4,"history":null,"cursor":0},"veils":{"time":1100,"index":17,"frame":[4,60,3,0,0,0,0,0,0,0,0,0,0,0,0,0,0.4141179323196411,0.014085985720157623,0.01095197256654501,0.5608441829681396,0.4159093499183655,0.01250516902655363,0.009870961308479309,0.5617145299911499,0.409848690032959,0.02360420487821102,0.01977098360657692,0.5467761754989624,0.40710657835006714,0.028570309281349182,0.024189842864871025,0.5401332974433899,0.4068763554096222,0.02898729406297207,0.024560878053307533,0.539575457572937,0.6043490171432495,0.0221573356539011,0.021842198446393013,0.35165077447891235,0.6041674017906189,0.022213522344827652,0.021897315979003906,0.35172176361083984,0.5079367756843567,0.03770744055509567,0.1407027393579483,0.3136531114578247,0.48389339447021484,0.04157821834087372,0.17038892209529877,0.30413946509361267,0.4816400408744812,0.04194098711013794,0.1731710582971573,0.3032478988170624,0.481428861618042,0.0419749841094017,0.17343181371688843,0.3031643331050873,0.4265822768211365,0.0541180744767189,0.24699731171131134,0.2723023295402527,0.4205816388130188,0.055446647107601166,0.255046010017395,0.2689257264137268,0.420019268989563,0.05557115748524666,0.25580033659935,0.26860928535461426,0.4143618643283844,0.06187701225280762,0.2536804676055908,0.27008065581321716,0.4093094766139984,0.06754647940397263,0.2517143487930298,0.2714296877384186,0.4088359773159027,0.06807782500982285,0.2515300512313843,0.27155613899230957,0.4087916314601898,0.06812762469053268,0.2515127956867218,0.2715679407119751,0.11449506133794785,0.7353576421737671,0.07265544682741165,0.0774918869137764,0.026336750015616417,0.9352313876152039,0.019077466800808907,0.01935443840920925,0.018074646592140198,0.9539633393287659,0.014056196436285973,0.013905859552323818,0.017300331965088844,0.9557188153266907,0.013585608452558517,0.013395225629210472,0.029622633010149002,0.9130000472068787,0.030234403908252716,0.027142951264977455,0.03097199648618698,0.9083234071731567,0.03205670043826103,0.0286478903144598,0.03109845705330372,0.9078850746154785,0.03222748264670372,0.028788931667804718,0.04486608877778053,0.8500855565071106,0.04586411267518997,0.059184253215789795,0.06158939003944397,0.7798676490783691,0.062423497438430786,0.09611944854259491,0.06315667182207108,0.7732868790626526,0.06397543102502823,0.09958098083734512,0.06330356001853943,0.7726701498031616,0.06412088125944138,0.09990538656711578,0.3948638439178467,0.37302419543266296,0.041565537452697754,0.19054639339447021,0.49418285489082336,0.2533186078071594,0.03480607643723488,0.21769247949123383,0.5034909248352051,0.24209992587566376,0.03417258709669113,0.22023655474185944,0.5043632984161377,0.24104854464530945,0.03411322459578514,0.2204749882221222,0.4903024435043335,0.23595060408115387,0.045260027050971985,0.22848694026470184,0.4884988069534302,0.23530110716819763,0.04668782278895378,0.2295123040676117,0.4883297085762024,0.23524022102355957,0.04682163894176483,0.22960840165615082,0.3068925440311432,0.14943093061447144,0.3972933888435364,0.146383136510849,0.08634655177593231,0.04512341320514679,0.8233296871185303,0.04520036652684212,0.0656772181391716,0.035347823053598404,0.8632573485374451,0.03571762517094612,0.06374010443687439,0.034431666135787964,0.8669992685317993,0.03482891246676445,0.041732288897037506,0.02697259560227394,0.9047970771789551,0.026498060673475266,0.03380957618355751,0.024293895810842514,0.9183936715126038,0.023502903059124947,0.033067066222429276,0.024042850360274315,0.9196678996086121,0.023222198709845543,0.03299747779965401,0.02401932328939438,0.9197872877120972,0.023195896297693253,0.059455256909132004,0.052369289100170135,0.8400514721870422,0.04812397435307503,0.06284400820732117,0.056000225245952606,0.8298391103744507,0.051316674798727036,0.06316160410642624,0.05634051561355591,0.8288819789886475,0.051615890115499496,0.06032193452119827,0.2324684113264084,0.6581482291221619,0.049061473459005356,0.0553102046251297,0.5402109026908875,0.35992783308029175,0.04455108195543289,0.054840512573719025,0.5690521597862244,0.3319789469242096,0.04412837699055672,0.0547964945435524,0.5717551708221436,0.32935959100723267,0.044088754802942276,0.08024785667657852,0.5345509648323059,0.3229964077472687,0.06220479682087898,0.08946770429611206,0.5210071802139282,0.32075750827789307,0.06876760721206665,0.0903317853808403,0.5197378993034363,0.3205476701259613,0.0693826675415039,0.09041275829076767,0.5196188688278198,0.3205280005931854,0.0694403126835823,0.07661779224872589,0.3431670665740967,0.23085233569145203,0.3493627905845642,0.07454279810190201,0.3166317939758301,0.21736647188663483,0.3914589583873749,0.0743483304977417,0.31414490938186646,0.21610258519649506,0.395404189825058,0.19104230403900146,0.21093478798866272,0.14556311070919037,0.45245981216430664,0.39500290155410767,0.030953627079725266,0.022486573085188866,0.5515568256378174],"ink":[0.6499308347702026,0.6041567325592041,0.48142603039741516,0.4199720323085785,0.4087887704372406,0.9557424187660217,0.9078472256660461,0.7726304531097412,0.504385232925415,0.4883151054382324,0.8672592639923096,0.9197902679443359,0.8287971019744873,0.5719428658485413,0.5196146965026855,0.3957540988922119,0.5617788434028625,0.539575457572937,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":4,"history":null,"cursor":0},"veils-1":{"time":500,"index":7,"frame":[29,30,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0.5891112089157104,0.007304469123482704,0.007260993123054504,0.30260440707206726,0.6443221569061279,0.007989035919308662,0.00794148538261652,0.3309641182422638,0.6494963765144348,0.008053192868828773,0.008005260489881039,0.333622008562088,0.6269674301147461,0.015161314979195595,0.014978754334151745,0.3428153395652771,0.6062871813774109,0.02155786007642746,0.021254083141684532,0.35089367628097534,0.6043490171432495,0.0221573356539011,0.021842198446393013,0.35165077447891235,0.6041674017906189,0.022213522344827652,0.021897315979003906,0.35172176361083984,0.5079367756843567,0.03770744055509567,0.1407027393579483,0.3136531114578247,0.48389339447021484,0.04157821834087372,0.17038892209529877,0.30413946509361267,0.4816400408744812,0.04194098711013794,0.1731710582971573,0.3032478988170624,0.481428861618042,0.0419749841094017,0.17343181371688843,0.3031643331050873,0.4265822768211365,0.0541180744767189,0.24699731171131134,0.2723023295402527,0.4205816388130188,0.055446647107601166,0.255046010017395,0.2689257264137268,0.420019268989563,0.05557115748524666,0.25580033659935,0.26860928535461426,0.4143618643283844,0.06187701225280762,0.2536804676055908,0.27008065581321716,0.4093094766139984,0.06754647940397263,0.2517143487930298,0.2714296877384186,0.4088359773159027,0.06807782500982285,0.2515300512313843,0.27155613899230957,0.4087916314601898,0.06812762469053268,0.2515127956867218,0.2715679407119751,0.11449506133794785,0.7353576421737671,0.07265544682741165,0.0774918869137764,0.026336750015616417,0.9352313876152039,0.019077466800808907,0.01935443840920925,0.018074646592140198,0.9539633393287659,0.014056196436285973,0.013905859552323818,0.017300331965088844,0.9557188153266907,0.013585608452558517,0.013395225629210472,0.029622633010149002,0.9130000472068787,0.030234403908252716,0.027142951264977455,0.03097199648618698,0.9083234071731567,0.03205670043826103,0.0286478903144598,0.03109845705330372,0.9078850746154785,0.03222748264670372,0.028788931667804718,0.04486608877778053,0.8500855565071106,0.04586411267518997,0.059184253215789795,0.06158939003944397,0.7798676490783691,0.062423497438430786,0.09611944854259491,0.06315667182207108,0.7732868790626526,0.06397543102502823,0.09958098083734512,0.06330356001853943,0.7726701498031616,0.06412088125944138,0.09990538656711578,0.06331302225589752,0.7726304531097412,0.06413024663925171,0.09992627799510956,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.26752153038978577,0.30583757162094116,0.338167279958725,0.37171319127082825,0.3982524275779724,0.40640735626220703,0.4013764262199402,0.30436331033706665,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":1.52,"history":[0.13571783900260925,0.4390077292919159,0.07936420291662216,0.685477077960968,0.13646891713142395,0.4384075403213501,0.0798090472817421,0.6845418810844421,0.13721999526023865,0.4378073215484619,0.08025389164686203,0.6836066246032715,0.13797108829021454,0.4372071325778961,0.08069872856140137,0.6826713681221008,0.13872216641902924,0.4366069436073303,0.0811435729265213,0.6817361116409302,0.13947324454784393,0.4360067546367645,0.08158841729164124,0.6808008551597595,0.14022432267665863,0.43540656566619873,0.08203326165676117,0.6798655986785889,0.14097541570663452,0.43480637669563293,0.0824781060218811,0.6789303421974182,0.14172649383544922,0.43420618772506714,0.08292295038700104,0.6779950857162476,0.14247757196426392,0.43360599875450134,0.08336778730154037,0.6770598292350769,0.1432286649942398,0.43300577998161316,0.08381263166666031,0.6761245727539062,0.1439797431230545,0.43240559101104736,0.08425747603178024,0.6751893758773804,0.1447308212518692,0.43180540204048157,0.08470232039690018,0.6742541193962097,0.1454818993806839,0.43120521306991577,0.08514716476202011,0.6733188629150391,0.1462329924106598,0.43060502409935,0.08559200167655945,0.6723836064338684,0.1469840705394745,0.4300048351287842,0.08603684604167938,0.6714483499526978,0.14773514866828918,0.4294046461582184,0.08648169040679932,0.6705130934715271,0.14848624169826508,0.4288044571876526,0.08692653477191925,0.6695778369903564,0.14923731982707977,0.4282042682170868,0.08737137913703918,0.6686425805091858,0.14998839795589447,0.4276040494441986,0.08781621605157852,0.6677073240280151,0.15073947608470917,0.4270038604736328,0.08826106041669846,0.6667720675468445,0.15149056911468506,0.426403671503067,0.08870590478181839,0.6658368706703186,0.15224164724349976,0.4258034825325012,0.08915074914693832,0.664901614189148,0.15299272537231445,0.4252032935619354,0.08959559351205826,0.6639663577079773,0.15374381840229034,0.42460310459136963,0.0900404304265976,0.6630311012268066,0.15449489653110504,0.42400291562080383,0.09048527479171753,0.662095844745636,0.15524597465991974,0.42340272665023804,0.09093011915683746,0.6611605882644653,0.15599705278873444,0.42280253767967224,0.0913749635219574,0.6602253317832947,0.15674814581871033,0.42220231890678406,0.09181980788707733,0.659290075302124,0.15749922394752502,0.42160212993621826,0.09226465225219727,0.6583548188209534,0.15825030207633972,0.42100194096565247,0.0927094891667366,0.6574195623397827,0.1590013951063156,0.42040175199508667,0.09315433353185654,0.6564843654632568,0.1597524732351303,0.4198015630245209,0.09359917789697647,0.6555491089820862,0.160503551363945,0.4192013740539551,0.0940440222620964,0.6546138525009155,0.1612546294927597,0.4186011850833893,0.09448886662721634,0.6536785960197449,0.1620057225227356,0.4180009961128235,0.09493370354175568,0.6527433395385742,0.1627568006515503,0.4174008071422577,0.09537854790687561,0.6518080830574036,0.163507878780365,0.4168005883693695,0.09582339227199554,0.6508728265762329,0.16425897181034088,0.4162003993988037,0.09626823663711548,0.6499375700950623,0.16501004993915558,0.4156002104282379,0.09671308100223541,0.6490023136138916,0.16576112806797028,0.4150000214576721,0.09715791791677475,0.648067057132721,0.16651220619678497,0.4143998324871063,0.09760276228189468,0.6471318602561951,0.16726329922676086,0.4137996435165405,0.09804760664701462,0.6461966037750244,0.16801437735557556,0.41319945454597473,0.09849245101213455,0.6452613472938538,0.16876545548439026,0.41259926557540894,0.09893729537725449,0.6443260908126831,0.16951654851436615,0.41199904680252075,0.09938213229179382,0.6433908343315125,0.17026762664318085,0.41139885783195496,0.09982697665691376,0.6424555778503418,0.17101870477199554,0.41079866886138916,0.10027182102203369,0.6415203213691711,0.17176978290081024,0.41019847989082336,0.10071666538715363,0.6405850648880005,0.17252087593078613,0.40959829092025757,0.10116150975227356,0.6396498084068298,0.17327195405960083,0.4089981019496918,0.1016063541173935,0.638714611530304,0.17402303218841553,0.408397912979126,0.10205119103193283,0.6377793550491333,0.17477412521839142,0.4077977240085602,0.10249603539705276,0.6368440985679626,0.17552520334720612,0.4071975350379944,0.1029408797621727,0.635908842086792,0.1762762814760208,0.4065973162651062,0.10338572412729263,0.6349735856056213,0.1770273596048355,0.4059971272945404,0.10383056849241257,0.6340383291244507,0.1777784526348114,0.4053969383239746,0.1042754054069519,0.63310307264328,0.1785295307636261,0.4047967493534088,0.10472024977207184,0.6321678161621094,0.1792806088924408,0.404196560382843,0.10516509413719177,0.6312325596809387,0.1800317019224167,0.4035963714122772,0.1056099385023117,0.6302973031997681,0.18078278005123138,0.4029961824417114,0.10605478286743164,0.6293621063232422,0.18153385818004608,0.40239599347114563,0.10649961978197098,0.6284268498420715,0.18228493630886078,0.40179580450057983,0.10694446414709091,0.6274915933609009,0.18287259340286255,0.4013262093067169,0.10729251801967621,0.6267598271369934,0.1832968145608902,0.4009872078895569,0.10754376649856567,0.6262316107749939,0.18372103571891785,0.40064820647239685,0.10779502242803574,0.6257033348083496,0.1841452717781067,0.4003092050552368,0.1080462783575058,0.6251751184463501,0.18456949293613434,0.3999702036380768,0.10829753428697586,0.6246468424797058,0.184993714094162,0.39963120222091675,0.10854879021644592,0.6241186261177063,0.18541793525218964,0.3992922008037567,0.10880004614591599,0.623590350151062,0.18584215641021729,0.3989531993865967,0.10905129462480545,0.6230621337890625,0.18626637756824493,0.39861419796943665,0.10930255055427551,0.6225338578224182,0.18669061362743378,0.3982751965522766,0.10955380648374557,0.6220056414604187,0.18711483478546143,0.39793622493743896,0.10980506241321564,0.6214773654937744,0.18753905594348907,0.39759722352027893,0.1100563183426857,0.6209491491317749,0.18796327710151672,0.3972582221031189,0.11030757427215576,0.6204208731651306,0.18838749825954437,0.39691922068595886,0.11055882275104523,0.6198926568031311,0.18881173431873322,0.39658021926879883,0.11081007868051529,0.6193643808364868,0.18923595547676086,0.3962412178516388,0.11106133460998535,0.6188361644744873,0.1896601766347885,0.39590221643447876,0.11131259053945541,0.618307888507843,0.19008439779281616,0.3955632150173187,0.11156384646892548,0.6177796721458435,0.1905086189508438,0.3952242136001587,0.11181510239839554,0.6172513961791992,0.19093284010887146,0.39488521218299866,0.112066350877285,0.6167231798171997,0.1913570761680603,0.3945462107658386,0.11231760680675507,0.6161949038505554,0.19178129732608795,0.394207239151001,0.11256886273622513,0.6156666874885559,0.1922055184841156,0.39386823773384094,0.11282011866569519,0.6151384115219116,0.19262973964214325,0.3935292363166809,0.11307137459516525,0.6146101951599121,0.1930539608001709,0.3931902348995209,0.11332262307405472,0.6140819787979126,0.19347818195819855,0.39285123348236084,0.11357387900352478,0.6135537028312683,0.1939024180173874,0.3925122320652008,0.11382513493299484,0.6130254864692688,0.19432663917541504,0.39217323064804077,0.1140763908624649,0.6124972105026245,0.1947508603334427,0.39183422923088074,0.11432764679193497,0.611968994140625,0.19517508149147034,0.3914952278137207,0.11457890272140503,0.6114407181739807,0.19559930264949799,0.39115622639656067,0.1148301512002945,0.6109125018119812,0.19602353870868683,0.39081722497940063,0.11508140712976456,0.6103842258453369,0.19644775986671448,0.390478253364563,0.11533266305923462,0.6098560094833374,0.19687198102474213,0.39013925194740295,0.11558391898870468,0.6093277335166931,0.19729620218276978,0.3898002505302429,0.11583517491817474,0.6087995171546936,0.19772042334079742,0.3894612491130829,0.1160864308476448,0.6082712411880493,0.19814464449882507,0.38912224769592285,0.11633767932653427,0.6077430248260498,0.19856888055801392,0.3887832462787628,0.11658893525600433,0.6072147488594055,0.19899310171604156,0.3884442448616028,0.1168401911854744,0.606686532497406,0.1994173228740692,0.38810524344444275,0.11709144711494446,0.6061582565307617,0.19984154403209686,0.3877662420272827,0.11734270304441452,0.6056300401687622,0.2002657651901245,0.3874272406101227,0.11759395897388458,0.6051017642021179,0.20068998634815216,0.38708826899528503,0.11784520745277405,0.6045735478401184,0.201114222407341,0.386749267578125,0.11809646338224411,0.6040452718734741,0.20153844356536865,0.38641026616096497,0.11834771931171417,0.6035170555114746,0.2019626647233963,0.38607126474380493,0.11859897524118423,0.6029887795448303,0.20238688588142395,0.3857322633266449,0.1188502311706543,0.6024605631828308,0.2028111070394516,0.38539326190948486,0.11910148710012436,0.6019322872161865,0.20323534309864044,0.38505426049232483,0.11935273557901382,0.601404070854187,0.2036595642566681,0.3847152590751648,0.11960399150848389,0.6008758544921875,0.20408378541469574,0.38437625765800476,0.11985524743795395,0.6003475785255432,0.2045080065727234,0.3840372562408447,0.12010650336742401,0.5998193621635437,0.20493222773075104,0.3836982548236847,0.12035775929689407,0.5992910861968994,0.2053564488887787,0.38335928320884705,0.12060901522636414,0.5987628698348999,0.20578068494796753,0.383020281791687,0.1208602637052536,0.5982345938682556,0.20620490610599518,0.382681280374527,0.12111151963472366,0.5977063775062561,0.20662912726402283,0.38234227895736694,0.12136277556419373,0.5971781015396118,0.20705334842205048,0.3820032775402069,0.12161403149366379,0.5966498851776123,0.20747756958007812,0.3816642761230469,0.12186528742313385,0.596121609210968,0.20790179073810577,0.38132527470588684,0.12211654335260391,0.5955933928489685,0.20832602679729462,0.3809862732887268,0.12236779183149338,0.5950651168823242,0.20875024795532227,0.3806472718715668,0.12261904776096344,0.5945369005203247,0.20917446911334991,0.38030827045440674,0.1228703036904335,0.5940086245536804,0.20952779054641724,0.3800259530544281,0.1230795681476593,0.5935686826705933,0.20988112688064575,0.3797436058521271,0.1232888326048851,0.5931287407875061,0.21023444831371307,0.37946125864982605,0.1234980970621109,0.5926887392997742,0.2105877697467804,0.379178911447525,0.1237073615193367,0.592248797416687,0.2109411060810089,0.378896564245224,0.1239166259765625,0.5918088555335999,0.21129442751407623,0.378614217042923,0.1241258904337883,0.5913688540458679,0.21164774894714355,0.37833186984062195,0.1243351548910141,0.5909289121627808,0.21200108528137207,0.3780495226383209,0.1245444193482399,0.5904889106750488,0.2123544067144394,0.3777671754360199,0.1247536838054657,0.5900489687919617,0.2127077281475067,0.37748482823371887,0.1249629482626915,0.5896090269088745,0.21306106448173523,0.37720251083374023,0.1251722127199173,0.5891690254211426,0.21341438591480255,0.3769201636314392,0.1253814697265625,0.5887290835380554,0.21376770734786987,0.3766378164291382,0.1255907416343689,0.5882891416549683,0.2141210436820984,0.37635546922683716,0.1257999986410141,0.5878491401672363,0.2144743651151657,0.37607312202453613,0.1260092705488205,0.5874091982841492,0.21482768654823303,0.3757907748222351,0.1262185275554657,0.586969256401062,0.21518102288246155,0.3755084276199341,0.1264277994632721,0.5865292549133301,0.21553434431552887,0.37522608041763306,0.1266370564699173,0.5860893130302429,0.2158876657485962,0.37494373321533203,0.1268463283777237,0.5856493711471558,0.2162410020828247,0.374661386013031,0.1270555853843689,0.5852093696594238,0.21659432351589203,0.37437906861305237,0.1272648572921753,0.5847694277763367,0.21694764494895935,0.37409672141075134,0.1274741142988205,0.5843294262886047,0.21730098128318787,0.3738143742084503,0.1276833862066269,0.5838894844055176,0.2176543027162552,0.3735320270061493,0.1278926432132721,0.5834495425224304,0.2180076241493225,0.37324967980384827,0.1281019151210785,0.5830095410346985,0.21836096048355103,0.37296733260154724,0.1283111721277237,0.5825695991516113,0.21871428191661835,0.3726849853992462,0.1285204440355301,0.5821296572685242,0.21906760334968567,0.3724026381969452,0.1287297010421753,0.5816896557807922,0.21942093968391418,0.37212029099464417,0.1289389729499817,0.5812497138977051,0.2197742611169815,0.37183794379234314,0.1291482299566269,0.5808097720146179,0.22012758255004883,0.3715556263923645,0.1293575018644333,0.580369770526886,0.22048090398311615,0.3712732791900635,0.1295667588710785,0.5799298286437988,0.22083424031734467,0.37099093198776245,0.1297760307788849,0.5794898867607117,0.221187561750412,0.3707085847854614,0.1299852877855301,0.5790498852729797,0.2215408831834793,0.3704262375831604,0.1301945596933365,0.5786099433898926,0.22189421951770782,0.3701438903808594,0.1304038166999817,0.5781699419021606,0.22224754095077515,0.36986154317855835,0.13061308860778809,0.5777300000190735,0.22260086238384247,0.3695791959762573,0.1308223456144333,0.5772900581359863,0.22295419871807098,0.3692968487739563,0.13103161752223969,0.5768500566482544,0.2233075201511383,0.3690145015716553,0.1312408745288849,0.5764101147651672,0.22366084158420563,0.36873218417167664,0.13145014643669128,0.5759701728820801,0.22401417791843414,0.3684498369693756,0.1316594034433365,0.5755301713943481,0.22436749935150146,0.3681674897670746,0.13186867535114288,0.575090229511261,0.2247208207845688,0.36788514256477356,0.13207793235778809,0.5746502876281738,0.2250741571187973,0.36760279536247253,0.13228720426559448,0.5742102861404419,0.22542747855186462,0.3673204481601715,0.13249646127223969,0.5737703442573547,0.22578079998493195,0.3670381009578705,0.13270573318004608,0.5733304023742676,0.22613413631916046,0.36675575375556946,0.13291499018669128,0.5728904008865356,0.22648745775222778,0.36647340655326843,0.1331242471933365,0.5724504590034485,0.2268407791852951,0.3661910593509674,0.13333351910114288,0.5720104575157166,0.22719411551952362,0.36590874195098877,0.13354277610778809,0.5715705156326294,0.22754743695259094,0.36562639474868774,0.13375204801559448,0.5711305737495422,0.22790075838565826,0.3653440475463867,0.13396130502223969,0.5706905722618103,0.22825409471988678,0.3650617003440857,0.13417057693004608,0.5702506303787231,0.2286074161529541,0.36477935314178467,0.13437983393669128,0.569810688495636,0.22896073758602142,0.36449700593948364,0.13458910584449768,0.569370687007904,0.22931407392024994,0.3642146587371826,0.13479836285114288,0.5689307451248169,0.22966739535331726,0.3639323115348816,0.13500763475894928,0.5684908032417297,0.23002071678638458,0.36364996433258057,0.13521689176559448,0.5680508017539978,0.2303740531206131,0.36336761713027954,0.13542616367340088,0.5676108598709106,0.23072737455368042,0.3630852997303009,0.13563542068004608,0.5671709179878235,0.23108069598674774,0.3628029525279999,0.13584469258785248,0.5667309165000916,0.23144429922103882,0.36251237988471985,0.13606004416942596,0.5662781596183777,0.23181818425655365,0.3622136116027832,0.13628147542476654,0.5658125877380371,0.23219206929206848,0.36191484332084656,0.1365029215812683,0.5653470158576965,0.2325659543275833,0.3616160750389099,0.13672436773777008,0.5648815035820007,0.23293983936309814,0.36131730675697327,0.13694579899311066,0.5644159317016602,0.23331372439861298,0.3610185384750366,0.13716724514961243,0.5639503598213196,0.2336876094341278,0.3607197403907776,0.137388676404953,0.563484787940979,0.23406149446964264,0.36042097210884094,0.13761012256145477,0.5630192160606384,0.23443537950515747,0.3601222038269043,0.13783155381679535,0.5625536441802979,0.2348092645406723,0.35982343554496765,0.13805299997329712,0.562088131904602,0.23518314957618713,0.359524667263031,0.1382744461297989,0.5616225600242615,0.23555701971054077,0.35922589898109436,0.13849587738513947,0.5611569881439209,0.2359309047460556,0.3589271306991577,0.13871732354164124,0.5606914162635803,0.23630478978157043,0.35862836241722107,0.1389387547969818,0.5602258443832397,0.23667867481708527,0.3583295941352844,0.13916020095348358,0.559760332107544,0.2370525598526001,0.3580307960510254,0.13938163220882416,0.5592947602272034,0.23742644488811493,0.35773202776908875,0.13960307836532593,0.5588291883468628,0.23780032992362976,0.3574332594871521,0.1398245245218277,0.5583636164665222,0.2381742149591446,0.35713449120521545,0.14004595577716827,0.5578980445861816,0.23854809999465942,0.3568357229232788,0.14026740193367004,0.5574324727058411,0.23892198503017426,0.35653695464134216,0.14048883318901062,0.5569669604301453,0.2392958700656891,0.3562381863594055,0.1407102793455124,0.5565013885498047,0.23966974020004272,0.35593941807746887,0.14093171060085297,0.5560358166694641,0.24004362523555756,0.3556406497955322,0.14115315675735474,0.5555702447891235,0.2404175102710724,0.3553418517112732,0.1413746029138565,0.555104672908783,0.24079139530658722,0.35504308342933655,0.14159603416919708,0.5546391010284424,0.24116528034210205,0.3547443151473999,0.14181748032569885,0.5541735887527466,0.24153916537761688,0.35444554686546326,0.14203891158103943,0.553708016872406,0.2419130504131317,0.3541467785835266,0.1422603577375412,0.5532424449920654,0.24228693544864655,0.35384801030158997,0.14248180389404297,0.5527768731117249,0.24266082048416138,0.3535492420196533,0.14270323514938354,0.5523113012313843,0.2430347055196762,0.3532504737377167,0.14292468130588531,0.5518457889556885,0.24340859055519104,0.35295167565345764,0.1431461125612259,0.5513802170753479,0.24378247559070587,0.352652907371521,0.14336755871772766,0.5509146451950073,0.2441563457250595,0.35235413908958435,0.14358898997306824,0.5504490733146667,0.24453023076057434,0.3520553708076477,0.14381043612957,0.5499835014343262,0.24490411579608917,0.35175660252571106,0.14403188228607178,0.5495179295539856,0.245278000831604,0.3514578342437744,0.14425331354141235,0.5490524172782898,0.24565188586711884,0.35115906596183777,0.14447475969791412,0.5485868453979492,0.24602577090263367,0.3508602976799011,0.1446961909532547,0.5481212735176086,0.2463996559381485,0.3505615293979645,0.14491763710975647,0.5476557016372681,0.24677354097366333,0.35026273131370544,0.14513906836509705,0.5471901297569275,0.24714742600917816,0.3499639630317688,0.14536051452159882,0.5467246174812317,0.247521311044693,0.34966519474983215,0.14558196067810059,0.5462590456008911,0.24789519608020782,0.3493664264678955,0.14580339193344116,0.5457934737205505,0.24826906621456146,0.34906765818595886,0.14602483808994293,0.54532790184021,0.2486429512500763,0.3487688899040222,0.1462462693452835,0.5448623299598694,0.24901683628559113,0.34847012162208557,0.14646771550178528,0.5443967580795288,0.24939072132110596,0.3481713533401489,0.14668914675712585,0.543931245803833,0.2497646063566208,0.3478725850582123,0.14691059291362762,0.5434656739234924,0.2501384913921356,0.34757378697395325,0.1471320390701294,0.5430001020431519,0.25051236152648926,0.3472750186920166,0.14735347032546997,0.5425345301628113,0.2508862614631653,0.34697625041007996,0.14757491648197174,0.5420689582824707,0.2512601315975189,0.3466774821281433,0.14779634773731232,0.5416033864021301,0.25163403153419495,0.34637871384620667,0.1480177938938141,0.5411378741264343,0.2520079016685486,0.34607994556427,0.14823922514915466,0.5406723022460938,0.2523818016052246,0.3457811772823334,0.14846067130565643,0.5402067303657532,0.25275567173957825,0.34548240900039673,0.1486821174621582,0.5397411584854126,0.2531295716762543,0.3451836407184601,0.14890354871749878,0.539275586605072,0.2535034418106079,0.34488484263420105,0.14912499487400055,0.5388100743293762,0.25387734174728394,0.3445860743522644,0.14934642612934113,0.5383445024490356,0.2542512118816376,0.34428730607032776,0.1495678722858429,0.5378789305686951,0.2546250820159912,0.3439885377883911,0.14978930354118347,0.5374133586883545,0.2549147307872772,0.34375709295272827,0.14996084570884705,0.5370526909828186,0.25520434975624084,0.34352564811706543,0.15013238787651062,0.5366920828819275,0.25549399852752686,0.3432942032814026,0.1503039300441742,0.5363314151763916,0.2557836174964905,0.34306275844573975,0.15047547221183777,0.5359707474708557,0.2560732364654541,0.3428313136100769,0.15064699947834015,0.5356101393699646,0.2563628852367401,0.34259986877441406,0.15081854164600372,0.5352494716644287,0.25665250420570374,0.3423684239387512,0.1509900838136673,0.5348888039588928,0.25694212317466736,0.3421369791030884,0.15116162598133087,0.5345281958580017,0.25723177194595337,0.34190553426742554,0.15133316814899445,0.5341675281524658,0.257521390914917,0.3416740894317627,0.15150469541549683,0.5338068604469299,0.257811039686203,0.34144264459609985,0.1516762375831604,0.5334462523460388,0.2581006586551666,0.341211199760437,0.15184777975082397,0.5330855846405029,0.25839027762413025,0.34097975492477417,0.15201932191848755,0.532724916934967,0.25867992639541626,0.34074831008911133,0.15219084918498993,0.5323643088340759,0.2589695453643799,0.3405168652534485,0.1523623913526535,0.53200364112854,0.2592591643333435,0.34028542041778564,0.15253393352031708,0.5316429734230042,0.2595488131046295,0.3400539755821228,0.15270547568798065,0.531282365322113,0.25983843207359314,0.33982253074645996,0.15287701785564423,0.5309216976165771,0.26012808084487915,0.3395910859107971,0.1530485451221466,0.5305610299110413,0.2604176998138428,0.3393596410751343,0.15322008728981018,0.5302004218101501,0.2607073187828064,0.33912819623947144,0.15339162945747375,0.5298397541046143,0.2609969675540924,0.3388967514038086,0.15356317162513733,0.5294790863990784,0.26128658652305603,0.33866530656814575,0.1537346988916397,0.5291184782981873,0.26157620549201965,0.3384338617324829,0.15390624105930328,0.5287578105926514,0.26186585426330566,0.33820244669914246,0.15407778322696686,0.5283971428871155,0.2621554732322693,0.3379710018634796,0.15424932539463043,0.5280365347862244,0.2624450922012329,0.3377395570278168,0.154420867562294,0.5276758670806885,0.2627347409725189,0.33750811219215393,0.1545923948287964,0.5273151993751526,0.26302435994148254,0.3372766673564911,0.15476393699645996,0.5269545316696167,0.26331400871276855,0.33704522252082825,0.15493547916412354,0.5265939235687256,0.2636036276817322,0.3368137776851654,0.1551070213317871,0.5262332558631897,0.2638932466506958,0.33658233284950256,0.15527856349945068,0.5258725881576538,0.2641828954219818,0.3363508880138397,0.15545009076595306,0.5255119800567627,0.26447251439094543,0.3361194431781769,0.15562163293361664,0.5251513123512268,0.26476213335990906,0.33588799834251404,0.1557931751012802,0.5247906446456909,0.26505178213119507,0.3356565535068512,0.1559647172689438,0.5244300365447998,0.2653414011001587,0.33542510867118835,0.15613624453544617,0.5240693688392639,0.2656310498714447,0.3351936638355255,0.15630778670310974,0.523708701133728,0.2659206688404083,0.33496221899986267,0.15647932887077332,0.5233480930328369,0.26621028780937195,0.33473077416419983,0.1566508710384369,0.522987425327301,0.26649993658065796,0.334499329328537,0.15682241320610046,0.5226267576217651,0.2667895555496216,0.33426788449287415,0.15699394047260284,0.522266149520874,0.2670791745185852,0.3340364396572113,0.15716548264026642,0.5219054818153381,0.2673688232898712,0.33380499482154846,0.15733702480793,0.5215448141098022,0.26765844225883484,0.3335735499858856,0.15750856697559357,0.5211842060089111,0.26794809103012085,0.3333421051502228,0.15768009424209595,0.5208235383033752,0.2682377099990845,0.33311066031455994,0.15785163640975952,0.5204628705978394,0.2685273289680481,0.3328792154788971,0.1580231785774231,0.5201022624969482,0.2688169777393341,0.33264777064323425,0.15819472074508667,0.5197415947914124,0.26910659670829773,0.3324163258075714,0.15836626291275024,0.5193809270858765,0.26939621567726135,0.33218488097190857,0.15853779017925262,0.5190203189849854,0.26968586444854736,0.3319534361362457,0.1587093323469162,0.5186596512794495,0.269975483417511,0.3317219913005829,0.15888087451457977,0.5182989835739136,0.270265132188797,0.33149054646492004,0.15905241668224335,0.5179383754730225,0.2705547511577606,0.3312591016292572,0.15922395884990692,0.5175777077674866,0.27084437012672424,0.33102765679359436,0.1593954861164093,0.5172170400619507,0.27113401889801025,0.3307962119579315,0.15956702828407288,0.5168564319610596,0.2714236378669739,0.3305647671222687,0.15973857045173645,0.5164957642555237,0.2717132568359375,0.33033332228660583,0.15991011261940002,0.5161350965499878,0.2720029056072235,0.330101877450943,0.1600816398859024,0.5157744884490967,0.27229252457618713,0.32987043261528015,0.16025318205356598,0.5154138207435608,0.27258214354515076,0.3296389877796173,0.16042472422122955,0.5150531530380249,0.27277159690856934,0.3294876217842102,0.16053691506385803,0.5148172974586487,0.2728608250617981,0.32941630482673645,0.1605897694826126,0.5147061944007874,0.27295005321502686,0.3293450176715851,0.1606426239013672,0.5145950317382812,0.2730392813682556,0.32927370071411133,0.16069546341896057,0.5144839286804199,0.2731285095214844,0.3292023837566376,0.16074831783771515,0.5143728256225586,0.2732177674770355,0.3291310966014862,0.16080117225646973,0.5142617225646973,0.2733069956302643,0.32905977964401245,0.1608540266752243,0.5141506195068359,0.27339622378349304,0.3289884626865387,0.1609068661928177,0.5140394568443298,0.2734854519367218,0.32891717553138733,0.16095972061157227,0.5139283537864685,0.27357468008995056,0.3288458585739136,0.16101257503032684,0.5138172507286072,0.2736639380455017,0.3287745416164398,0.16106542944908142,0.5137061476707458,0.27375316619873047,0.32870325446128845,0.1611182689666748,0.5135950446128845,0.27384239435195923,0.3286319375038147,0.16117112338542938,0.5134839415550232,0.273931622505188,0.32856062054634094,0.16122397780418396,0.5133727788925171,0.27402085065841675,0.3284893333911896,0.16127681732177734,0.5132616758346558,0.2741101086139679,0.3284180164337158,0.16132967174053192,0.5131505727767944,0.27419933676719666,0.32834669947624207,0.1613825261592865,0.5130394697189331,0.2742885649204254,0.3282754123210907,0.16143538057804108,0.5129283666610718,0.2743777930736542,0.32820409536361694,0.16148822009563446,0.5128172039985657,0.27446702122688293,0.3281327784061432,0.16154107451438904,0.5127061009407043,0.2745562493801117,0.3280614912509918,0.16159392893314362,0.512594997882843,0.27464550733566284,0.32799017429351807,0.1616467833518982,0.5124838948249817,0.2747347354888916,0.3279188573360443,0.16169962286949158,0.5123727917671204,0.27482396364212036,0.32784757018089294,0.16175247728824615,0.5122616291046143,0.2749131917953491,0.3277762532234192,0.16180533170700073,0.5121505260467529,0.2750024199485779,0.32770493626594543,0.1618581861257553,0.5120394229888916,0.27509167790412903,0.32763364911079407,0.1619110256433487,0.5119283199310303,0.2751809060573578,0.3275623321533203,0.16196388006210327,0.511817216873169,0.27527013421058655,0.32749101519584656,0.16201673448085785,0.5117061138153076,0.2753593623638153,0.3274197280406952,0.16206957399845123,0.5115949511528015,0.27544859051704407,0.32734841108322144,0.1621224284172058,0.5114838480949402,0.2755378484725952,0.3272770941257477,0.1621752828359604,0.5113727450370789,0.275627076625824,0.3272058069705963,0.16222813725471497,0.5112616419792175,0.27571630477905273,0.32713449001312256,0.16228097677230835,0.5111505389213562,0.2758055329322815,0.3270631730556488,0.16233383119106293,0.5110393762588501,0.27589476108551025,0.32699188590049744,0.1623866856098175,0.5109282732009888,0.275983989238739,0.3269205689430237,0.16243954002857208,0.5108171701431274,0.27607324719429016,0.3268492519855499,0.16249237954616547,0.5107060670852661,0.2761624753475189,0.32677796483039856,0.16254523396492004,0.5105949640274048,0.2762517035007477,0.3267066478729248,0.16259808838367462,0.5104838609695435,0.27634093165397644,0.32663533091545105,0.162650927901268,0.5103726983070374,0.2764301598072052,0.3265640437602997,0.16270378232002258,0.510261595249176,0.27651941776275635,0.3264927268028259,0.16275663673877716,0.5101504921913147,0.2766086459159851,0.3264214098453522,0.16280949115753174,0.5100393891334534,0.27669787406921387,0.3263501226902008,0.16286233067512512,0.509928286075592,0.2767871022224426,0.32627880573272705,0.1629151850938797,0.5098171234130859,0.2768763303756714,0.3262074887752533,0.16296803951263428,0.5097060203552246,0.27696558833122253,0.32613620162010193,0.16302089393138885,0.5095949172973633,0.2770548164844513,0.3260648846626282,0.16307373344898224,0.509483814239502,0.27714404463768005,0.3259935677051544,0.16312658786773682,0.5093727111816406,0.2772332727909088,0.32592228055000305,0.1631794422864914,0.5092615485191345,0.2773225009441376,0.3258509635925293,0.16323228180408478,0.5091504454612732,0.27741172909736633,0.32577964663505554,0.16328513622283936,0.5090393424034119,0.2775009870529175,0.3257083594799042,0.16333799064159393,0.5089282393455505,0.27759021520614624,0.3256370425224304,0.1633908450603485,0.5088171362876892,0.277679443359375,0.32556572556495667,0.1634436845779419,0.5087060332298279,0.27776867151260376,0.3254944384098053,0.16349653899669647,0.5085948705673218,0.2778578996658325,0.32542312145233154,0.16354939341545105,0.5084837675094604,0.27794715762138367,0.3253518044948578,0.16360224783420563,0.5083726644515991,0.2780363857746124,0.3252805173397064,0.163655087351799,0.5082615613937378,0.2781256139278412,0.32520920038223267,0.1637079417705536,0.5081504583358765,0.27821484208106995,0.3251378834247589,0.16376079618930817,0.5080392956733704,0.2783040702342987,0.32506659626960754,0.16381365060806274,0.507928192615509,0.27824658155441284,0.325112521648407,0.1637796014547348,0.5079997777938843,0.27818912267684937,0.3251584470272064,0.16374555230140686,0.5080713629722595,0.2781316339969635,0.32520440220832825,0.16371150314807892,0.5081429481506348,0.27807414531707764,0.3252503275871277,0.16367745399475098,0.50821453332901,0.2780166566371918,0.3252962827682495,0.16364340484142303,0.5082861185073853,0.2779591679573059,0.32534220814704895,0.1636093556880951,0.5083577036857605,0.27790167927742004,0.3253881335258484,0.16357530653476715,0.5084292888641357,0.2778441905975342,0.3254340887069702,0.1635412722826004,0.508500874042511,0.2777867019176483,0.32548001408576965,0.16350722312927246,0.5085724592208862,0.27772921323776245,0.3255259692668915,0.16347317397594452,0.5086440443992615,0.2776717245578766,0.3255718946456909,0.16343912482261658,0.5087156295776367,0.2776142358779907,0.32561782002449036,0.16340507566928864,0.508787214756012,0.27755674719810486,0.3256637752056122,0.1633710265159607,0.5088587999343872,0.2774992883205414,0.3257097005844116,0.16333697736263275,0.5089303255081177,0.2774417996406555,0.32575565576553345,0.1633029282093048,0.5090019106864929,0.27738431096076965,0.3258015811443329,0.16326889395713806,0.5090734958648682,0.2773268222808838,0.3258475065231323,0.16323484480381012,0.5091450810432434,0.2772693336009979,0.32589346170425415,0.16320079565048218,0.5092166662216187,0.27721184492111206,0.3259393870830536,0.16316674649715424,0.5092882513999939,0.2771543562412262,0.3259853422641754,0.1631326973438263,0.5093598365783691,0.27709686756134033,0.32603126764297485,0.16309864819049835,0.5094314217567444,0.27703937888145447,0.3260772228240967,0.1630645990371704,0.5095030069351196,0.2769818902015686,0.3261231482028961,0.16303054988384247,0.5095745921134949,0.27692440152168274,0.32616907358169556,0.16299651563167572,0.5096461772918701,0.2768669128417969,0.3262150287628174,0.16296246647834778,0.5097177624702454,0.2768094539642334,0.3262609541416168,0.16292841732501984,0.5097893476486206,0.27675196528434753,0.32630690932273865,0.1628943681716919,0.5098609328269958,0.27669447660446167,0.3263528347015381,0.16286031901836395,0.5099325180053711,0.2766369879245758,0.3263987600803375,0.162826269865036,0.5100041031837463,0.27657949924468994,0.32644471526145935,0.16279222071170807,0.5100756883621216,0.2765220105648041,0.3264906406402588,0.16275817155838013,0.5101472735404968,0.2764645218849182,0.3265365958213806,0.16272413730621338,0.5102188587188721,0.27640703320503235,0.32658252120018005,0.16269008815288544,0.5102903842926025,0.2763495445251465,0.3266284465789795,0.1626560389995575,0.5103619694709778,0.2762920558452606,0.3266744017601013,0.16262198984622955,0.510433554649353,0.27623456716537476,0.32672032713890076,0.1625879406929016,0.5105051398277283,0.2761770784854889,0.3267662823200226,0.16255389153957367,0.5105767250061035,0.2761196196079254,0.326812207698822,0.16251984238624573,0.5106483101844788,0.27606213092803955,0.32685813307762146,0.16248579323291779,0.510719895362854,0.2760046422481537,0.3269040882587433,0.16245175898075104,0.5107914805412292,0.2759471535682678,0.3269500136375427,0.1624177098274231,0.5108630657196045,0.27588966488838196,0.32699596881866455,0.16238366067409515,0.5109346508979797,0.2758321762084961,0.327041894197464,0.1623496115207672,0.511006236076355,0.27577468752861023,0.3270878195762634,0.16231556236743927,0.5110778212547302,0.27571719884872437,0.32713377475738525,0.16228151321411133,0.5111494064331055,0.2756597101688385,0.3271797001361847,0.1622474640607834,0.5112209916114807,0.27560222148895264,0.3272256553173065,0.16221341490745544,0.511292576789856,0.2755447328090668,0.32727158069610596,0.1621793806552887,0.5113641619682312,0.2754872441291809,0.3273175060749054,0.16214533150196075,0.5114357471466064,0.27542978525161743,0.3273634612560272,0.1621112823486328,0.5115073323249817,0.27537229657173157,0.32740938663482666,0.16207723319530487,0.5115788578987122,0.2753148078918457,0.3274553418159485,0.16204318404197693,0.5116504430770874,0.27525731921195984,0.3275012671947479,0.162009134888649,0.5117220282554626,0.275199830532074,0.32754719257354736,0.16197508573532104,0.5117936134338379,0.2751423418521881,0.3275931477546692,0.1619410365819931,0.5118651986122131,0.27508485317230225,0.32763907313346863,0.16190700232982635,0.5119367837905884,0.2750273644924164,0.32768502831459045,0.1618729531764984,0.5120083689689636,0.2749698758125305,0.3277309536933899,0.16183890402317047,0.5120799541473389,0.27491238713264465,0.32777687907218933,0.16180485486984253,0.5121515393257141,0.2748548984527588,0.32782283425331116,0.1617708057165146,0.5122231245040894,0.2747974395751953,0.3278687596321106,0.16173675656318665,0.5122947096824646,0.27473995089530945,0.3279147148132324,0.1617027074098587,0.5123662948608398,0.27416664361953735,0.3283728063106537,0.1613631695508957,0.5130801796913147,0.2730775475502014,0.32924312353134155,0.1607181280851364,0.5144363045692444,0.2719884514808655,0.33011341094970703,0.16007310152053833,0.5157924294471741,0.27089935541152954,0.3309837281703949,0.15942806005477905,0.5171485543251038,0.269810289144516,0.3318540155887604,0.15878301858901978,0.5185047388076782,0.26872119307518005,0.33272430300712585,0.1581379920244217,0.5198608636856079,0.2676320970058441,0.3335946202278137,0.15749295055866241,0.5212169885635376,0.2665430009365082,0.3344649076461792,0.15684790909290314,0.5225731730461121,0.26545390486717224,0.3353351950645447,0.15620288252830505,0.5239292979240417,0.2643648087978363,0.33620551228523254,0.15555784106254578,0.5252854228019714,0.26327571272850037,0.337075799703598,0.1549127995967865,0.5266416072845459,0.26218661665916443,0.3379460871219635,0.15426777303218842,0.5279977321624756,0.2610975205898285,0.33881640434265137,0.15362273156642914,0.5293538570404053,0.26000842452049255,0.33968669176101685,0.15297769010066986,0.530709981918335,0.2589193284511566,0.3405569791793823,0.15233266353607178,0.5320661664009094,0.25783026218414307,0.3414272964000702,0.1516876220703125,0.5334222912788391,0.25674116611480713,0.34229758381843567,0.15104258060455322,0.5347784161567688,0.2556520700454712,0.34316790103912354,0.15039755403995514,0.5361346006393433,0.25456297397613525,0.344038188457489,0.14975251257419586,0.537490725517273,0.2534738779067993,0.3449084758758545,0.14910747110843658,0.5388468503952026,0.2523847818374634,0.34577879309654236,0.1484624445438385,0.5402030348777771,0.25129568576812744,0.34664908051490784,0.14781740307807922,0.5415591597557068,0.2502065896987915,0.3475193679332733,0.14717236161231995,0.5429152846336365,0.24911749362945557,0.3483896851539612,0.14652733504772186,0.5442714095115662,0.24802841246128082,0.34925997257232666,0.14588229358196259,0.5456275939941406,0.24693931639194489,0.35013025999069214,0.1452372521162033,0.5469837188720703,0.24585022032260895,0.35100057721138,0.14459222555160522,0.54833984375,0.244761124253273,0.3518708646297455,0.14394718408584595,0.5496960282325745,0.24367202818393707,0.35274118185043335,0.14330214262008667,0.5510521531105042,0.24258294701576233,0.35361146926879883,0.1426571160554886,0.5524082779884338,0.2414938509464264,0.3544817566871643,0.1420120745897293,0.5537644624710083,0.24040475487709045,0.3553520739078522,0.14136703312397003,0.555120587348938,0.23931565880775452,0.35622236132621765,0.14072200655937195,0.5564767122268677,0.23822656273841858,0.35709264874458313,0.14007696509361267,0.5578328967094421,0.23713746666908264,0.357962965965271,0.1394319236278534,0.5591890215873718,0.2360483855009079,0.3588332533836365,0.1387868970632553,0.5605451464653015,0.23495928943157196,0.35970354080200195,0.13814185559749603,0.5619012713432312,0.23387019336223602,0.3605738580226898,0.13749681413173676,0.5632574558258057,0.23278109729290009,0.3614441454410553,0.13685178756713867,0.5646135807037354,0.23169200122356415,0.3623144328594208,0.1362067461013794,0.565969705581665,0.2306029200553894,0.36318475008010864,0.13556170463562012,0.5673258900642395,0.22951382398605347,0.3640550374984741,0.13491667807102203,0.5686820149421692,0.22842472791671753,0.364925354719162,0.13427163660526276,0.5700381398200989,0.2273356318473816,0.36579564213752747,0.13362659513950348,0.5713943243026733,0.22624653577804565,0.36666592955589294,0.1329815685749054,0.572750449180603,0.22515743970870972,0.3675362467765808,0.13233652710914612,0.5741065740585327,0.22406835854053497,0.3684065341949463,0.13169148564338684,0.5754626989364624,0.22297926247119904,0.36927682161331177,0.13104645907878876,0.5768188834190369,0.2218901664018631,0.37014713883399963,0.13040141761302948,0.5781750082969666,0.22080107033252716,0.3710174262523651,0.1297563761472702,0.5795311331748962,0.21971197426319122,0.3718877136707306,0.12911134958267212,0.5808873176574707,0.21862287819385529,0.37275803089141846,0.12846630811691284,0.5822434425354004,0.21753379702568054,0.37362831830978394,0.12782126665115356,0.5835995674133301,0.2164447009563446,0.3744986057281494,0.12717624008655548,0.5849557518959045,0.21535560488700867,0.3753689229488373,0.1265311986207962,0.5863118767738342,0.21426650881767273,0.37623921036720276,0.12588615715503693,0.5876680016517639,0.2131774127483368,0.3771095275878906,0.12524113059043884,0.5890241861343384,0.21208833158016205,0.3779798150062561,0.12459608912467957,0.5903803110122681,0.2109992355108261,0.3788501024246216,0.12395105510950089,0.5917364358901978,0.20991013944149017,0.37972041964530945,0.1233060210943222,0.5930925607681274,0.20882104337215424,0.3805907070636749,0.12266097962856293,0.5944487452507019,0.2077319473028183,0.3814609944820404,0.12201594561338425,0.5958048701286316],"cursor":0},"kinks":{"time":1100,"index":17,"frame":[19,60,0.5523571968078613,3431.795166015625,0,0,0,0,0,0,0,0,0,0,0,0,0.9499531984329224,0.5211740136146545,0.9345710873603821,46,0.23119047284126282,-0.01862887665629387,0.9345710873603821,0,-0.15996801853179932,-0.6257960200309753,-0.11208056658506393,47,-0.11286235600709915,-0.9917823076248169,-0.11208056658506393,0,-0.4997450113296509,-0.7881917357444763,-0.11208056658506393,0,0.32302284240722656,-0.7117401361465454,-0.41729164123535156,10,2.0950253009796143,0.2610878646373749,-0.41729164123535156,0,1.3225549459457397,0.7485990524291992,1.615511178970337,39,0.638798713684082,-1.645055890083313,1.615511178970337,0,-0.9967934489250183,-1.51154625415802,1.615511178970337,0,0.9121440052986145,-1.2363518476486206,-1.1377043724060059,5,1.6115320920944214,0.04101122170686722,-1.1377043724060059,0,0.8598812818527222,0.4494071900844574,1.019695520401001,40,0.5384522676467896,-0.43129682540893555,1.019695520401001,0,0.11501803249120712,-0.5521027445793152,1.019695520401001,0,-0.10168181359767914,-0.5544606447219849,1.019695520401001,0,-0.5288325548171997,-0.6488872170448303,1.019695520401001,0,0.8744825720787048,-0.9141007661819458,-0.6132729053497314,1,1.797088861465454,0.12813477218151093,-0.6132729053497314,0,1.4311347007751465,-0.07875531911849976,1.5714240074157715,35,-0.3426007330417633,-1.258774995803833,-0.02725548855960369,0,0.032872527837753296,-2.80234956741333,-0.02725548855960369,0,0.03553876653313637,-0.844478964805603,-0.02725548855960369,0,1.8052515983581543,0.4934993386268616,0.33449268341064453,25,1.9062293767929077,0.41488125920295715,0.33449268341064453,0,0.4491465389728546,0.05810720473527908,0.33449268341064453,0,-0.05534329637885094,-0.9234635829925537,0.33449268341064453,0,-0.29948994517326355,-1.0491646528244019,-0.16317667067050934,20,-0.6522992253303528,-0.8865815997123718,-0.16317667067050934,0,0.2648289203643799,-0.3840762972831726,-0.48888707160949707,34,1.7336623668670654,-0.20257914066314697,-0.48888707160949707,0,1.4821290969848633,0.36590176820755005,-0.48888707160949707,0,0.32491713762283325,-0.8989589810371399,-0.48888707160949707,0,0.4750589430332184,-2.349900484085083,-0.48888707160949707,0,0.006937270984053612,-0.7777137756347656,-0.48888707160949707,0,1.5343601703643799,0.05487138032913208,0.08756321668624878,29,1.560337781906128,-0.23988696932792664,0.08756321668624878,0,-0.038427237421274185,-0.11392855644226074,0.08756321668624878,0,-0.23534910380840302,-0.8302873969078064,0.08756321668624878,0,-0.2785022258758545,-0.6824401021003723,-0.1198623776435852,29,-0.04004282131791115,-0.5464670062065125,-0.1198623776435852,0,0.042802371084690094,-0.009829867631196976,-0.1198623776435852,0,1.1277239322662354,0.5654577612876892,0.05633655935525894,2,1.3057421445846558,0.4468252956867218,0.05633655935525894,0,-0.3035566508769989,-0.3962063193321228,0.05633655935525894,0,-0.6673214435577393,-1.7838845252990723,0.05633655935525894,0,-0.17805254459381104,-0.7798803448677063,0.05633655935525894,0,1.0586408376693726,0.3830982446670532,0.5123895406723022,41,1.2052721977233887,0.3617451786994934,0.5123895406723022,0,0.08040262013673782,0.024055542424321175,0.5123895406723022,0,-0.08776600658893585,-0.5042355060577393,0.014698506332933903,9,-0.25998660922050476,-0.30723848938941956,0.014698506332933903,0,-0.4214645028114319,-2.782459259033203,-0.6872398853302002,8,-0.37786439061164856,-0.4421941637992859,-0.6872398853302002,0,2.405740261077881,0.5956915020942688,0.10414870083332062,10,1.6422806978225708,1.236515998840332,0.10414870083332062,0,0.15620312094688416,-1.9148268699645996,1.1766817569732666,4,-1.301618218421936,-3.0910136699676514,1.1766817569732666,0,-0.45415356755256653,-0.968600869178772,1.1766817569732666,0,1.4445338249206543,0.5183855891227722,1.1766817569732666,0],"ink":[0.5436748266220093,0.753698468208313,0.3904084265232086,0.3759080469608307,0.44286325573921204,0.40594735741615295,0.5256373882293701,0.5004943013191223,0.42838695645332336,0.2625986337661743,0.2939178943634033,0.7247115969657898,0.33942413330078125,0.691236674785614,0.5625630617141724,0.44591888785362244,0.5229498147964478,0.5523571968078613,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":1.57,"history":null,"cursor":0},"links":{"time":1100,"index":17,"frame":[68,69,3865.58251953125,13799.9580078125,20307.833984375,3721.080078125,12669.494140625,21354.779296875,0,0,0,0,0,0,0,0,7.3367390632629395,0,0,6.472268104553223,0,0,5.384654521942139,0,0,4.726388931274414,0,0,4.5635552406311035,0,0,4.338551044464111,0,0,3.9452407360076904,0,0,3.6060705184936523,0,0,3.329097270965576,0,0,3.079054832458496,0,0,2.855621814727783,0,0,2.660125255584717,0,0,2.4805874824523926,6.993338584899902,0,2.3162946701049805,6.432624816894531,0,2.180121660232544,5.418946266174316,0,2.059169292449951,4.723683834075928,0,1.9516116380691528,4.334940433502197,0,1.8564671277999878,3.9499454498291016,0,1.7724449634552002,3.6051137447357178,0,1.6974974870681763,3.1554391384124756,0,1.6251176595687866,2.8555915355682373,0,1.516139030456543,2.659233570098877,0,1.4699807167053223,2.316214084625244,0,1.429942011833191,2.1801750659942627,0,1.3942034244537354,2.059253215789795,0,1.3624316453933716,1.8568366765975952,6.756129741668701,1.3325064182281494,1.7723432779312134,6.055347919464111,1.3074932098388672,1.697312355041504,4.726660251617432,1.2863249778747559,1.625347375869751,4.340829372406006,1.2668354511260986,1.567348837852478,3.7697975635528564,1.250060796737671,1.4703270196914673,3.3290469646453857,1.2353899478912354,1.4296740293502808,2.9016032218933105,1.222275733947754,1.3939412832260132,2.658973455429077,1.2107828855514526,1.3625017404556274,2.480829954147339,1.199790358543396,1.3324586153030396,2.180129051208496,1.183273434638977,1.3075655698776245,2.059528350830078,1.1766560077667236,1.2860437631607056,1.856170892715454,1.170812726020813,1.2498260736465454,1.7721489667892456,1.165432333946228,1.2352666854858398,1.625548243522644,1.160888910293579,1.2224267721176147,1.567354440689087,6.781729221343994,1.2109968662261963,1.4699245691299438,5.915332794189453,1.1996877193450928,1.4294928312301636,5.248015403747559,1.183261513710022,1.3621339797973633,4.64772891998291,1.176788091659546,1.332426905632019,3.9125821590423584,0.9831386804580688,1.2863247394561768,3.5889952182769775,1.1707133054733276,1.2668958902359009,3.0477187633514404,1.1656616926193237,1.250321388244629,2.8302037715911865,1.1612229347229004,1.2224359512329102,2.4687721729278564,0.9891788363456726,1.2108832597732544,2.317465305328369,5.09471321105957,1.1997816562652588,2.055079698562622,6.689692497253418,1.1910929679870605,1.9511250257492065,5.915067195892334,1.183241367340088,1.7760251760482788,4.651907444000244,1.1767799854278564,1.6386078596115112,4.286777019500732,1.1656420230865479,1.5809422731399536,3.9123318195343018,1.161118984222412,1.480675220489502,3.588179588317871,4.595991134643555,1.4404499530792236,3.289018154144287,6.722619533538818,1.3738477230072021,3.0473973751068115,5.913087844848633,1.3453541994094849,2.639382839202881,4.644684314727783,1.2980324029922485,2.4687795639038086,4.282092571258545,1.277185082435608,2.318125009536743,3.911419630050659,1.2443288564682007,2.0562844276428223,3.2897071838378906,1.2301876544952393,1.9512306451797485,3.047254800796509,1.2068865299224854,1.7759584188461304,2.8308725357055664,1.1881120204925537,1.7025867700576782,2.639146566390991,1.179710030555725,1.5802977085113525,2.4689290523529053,1.1656522750854492,1.529697299003601,2.318248987197876,7.4128947257995605,1.4409364461898804,2.184056520462036,6.022501468658447,1.4051955938339233,1.654447317123413,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.1840171366930008,0.22749251127243042,0.2707916796207428,0.31115472316741943,0.34489959478378296,0.36354953050613403,0.3674277067184448,0.36209768056869507,0.35851365327835083,0.3517399728298187,0.3406752049922943,0.34083572030067444,0.3458271920681,0.3524720072746277,0.35750702023506165,0.3572841286659241,0.3755866289138794,0.38316670060157776,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":423,"history":null,"cursor":0},"ears":{"time":1100,"index":17,"frame":[29,0,0.6158400177955627,0.5799999833106995,0.7099205255508423,0,1100,0,0,0,0,0,0,0,0,0,572,590,607,625,643,661,679,697,715,732,750,768,786,804,822,840,857,875,893,911,929,947,965,982,1000,1018,1036,1054,1072,1090,536,554,0.5471203923225403,0,0,0,0,0,0.07779553532600403,0.07141979038715363,0.3281288146972656,0,0,0,0.06082218140363693,0.06988861411809921,0.0836549624800682,0,0.5890119671821594,0,0,0,0,0,0.07451467961072922,0.07650863379240036,0.24943247437477112,0,0,0.06855418533086777,0.053354185074567795,0.06019092723727226,0.05741012468934059,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ink":[0.21748681366443634,0.18115325272083282,0.16660815477371216,0.1547808051109314,0.279376357793808,0.21573475003242493,0.18142057955265045,0.1675156205892563,0.3412439227104187,0.29119542241096497,0.21159513294696808,0.1862332820892334,0.1670493483543396,0.2812557518482208,0.22284458577632904,0.18245042860507965,0.38674262166023254,0.296175092458725,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":28,"history":null,"cursor":0},"volts":{"time":1100,"index":17,"frame":[4,60,13,40.52766036987305,0,0,0,0,0,0,0,0,0,0,0,0,26.00487518310547,0.8071803450584412,0.28412148356437683,245.2486572265625,26.99131965637207,0.9825770258903503,0.5241381525993347,245.95196533203125,26.58676528930664,0.1709377020597458,0.7783924341201782,246.7665252685547,25.71915626525879,0.37411174178123474,0.04534892737865448,247.68760681152344,25.399084091186523,0.3509376049041748,0.06640159338712692,248.39894104003906,26.897716522216797,0.16284367442131042,0.6233269572257996,270.8341979980469,26.557222366333008,0.7798059582710266,0.3120364844799042,272.24407958984375,25.618206024169922,0.42011600732803345,0.023015858605504036,273.58331298828125,24.883413314819336,0.08247461915016174,0.7536920309066772,274.841064453125,24.535341262817383,0.7654035091400146,0.5038509964942932,276.007080078125,24.370460510253906,0.46725568175315857,0.27254459261894226,277.07177734375,23.439050674438477,0.18622733652591705,0.05697856843471527,278.0262145996094,22.96187973022461,0.9203708171844482,0.854871392250061,278.8623962402344,22.735843658447266,0.6676103472709656,0.6651231646537781,279.5732116699219,22.27602767944336,0.42575836181640625,0.48581594228744507,280.1525573730469,21.469947814941406,0.19253350794315338,0.3129935562610626,280.595458984375,21.088109970092773,0.9655800461769104,0.14497187733650208,280.8980712890625,20.9072322845459,0.7424880266189575,0.9801245331764221,281.05780029296875,20.328950881958008,0.5208138227462769,0.8158897757530212,281.0732421875,19.818666458129883,0.2981015741825104,0.6487635374069214,280.94427490234375,19.576942443847656,0.07190429419279099,0.47713109850883484,280.6719970703125,19.462438583374023,0.839805543422699,0.2990657091140747,280.25872802734375,19.19269371032715,0.5994397401809692,0.1120881587266922,279.7081604003906,19.05583381652832,0.3485128581523895,0.913878858089447,279.0249328613281,18.991003036499023,0.0848216861486435,0.7025026679039001,278.2149658203125,19.00461196899414,0.8062717914581299,0.4759988784790039,277.2851257324219,19.11142349243164,0.510894775390625,0.23272477090358734,276.2432861328125,19.162019729614258,0.19686362147331238,0.9707913398742676,275.09814453125,19.185985565185547,0.8625062704086304,0.6884006261825562,273.859130859375,21.04965591430664,0.506317675113678,0.3857109248638153,272.5364074707031,22.821239471435547,0.12697027623653412,0.06571508198976517,271.14068603515625,23.660438537597656,0.7233222126960754,0.7243906855583191,269.6830139160156,24.057966232299805,0.2944231927394867,0.3590211868286133,268.1748352050781,23.182619094848633,0.8395198583602905,0.9665489196777344,266.6278991699219,22.672073364257812,0.35805806517601013,0.5452037453651428,265.0539245605469,22.43022918701172,0.8496836423873901,0.09566279500722885,263.4645690917969,22.011432647705078,0.3142419755458832,0.6181454062461853,261.87164306640625,21.124122619628906,0.7517752647399902,0.11109929531812668,260.2865905761719,20.70380401611328,0.16251890361309052,0.5753515958786011,258.7206115722656,20.50469970703125,0.5468963980674744,0.012175275012850761,257.1846923828125,20.09905242919922,0.905512809753418,0.42233359813690186,255.6892547607422,19.71668815612793,0.2391473650932312,0.8060017228126526,254.24432373046875,19.535564422607422,0.5487452149391174,0.16469210386276245,252.8594207763672,19.449764251708984,0.8354083895683289,0.4998738765716553,251.5435028076172,19.407928466796875,0.10038568824529648,0.8129754662513733,250.30491638183594,19.388004302978516,0.3450624942779541,0.10547565668821335,249.15142822265625,19.378564834594727,0.5709500312805176,0.37894096970558167,248.09010314941406,19.39426612854004,0.7796741127967834,0.6350394487380981,247.1273956298828,19.46747589111328,0.9729635715484619,0.8756744861602783,246.26904296875,19.502155303955078,0.1526390165090561,0.10266497731208801,245.5200958251953,19.51858139038086,0.3206005096435547,0.3178671896457672,244.88491821289062,19.393564224243164,0.478816419839859,0.5231403708457947,244.36717224121094,19.25320816040039,0.629310667514801,0.7201895713806152,243.9698486328125,19.186721801757812,0.7741516828536987,0.9112879037857056,243.69517517089844,19.15522575378418,0.9154395461082458,0.09868256002664566,243.5447235107422,18.757009506225586,0.05529453232884407,0.28412845730781555,243.5193328857422,18.512685775756836,0.19584500789642334,0.4694344997406006,243.61915588378906,18.396949768066406,0.3392154574394226,0.6571837067604065,243.84359741210938,19.526355743408203,0.4875143766403198,0.8500637412071228,244.19143676757812,23.922447204589844,0.6428224444389343,0.058817148208618164,244.6606903076172],"ink":[0.7712958455085754,0.7407834529876709,0.7214916348457336,0.7059314250946045,0.6896737813949585,0.6768909692764282,0.6724146008491516,0.6744700074195862,0.7189825177192688,0.7030498385429382,0.6859233975410461,0.6767569780349731,0.6761332750320435,0.677481472492218,0.6741065979003906,0.6668097972869873,0.7480125427246094,0.730900764465332,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"trace":[0.9750000238418579,0.7057507038116455,0.5536742210388184,0.42701318860054016,0.29298269748687744,0.18915562331676483,0.1571669578552246,0.17777469754219055,0.5681948065757751,0.40303677320480347,0.2615779638290405,0.19014222919940948,0.18995697796344757,0.20219817757606506,0.17172683775424957,0.1092006266117096,0.8278208374977112,0.6073623895645142,0.48714691400527954,0.3807765543460846,0.2606810927391052,0.16772009432315826,0.1439816802740097,0.16942459344863892,0.4393530786037445,0.31454992294311523,0.2016003131866455,0.15073661506175995,0.1642604023218155,0.184346541762352,0.15831145644187927,0.09955888241529465],"value":25.4,"history":null,"cursor":0}}

return {first}})();
const yellow='#f5ed59',red='#fe021e',silver='#e1e1e1'
const unit=x=>Math.min(1,Math.max(0,x))
function page(c,w,h,proof=false){
 const small=w<500
 function txt(str,x,y,color=silver,align='left',size=small?11:13){
  if(proof)return
  if(!opening)str=label(n,str,state)
  c.fillStyle=color;c.font='700 '+size+'px Grotesk, Arial, sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(str,x,y)
 }
 function rect(x,y,w,h,color=silver){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function dot(x,y,r,color=silver){c.beginPath();c.arc(x,y,Math.max(0,r),0,2*Math.PI);c.fillStyle=color;c.fill()}
 function poly(points,color=silver){
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y)
  c.closePath();c.fillStyle=color;c.fill()
 }
 function line(x,y,u,v,color=silver,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 return {c,w,h,S:silver,R:red,Y:yellow,B:'#0048bd',small,unit,txt,rect,line,dot,poly}
}
function drawContacts(c,w,h,s,cx,cy){
 const live=!!s.history,t=live?s:s.proof,m=t?.history
 const mid=Math.round(h*.51),gap=Math.max(12,h*(.055+.05*s.params[0]))
 const pad=Math.max(9,w*.02),run=w-2*pad,extent=Math.max(25,mid-gap-30)
 const skew=Math.tan(8.7*Math.PI/180)
 const X=i=>pad+(i+.5)*run/500
 const cell=(i,j)=>m?m[((t.cursor+i)%500)*3+j]:0
 c.save()
 c.font='700 '+(w<500?11:13)+'px Grotesk, Arial, sans-serif'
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
const sineTable=Array.from({length:16},(_,k)=>Float32Array.from({length:513},(_,i)=>Math.sin(2*Math.PI*(k+1)*i/512)))
function drawPartial(c,w,h,s,cx,cy,proof=false){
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
  c.fillText(f[38]?(opening?'At strike   /   ':'Previous   /   ')+num(pil):'First strike',0,edge*.46)
  c.fillText('Response   /   '+(s.ink[2*strongest]>0?num(strongest):'—'),0,h-edge*.43)
  c.textAlign='right';c.fillStyle=yellow
  c.fillText(selected.map(num).join('   /   '),w,edge*.46)
 }
 c.restore()
}

const {atlas,Curve}=(()=>{
// D’APRÈS 29 / Inflection. An original control source. GPL-3.0-or-later.
// The drawing, worklet and signal evaluate the same eight-knot curve.
const N=8
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(n,b))
const ease=x=>x*x*(3-2*x)
const even=()=>Array.from({length:N},(_,i)=>(i+.5)/N)
const scores=[
 ['Folds',[1,.76,.41,.89,.71,.20,.82,.53],even(),50,104,43,12],
 ['Breath',[.13,.61,.91,1,.89,.67,.39,.12],[.042,.10,.19,.27,.39,.54,.73,.91],0,68,50,0],
 ['Skipping',[1,.19,.61,0,.72,.41,.92,0],[.046,.123,.32,.45,.568,.69,.76,.89],87,126,39,19],
 ['Across',[.42,.76,.92,.35,.48,1,.15,.53],[.072,.21,.36,.48,.608,.72,.824,.934],62,83,45,17]
]
function preset(i=0){
 const [,h,t,art,bpm,root,span]=scores[i]
 return {h:[...h],t:[...t],art,bpm,root,span}
}
function valid(p){
 const row=a=>Array.isArray(a)&&a.length===N&&a.every(v=>Number.isFinite(v)&&v>=0&&v<=1)
 return !!p&&row(p.h)&&row(p.t)&&p.t.every((v,i)=>v>=.024&&v<=.976&&(!i||v-p.t[i-1]>=.04699))&&
 [['art',0,100],['bpm',30,240],['root',30,54],['span',0,24]].every(([k,l,h])=>Number.isInteger(p[k])&&p[k]>=l&&p[k]<=h)
}
const duration=p=>Math.round(240000/p.bpm)
class Curve{
 constructor(p){
  this.h=new Float64Array(N);this.t=new Float64Array(N)
  this.b=new Float64Array(N+1);this.floor=new Float64Array(N+1)
  this.split=new Uint8Array(N+1);this.fired=new Uint8Array(N);this.gap=new Float64Array(N+1)
  this.notes=new Uint8Array(N);this.accent=new Float64Array(N)
  this.b[N]=1;this.split[0]=this.split[N]=1
  this.configure(p)
 }
 configure(p){
  this.h.set(p.h);this.t.set(p.t);this.period=duration(p);this.bpm=p.bpm
  this.root=p.root;this.span=p.span;this.reshape(p.art*.01)
 }
 reshape(a){
  // Contrast opens a seam. Until it reaches the baseline, pitch and gate stay connected.
  const {h,t,b,split,floor}=this
  this.a=a;this.count=0
  for(let i=1;i<N;i++){
   b[i]=(t[i-1]+t[i])*.5
   const delta=Math.abs(h[i-1]-h[i])
   const cut=(!h[i-1]||!h[i])?0:clamp(.94-1.04*delta,.16,.94)
   split[i]=+(a>=cut)
   floor[i]=split[i]?0:.5*(h[i-1]+h[i])*(1-ease((a/cut)**3))
  }
  // A connected region has one pitch, taken from its highest knot.
  for(let i=0,j;i<N;i=j){
   let peak=h[i]
   for(j=i+1;j<N&&!split[j];j++)peak=Math.max(peak,h[j])
   const note=this.root+Math.round(peak*this.span)
   if(peak)this.count++
   for(let k=i;k<j;k++){
    this.notes[k]=note;this.accent[k]=peak
    this.fired[k]=+(k===i&&peak>0)
   }
  }
  this.rise=1-.957*a*a
  this.fall=1-.924*a*a
  this.rest=.19*a*a
  // Keep each gate's low interval observable even at a fast tempo.
  for(let j=1;j<=N;j++){
   const half=b[j]-t[j-1]
   this.gap[j]=split[j]?Math.max(this.rest,Math.min(.22,2/(half*this.period))):0
  }
 }
 segment(x){
  let i=0
  while(i<7&&x>=this.b[i+1])i++
  return i
 }
 at(x,i=this.segment(x)){
  const left=x<this.t[i],j=left?i:i+1
  const f=this.floor[j],v=this.h[i]
  const u=(x-this.b[j])/(this.t[i]-this.b[j])
  // Grow a real flat hold as the curve becomes a sequence.
  const q=left?u/this.rise:(u-this.gap[j])/Math.min(1-this.gap[j],this.fall)
  return f+(v-f)*ease(clamp(q))
 }
 gate(x,i=this.segment(x)){
  return this.h[i]>0&&(!this.split[i+1]||x<this.b[i+1]-this.gap[i+1]*(this.b[i+1]-this.t[i]))
 }
 score(){
  return Array.from({length:32},(_,i)=>{
   let s=0
   for(let k=0;k<12;k++)s+=this.at((i+(k+.5)/12)/32)
   return s/12
  })
 }
}
// One tick = 1 ms, exactly one native Studio DSP block. Transport advances in
// fractional bars so live tempo changes do not reset, skip or repeat a phrase.
const blue='#0048bd',silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
const X=t=>.023+.954*t,Y=v=>.888-.77*v
const project=(x,y)=>[clamp((x-.023)/.954),clamp((.888-y)/.77)]
function sliver(c,x,y,w,h,fill){
 c.fillStyle=fill
 c.beginPath();c.moveTo(x-w*.5+h*.076,y-h*.5);c.lineTo(x+w*.5+h*.076,y-h*.5)
 c.lineTo(x+w*.5-h*.076,y+h*.5);c.lineTo(x-w*.5-h*.076,y+h*.5);c.closePath();c.fill()
}
// Each impression opens the seams a little further. Only the final
// envelope is in performance coordinates, at the eight editable knots.
function atlas(c,w,h,p,proof=false){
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

return {atlas,Curve}})();
// D’APRÈS / Imprint. The paint clock consumes completed measurements only.
const samples=new Float32Array(input),n=kind
const id='plaits braids elements clouds beads warps peaks grids branches edges stages frames streams yarns tides tides2 rings marbles blades ripples shelves blinds shades veils kinks links ears volts inflection'.split(' ')[n-1]
const family=n<8?voiceMeter:n<19?rhythmMeter:circuitMeter
const plate=n<8?voices:n<19?rhythm:circuit
const label=n<8?voiceLabel:n<19?rhythmLabel:circuitLabel
let state,step,opening=true,mode=-1,clock=0,quiet=0,status=0
const clip=x=>Math.max(0,Math.min(1,x))
function reset(modeId){
 mode=modeId;quiet=0;opening=true;status=0;dirty=true
 state={id,time:0,index:0,x:.68,y:.58,monitor:1,frame:new Float32Array(256),ink:new Float32Array(32),trace:new Float32Array(32),params:[.5],cursor:0,phase:0,value:0}
 if(n===17&&mode===12)state.history=new Float32Array(1500)
 if(n!==17&&n!==29)step=family(n,state)
}
function resonator(k,m){
 const f=state.frame
 if(mode===12){
  const j=3*state.cursor
  state.history[j]=m.info[0];state.history[j+1]=m.info[1];state.history[j+2]=Math.min(1,m.info[2])
  state.cursor=(state.cursor+1)%500
  return
 }
 let top=0
 for(let j=0;j<16;j++)top=Math.max(top,samples[k+32+j],samples[k+48+j])
 let prior=false
 for(let j=0;j<16;j++){
  f[j]=samples[k+48+j]/Math.max(.00001,top)
  prior=prior||f[j]>0
  state.ink[2*j]=samples[k+32+j]/Math.max(.00001,top)
 }
 f[38]=+prior;f[39]=1
}
function partial(){
 const f=state.frame,b=state.ink
 const order=Array.from({length:16},(_,i)=>i).sort((i,j)=>b[j*2]-b[i*2])
 for(let j=0;j<3;j++){f[32+j]=order[j];f[35+j]=b[2*order[j]]}
}
function observe(k){
 const a=samples,time=a[k],mId=a[k+16],by=a[k+31]
 if(clock+1!==time||mId!==mode||(!by&&status===3))reset(mId)
 clock=time
 if(by){status=3;return}
 const peak=a[k+5]
 if(peak>1e-6){quiet=0;opening=false;status=1}
 else if(++quiet>=80){
  if(!opening)status=2
  // Continue clocking history through rests without moving the held print.
  if(quiet>2100)return
 }
 const m={time,l:a[k+1],r:a[k+2],a:a[k+3],b:a[k+4],peak,pl:a[k+6],pr:a[k+7],il:a[k+8],ir:a[k+9],input:a[k+10],
  corr:a[k+11],z:a[k+12],rough:a[k+13],hit:a[k+14],note:a[k+15],mode,bpm:a[k+17],p:a.subarray(k+18,k+23),
  info:a.subarray(k+23,k+27),voltages:a.subarray(k+27,k+30),phase:a[k+30]}
 const s=state,i=Math.floor((time-1)/62.5)%32
 if(s.index!==i)s.trace[i]=0
 s.trace[i]=Math.max(s.trace[i],clip(peak));s.time=time;s.index=i;s.x=m.p[0];s.y=m.p[1];s.phase=m.phase
 if(n===17){s.params[0]=m.p[0];resonator(k,m)}
 else if(n!==29)step(m)
}
function inflection(c,w,h,rebuild){
 const a=samples,k=512*64
 const p={h:a.slice(k,k+8),t:a.slice(k+8,k+16),art:100*a[k+16],bpm:a[k+17],root:a[k+18],span:a[k+19]}
 for(let j=0;j<8;j++)p.t[j]=Math.max(j?p.t[j-1]+.047:.024,Math.min(.976-(7-j)*.047,p.t[j]))
 if(rebuild)atlas(c,w,h,p)
 if(status===1){
  const t=clip(state.phase),x=w*(.023+.954*t),y=h*(.888-.77*new Curve(p).at(t))
  a[k+20]=x;a[k+21]=y
 }
}
let dirty=true
function expose(count,w,h,model,forced){
 const last=status
 if(!state||(!count&&n===17&&model!==mode))reset(model)
 for(let i=0;i<count;i++)observe(i*64)
 if(!forced&&!dirty&&last===status&&(status!==1||!count))return status+4
 dirty=false
 const c=ctx
 c.save()
 if(forced||n!==29){c.fillStyle='#0048bd';c.fillRect(0,0,w,h)}
 if(n===29)inflection(c,w,h,forced)
 else if(n===17&&mode===12)drawContacts(c,w,h,state,0,0)
 else{
  const data=opening?{id,...first[id],preview:true,press:false,x:.68,y:.58,monitor:1}:state
  if(n===17){if(!opening)partial();drawPartial(c,w,h,data,0,0)}
  else plate(page(c,w,h),data)
 }
 c.restore()
 return status
}
globalThis.expose=expose
)S39";
