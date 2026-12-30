// D’APRÈS 29 / Inflection. An original control source. GPL-3.0-or-later.
// The drawing, worklet and signal export evaluate the same eight-knot curve.
export const N=8
export const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(n,b))
const ease=x=>x*x*(3-2*x)
export const even=()=>Array.from({length:N},(_,i)=>(i+.5)/N)
export const scores=[
 ['Folds',[1,.76,.41,.89,.71,.20,.82,.53],even(),50,104,43,12],
 ['Breath',[.13,.61,.91,1,.89,.67,.39,.12],[.042,.10,.19,.27,.39,.54,.73,.91],0,68,50,0],
 ['Skipping',[1,.19,.61,0,.72,.41,.92,0],[.046,.123,.32,.45,.568,.69,.76,.89],87,126,39,19],
 ['Across',[.42,.76,.92,.35,.48,1,.15,.53],[.072,.21,.36,.48,.608,.72,.824,.934],62,83,45,17]
]
export function preset(i=0){
 const [,h,t,art,bpm,root,span]=scores[i]
 return {h:[...h],t:[...t],art,bpm,root,span}
}
export function valid(p){
 const row=a=>Array.isArray(a)&&a.length===N&&a.every(v=>Number.isFinite(v)&&v>=0&&v<=1)
 return !!p&&row(p.h)&&row(p.t)&&p.t.every((v,i)=>v>=.024&&v<=.976&&(!i||v-p.t[i-1]>=.04699))&&
 [['art',0,100],['bpm',30,240],['root',30,54],['span',0,24]].every(([k,l,h])=>Number.isInteger(p[k])&&p[k]>=l&&p[k]<=h)
}
export const duration=p=>Math.round(240000/p.bpm)
export class Curve{
 constructor(p){
  this.h=new Float64Array(N);this.t=new Float64Array(N)
  this.b=new Float64Array(N+1);this.floor=new Float64Array(N+1)
  this.split=new Uint8Array(N+1);this.fired=new Uint8Array(N);this.gap=new Float64Array(N+1)
  this.notes=new Uint8Array(N);this.accent=new Float64Array(N)
  this.b[N]=1;this.split[0]=this.split[N]=1
  this.configure(p)
 }
 configure(p){
  this.h.set(p.h);this.t.set(p.t);this.period=duration(p);this.bpm=p.bpm
  this.root=p.root;this.span=p.span;this.reshape(p.art*.01)
 }
 reshape(a){
  // Contrast opens a seam. Until it reaches the baseline, pitch and gate stay connected.
  const {h,t,b,split,floor}=this
  this.a=a;this.count=0
  for(let i=1;i<N;i++){
   b[i]=(t[i-1]+t[i])*.5
   const delta=Math.abs(h[i-1]-h[i])
   const cut=(!h[i-1]||!h[i])?0:clamp(.94-1.04*delta,.16,.94)
   split[i]=+(a>=cut)
   floor[i]=split[i]?0:.5*(h[i-1]+h[i])*(1-ease((a/cut)**3))
  }
  // A connected region has one pitch, taken from its highest knot.
  for(let i=0,j;i<N;i=j){
   let peak=h[i]
   for(j=i+1;j<N&&!split[j];j++)peak=Math.max(peak,h[j])
   const note=this.root+Math.round(peak*this.span)
   if(peak)this.count++
   for(let k=i;k<j;k++){
    this.notes[k]=note;this.accent[k]=peak
    this.fired[k]=+(k===i&&peak>0)
   }
  }
  this.rise=1-.957*a*a
  this.fall=1-.924*a*a
  this.rest=.19*a*a
  // Keep each gate's low interval observable even at a fast tempo.
  for(let j=1;j<=N;j++){
   const half=b[j]-t[j-1]
   this.gap[j]=split[j]?Math.max(this.rest,Math.min(.22,2/(half*this.period))):0
  }
 }
 segment(x){
  let i=0
  while(i<7&&x>=this.b[i+1])i++
  return i
 }
 at(x,i=this.segment(x)){
  const left=x<this.t[i],j=left?i:i+1
  const f=this.floor[j],v=this.h[i]
  const u=(x-this.b[j])/(this.t[i]-this.b[j])
  // Grow a real flat hold as the curve becomes a sequence.
  const q=left?u/this.rise:(u-this.gap[j])/Math.min(1-this.gap[j],this.fall)
  return f+(v-f)*ease(clamp(q))
 }
 gate(x,i=this.segment(x)){
  return this.h[i]>0&&(!this.split[i+1]||x<this.b[i+1]-this.gap[i+1]*(this.b[i+1]-this.t[i]))
 }
 score(){
  return Array.from({length:32},(_,i)=>{
   let s=0
   for(let k=0;k<12;k++)s+=this.at((i+(k+.5)/12)/32)
   return s/12
  })
 }
}
// One tick = 1 ms, exactly one native Studio DSP block. Transport advances in
// fractional bars so live tempo changes do not reset, skip or repeat a phrase.
export class Generator{
 constructor(p,loop=true){
  this.curve=new Curve(p);this.loop=loop;this.reset()
 }
 reset(){
  this.phase=0;this.x=0;this.step=-1;this.note=this.curve.root
  this.level=0;this.cv=0;this.gate=false;this.finished=false;this.cycle=0;this.visited=0
 }
 tick(){
  const c=this.curve
  this.edge=false;this.slope=-this.cv
  if(this.finished){this.cv=0;this.gate=false;return}
  const x=this.x=this.phase,i=c.segment(x),mask=1<<i
  if(!(this.visited&mask)&&c.fired[i]){
   this.edge=true;this.note=c.notes[i];this.level=c.accent[i]
  }
  this.visited|=mask;this.step=i
  this.cv=c.at(x,i);this.slope+=this.cv;this.gate=c.gate(x,i)
  this.phase+=1/c.period
  if(this.phase>=1-1e-10){
   this.phase=Math.max(0,this.phase-1);this.visited=0;this.cycle++
   if(!this.loop)this.finished=true
  }
 }
}
export function signals(p){
 const g=new Generator(p,false),m=duration(p),samples=new Float32Array(m*96)
 for(let j=0;j<m;j++){
  g.tick()
  const next=g.finished?0:g.curve.at(g.phase)
  for(let k=0;k<48;k++){
   samples[j*96+2*k]=g.cv+(next-g.cv)*k/48
   samples[j*96+2*k+1]=g.gate?1:0
  }
 }
 return samples
}
