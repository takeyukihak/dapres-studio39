// Parametric drawings for the principle view, using normalized travel.
// Scope data is drawn separately from real processor samples in view.js.
const s='#e1e1e1',y='#f5ed59',r='#fe021e',b='#0048bd'
const tau=2*Math.PI,sin=t=>Math.sin(tau*t),clamp=t=>Math.max(0,Math.min(1,t))
// Relative targets for OUT, before smoothing and normalization.
// Adapted from Émilie Gillet's Plaits AdditiveEngine (MIT, Notices.txt).
export function weights(harmonics,timbre,morph){
 const slope=.01+1.99*((1-.6*harmonics)*morph)**3,bumps=16*harmonics**2
 const margin=(1/slope-1)/(1+bumps),center=timbre*(23+margin)-margin*.5
 const targets=Array.from({length:24},(_,i)=>{
  const order=Math.abs(i-center)*slope
  return (4*Math.max(0,1-order)**2*(1+Math.cos(tau*order*bumps)))**4
 })
 const peak=Math.max(...targets,1e-14)
 return targets.map(x=>x/peak)
}
// Nominal Beads panel laws adapted from Émilie Gillet's Beads DSP
// (MIT, Notices.txt). These diagrams have no audio or clock history. They
// omit ADC filtering, hysteresis, CV, random draws, Orbit and tap smoothing.
// Grain contours are continuous. stmlib pitch tables resolve 1/256 semitone.
const pulseWidths=[0,.001,.01,.5,.75,.999]
const ratios=[16,16,8,8,4,4,2,2,1,1,1,1,2,3,4,6,8,10,12,16,16,16]
const lerp=(a,b,f)=>a+(b-a)*f
const triangle=(x,w)=>x<w?x/w:(1-x)/(1-w)
const seedHz=130.81278
const ratioAt=semitones=>2**(Math.floor(semitones*256)/3072)
export const beadsLaw={
 // delay_controller.cc, RenderInternal. Each level is a target before
 // buffer limits or gain modulation, never a fake average of two taps.
 multiplier(v){
  const m=Math.min(16,1+15*1.005*v),i=Math.floor(m)
  return [i,i+1,clamp(.5+8*(m-i-.5))]
 },
 ratio(v){
  const x=20*v,i=Math.floor(x)
  return [1/ratios[i],1/ratios[i+1],clamp(.5+(x-i-.5)*(v<.5?4:1.5))]
 },
 period:v=>ratioAt(-216*Math.abs(v-.5)),
 // Illustration only, with eight equal slices and no quantizer memory.
 slice:v=>Math.min(7,Math.floor(8*1.005*v)),
 // delay_controller.h, TapEnvelope and the two PlayHead::Render branches.
 // x is the local phase of this head. The slave starts half a cycle later.
 tap(v,x,head='tap'){
  const t=v*.995*5,i=Math.floor(t)
  if(head==='slave')return triangle(x,.5)*clamp(1-Math.abs(t-3))
  if(i===0)return lerp(head==='tap'?1:clamp(100*triangle(x,.5)),triangle(x,.001),t)
  return triangle(x,lerp(pulseWidths[i],pulseWidths[i+1],t-i))
 },
 // GranularPlayer::ComputeGrainDuration, DelayGrain::Start. A full
 // recording, initial fractional offset 0 and no pitch or position CV.
 grain(p,time){
  const e=p?.extras||[],size=p?.v?.[1]??.58,media=e[0]||0
  const wave=e[9]===2,sr=wave?48000:[48000,32000,24000,24000][media]
  const mono=e[1]||e[16]&&(e[22]===1||e[22]===2)
  const length=[192000,256000,256000,384000][media]*(mono?2:1)
  const reverse=size<.3333333
  const short=reverse?3*size*(2-3*size):1-1.5*(size-.3333333)
  const target=4*ratioAt(-108*clamp(1.025*short))
  if(wave)return {sr,duration:target}
  const speed=(reverse?-1:1)*ratioAt((p?.note??60)-60)-(p?.freeze?0:1)
  const duration=Math.min(target,speed?length/(sr*Math.abs(speed)):Infinity)
  const shift=duration*sr*speed/length
  const requested=(257+time*(length-514))/length
  const start=Math.min(1+Math.min(0,shift),Math.max(Math.max(0,shift),requested))
  return {sr,duration,requested,start,end:clamp(start-shift)}
 },
 // GrainEnvelope::Start / Render, before pan and voice stealing.
 window(v,{duration,sr}){
  const hold=clamp(1-3*v),t=clamp((v-1/3)*1.5),a=t<.5?4*t**3:t
  const attack=Math.max(a*duration,.0005*(1+3*hold))
  const sustain=Math.max(hold*duration,2/sr)
  const release=Math.max((1-a)*(1-hold)*duration,.01)
  const full=attack+sustain+release,rise=attack/full,fall=(attack+sustain)/full
  const smooth=2*Math.min(a,1-a)
  const level=x=>{
   if(x>=rise&&x<=fall)return 1
   const u=x<rise?x/rise:(1-x)/(1-fall)
   return lerp(x<rise?u:u**4,u*u*(3-2*u),smooth)
  }
  return {rise,fall,full,level}
 },
 // TriggerGenerator::Render. Right-hand rate precedes randomization.
 rate:v=>v<.48?seedHz*ratioAt(-192*v):v>.52?.5*seedHz*ratioAt(-192*(1-v)):0,
 // Fraction passed per input pulse, ignoring divider history and jitter.
 fraction:v=>v<.48?1/[1,2,3,4,6,8,12,16][Math.min(7,Math.floor(8*2.15*v))]:clamp((v-.52)*2.15)**2,
 wave(v){
  const i=Math.floor(15*v)
  return [i,i+1,15*v-i]
 }
}
export function diagram(g,w,h,kind,v,p){
 if(!(w>0&&h>0))return
 g.clearRect(0,0,w,h);g.save()
 const pad=10,a=w-2*pad,d=h-2*pad
 g.translate(pad,pad)
 const line=(pts,c=s,k=2)=>{
  g.beginPath();g.strokeStyle=c;g.lineWidth=k
  for(const [x,y] of pts)g.lineTo(x*a,y*d)
  g.stroke()
 }
 const rect=(x,Y,W,H,c=s)=>{g.fillStyle=c;g.fillRect(x*a,Y*d,a*W,d*H)}
 const dot=(x,Y,R=7,c=y)=>{g.fillStyle=c;g.beginPath();g.arc(a*x,d*Y,R,0,tau);g.fill()}
 const curve=(fn,c=s,k=2)=>line(Array.from({length:181},(_,i)=>[i/180,fn(i/180)]),c,k)
 const centre=()=>line([[0,.5],[1,.5]],s,1)
 const rails=(n=8)=>{for(let i=0;i<=n;i++){const t=i/n;line([[t,0],[t,.05]],s,1);line([[t,.95],[t,1]],s,1)}}
 const slant=t=>.65*(1-t)
 switch(kind){
 case 'tapTime':case 'waveMix':{
  const time=kind==='tapTime'
  const [i,j,f]=time?beadsLaw.multiplier(v):beadsLaw.wave(v)
  const x=k=>(k+.5)/16
  for(let k=0;k<16;k++){
   const n=k+Number(time),level=n===i?1-f:n===j?f:0
   line([[x(k),.1],[x(k),.9]],s,1)
   rect(x(k)-.012,.89,.024,.035,s)
   if(level>0)rect(x(k)-.022,.9-.8*level,.044,.8*level,y)
  }
  line([[0,.025],[1,.025]],s,1);dot(v,.025,5,r);break}
 case 'tapSlice':{
  const k=beadsLaw.slice(v)
  for(let i=0;i<8;i++){
   const x=i/8,z=(i+1)/8
   line([[x,.88],[z,.12],[z,.88]],s,1.5)
   rect(x,.94,.112,.05,i===k?y:s)
  }
  line([[k/8,.88],[(k+1)/8,.12]],y,4)
  dot(v,.025,5,r);break}
 case 'tapShape':case 'tapFrozen':{
  const frozen=kind==='tapFrozen',type=frozen?'primary':'tap'
  // Insert narrow peaks explicitly, including the 0.1% attack target.
  const t=v*.995*5,i=Math.max(1,Math.floor(t))
  const peak=lerp(pulseWidths[i],pulseWidths[i+1],Math.max(0,t-i))
  const yy=z=>.925-.85*z
  const shape=(u,head,x)=>yy(beadsLaw.tap(u,x,head))
  if(frozen){
   curve(x=>shape(v,'slave',(x+.5)%1),s,2)
  }else for(const u of [0,.2,.4,.6,.8,1])curve(x=>shape(u,type,x),s,1.1)
  const xx=Array.from({length:181},(_,k)=>k/180).concat(peak,.005,.995).sort((x,z)=>x-z)
  line(xx.map(x=>[x,shape(v,type,x)]),y,3)
  const top=frozen&&t<1&&shape(v,type,.005)<shape(v,type,peak)?.005:peak
  dot(top,shape(v,type,top),5,r);break}
 case 'tapRatio':{
  const height=q=>.9-.8*(1+Math.log2(q)/4)
  for(let i=0;i<20;i++){
   const split=i<10?.125:1/3
   const x=(i+.5)/20,u=height(1/ratios[i]),z=height(1/ratios[i+1])
   // Two horizontal segments during the fade. No intermediate period.
   line([[i/20,u],[x+split/20,u]],s,2)
   line([[x-split/20,z],[(i+1)/20,z]],s,2)
  }
  const [q,z,f]=beadsLaw.ratio(v)
  line([[v,0],[v,1]],r,2)
  if(q===z)dot(v,height(q),6,y)
  else{
   if(f<1)dot(v,height(q),6*Math.sqrt(1-f),y)
   if(f>0)dot(v,height(z),6*Math.sqrt(f),y)
  }break}
 case 'tapFree':case 'grainRate':case 'grainDivide':{
  const tap=kind==='tapFree',div=kind==='grainDivide'
  const level=x=>tap?beadsLaw.period(x):div?beadsLaw.fraction(x):beadsLaw.rate(x)/seedHz
  const yy=x=>.92-.84*level(x)
  rails()
  if(tap)line(Array.from({length:91},(_,i)=>{const x=.5+i/180;return [x,.92-.84*.77*level(x)]}),s,2)
  if(div){
   // Reference division bands. The right branch is a probability curve.
   for(let i=0;i<8;i++){
    const x=i/17.2,end=i===7?.48:(i+1)/17.2,z=yy(x+.001)
    line([[x,z],[end,z]],y,3)
   }
   line(Array.from({length:101},(_,i)=>{const x=.48+.52*i/100;return [x,yy(x)]}),y,3)
  }else curve(yy,y,3)
  line([[v,.025],[v,.975]],s,1)
  dot(v,yy(v),6,r);break}
 case 'grainRead':{
  const {start,end}=beadsLaw.grain(p,v)
  // Top is recent, bottom is old. Left to right follows one grain.
  const yy=u=>.08+.84*u
  for(let i=0;i<=8;i++){
   const g0=beadsLaw.grain(p,i/8)
   line([[0,yy(g0.start)],[1,yy(g0.end)]],s,1)
  }
  line([[0,yy(start)],[1,yy(end)]],y,3)
  dot(0,yy(start),6,r);dot(1,yy(end),4,y);break}
 case 'grainShape':{
  const grain=beadsLaw.grain(p,p?.v?.[0]??.025)
  const yy=z=>.925-.85*z
  for(const u of [0,1/3,.5,2/3,.85,1]){
   const ref=beadsLaw.window(u,grain)
   curve(x=>yy(ref.level(x)),s,1)
  }
  const {rise,fall,level}=beadsLaw.window(v,grain)
  const xx=Array.from({length:181},(_,k)=>k/180).concat(rise,fall).sort((x,z)=>x-z)
  line(xx.map(x=>[x,yy(level(x))]),y,3)
  dot(rise,yy(1),5,r);break}
 case 'additive':{
  const data=weights(v,p.v[1],p.v[2])
  const high=data.indexOf(Math.max(...data))
  for(let i=0;i<24;i++){
   const mag=data[i]*.79
   rect((i+.1)/24,.87-mag,.8/24,Math.max(1/d,mag),i===high?y:s)
   rect((i+.1)/24,.92,.8/24,(i%6?.02:.07),i%6?s:y)
  }
  line([[0,0],[1,0]],s,1);dot(v,0,Math.min(7,a/14),r)
  break}
 case 'modes':case 'partials':{
  const N=kind==='modes'?8:12
  for(let j=N;j>=1;j--){
   const z=j/N,K=1+z*(1+3.5*v),A=(1-z*.45)
   curve(x=>.5+A*.49*sin(x*K+j*.054)*Math.sin(x*Math.PI),j===1?y:s,j===1?3:1.5)
  }
  dot(0,.5,6,r);dot(1,.5,6,r);break}
 case 'period':case 'phase':case 'fold':case 'cross':case 'drive':case 'invert':{
  const count=kind==='period'?1+v*5:2
  rails()
  const fn=(x,j)=>kind==='fold'?sin(count*x+j*v*sin(x*2)/2):kind==='drive'?Math.tanh((.5+j*6*v)*sin(count*x)):kind==='cross'?sin(x*2)*(1-j*v)+sin(x*5)*j*v:kind==='invert'?sin(count*x)*(1-j*2*(1-v)):sin(count*x+(kind==='phase'?v*j:j*.22))
  for(let j=0;j<=10;j++)curve(x=>.5-.39*fn(x,j/10),j===10?y:s,j===10?3:1.25)
  dot(v,.5-.39*fn(v,1),6,r);break}
 case 'pluck':{
  const pos=.045+.91*v;centre()
  for(let j=0;j<10;j++)line([[0,.5],[pos,.04+j*.1],[1,.5]],j===0?y:s,j?1.6:3)
  dot(pos,.04,7,r);break}
 case 'burst':case 'tail':{
  const A=x=>.48*Math.exp(-x*(8-7*v))
  for(let j=0;j<=80;j++){
   const x=j/80,z=A(x)*(kind==='burst'?.23+.77*Math.abs(sin(j*.3569)):1)
   line([[x,.5-z],[x,.5+z]],j%3?s:b,2)
  }
  curve(x=>.5-A(x),y,3);dot(0,.5-A(0),6,r);break}
 case 'buffer':case 'grains':case 'overlap':{
  for(let i=0;i<100;i++){
   const x=i/100,z=.11+Math.abs(sin(x*3.2)*sin(8*x))*.29
   rect(x,.5-z,.005,2*z,Math.abs(x-v)<.12?y:s)
  }
  if(kind==='buffer'){
   line([[v,.02],[v,.98]],r,4);dot(v,.025,6,r)
  }else{
   const n=kind==='grains'?3:Math.floor(2+v*10)
   for(let i=0;i<n;i++){
    const z=(i+.5)/n,u=kind==='grains'?.03+v*.24:.185
    curve(x=>.94-.9*Math.sin(Math.PI*clamp((x-z+u)/(u*2)))**2,y,2)
   }
  }break}
 case 'clock':case 'pulse':case 'steps':case 'loop':case 'threshold':case 'grid':{
  const n=kind==='loop'?Math.max(1,Math.round(1+v*15)):kind==='clock'?Math.round(3+10*v):12
  if(kind==='grid'){
   for(let j=0;j<6;j++)for(let i=0;i<12;i++)dot((i+.5)/12,(j+.5)/6,2+Math.abs(sin(i*.13+j*.107))*4,Math.abs(i/11-v)<.05?y:s)
   line([[v,0],[v,1]],r,2);break
  }
  if(kind==='loop'){
   for(let i=0;i<16;i++){const x=i%8/8+.06,z=(i<8?.25:.75)
    const h=.065+.13*Math.abs(sin(.141*i+.23))
    rect(x-.04,z-h,.08,h*2,i<n?s:'#ffffff38')
    if(i===n-1)dot(x,z,7,r)
   }break
  }
  let last=0
  for(let i=0;i<n;i++){
   const x=i/n,k=(i+1)/n,z=.13+.74*Math.abs(sin((i+1)*.158+v*.35))
   if(kind==='steps')line([[x,i?last:z],[x,z],[k,z]],i===Math.floor(v*n)?y:s,4)
   else if(kind==='threshold')rect(x,.94-z,.68/n,z,z>1-v?y:s)
   else line([[x,.82],[x,.18],[x+(kind==='clock'?.35:.1+.8*v)/n,.18],[x+(kind==='clock'?.35:.1+.8*v)/n,.82],[k,.82]],i===1?y:s,3)
   last=z
  }
  if(kind==='threshold')line([[0,1-v],[1,1-v]],r,3)
  break}
 case 'slope':case 'bend':{
  const p=.03+.94*v
  for(let j=0;j<10;j++){
   const z=.04+.92*j/9
   curve(x=>.94-.88*Math.pow(x<p?x/p:(1-x)/(1-p),kind==='bend'?.14+z*(.5+4*v):.35+2*z),j===3?y:s,j===3?3:1.3)
  }
  dot(p,.06,6,r);break}
 case 'fork':case 'sum':case 'split':{
  const sum=kind==='sum',n=kind==='fork'?2:3
  for(let j=0;j<n;j++){
   const z=(j+.23)/(n-.54)
   const path=[[0,.5],[.32,.5],[.69,z],[1,z]]
   line(sum?path.map(([x,z])=>[1-x,z]):path,j===0?y:s,2+11*(j?v:1-v))
   dot(sum?0:1,z,7,j?s:y)
  }
  dot(sum?1:0,.5,8,r);break}
 default:{
  rails()
  const cutoff=.05+v*.9
  const f=(x,u)=>kind==='peak'?.78-(.2+.5*v)*Math.exp(-((x-.48)**2)/(.002+u*.06)):kind==='shelf'?.45+(.5-v)*.85*Math.tanh((x-.5)*(3+u*15)):.09+.82/(1+Math.exp(-(x-cutoff)*(7+u*26)))
  for(let j=1;j<=9;j++)curve(x=>f(x,j/9),j===9?y:s,j===9?3:1.6)
  const x=kind==='peak'?.48:cutoff
  dot(x,f(x,1),6,r)
 }}
 g.restore()
}
