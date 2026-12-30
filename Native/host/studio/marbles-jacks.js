// Émilie Gillet's Marbles NoteFilter / ScaleRecorder note path (MIT).
// See marbles-record-notes.txt. ADC and jack scaling match rack-random.js.
const f=Math.fround,pole=(a,b,c)=>f(a+f(f(c)*f(b-a)))
const rise=f(.1),fall=f(.03)
export class JackRecorder{
 constructor(token,ms){
  this.id=token.id;this.turn=-1
  this.history=new Float32Array(7);this.temp=new Float32Array(7)
  this.notes=new Float32Array(128);this.group=new Uint8Array(5)
  this.phase=ms*32%5
  this.a=this.b=this.volts=this.current=this.count=0
  this.high=this.overflow=false;this.mask=0
 }
 sample(v){
  const code=Math.min(65535,Math.max(0,Math.floor(32768-v*6553.6)))
  const a=this.history,b=this.temp
  for(let i=0;i<6;i++)a[i]=a[i+1]
  a[6]=(65536-code)/65536
  for(let i=0;i<7;i++){
   let j=i
   while(j&&b[j-1]>a[i]){b[j]=b[j-1];--j}
   b[j]=a[i]
  }
  this.a=pole(this.a,b[3],.65);this.b=pole(this.b,this.a,.65)
  this.volts=f(f(this.b-.5)*10)
 }
 close(patched){
  for(let i=0;i<5;i++){
   const g=patched?this.group[i]:0
   if(g&2)this.current=this.volts
   if(g&1)this.current=pole(this.current,this.volts,.01)
   if(g&4){
    if(this.count<128)this.notes[this.count++]=this.current
    else this.overflow=true
   }
  }
 }
 run(s,I,audio,q){
  if(q.turn!==this.turn){
   this.turn=q.turn;this.overflow=false
   this.count=this.current=0
  }
  let monitor=this.stage===1
  this.stage=q.stage
  const r=s.randomBlock?s.randomPanel:null
  const x=r?.mask&2?r.buses[1]:null,spread=r?.mask&128?r.buses[7]:null
  const raw=s.marblesClock?.trace
  this.mask=+(!!spread||audio)+2*+(!!x||audio)
  for(let i=0;i<48;i++){
   // phase32 starts at one. The two sampled residues are 0 and 2.
   if(i%3!==1){
    const v=x?f(x[i]*.2):audio?I[1][i]:0
    const high=v>(this.high?fall:rise)
    this.group[this.phase++]=high?(this.high?1:3):this.high?4:0
    this.high=high
    if(this.phase===5){
     this.phase=0
     this.sample(spread?spread[i]:audio?5*I[0][i]:0)
     // Stereo replay supplies an explicit X connection even if neither
     // stereo channel has been assigned to a generator clock.
     this.patched=!!(this.mask&2)&&(!raw||!x||!!(raw[i*8+4]&2))
     monitor=this.stage===1
     if(monitor)this.close(this.patched)
    }
   }
   if(monitor){
    const k=i*5
    s.trace[k+1]=s.trace[k+2]=s.trace[k+3]=s.trace[k+4]=this.volts
   }
  }
 }
 packet(){
  if(!this.stage)return
  return {id:this.id,turn:this.turn,stage:this.stage,mask:this.mask,patched:this.patched,
   high:this.high,volts:this.volts,overflow:this.overflow,notes:this.notes.slice(0,this.count)}
 }
}
export function jackScan(s,I,audio){
 const q=s.p.marblesTake
 let r=s.marblesRecorder
 if(!q){
  // The previously generated quintet remains at the DAC until the
  // first new native group closes, also when the panel itself is removed.
  if(r?.stage===1)r.run(s,I,audio,{turn:r.turn,stage:0})
  s.marblesRecorder=null;return
 }
 if(!r||r.id!==q.id)r=s.marblesRecorder=new JackRecorder(q,s.ms)
 r.run(s,I,audio,q)
}
export function rackTakes(sources,meter){
 for(let i=0;i<sources.length;i++){
  const r=sources[i].marblesRecorder
  if(r?.stage)(meter.marblesTakes??=[])[i]=r.packet()
 }
}
