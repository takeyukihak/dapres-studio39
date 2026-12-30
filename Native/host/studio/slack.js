// D’APRÈS / Slack · 48 kHz. GPL-3.0-or-later.
// Two contacting bodies. The plate carries the pitch; the loose fitting has
// a compliant suspension and three short metallic modes. All sound in the
// fitting comes from momentum transferred at the travel limits.
const hzPerNote = n => Math.min(9200, Math.max(18,440 * 2**((n-69)/12)))
const ratio = [1,2.18,3.93,6.31,9.82,15.16,22.21, .37,3.36,8.53,17.87]
const strike = [1,.42,-.32,.25,-.16,.12,.09]
const pickup = [.82,.55,-.48,.38,.3,-.27,.26, .14,.83,-.79,.60]
const modes=ratio.length,plate=7
const voices=[1,2,4,3]
const vector=()=>new Float64Array(modes)
const sat=x=>Math.min(1,Math.max(0,x))
const quant=x=>Math.max(-32768,Math.min(32767,Math.trunc(x*32768)))/32768

// Init() alone does not clear all firmware feedback and FM history. Keep
// one pristine data image per compiled Rings core. Omit the leading empty
// stack pages and copy raw words, including any floating-point payloads.
const startup=new WeakMap()
export function ringStartup(mod,mem){
 let image=startup.get(mod)
 if(!image){
  const bytes=new Uint32Array(mem.buffer)
  let start=0
  while(start<bytes.length&&!bytes[start])start++
  start-=start%16384
  image={start,data:bytes.slice(start)}
  startup.set(mod,image)
 }
 return {target:new Uint32Array(mem.buffer,image.start*4),data:image.data}
}

class Body {
 constructor(){
  this.u=vector();this.v=vector()
  this.cos=vector();this.sin=vector()
  this.k=vector();this.kx=vector();this.hammer=vector()
  this.clear()
 }
 clear(){
  this.u.fill(0);this.v.fill(0)
  this.base=NaN;this.f=0;this.l=this.r=0
  this.power=0
 }
 tune(note,pos,hard,sustain){
  const f=hzPerNote(note)
  if(this.f===f&&this.pos===pos&&this.hard===hard&&this.sustain===sustain)return
  this.pos=pos;this.f=f;this.hard=hard;this.sustain=sustain
  const life=.008*2**(8.4*sustain)
  const x=.035+.93*pos
  let inverseMass=0
  for(let j=0;j<modes;j++){
   // Normalized quadrature states u = omega * displacement, v = velocity.
   // Exact lossy rotations keep each mode passive even at high pitch.
   const hz=f*ratio[j],band=sat((20200-hz)/6000)
   const w=Math.min(20200,hz)*Math.PI/24000
   const loss=j<plate?(1+.058*j*j*(2.8-2.5*hard))/life:
    j===plate?1/(.007+.018*sustain):(1+.32*(j-8))/(.005+.045*hard*hard+.012*sustain)
   const fade=Math.exp(-loss/48000)*(.92+.08*band)
   this.cos[j]=Math.cos(w)*fade;this.sin[j]=Math.sin(w)*fade
   this.hammer[j]=j<plate?strike[j]*band*Math.exp(-.68*j*(1-hard)):0
   // k is the signed surface participation per mass-normalized mode.
   // Feed it back through the same point that sensed the approach.
   const shape=j<plate?Math.sin((j+1)*Math.PI*x)/(1+.18*j):
    j===plate?-3.6:-1.85*(.18+.82*hard)*Math.exp(-.86*(j-8)*(1-hard))
   const k=band*shape
   this.k[j]=k;this.kx[j]=k/ratio[j]
   inverseMass+=k*k
  }
  this.bounce=(1.36+.57*hard)/inverseMass
 }
 frame(force,gap){
  const {u,v,cos,sin,k,kx,hammer}=this
  let travel=0,speed=0,main=0,metal=0
  // Soft limiting is on the external force only. At rest and under
  // free decay neither body receives energy from the contact operator.
  force/=1+.12*this.power*this.power
  let energy=0
  for(let j=0;j<modes;j++){
   const x=u[j],y=v[j]+force*hammer[j]
   const a=cos[j]*x+sin[j]*y,b=cos[j]*y-sin[j]*x
   u[j]=a;v[j]=b;travel+=a*kx[j];speed+=b*k[j]
   energy+=a*a+b*b
  }
  this.power=energy
  // A two-sided stop. Apply a restitution impulse only when closing.
  // Delta E = -(1-e²)*speed²/(2 * sum(k²)), 0 < e < 1.
  let impulse=0
  if((travel>gap&&speed>0)||(travel< -gap&&speed<0)){
   impulse=speed*this.bounce
   for(let j=0;j<modes;j++)v[j]-=impulse*k[j]
  }
  for(let j=0;j<plate;j++)main+=pickup[j]*u[j]
  for(let j=plate;j<modes;j++)metal+=pickup[j]*u[j]
  this.l=main;this.r=metal
  return Math.abs(impulse)
 }
}

