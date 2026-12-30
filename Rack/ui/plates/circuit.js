// D’APRÈS · Imprint · Circuit readouts 19–28 · GPL-3.0-or-later
// One tick per millisecond of rendered audio. No clock or generator here.
export function circuitMeter(n,s){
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
export function circuitLabel(n,str){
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
