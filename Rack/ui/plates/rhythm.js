// Imprint / rhythm. GPL-3.0-or-later.
// The capture clock advances once per millisecond of processed audio.
// These readers never write back to the instrument or schedule a trigger.
export function rhythmMeter(n,s){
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
export function rhythmLabel(n,str,s){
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
