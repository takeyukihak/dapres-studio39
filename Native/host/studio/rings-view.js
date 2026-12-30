// Four seconds of measured stereo resonance, on the audio clock.
// A single complex FFT packs the left and right Blackman windows.
// Averaging powers at k and -k cancels cross terms, preserving anti-phase modes.
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const rate=48000, samples=1024, N=2048, bin=rate/N, seconds=4
const low=2,high=512, floor=-84
const windowed=new Float64Array(samples),reverse=new Uint16Array(N)
const cos=new Float64Array(N/2),sin=new Float64Array(N/2)
for(let i=0;i<N;i++){
 reverse[i]=(reverse[i>>1]>>1)|((i&1)<<10)
 if(i<samples){
  const phi=2*Math.PI*i/samples
  windowed[i]=.42-.5*Math.cos(phi)+.08*Math.cos(2*phi)
  cos[i]=Math.cos(phi/2);sin[i]=-Math.sin(phi/2)
 }
}
const norm=1/(.42*samples)**2
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const position=k=>clamp(Math.log2(k/low)/8,0,1)
// Preserve visible movement near the noise floor, with headroom up to 0 dBFS.
const strength=db=>clamp(db< -42?(db-floor)/52.5:1+db/210,0,1)
const font=(size,bold=false)=>(bold?'700 ':'400 ')+size+'px Grotesk, sans-serif'

// Use this same projection on measured control signals driving Rings.
export function ringAxis(W,h,span=4){
 const small=clamp(Math.round(Math.min(W*.032,h*.043)),10,15)
 const left=Math.ceil(small*3),right=W-Math.round(clamp(W*.125,38,170))
 return {left,right,small,frames:rate*(span===1?1:seconds)}
}

