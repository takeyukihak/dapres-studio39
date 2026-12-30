// D’APRÈS / Imprint · 01–07. GPL-3.0-or-later.
// One packet is one millisecond of the stereo signal leaving this instance.
// The ink is a reading of that signal. It does not feed the audio path.
export function voiceMeter(n,s){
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
export function voiceLabel(n,str){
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
