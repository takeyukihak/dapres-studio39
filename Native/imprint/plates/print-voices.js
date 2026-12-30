// D’APRÈS / Imprint · 01–07. GPL-3.0-or-later.
export const voiceNotes={
 plaits:'Each crest measures agreement between OUT and AUX over 15 ms. The 32 slices run in time order at the top and by agreement at the bottom. Both begin at your starting offset. Yellow traces the mix you hear. Red marks the slice playing.',
 braids:'The twelve models run from smooth to rough in their initial order. Each of the 18 lines takes a 5 ms reading from every attack. Unheard models keep their estimated slope. Red sets the target. Yellow marks the chosen model.',
 elements:'The previous attack sits above the new recording. The yellow cut is read from right to left. The silver fan opens to the part left to play. The red bow joins the two heads.',
 clouds:'Read from the newest sound at the top left. The equally spaced regions open out below to match the distance each takes on the pad. Four successive peak averages bend each strand. Yellow follows the chosen region, red the playback position.',
 beads:'Each group remembers one step. Count the arcs for its peak number of simultaneous grains. The yellow step sets a limit on the seeds available to the red step. Each mark below tracks a live grain.',
 warps:'Read the last 120 carrier cycles in four rows. Width follows the square root of duration. Live cycles open upwards. Tape cycles open downwards, with their crests displaced by Slip. Red marks each change of source.',
 peaks:'The kick leaves a set of equal-energy divisions. The far side of the sheet holds their reflection in time. The yellow line cuts the two orders at the chosen mix. Red marks a reply that has sounded. Crosses mark merged replies.'
}
export function voices(p,s){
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