export class RingsView{
 constructor(){
  this.re=new Float64Array(N)
  this.im=new Float64Array(N)
  this.power=new Float64Array(high+2)
  this.history=[]
  this.peak=0
  this.hz=0
  this.clock=0
  this.strum=false
 }
 spectrum(a,b){
  const {re,im,power}=this
  let dcL=0,dcR=0,peak=0
  for(let i=0;i<samples;i++){
   dcL+=a[i];dcR+=b[i]
   peak=Math.max(peak,Math.abs(a[i]),Math.abs(b[i]))
  }
  this.peak=peak
  re.fill(0);im.fill(0)
  for(let i=0;i<samples;i++){
   const j=reverse[i]
   re[j]=(a[i]-dcL/samples)*windowed[i]
   im[j]=(b[i]-dcR/samples)*windowed[i]
  }
  for(let width=2;width<=N;width*=2){
   const half=width/2,stride=N/width
   for(let k=0;k<N;k+=width){
    for(let j=k,m=0;j<k+half;j++,m+=stride){
     const r=j+half
     const x=cos[m]*re[r]-sin[m]*im[r],y=sin[m]*re[r]+cos[m]*im[r]
     re[r]=re[j]-x;im[r]=im[j]-y
     re[j]+=x;im[j]+=y
    }
   }
  }
  let max=0
  for(let k=1;k<=high+1;k++){
   const p=(re[k]**2+im[k]**2+re[N-k]**2+im[N-k]**2)*norm
   power[k]=p
   if(k>=low&&k<=high)max=Math.max(max,p)
  }
  const modes=[]
  // Skip window sidelobes. Each surviving peak keeps its absolute level so
  // loss of energy is visible even when it remains the strongest partial.
  const limit=Math.max(10**(floor/10),max*10**(-42/10))
  for(let k=low;k<=high;k++){
   const p=power[k]
   if(p<limit||p<=power[k-1]||p<power[k+1])continue
   const l=Math.log(Math.max(1e-24,power[k-1])),c=Math.log(p)
   const r=Math.log(Math.max(1e-24,power[k+1]))
   const offset=clamp(.5*(l-r)/(l+r-2*c),-.5,.5)
   const f=clamp(k+offset,low,high)
   const db=(c-.25*(l-r)*offset)*10/Math.LN10
   modes.push({position:position(f),hz:f*bin,level:strength(db),db})
  }
  modes.sort((a,b)=>b.db-a.db)
  if(modes.length>32)modes.length=32
  this.hz=modes[0]?.hz||0
  return modes
 }
 add(f){
  const timed=Number.isFinite(f.time)
  const end=timed?f.time/rate:this.clock+.016
  if(timed&&end<=this.clock){this.history.length=0;this.strum=false}
  const dt=timed&&this.history.length?end-this.clock:timed?samples/rate:.016
  const span=dt>0&&dt<.032?dt:timed?samples/rate:.016
  this.clock=end
  this.probe=f.ringProbe??null
  const stats=f.stats,strikes=f.strikes?.map(k=>(k+1)/64)??[],input=new Float32Array(16)
  for(let j=0;j<16;j++){
   const high=!!stats[j*8+2]
   if(!f.strikes&&high&&!this.strum)strikes.push(j)
   this.strum=high
   input[j]=Math.abs(stats[j*8+3])
  }
  this.history.push({end,span,strikes,input,modes:this.spectrum(f.a,f.b)})
  while(this.history.length>320||this.history[0].end<=end-seconds)this.history.shift()
 }
 paint(g,W,h,span=4){
  if(!W||!h||!this.history.length)return this.peak
  g.save()
  const compact=W<530,short=h<210
  const {small,left,right,frames}=ringAxis(W,h,span)
  const duration=frames/rate
  const big=clamp(Math.floor(Math.min(W*.088,h*.155)),20,72)
  const title=big+Math.ceil(small*.8)
  const row=this.probe&&W<850?Math.ceil(small*1.6):0
  const top=title+small+row,bottom=h-Math.round(small*2.6+h*.103)
  const rail=h-Math.ceil(small*1.58),railTop=bottom+small
  const width=right-left,height=bottom-top
  const x=t=>left+width*(1+(t-this.clock)/duration)
  const y=pos=>bottom-height*pos
  const rect=(a,b,w,d,color)=>{
   g.fillStyle=color;g.fillRect(a,b,w,d)
  }
  const text=(s,a,b,size,color,align='left',bold=false)=>{
   g.fillStyle=color;g.font=font(size,bold)
   g.textAlign=align;g.textBaseline='middle';g.fillText(s,a,b)
  }

  // Type stays outside the data field, including the five-digit peak at 12 kHz.
  const hz=this.hz?String(Math.round(this.hz)):'--'
  const baseline=Math.round(title*.49)
  g.font=font(big,true)
  const numberWidth=g.measureText(hz).width
  text(hz,0,baseline,big,yellow,'left',true)
  text('Hz',numberWidth+small*.32,baseline+big*.12,Math.round(big*.53),yellow,'left',true)
  let key=W
  const legend=(name,color,vertical)=>{
   text(name,key,baseline,small,color,'right',true)
   key-=g.measureText(name).width+small*.5
   if(vertical)rect(key-small*.52,baseline-small*.63,small*.52,small*1.26,red)
   else rect(key-small*1.25,baseline-2,small*1.25,4,color)
   key-=small*(vertical?1.95:2.7)
  }
  legend('Input',silver,false)
  legend('Strum',silver,true)
  if(!compact)legend('Peak',yellow,false)

  if(this.probe){
   // States are classified by the audio processor, not inferred from the
   // patch diagram. Keep the three contacts visible even on a narrow panel.
   const labels=['Strum','V/oct','Audio'],r=this.probe
   const end=row?W:key-small,first=row?0:Math.ceil(numberWidth+big*1.35)
   const col=(end-first)/3,cy=row?title+small*.65:baseline
   const sz=Math.min(small,Math.max(9,Math.floor(col/8.2)))
   for(let j=0;j<3;j++){
    const open=!!r[j],center=first+(j+.5)*col
    const state=open?'Open':j===1&&col>sz*10.8?r[6].toFixed(1)+' st':'In'
    const name=labels[j]+'  '+state
    text(name,center,cy,sz,open?silver:yellow,'center',true)
    // Correlation can fall below zero. Only the positive half approaches
    // the normal-contact threshold, with separate slopes per detector.
    const w=col*.72,a=center-w/2,b=cy+sz*.6
    g.globalAlpha=.25;rect(a,b,w,2,silver);g.globalAlpha=1
    rect(a,b,w*clamp(r[3+j],0,1),2,open?silver:yellow)
   }
  }

  // Octave ruler and shared time ticks. Only the construction lines are faint.
  const labels=['47','94','188','375','750','1.5k','3k','6k','12k']
  for(let i=0;i<=8;i++){
   const yy=Math.round(y(i/8))
   const major=!(i%2)||height>=small*12
   g.globalAlpha=major?.23:.1
   rect(left,yy,W-left,1,silver)
   g.globalAlpha=1
   if(major)text(labels[i],left-5,yy,small,silver,'right')
  }
  for(let j=0;j<=16;j++){
   const xx=Math.round(left+j*width/16)
   if(!(j%4)){
    g.globalAlpha=j===16?.8:.28
    rect(xx,top,1,rail-top,silver);g.globalAlpha=1
    const label=j===16?'Now':'-'+(duration*(16-j)/16)+' s'
    text(label,xx,rail+small*.94,small,silver,'center',j===16)
   }else rect(xx,rail,1,3,silver)
  }
  g.globalAlpha=.5;rect(left,rail,right-left,1,silver);g.globalAlpha=1

  // Time runs left to right. The vertical thickness of each resonance is
  // its dB level. Yellow tracks the dominant mode independently at each time.
  const strikes=[]
  const maxThickness=clamp(height*.079,6,21)
  // Zoom only the projection. Retain the four-second history so a paused
  // inspection can switch back without gaps. Skip complete older packets
  // before clamping, or they would pile up in the leftmost pixel.
  const first=this.clock-duration
  for(const frame of this.history){
   if(frame.end<=first)continue
   const a=clamp(Math.round(x(frame.end-frame.span)),left,right-1)
   const b=clamp(Math.round(x(frame.end)),a+1,right)
   const w=b-a
   for(let k=frame.modes.length-1;k>=0;k--){
    const mode=frame.modes[k]
    const thickness=Math.max(1,Math.round(maxThickness*(k?.51:1)*mode.level**1.35))
    rect(a,Math.round(y(mode.position)-thickness/2),w,thickness,k? silver:yellow)
   }
   for(const j of frame.strikes){
    const xx=x(frame.end-frame.span*(1-j/16))
    if(xx>=left)strikes.push(xx)
   }
   for(let j=0;j<16;j++){
    if(frame.input[j]<.0001)continue
    const xx=x(frame.end-frame.span*(1-j/16))
    if(xx<left)continue
    const amount=Math.min(1,Math.sqrt(frame.input[j]))
    const bar=Math.max(1,Math.round((rail-railTop)*amount))
    rect(Math.floor(xx),rail-bar,Math.max(1,Math.ceil(w/16)),bar,silver)
   }
  }
  // Narrow the markers on close double strikes instead of merging them.
  for(let i=0;i<strikes.length;i++){
   const xx=strikes[i]
   const gap=Math.min(xx-(strikes[i-1]??-Infinity),(strikes[i+1]??Infinity)-xx)
   const w=clamp(Math.floor(gap*.65),1,short?4:7)
   rect(Math.round(xx-w/2),railTop,w,rail-railTop,red)
   rect(Math.round(xx-w/2),top-small*.88,w,Math.max(4,small*.65),red)
  }

  // Instantaneous spectrum beside the trailing history uses the same Y axis.
  const start=right+(short?4:7),scale=W-start-1
  const latest=this.history[this.history.length-1]
  for(let k=latest.modes.length-1;k>=0;k--){
   const m=latest.modes[k],hh=k?Math.max(1,Math.round(small*.21)):Math.round(small*.56)
   rect(start,Math.round(y(m.position)-hh/2),Math.max(1,Math.round(scale*m.level)),hh,k?silver:yellow)
  }
  g.restore()
  return this.peak
 }
}
