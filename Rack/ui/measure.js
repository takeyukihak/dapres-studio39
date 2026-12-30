// SPDX-License-Identifier: GPL-3.0-or-later
// Read completed, unmodified 48-frame blocks. The drawing history belongs
// to the instrument, so unplugging a cable or hiding a window cannot reset it.
import {numbers} from './ids.js'
import {voiceMeter} from './plates/voices.js'
import {rhythmMeter} from './plates/rhythm.js'
import {circuitMeter} from './plates/circuit.js'

const clamp=x=>Math.max(0,Math.min(1,x))
const finite=x=>Number.isFinite(x)?x:0
const zero=new Float32Array(4)
const controls=['0','1','2','3']

// Sample the same second 24-frame pitch that closes the resonator block.
// The pitch jack, FM trim and optional front-panel acquisition are separate.
function resonatorNote(s,note){
 const path=s.p.extras[10],input=s.ringInput
 const cv=s.ringsPitch?Math.max(-96,Math.min(96,12*s.ringsPitch[24])):0
 if(path===2)note+=input.acquisition.tonic-36+input.acquisition.note
 else{
  if(cv)note=Math.max(12,Math.min(105,note+cv))
  if(path===1)note+=input.scaler.tonic-36
 }
 return note+finite(s.mem[s.controlPtr+6])
}

// Same pair of complex poles as Studio 39's native Imprint meter.
// Filter odd and even channels independently before combining their power.
class Harmonics {
 constructor(){
  this.poles=new Float64Array(16*11)
  this.live=new Float32Array(16)
  this.top=new Float32Array(16)
  this.prior=new Float32Array(16)
  this.note=NaN
  this.count=0;this.struck=false
 }
 read(s,l,r,note,peak){
  const bank=this.poles
  if(s.info?.[2]>0){
   if(this.struck)this.prior.set(this.top)
   this.struck=true
   this.top.fill(0);this.live.fill(0)
   bank.fill(0);this.note=NaN
  }
  if(this.note!==note){
   this.note=note
   const f=440*2**((note-69)/12)
   const width=Math.min(65,Math.max(2,.15*f)),unit=Math.PI/24000
   let count=0
   while(count<16&&(count+1)*f<24000){
    const hz=(count+1)*f,k=count*11
    const q=Math.exp(-unit*Math.min(width,.15*(24000-hz)))
    bank[k]=q*Math.cos(unit*hz);bank[k+1]=q*Math.sin(unit*hz);bank[k+2]=1-q
    count++
   }
   bank.fill(0,count*11)
   this.live.fill(0,count)
   this.count=count
  }
  if(typeof globalThis.nativeHarmonics==='function'&&
     globalThis.nativeHarmonics(bank,this.live,this.top,l,r,this.count,peak,this.struck))return
  for(let k=0;k<this.count;k++){
   const o=k*11,x=bank[o],y=bank[o+1],g=bank[o+2]
   let energy=0
   for(let side=0;side<2;side++){
    const ch=side?r:l,j=o+3+side*4
    let a=bank[j],b=bank[j+1],c=bank[j+2],d=bank[j+3]
    for(let i=0;i<48;i++){
     const a0=a,c0=c
     a=x*a0-y*b+g*ch[i];b=y*a0+x*b
     c=x*c0-y*d+g*a;d=y*c0+x*d+g*b
    }
    bank[j]=a;bank[j+1]=b;bank[j+2]=c;bank[j+3]=d
    energy+=c*c+d*d
   }
   const level=Math.sqrt(2*energy)
   this.live[k]=peak>1e-9&&level>1e-8?level:0
   if(this.struck)this.top[k]=Math.max(this.live[k],this.top[k])
  }
 }
 expose(state){
  const f=state.frame,ink=state.ink
  let scale=1e-5,prior=false
  for(let i=0;i<16;i++)scale=Math.max(scale,this.live[i],this.prior[i])
  for(let i=0;i<16;i++){
   f[i]=this.prior[i]/scale;prior=prior||f[i]>0
   ink[2*i]=this.live[i]/scale
  }
  // The plate shows only the first three bands. Keep equal values in
  // ascending band order, as in a stable sort.
  let a=-1,b=-1,c=-1
  for(let i=0;i<16;i++){
   const v=ink[2*i]
   if(a<0||v>ink[2*a]){c=b;b=a;a=i}
   else if(b<0||v>ink[2*b]){c=b;b=i}
   else if(c<0||v>ink[2*c])c=i
  }
  f[32]=a;f[33]=b;f[34]=c
  f[35]=ink[2*a];f[36]=ink[2*b];f[37]=ink[2*c]
  f[38]=+prior;f[39]=1
 }
}

