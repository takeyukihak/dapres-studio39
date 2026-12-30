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
export function circuit(p,s){
  p.c.save()
  p.c.lineJoin='round'
  drawings[s.id](p,s)
  p.c.restore()
}
export const circuitNotes={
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
