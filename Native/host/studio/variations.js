// D’APRÈS. Independent studies, written from public descriptions.
// No third-party alternate firmware binaries. All internal audio is at 48 kHz.
export const options={
 branches:['Factor and swing'],marbles:['Interval memory'],yarns:['Cue envelopes'],beads:['Diffusion loop'],
 rings:['Pitch latch'],elements:['Geometry selection'],tides2:['Phase canon'],edges:['Pulse lattice'],
 grids:['Clock rotation'],streams:['Linked ducking'],
 clouds:['Reverse grains','Asymmetric grains','Ping pong','Reverse loop','Beat repeat','Modulated filter bank','Eight-string resonator','Modulated room'],
 warps:['Chebyshev pair','Bit pair','Moving delay','Doppler orbit','Bias fold','Comparator morph','Twelve-band vocoder'],
 frames:['Euclidean quartet','Shift canon'],
 tides:['Twin peaks · 16 partials','Dual walk','Wave field','Seven scales'],
 peaks:['Looping shift register','Clock divider'],
 stages:['Six DAHDSR'],
 braids:['Model sequence'],
 plaits:['Model sequence'],
}
export const labels={
 'Factor and swing':'Factor I,Factor II,Swing I,Swing II','Interval memory':'Spread,Root,Memory,Change rate',
 'Cue envelopes':'Attack,Decay,Sustain,Release','Diffusion loop':'Left time,Right time,Feedback,Diffusion',
 'Pitch latch':'Note,Octave,Quantization,Structure','Geometry selection':'Resonator,Geometry,Brightness,Damping',
 'Phase canon':'Delay,Ratio,Feedback,Width','Pulse lattice':'Divide I,Divide II,Width,Displacement',
 'Clock rotation':'Step 1,Step 2,Step 3,Step 4','Linked ducking':'Threshold,Depth,Attack,Release',
 'Reverse grains':'Lookback,Duration,Overlap,Envelope peak','Asymmetric grains':'Lookback,Duration,Overlap,Envelope peak',
 'Ping pong':'Beat division,Feedback,Damping,Width','Reverse loop':'Beat division,Feedback,Damping,Width',
 'Beat repeat':'Beat division,Retrigger count,Gate length,Reverse chance',
 'Modulated filter bank':'Speed,Depth,Spacing,Stereo',
 'Eight-string resonator':'Excitation,Interval,Decay,Damping','Modulated room':'Pre-delay,Size,Decay,Damping',
 'Bias fold':'Folds,Bias,Second input,Polarity','Comparator morph':'Comparison,Order,Drive,Blend','Twelve-band vocoder':'Band shift,Release,Gain,Carrier',
 'Chebyshev pair':'Order A,Order B,Drive,Exchange','Bit pair':'Bits A,Bits B,Drive,XOR',
 'Moving delay':'Time,Feedback,Modulation,Speed','Doppler orbit':'Speed,Radius,Distance,Width',
 'Euclidean quartet':'Pulses I,Pulses II,Pulses III,Pulses IV','Shift canon':'New value,Mutation,Decay,Spacing',
 'Twin peaks · 16 partials':'Centre I,Centre II,Width,Odd / even','Dual walk':'Step L,Step R,Smoothing,Range','Wave field':'Sine to triangle,Saw to pulse,Bank blend,Pulse width','Seven scales':'Scale,Root,Octave span,Glide',
 'Looping shift register':'Length,Mutation,Interval,Glide','Clock divider':'Divisor A,Divisor B,Duty A,Duty B','Six DAHDSR':'Delay,Attack,Hold,Decay,Sustain,Release',
 'Model sequence':'Clock,Range,Offset,Direction'
}
export const initial=()=>({program:0,drive:0,channel:0,rate:2,smooth:1,mix:.65,values:[.31,.42,.62,.58,.53,.28],steps:[.2,.73,.33,.58,.88,.29,.52,.09]})
export function validStudy(id,s){
 const idx=(x,n)=>Number.isInteger(x)&&x>=0&&x<=n,unit=x=>Number.isFinite(x)&&x>=0&&x<=1
 return s&&idx(s.program,options[id]?.length||0)&&idx(s.channel,3)&&idx(s.rate,5)&&idx(s.smooth,1)&&unit(s.drive)&&unit(s.mix)&&Array.isArray(s.steps)&&s.steps.length===8&&s.steps.every(unit)&&Array.isArray(s.values)&&s.values.length===6&&s.values.every(unit)
}
const tau=2*Math.PI,clip=x=>Math.min(1,Math.max(0,x)),sin=Math.sin,exp=Math.exp
const divisions=[.0625,.125,.1875,.25,.375,.5,.75,1,1.5,2,3,4],scales=[[0,2,4,5,7,9,11],[0,2,3,5,7,8,10],[0,2,3,5,7,9,10],[0,2,4,7,9],[0,3,5,7,10],[0,2,4,6,8,10],[0,1,2,3,4,5,6,7,8,9,10,11]]
const sizes=[1481,1601,1867,2063,2153,2357,2503,2711]
function compare(x,y,k){
 switch(k){case 0:return (x+y)*.5;case 1:return Math.min(x,y);case 2:return Math.max(x,y);case 3:return Math.abs(x-y)-.5;case 4:return x*y;case 5:return x>y?x:0;case 6:return x>0?y:-y;default:return x>y?1:-1}
}
function poly(x,n){let a=1,b=x;for(let k=1;k<n;k++){let t=2*x*b-a;a=b;b=t}return b}
export class Variations{
 constructor(id){
  this.id=id;this.ptr=0;this.clock=0;this.cycle=0;this.rand=232657;this.last=0;this.fade=0
  this.z=new Float64Array(128);this.past=new Float64Array(8);this.tick=0;this.register=3691
  this.ring=['clouds','warps','beads','tides2'].includes(id)?new Float32Array(2*524288):null
  this.lines=id==='clouds'?new Float32Array(8*8192):null
  this.count=0;this.voice=0;this.countdown=0;this.current=0
 }
 random(){this.rand=(Math.imul(this.rand,1664525)+1013904223)>>>0;return this.rand/4294967296}
 read(c,t){
  const i=Math.floor(t),f=t-i,j=c*524288
  return this.ring[j+(i&524287)]*(1-f)+this.ring[j+((i+1)&524287)]*f
 }
 before(p){
  const s=p.study
  this.current=p.original||!s?0:s.program
  if(!s||p.original)return
  const step=this.clock*2**(s.rate-2),k=Math.floor(step),a=s.steps[k&7],b=s.steps[(k+1)&7]
  this.old=p.v[s.channel];this.oldMode=p.mode;this.oldNote=p.note
  this.past.set(p.v);this.ex=p.extras[0]
  if(this.current){
   const [u,v,w,x]=s.values
   if(p.id==='rings'){
    const quant=1+Math.round(w*11)
    p.note=24+12*Math.floor(v*5)+quant*Math.round(u*12/quant);p.v[0]=x
   }else if(p.id==='elements'){
    p.extras[0]=Math.round(u*3);p.v[0]=v;p.v[2]=w;p.v[3]=x
   }else if(p.id==='grids'){
    p.v[0]=s.values[k&3];p.v[1]=s.values[(k+1)&3]
   }
  }
  if(s.drive)p.v[s.channel]=this.old+(a+(b-a)*(s.smooth?step-k:0)-this.old)*s.drive
  if(this.current&&(p.id==='braids'||p.id==='plaits')){
   const v=s.values,n=p.id==='plaits'?24:48,i=Math.floor(this.clock*2**(Math.floor(v[0]*5)-1))
   p.mode=(Math.floor(v[2]*(n-1))+Math.floor(s.steps[(v[3]>.5?7-i:i)&7]*v[1]*(n-1)))%n
  }
  this.clock+=p.bpm/60000
 }
 after(o,hit,gate,hz){
  const p=o.p,s=p.study,id=p.id
  if(!s||p.original){this.last=0;return}
  for(let j=0;j<p.v.length;j++)p.v[j]=this.past[j]
  p.mode=this.oldMode;p.note=this.oldNote
  if(id==='elements')p.extras[0]=this.ex
  const m=this.current
  if(!m||id==='braids'||id==='plaits'||id==='elements'||id==='rings'||id==='grids'){this.last=0;return}
  const z=this.z,L=o.mixL,R=o.mixR,[a,b,c,d,e,r]=s.values,beat=2880000/p.bpm
  if(m!==this.last){
   z.fill(0);this.last=m;this.fade=0;this.count=0;this.countdown=0;this.tick=0;this.cycle=0;this.ptr=0;this.past.fill(0)
   this.ring?.fill(0);this.lines?.fill(0)
  }
  if(hit){this.voice^=1;z[65+this.voice]=1;z[68+this.voice]=hz;this.tick++}
  const frozen=p.freeze&&id==='clouds',len=Math.min(250000,Math.round(beat*divisions[Math.round(a*11)]))
  for(let i=0;i<48;i++){
   const t=this.count++,w=this.ptr,osc=this.cycle,step=Math.floor(t*4/beat)
   let l=0,h=0
   if(id==='branches'||id==='edges'){
    for(let j=0;j<2;j++){
     const period=beat*2**(Math.round((j?b:a)*6)-3)
     const swing=id==='edges'?d*j*.7:(j?d:c)*.8
     const on=((t/period)%2>=1+swing?(t/period)%2-1-swing:(t/period)%2)<(id==='edges'?.04+.8*c:.15)
     if(id==='branches'){
      o.mem[o.outPtr+j*96+i]=+on;o.mem[o.outPtr+(j+2)*96+i]=+!on
     }
     if(j)h=on?.5:0;else l=on?.5:0
    }
   }else if(id==='marbles'){
    if(!i&&(!t||step!==z[60])){
     z[60]=step
     if(!t||this.random()>c)z[0]=Math.round((o.trace[1]||0)*12)*d/12
     for(let j=0;j<3;j++)z[j+1]=Math.max(-5,Math.min(5,z[0]+Math.round(b*12+j*a*8)/12))
    }
    for(let j=0;j<3;j++){
     o.trace[5*i+1+j]=z[1+j]
     z[8+j]=(z[8+j]+tau*130.81*2**z[1+j]/48000)%tau
     l+=.14*sin(z[8+j]);h+=.14*sin(z[8+j])*(j===1?-1:1)
    }
   }else if(id==='yarns'){
    const pos=(t/beat)%1
    const g=pos<a*.25?pos/(.25*a+1e-6):pos<.72?Math.max(c,1-(pos-a*.25)/(.42*b+.001)):c*clip(1-(pos-.72)/(.28*d+.001))
    l=L[i]*g;h=R[i]*g
   }else if(id==='streams'){
    const detector=Math.max(Math.abs(L[i]),Math.abs(R[i]))
    z[0]+=(detector-z[0])/(1+((detector>z[0])?1200*c:15000*d))
    const g=1-b*clip((z[0]-a*.25)*8)
    l=L[i]*g;h=R[i]*g
   }else if(id==='beads'||id==='tides2'){
    const delay=id==='beads'?1700:beat
    const left=this.read(0,w-8-delay*a),right=this.read(1,w-8-delay*b)
    l=left-d*L[i];h=right-d*R[i]
    this.ring[w]=Math.tanh(L[i]+right*c*.96)
    this.ring[w+524288]=Math.tanh(R[i]-left*c*.96)
    this.ptr=(w+1)&524287
   }else if(id==='clouds'||id==='warps'){
    const x=o.cloud?o.cloud.inL[i]:o.mem[o.inputPtr+2*i],y=o.cloud?o.cloud.inR[i]:o.mem[o.inputPtr+96+2*i]
    let u=x,v=y
    if(id==='clouds'&&m<=2){
     const n=Math.floor(40*2**(b*8)),voices=2+Math.round(c*6),peak=.02+.96*d
     z[96]=(z[96]+1/n)%1
     for(let j=0;j<voices;j++){
      const ph=(z[96]+j/voices)%1,k=72+j
      if(ph<1/n||t===0)z[k]=w-4-a*32000-(m===2?n*2**((p.note-60)/12):0)
      const pos=z[k]+(m===1?-1:1)*ph*n*2**((p.note-60)/12),g=Math.min(ph/peak,(1-ph)/(1-peak))*2/voices
      l+=g*this.read(0,pos);h+=g*this.read(1,pos)
     }
    }else if(id==='clouds'&&m<=5){
     if(!z[90]||z[91]>=z[90]){z[90]=len;z[91]=0;z[92]=w-len;z[94]=Math.min(len-1,(z[95]-z[92])&524287);z[97]=0;z[93]=this.random()<d}
     const j=z[91]++,n=m===5?Math.floor(z[90]/(1+Math.floor(b*15))):z[90],q=j%n
     if(m===5&&Math.abs(x)+Math.abs(y)>z[97]){z[97]=Math.abs(x)+Math.abs(y);z[95]=w}
     const pos=m===3?(frozen?z[92]+q:w-len):z[92]+(m===5?Math.min(len-n,Math.max(0,z[94]-n*.25)):0)+(m===4||z[93]?n-1-q:q)
     const g=m===3?1:clip(Math.min(q,n*(m===5?.08+.92*c:1)-q)/Math.min(64,n*.1))
     l=g*this.read(0,pos);h=g*this.read(1,pos)
     if(m!==5){
      z[0]+=(l-z[0])*(1-.98*c);z[1]+=(h-z[1])*(1-.98*c)
      u+=.96*b*(z[0]*(1-d)+z[1]*d);v+=.96*b*(z[1]*(1-d)+z[0]*d)
     }
    }else if(id==='clouds'&&m===6){
     for(let j=0;j<12;j++){
      const k=j*4
      if(!i){z[k+2]=1-exp(-tau*70*2**(j*(.34+.32*c))/48000);z[k+3]=b*sin(j*29+osc*(1+(j%4)))}
      const A=z[k]+=z[k+2]*(x-z[k]),B=z[k+1]+=z[k+2]*(y-z[k+1])
      l+=(A-(j?z[k-4]:0))*(1+z[k+3]);h+=(B-(j?z[k-3]:0))*(1+z[k+3]*(1-2*d))
     }
     this.cycle=(osc+tau*(.02+5*a*a)/48000)%tau
    }else if(id==='clouds'){
     let sum=0
     for(let j=0;j<8;j++){
      const voice=j>>2
      const delay=m===7?48000/((z[68+voice]||hz)*2**((j%4)*b*7/12)):sizes[j]*(.4+1.4*b)+9*sin(osc*(j+1))
      const k=Math.min(8190,Math.max(2,delay)),n=k|0,off=j*8192
      const tap=this.lines[off+((t-n)&8191)]*(1-k+n)+this.lines[off+((t-n-1)&8191)]*(k-n)
      z[j]+=(tap-z[j])*(frozen?1:1-.94*d);sum+=z[j]
      if(j%2)h+=z[j]*.25;else l+=z[j]*.25
     }
     const pre=this.read(0,w-1-a*24000)+this.read(1,w-1-a*24000)
     for(let j=0;j<8;j++){
      const drive=m===7?(j<4?x:y)*.32+z[65+(j>>2)]*(this.random()-.5)*a:pre*(j%2?.21:-.21)
      this.lines[j*8192+(t&8191)]=Math.tanh((frozen?0:drive)+(m===7?z[j]:sum*.25-z[j])*(frozen?.99999:.55+.4499*c))
     }
     z[65]*=.985;z[66]*=.985;this.cycle+=.000018
    }else if(m===1){
     l=poly(Math.tanh(x*(1+5*c)),1+Math.round(a*11));h=poly(Math.tanh(y*(1+5*c)),1+Math.round(b*11))
     const F=l;l=.45*(F*(1-d)+h*d);h=.45*(h*(1-d)+F*d)
    }else if(m===2){
     const A=1<<Math.round(14*a),B=1<<Math.round(14*b)
     const i1=Math.round(Math.tanh(x*(1+c*8))*A)/A,i2=Math.round(Math.tanh(y*(1+c*8))*B)/B
     const xor=((i1*16384|0)^(i2*16384|0))/16384
     l=i1*(1-d)+xor*d;h=i2*(1-d)-xor*d
    }else if(m===3){
     const n=40+48000*a*a
     l=this.read(0,w-n*(1+c*.75*sin(osc)));h=this.read(1,w-n*(1-c*.75*sin(osc)))
     u+=b*.94*l;v+=b*.94*h;this.cycle+=tau*(.03+3*d*d)/48000
    }else if(m===5){
     const k=1+12*a,bias=2*b-1
     l=.63*Math.asin(sin(k*(x+y*c+bias)));h=.63*Math.asin(sin(k*(y+x*c+bias*(1-2*d))))
    }else if(m===6){
     const index=a*7,j=Math.floor(index),f=index-j,F=compare(x,y,j)*(1-f)+f*compare(x,y,j+1)
     l=F*(1-d)+poly(Math.tanh(F*(1+6*c)),1+Math.round(10*b))*d;h=.5*(x+y)
    }else if(m===7){
     const carrier=y*d+(1-d)*(osc*2-1),delta=Math.round((a-.5)*10)
     this.cycle=(osc+hz/48000)%1
     for(let k=0;k<12;k++){
      if(i===0)z[36+k]=1-exp(-tau*100*2**(k*.57)/48000)
      z[k]+=z[36+k]*(x-z[k]);z[k+12]+=z[36+k]*(carrier-z[k+12])
      z[k+24]=Math.max(Math.abs(z[k]-(k?z[k-1]:0)),z[k+24]*(.997+b*.00298))
     }
     for(let k=0;k<12;k++){
      const j=k+delta
      if(j>=0&&j<12)l+=(z[k+12]-(k?z[k+11]:0))*z[j+24]*(4+60*c)
     }
     h=carrier
    }else{
     const delay=40+140*(1+4*c+b*Math.cos(osc)),pan=sin(osc)*d
     l=.5*(this.read(0,w-delay-pan*15)+this.read(1,w-delay-pan*15))*Math.sqrt(1-pan)
     h=.5*(this.read(0,w-delay+pan*15)+this.read(1,w-delay+pan*15))*Math.sqrt(1+pan)
     this.cycle+=tau*(.02+1.6*a*a)/48000
    }
    if(!frozen){this.ring[w]=Math.max(-3,Math.min(3,u));this.ring[w+524288]=Math.max(-3,Math.min(3,v));this.ptr=(w+1)&524287}
   }else if(id==='tides'&&m===1){
    for(let j=1;j<=16&&hz*j<22500;j++){
     if(!i)z[j]=(.15+(j%2?d:1-d))*(exp(-(((j-1)-15*a)**2)/(.4+25*c))+exp(-(((j-1)-15*b)**2)/(.4+25*c)))
     const val=.12*sin(osc*j)*z[j];l+=val;h+=val*(j%2?1:-1)
    }
    this.cycle=(osc+tau*hz/48000)%tau
   }else if(id==='tides'&&m===3){
    const tri=1-4*Math.abs(osc-.5),saw=2*osc-1,pulse=osc<.1+.8*d?1:-1
    l=.54*((sin(tau*osc)*(1-a)+tri*a)*(1-c)+c*(saw*(1-b)+pulse*b));h=.5*tri
    this.cycle=(osc+hz/48000)%1
   }else if(id==='frames'){
    if(t===0||step!==z[60]){
     z[60]=step
     for(let j=3;j>=0;j--){
      if(m===1){if((step*Math.round(s.values[j]*16))%16<Math.round(s.values[j]*16))z[j]=1}
      else if(step%(1+Math.round(d*3))===0)z[j]=j?z[j-1]:(this.random()<b?this.random():a)
     }
    }
    for(let j=0;j<4;j++){
     const out=z[j]*sin(osc*(j+1))*.23
     if(j%2)h+=out;else l+=out
     if(o.frameOutputs)o.frameOutputs[j*48+i]=z[j]*5
     z[j]*=m===1?.9995:.9995+c*.00049
    }
    this.cycle=(osc+tau*hz/48000)%tau
   }else if(id==='stages'){
    for(let j=0;j<6;j++){
     const pos=(t+j*beat/6)%beat,delay=.13*a*beat,att=1+.18*b*beat,hold=.15*c*beat,dec=1+.17*d*beat,rel=1+.24*r*beat
     const q=pos-delay,g=q<0?0:q<att?q/att:q<att+hold?1:q<att+hold+dec?1-(1-e)*(q-att-hold)/dec:e*clip((.75*beat+rel-pos)/rel)
     if(o.stageOutputs)o.stageOutputs[j*48+i]=g*8
     if(j%2)h+=g*.19*sin(osc*(j+1));else l+=g*.19*sin(osc*(j+1))
    }
    this.cycle=(osc+tau*hz/48000)%tau
   }else if(id==='peaks'&&m===2){
    l=(t/(beat*(1+Math.round(15*a))))%1<c?.5:0;h=(t/(beat*(1+Math.round(15*b))))%1<d?.5:0
   }else{
    if(t===0||step!==z[60]){
     z[60]=step
     if(id==='peaks'){
      const n=2+Math.round(a*14),bit=((this.register>>(n-1))&1)^+(this.random()<b)
      this.register=((this.register<<1)|bit)&65535;z[0]=(this.register&255)/255;z[1]=bit
     }else if(m===2){
      z[0]=clip(z[0]+(this.random()-.45)*a);z[1]=clip(z[1]+(this.random()-.45)*b)
     }else{
      const table=scales[Math.round(a*6)],idx=Math.floor(s.steps[step&7]*table.length*(1+c*2))
      z[0]=(table[idx%table.length]+12*Math.floor(idx/table.length)+Math.round(b*11))/48;z[1]=z[0]
     }
    }
    const slew=id==='tides'&&m===2?c:d
    z[3]+=(z[0]-z[3])/(1+slew**3*3800);z[4]+=(z[1]-z[4])/(1+slew**3*3800)
    l=.43*sin(z[5]);h=.43*sin(z[6]);z[5]=(z[5]+tau*hz*2**(z[3]*(id==='peaks'?c*2:m===2?d*3:4))/48000)%tau;z[6]=(z[6]+tau*hz*2**(z[4]*2)/48000)%tau
   }
   this.fade=Math.min(1,this.fade+1/480)
   const mix=this.fade*s.mix
   L[i]+=mix*(Math.tanh(l)-L[i]);R[i]+=mix*(Math.tanh(h)-R[i])
   if(id==='clouds'){o.cloud.left[i]=L[i];o.cloud.right[i]=R[i]}
   if(id==='warps'){o.warp.outputs[i]=5*L[i];o.warp.outputs[i+48]=5*R[i]}
   if(id==='peaks'){o.peaksTrace[16*i+5]=5*(m===2?l*2:z[3]);o.peaksTrace[16*i+13]=5*(m===2?h*2:z[4])}
   if(id==='tides'&&o.tidesOutputs){o.tidesOutputs[96+i]=m===2||m===4?5*z[3]:2.5*(1+l);o.tidesOutputs[144+i]=m===2||m===4?5*z[4]:5*h}
  }
 }
}