const rms=(n,mode)=>n===1||n===2||n===5&&mode>=4||n===6||n===7||n===9||n===14&&mode>=6||n===18&&mode>=4
const difference=(n,mode)=>n===2||n===8&&mode>=2&&mode<=8||n===18&&mode>=4
// Share program selection with the native monitor. Tides counts crossings.
export function meterDepth({id,mode}){
 const n=numbers[id]
 return rms(n,mode)||difference(n,mode)||n===15?2:1
}

class Record {
 constructor(n,mode){
  this.n=n;this.mode=mode;this.patched=new Float64Array(5)
  // Select statistics once per program. A signed trace, a gate contour
  // and a stereophonic correlation plot consume different observations.
  this.rms=rms(n,mode)
  this.difference=difference(n,mode)
  this.onset=n===9||n===10||n===14||n===18||n===27
  this.knobs=n===4||n===14||n===19||n===21||n===23||n===26
  this.inputs=n===22||n===23||n===24||n===26
  this.stereo=n===6||n===10||n===15||n===16||n===22||n===23
  this.pitch=n===14||n===17||n===28
  this.separate=n===8||n===13
  this.stats=this.rms||this.difference||n===15
  this.state={frame:new Float32Array(256),ink:new Float32Array(32),trace:new Float32Array(32),time:0,index:0,value:0,rhythmAlt:false}
  this.m={time:0,mode,hit:0,note:52,bpm:112,info:new Float32Array(4),channels:new Float32Array(4),voltages:zero,p:zero,l:0,r:0,il:0,ir:0,a:0,b:0,pl:0,pr:0,peak:0,z:0,corr:0,rough:0}
  this.follow=0;this.hold=0;this.quiet=0;this.running=false;this.last=0
  // rackFrame serializes this scratch copy synchronously. The renderer
  // rounds only the copy, leaving the measuring history at full precision.
  this.view={time:0,index:0,value:0,rhythmAlt:false,frame:new Array(256).fill(0),ink:new Array(32).fill(0),trace:new Array(32).fill(0)}
  // Freeze into preallocated storage. Conversion to a drawing packet
  // can wait until a display actually asks for the held frame.
  this.freeze={time:0,index:0,value:0,rhythmAlt:false,frame:new Float32Array(256),ink:new Float32Array(32),trace:new Float32Array(32)}
  this.held=null;this.ready=false;this.quantized=false
  if(n===17)this.spectrum=new Harmonics()
  else this.observe=(n<8?voiceMeter:n<19?rhythmMeter:circuitMeter)(n,this.state)
 }
 sample(s,row){
  const n=this.n,m=this.m,l=s.left,r=s.right
  let pl=0,pr=0,aa=0,bb=0,ab=0,dd=0,z=0,last=this.last
  // Reuse the native peak pass only when its differentiator has the
  // same previous sample as this mode. A program change restarts the plot.
  const scan=s.macScan
  if(scan&&(!this.stats||s.macPrevious===last)){
   pl=scan[0];pr=scan[1]
   if(this.stats){aa=scan[2];bb=scan[3];ab=scan[4];dd=scan[5];z=scan[6]}
  }else for(let i=0;i<48;i++){
   const a=l[i],b=r[i],dif=a-last
   aa+=a*a;bb+=b*b;ab+=a*b;dd+=dif*dif
   pl=Math.max(pl,Math.abs(a));pr=Math.max(pr,Math.abs(b))
   if(last<=0&&a>0)z++
   last=a
  }
  this.last=l[47]
  const peak=Math.max(pl,pr)
  m.time++
  if(peak>1e-6){this.running=true;this.quiet=0;this.held=null}
  else this.quiet++
  if(!this.running||this.quiet>2100)return
  if(this.quiet===80){
   const f=this.freeze,s=this.state
   if(n===17)this.spectrum.expose(s)
   f.time=s.time;f.index=s.index;f.value=s.value;f.rhythmAlt=s.rhythmAlt
   f.frame.set(s.frame);f.ink.set(s.ink);f.trace.set(s.trace)
   this.held=f;this.ready=false
  }
  if(this.onset){
   if(this.hold)this.hold--
   m.hit=+(s.age===1||(!this.hold&&peak>1e-5&&peak>this.follow*1.85))
   if(m.hit)this.hold=24
   this.follow=Math.max(peak,this.follow*.96)
  }
  if(this.pitch)m.note=Number.isFinite(s.lastNote)?s.lastNote:s.p.note
  if(this.knobs)m.p=s.p.v
  if(this.knobs&&row?.knobs){
   // The graph restores host knob values after rendering. The terminal
   // sample still holds the exact CV that was added for this millisecond.
   for(let j=0;j<4;j++)this.patched[j]=clamp(m.p[j]+.1*(row.ports.get(controls[j])?.samples[47]||0))
   this.patched[4]=m.p[4];m.p=this.patched
  }
  if(n===8)m.bpm=s.p.bpm
  m.peak=peak
  if(this.stereo){m.l=this.last;m.r=r[47];m.z=z}
  if(this.separate){m.pl=pl;m.pr=pr}
  if(this.rms){m.a=Math.sqrt(aa/48);m.b=Math.sqrt(bb/48)}
  if(this.difference)m.rough=Math.sqrt(dd/48)
  if(n===1){
   const power=Math.sqrt(aa*bb)
   m.corr=power>1e-22?Math.max(-1,Math.min(1,ab/power)):0
  }
  const io=this.inputs&&s.circuit?.io?.input
  if(io){
   const a=n===26?1:0,b=n===23?1:2
   m.il=finite(io[a])*.2;m.ir=finite(io[b])*.2
   // Rack jacks can carry independent sources, including a connected zero.
   if(n===23||n===24)for(let i=0;i<(n===23?3:4);i++){
    const normal=n===23?5*s.p.extras[i+3]:0
    m.channels[i]=(s.circuit.io.connected[i]?finite(io[i]):normal)*.2
   }
   if(n===22){
    if(!s.circuit.io.connected[a])m.il=1
    if(!s.circuit.io.connected[b])m.ir=1
   }
  }
  if(s.info&&n!==8)m.info=s.info
  else if(s.info&&!s.gridState)m.info.set(s.info)
  if(n===8&&s.gridState){
   m.info[0]=0;m.info[1]=-1;m.info[2]=0;m.info[3]=-1
   // Only the final marked step survives a block.
   for(let i=47;i>=0;i--)if(s.gridState[i+48]&8){
    m.info[0]=s.gridState[i];m.info[3]=s.gridState[i+96]&31
    break
   }
  }
  if(n===18)m.voltages=s.voltages||zero
  const state=this.state,ix=Math.floor((m.time-1)/62.5)%32
  if(state.index!==ix)state.trace[ix]=0
  state.trace[ix]=Math.max(state.trace[ix],clamp(peak))
  state.index=ix;state.time=m.time
  if(n===17)this.spectrum.read(s,l,r,resonatorNote(s,m.note),peak)
  else this.observe(m)
 }
 snapshot(){
  if(this.held&&this.ready)return this.view
  const s=this.held||this.state
  if(this.n===17&&!this.held)this.spectrum.expose(s)
  this.ready=!!this.held
  const v=this.view
  v.time=s.time;v.index=s.index;v.value=s.value;v.rhythmAlt=s.rhythmAlt
  this.quantized=false
  const plot=globalThis.nativeTrackPlot
  if(plot){
   const frame=plot(s.frame),ink=plot(s.ink),trace=plot(s.trace)
   if(frame&&ink&&trace){
    this.quantized=true;v.frame=frame;v.ink=ink;v.trace=trace
    return v
   }
  }
  for(let i=0;i<256;i++)v.frame[i]=s.frame[i]
  for(let i=0;i<32;i++){v.ink[i]=s.ink[i];v.trace[i]=s.trace[i]}
  return v
 }
}
export class Imprint{
 constructor(){this.records=new WeakMap();this.nodes=null}
 sample(rack){
  // A topology edit replaces the node map. Cache its full membership,
  // including chained followers that are absent from the processing order.
  if(this.nodes!==rack.nodes){
   this.nodes=rack.nodes;this.entries=[]
   for(const [key,s] of rack.nodes){
    const n=numbers[s.id]
    if(n&&n!==29)this.entries.push({n,s,row:rack.rows?.get(key),d:this.records.get(s)})
   }
  }
  for(let i=0;i<this.entries.length;i++){
   const entry=this.entries[i],s=entry.s,n=entry.n,mode=s.p.mode
   if(n===17&&mode===12){
    if(entry.d){this.records.delete(s);entry.d=null}
    continue
   }
   if(!entry.d||entry.d.mode!==mode){
    entry.d=new Record(n,mode);this.records.set(s,entry.d)
   }
   entry.d.sample(s,entry.row)
  }
 }
 read(m,s){
  const d=this.records.get(s)
  if(d?.running){
   m.print=d.snapshot()
   m.held=!!d.held
   return d.quantized
  }
 }
}
