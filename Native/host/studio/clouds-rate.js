// Studio's optional host sample-rate conversion. The Clouds DSP remains
// at 32 kHz. All histories, coefficient phases and queues are preallocated.
const radius=96, rate=96000, cut=14500, beta=8.6
function i0(x){
 let v=1,total=1
 for(let k=1;k<=22;k++){v*=x*x/(4*k*k);total+=v}
 return total
}
// Work on the 96 kHz common time grid. The causal prototype is centred
// 96 ticks in the past. Normalise each phase separately for exact DC gain.
function phases(L){
 const denominator=i0(beta)
 return Array.from({length:L},(_,phase)=>{
  const taps=new Float64Array(Math.floor((2*radius-phase)/L)+1)
  let sum=0
  for(let i=0;i<taps.length;i++){
   const k=i*L+phase-radius
   const sinc=k===0?2*cut/rate:Math.sin(Math.PI*2*k*cut/rate)/(Math.PI*k)
   const win=i0(beta*Math.sqrt(1-(k/radius)**2))/denominator
   sum+=taps[i]=sinc*win
  }
  for(let i=0;i<taps.length;i++)taps[i]/=sum
  return taps
 })
}
const decimate=phases(2),interpolate=phases(3)
export class CloudsFilter{
 constructor(from){
  if(from!==32&&from!==48)throw Error('Clouds requires 32 or 48 input frames')
  this.n=from
  this.history=new Float32Array(from*3)
  this.table=from===48?decimate:interpolate
 }
 reset(){this.history.fill(0)}
 process(input,start,gain,output,dest){
  const h=this.history,n=this.n,table=this.table,L=table.length,M=5-L
  h.copyWithin(0,n)
  for(let i=0;i<n;i++)h[n*2+i]=input[start+i]*gain
  for(let j=0;j<96;j+=M){
   const taps=table[j%L],end=2*n+Math.floor(j/L)
   let sum=0
   for(let k=0;k<taps.length;k++)sum+=taps[k]*h[end-k]
   output[dest++]=sum
  }
 }
}

const saturation=x=>x>1?1:x< -1?-1:x||0
// The input filter adds one complete block. Delay the matching knobs,
// gates, ADC scan and trigger by exactly that block. The native processor
// therefore sees the first live settings on its first call, including when
// starting with Freeze latched. The return filter adds the second block.
export class CloudsRate{
 constructor(){
  this.filters=[48,48,32,32,32,32].map(n=>new CloudsFilter(n))
  this.args=new Float64Array(8)
  this.pins=new Float32Array(11)
  this.scan=new Float32Array(11)
  this.panel=new Float32Array(28)
  this.trim=new Uint16Array(12)
  this.state=new Float32Array(32)
  this.adc=new Uint16Array(10)
  this.levels=new Float32Array(64)
  this.warm=0
  this.snapshot=false
 }
 reset(){
  for(const filter of this.filters)filter.reset()
  this.levels.fill(-1)
  this.warm=0
  this.snapshot=false
 }
 run(c,p,a,hit,gain){
  const {s,pins,scan,bus,left,right,inL,inR}=c
  const {mem:m,inputPtr:u,controlPtr:ctl,dsp}=s
  const {filters:f,args:t}=this
  f[0].process(bus,288,gain,m,u)
  f[1].process(bus,336,gain,m,u+96)
  for(let k=0;k<32;k++){
   m[u+k]=saturation(m[u+k])
   m[u+96+k]=saturation(m[u+96+k])
  }
  for(let k=0;k<11;k++){
   const pin=pins[k];pins[k]=this.pins[k];this.pins[k]=pin
   if(scan){const value=scan[k];scan[k]=this.scan[k];this.scan[k]=value}
  }
  if(c.trim)for(let i=0;i<12;i++){
   const word=c.trim[i]
   c.trim[i]=this.trim[i];this.trim[i]=word
  }
  for(let i=0;i<28;i++){
   const knob=m[ctl+i]
   m[ctl+i]=this.panel[i];this.panel[i]=knob
  }
  let q
  if(this.warm){
   if(this.warm>1){
    // Read the previous native slice before it is overwritten. A 1024-frame
    // packet crosses 22 slices. Only the final slice needs the grain map.
    this.state.set(c.state)
    if(c.adc)this.adc.set(c.adc)
    if(this.snapshot){
     c.trace.grains.set(c.grains)
     dsp.cloudsWave()
     c.trace.wave.set(c.wave)
     this.snapshot=false
    }
   }
   q=dsp.run(t[0],t[1],t[2],t[3],t[4],t[5],t[6],t[7])/4
   f[2].process(m,q,1,left,0)
   f[3].process(m,q+96,1,right,0)
   f[4].process(m,u,1,inL,0)
   f[5].process(m,u+96,1,inR,0)
   // Level flags are copied out of the ABI's output-only scratch plane.
   for(let k=0;k<64;k++){
    const level=m[q+192+k]
    m[q+192+k]=this.levels[k]
    this.levels[k]=level
   }
   if(this.warm<3)this.warm++
  }else{
   // Do not run an extra native block into a frozen or just recalled buffer.
   // The transfer image is scratch, never live sample memory. save() always
   // rebuilds it before copying, and load() first installs a complete image.
   q=dsp.cloudsMemory()/4
   m.fill(0,q,q+192);m.fill(-1,q+192,q+256)
   this.state.fill(0);this.state[0]=p.mode;this.state[1]=p.extras[0];this.state[15]=-1
   this.adc.fill(0)
   left.fill(0);right.fill(0);inL.fill(0);inR.fill(0)
   this.warm=1
  }
  // Hardware input LEDs take peaks over the displayed 48-frame interval.
  // The independent native codec input remains in the WASM input planes.
  s.inputs[0].set(inL);s.inputs[1].set(inR)
  t[0]=p.note;t[1]=a;t[2]=p.v[1];t[3]=p.v[2];t[4]=p.v[3]
  t[5]=p.mode;t[6]=+!!p.freeze;t[7]=+hit
  return q
 }
}