export class Slack {
 constructor(host){
  this.host=host
  this.bodies=[new Body(),new Body(),new Body(),new Body()]
  this.odd=new Float32Array(24);this.even=new Float32Array(24)
  this.reset()
 }
 reset(){
  for(const b of this.bodies)b.clear()
  this.n=0;this.active=-1;this.previousNote=NaN;this.envelope=0;this.level=0
  this.gap=NaN;this.tail=0
 }
 // Same control callback as the firmware renderer: no second CV mapping.
 render(pos,structure,bright,damping,note,hit){
  const h=this.host,m=h.mem,ptr=h.controlPtr
  const n=voices[m[ptr]]||1,source=m[ptr+5],trigger=m[ptr+1]
  const external=source===2,offset=m[ptr+7],first=external?h.bufferPtr+offset:0
  const quantized=m[ptr+3]!==0,gate=m[ptr+2]!==0
  const strikeAt=Math.max(0,Math.min(23,m[ptr+13]|0))
  const vel=sat(Number.isFinite(h.slackVelocity)?h.slackVelocity:1)
  if(this.n!==n){
   for(let i=n;i<this.n;i++)this.bodies[i].clear()
   this.n=n;this.active=Math.min(n-1,this.active)
  }
  const bend=m[ptr+6],opening=.012+1.9*structure**1.72
  if(!Number.isFinite(this.gap))this.gap=opening
  if(trigger===1)hit=!Number.isFinite(this.previousNote)||Math.abs(note-this.previousNote)>.34
  if(trigger===2)hit=false
  if(hit)this.previousNote=note
  const selected=this.active
  for(let i=0;i<n;i++){
   const b=this.bodies[i]
   if(!Number.isFinite(b.base))continue
   if(i===selected&&!hit)b.base=note
   b.tune(b.base+bend,pos,bright,damping)
  }
  let event=0
  for(let i=0;i<24;i++){
   let drive=0,onset=false
   if(external){
    const s=m[first+i],input=Number.isFinite(s)?Math.min(1,Math.max(-1,s)):0
    const amp=Math.abs(input),old=this.envelope
    this.envelope=Math.max(amp,old*.997)
    this.level+=(input*input-this.level)*(input*input>this.level?.1:.0001)
    onset=old<.01&&amp>=.01
    // A short external tap carries its full attack. Sustained input
    // continues to excite the plate at lower gain, with its polarity intact.
    drive=(.014*input+1.65*Math.sign(input)*Math.max(0,amp-old))*vel
    if(gate)drive*=Math.min(1,this.level/.00003)
   }
   if((hit&&i===strikeAt)||(trigger===2&&onset)){
    this.active=(this.active+1)%n
    const b=this.bodies[this.active]
    b.base=note;b.tune(note+bend,pos,bright,damping)
    event=1
    if(!external){
     if(source===1)this.tail=vel*.43
     else drive=vel
    }
   }
   if(this.active<0&&external){
    const b=this.bodies[this.active=0];b.base=note;b.tune(note+bend,pos,bright,damping)
   }
   if(this.tail>1e-6){drive+=this.tail;this.tail*=.57}
   this.gap+=.01*(opening-this.gap)
   let plateOut=0,fittingOut=0
   for(let j=0;j<n;j++){
    const b=this.bodies[j]
    if(!Number.isFinite(b.base))continue
    const impulse=b.frame(j===this.active?drive:0,this.gap)
    if(impulse>1e-8){
     h.slackContact=Math.max(h.slackContact,Math.min(1,9*impulse));h.slackCount++
    }
    plateOut+=b.l;fittingOut+=b.r
   }
   const l=.94*Math.tanh(plateOut*.84),r=.94*Math.tanh(fittingOut*1.5)
   this.odd[i]=quantized?quant(l):l;this.even[i]=quantized?quant(r):r
  }
  m[ptr+11]=event;m[ptr+12]=this.level
  return 0
 }
}
