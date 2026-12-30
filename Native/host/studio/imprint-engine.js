// D’APRÈS / Imprint. GPL-3.0-or-later. One common clock, independent instruments.
import {catalog,settings} from './catalog.js'
import {Instrument} from './engine.js'
import {voices28} from './voices28.js'
import {rhythm28} from './rhythm28.js'
import {circuit28} from './circuit28.js'
export const defs={...voices28,...rhythm28,...circuit28}
export const originals="Plaits|Braids|Elements|Clouds|Beads|Warps|Peaks|Grids|Branches|Edges|Stages|Frames|Streams|Yarns|Tides|Tides II|Rings|Marbles|Blades|Ripples|Shelves|Blinds|Shades|Veils|Kinks|Links|Ears|Volts".split('|')
const unit=v=>Number.isFinite(v)?Math.min(1,Math.max(0,v)):0
const buf=n=>new Float32Array(n)
export function startPatch(id){
 const p=settings(catalog.find(r=>r[0]===id))
 defs[id].setup?.(p)
 p.original=true;p.bpm=120
 return p
}
export function opening(){
 return Float32Array.from({length:32},(_,i)=>.055+.92*Math.exp(-.39*(i%8))*[1,.46,.84,.32][i>>3]+.09*Math.sin(i*.59)**2)
}
// One millisecond per slot. Lock a played response or let the reference renew the score.
class Memory{
 constructor(){this.ref=buf(2000);this.live=buf(2000);this.write=0;this.size=0}
 push(a,b){this.ref[this.write]=a;this.live[this.write]=b;this.write=(this.write+1)%2000;this.size=Math.min(2000,this.size+1)}
 read(dest,lock){
  const data=lock?this.live:this.ref,n=this.size
  if(!n)return
  let max=0
  for(let j=0;j<32;j++){
   const l=Math.floor(j*n/32),r=Math.max(l+1,Math.floor((j+1)*n/32))
   let sum=0,peak=0
   for(let k=l;k<r;k++){let v=data[(2000+this.write-n+k)%2000];sum+=v;peak=Math.max(peak,v)}
   dest[j]=.62*sum/(r-l)+.38*peak;max=Math.max(dest[j],max)
  }
  if(max>1e-6)for(let i=0;i<32;i++)dest[i]=Math.sqrt(dest[i]/max)
 }
}
function safe(z){
 if(!Number.isFinite(z))return 0
 const a=Math.abs(z)
 return a<=.84?z:Math.sign(z)*(.84+.14*Math.tanh((a-.84)/.14))
}
export class Pair{
 constructor(id,mod,state={}){
  this.id=id;this.dry=new Instrument(startPatch(id),mod);this.wet=new Instrument(startPatch(id),mod)
  this.extension=defs[id].create();this.mem=new Memory()
  this.time=0;this.take=0;this.hit=false;this.pulse=true;this.last=-500
  this.index=0;this.value=0;this.ink=buf(32);this.trace=opening()
  this.left=buf(48);this.right=buf(48);this.lock=false
  this.x=this.tx=.68;this.y=this.ty=.58;this.press=false;this.auto=true
  this.gain=0;this.volume=.56;this.mode=1;this.a=0;this.b=1
  this.resonator=0;this.delta=0;this.contact=0;this.contacts=0
  this.slew=0;this.edgeL=0;this.edgeR=0
  this.configure(state);this.x=this.tx;this.y=this.ty
  this.a=this.mode===0?1:this.mode===2?-1:0;this.b=this.mode===0?0:1
 }
 configure(m){
  if(this.id==='rings'&&[0,1,2,12].includes(m.resonator)&&this.resonator!==m.resonator){
   this.dry.p.mode=this.wet.p.mode=this.resonator=m.resonator
   this.contact=this.contacts=0
   if(this.time){
    // Keep the transport and the score running through model changes.
    this.slew=144;this.edgeL=this.left[47];this.edgeR=this.right[47]
   }
  }
  if(this.id==='veils' && typeof m.complement==='boolean' && this.complement!==m.complement){
   const p=this.wet.p
   this.complement=p.complement=m.complement
   p.original=!m.complement
   // Leave Headroom out of this A/B. Complement only replaces the cable.
   p.v[4]=m.complement?0:this.dry.p.v[4]
   if(this.time && this.mode!==0){
    this.slew=240;this.edgeL=this.left[47];this.edgeR=this.right[47]
   }
  }
  if(m.strike)this.pulse=true
  if(m.x!==undefined)this.tx=unit(m.x)
  if(m.y!==undefined)this.ty=unit(m.y)
  if(m.snap){this.x=this.tx;this.y=this.ty}
  if(m.press!==undefined)this.press=!!m.press
  if(m.auto!==undefined)this.auto=!!m.auto
  if(m.volume!==undefined)this.volume=unit(m.volume)
  if([0,1,2].includes(m.mode))this.mode=m.mode
  if(m.note!==undefined)this.dry.p.note=Math.max(30,Math.min(78,Math.round(m.note)||52))
  if(m.params)for(let i=0;i<4;i++)this.dry.p.v[i]=unit(m.params[i])
  if(m.score?.length===32){
   for(let i=0;i<32;i++)this.trace[i]=unit(m.score[i])
   this.lock=true;if(!m.edit)this.take++
  }
  if(m.keep){this.mem.read(this.trace,true);this.take++;this.lock=true}
  if(m.follow){this.lock=false;this.mem.read(this.trace,false)}
 }
 block(){
  const t=this.time,d=this.dry,w=this.wet
  if(t&&t%2000===0&&!this.lock)this.mem.read(this.trace,false)
  this.x+=(this.tx-this.x)*.122;this.y+=(this.ty-this.y)*.122
  this.index=Math.floor((t%2000)*.016)
  this.hit=this.pulse||(this.auto&&t%500===0);this.pulse=false
  if(this.hit)this.last=t
  w.p.note=d.p.note
  for(let j=0;j<4;j++)w.p.v[j]=d.p.v[j]
  d.manual=w.manual=this.id!=='grids';d.forced=w.forced=this.hit
  d.keyGate=w.keyGate=t-this.last<175
  if(this.resonator===12&&this.hit){
   d.slackVelocity=w.slackVelocity=.045+.955*this.y
  }
  const receiver=this.mode===0?d:w
  const before=receiver.slackCount||0
  d.block();this.extension(this)
  if(this.resonator===12){
   this.contact=receiver.slackContact
   this.contacts=(this.hit?0:this.contacts)+Math.max(0,receiver.slackCount-before)
  }
  const da=((this.mode===0?1:this.mode===2?-1:0)-this.a)*.0035
  const db=((this.mode===0?0:1)-this.b)*.0035
  const dg=(this.volume-this.gain)*.002
  let e=0,f=0,delta=0
  for(let i=0;i<48;i++){
   const l=d.left[i],r=d.right[i],u=w.left[i],v=w.right[i]
   e+=l*l+r*r;f+=u*u+v*v;delta+=(u-l)*(u-l)+(v-r)*(v-r)
   this.a+=da;this.b+=db;this.gain+=dg
   this.left[i]=safe((l*this.a+u*this.b)*this.gain)
   this.right[i]=safe((r*this.a+v*this.b)*this.gain)
   if(this.slew){
    const t=this.slew--/(this.id==='veils'?240:144)
    this.left[i]+=t*(this.edgeL-this.left[i])
    this.right[i]+=t*(this.edgeR-this.right[i])
   }
  }
  this.delta=Math.sqrt(delta/96)
  const gesture=this.press?.045*(.24+.76*this.y)*(.62+.38*this.x):0
  this.mem.push(Math.sqrt(e/96)||0,(Math.sqrt(f/96)||0)+gesture)
  this.time++
 }
}
