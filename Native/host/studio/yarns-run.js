// Bridge from a browser performance to a single instance of Multi.
// Dispatch MIDI in render-frame order and only rewrite changed settings.
import {parts,globalSpecs,partSpecs,valueOf,outputLane} from './yarns-state.js'
const CAP=512
export class MidiRun{
 constructor(dsp){
  this.dsp=dsp;this.queue=[];this.prev=null;this.frame=0;this.skip=0
  this.matrix=new Float32Array(5*64).fill(Infinity)
  this.state=null;this.seq=new Uint8Array(512);this.seqSize=new Int16Array(4).fill(-1)
 }
 clear(){
  this.queue.length=0;this.prev=null;this.layout=-1
 }
 event(message){
  if(this.queue.length>=(this.rackEvent?1024:CAP)){this.clear();this.skip++;return}
  const q=this.queue
  let j=q.length
  while(j>0&&q[j-1][0]>message[0])j--
  q.splice(j,0,message)
 }
 set(j,addr,value){
  const i=(j+1)*64+addr
  if(this.matrix[i]===value)return
  this.matrix[i]=value;this.dsp.yarnsSet(j,addr,value)
 }
 configure(p){
  const y=p.yarns,v=this.dsp
  const init=this.layout!==y.layout||(!y.handoff&&this.ext!==y.external)||!this.prev
  let changed=init
  if(init){
   v.yarnsInit(y.layout)
   this.matrix.fill(Infinity);this.seqSize.fill(-1)
   this.page=new Uint8Array(v.memory.buffer,v.yarnsSequence(),128)
   this.messages=new Uint8Array(v.memory.buffer,v.yarnsMidiOut(),4096*4)
   this.state=new Float32Array(v.memory.buffer,v.yarnsState(),48*30)
   this.layout=y.layout
  }
  this.ext=y.external;this.policy=y.handoff
  v.yarnsClockPolicy?.(y.handoff||0)
  this.set(-1,1,y.external?39:p.bpm)
  for(const s of globalSpecs)this.set(-1,s.address,y.global[s.address])
  for(let n=0;n<12;n++)this.set(-1,7+n,p.extras[n+16])
  let internal=false
  for(let j=0;j<parts[y.layout];j++){
   const part=y.parts[j]
   for(const s of partSpecs)this.set(j,s.address,valueOf(y,j,s.address))
   const len=part.mode===2?part.length:0
   if(len)internal=true
   const sizeChange=len!==this.seqSize[j]
   if(sizeChange||this.modes[j]!==part.mode)changed=true
   this.modes[j]=part.mode
   let update=sizeChange
   for(let n=0;n<len*2;n++){
    if(this.seq[j*128+n]!==part.steps[n])update=true
    this.seq[j*128+n]=part.steps[n]
   }
   if(update){
    this.page.set(part.steps)
    v.yarnsCommit(j,len);this.seqSize[j]=len
   }
  }
  if(changed){
   const panel=y.handoff?127:0
   if(!init)v.yarnsEvent(0,252,panel,panel)
   if(internal&&!y.external)v.yarnsEvent(0,250,panel,panel)
  }
  const mp=y.layout===0&&y.parts[0].mode===0&&y.mpe
  if(mp){this.set(0,0,0);this.set(0,31,0);this.set(0,18,0)}
  v.yarnsMpe?.(+!!mp,...(mp||[48,2,0,0,0]))
  this.prev=y;this.tempo=p.bpm
 }
 render(p){
  const v=this.dsp
  if(!this.modes)this.modes=new Int8Array(4).fill(-1)
  if(this.prev!==p.yarns||this.tempo!==p.bpm||this.ext!==p.yarns.external||this.policy!==p.yarns.handoff)this.configure(p)
  const enqueue=this.rackEvent||v.yarnsEvent,limit=this.rackEvent?1016:248
  let count=0
  while(this.queue.length&&this.queue[0][0]<this.frame+48){
   const msg=this.queue.shift()
   if(++count>limit){
    this.queue.length=0;this.skip++;v.yarnsPanic();break
   }
   enqueue(Math.max(0,msg[0]-this.frame),msg[1],msg[2],msg[3])
  }
  const q=v.yarnsRun(p.mode)/4
  this.cursor=0;this.outSize=v.yarnsMidiSize()
  this.skip+=v.yarnsMidiDropped()
  return q
 }
 read(channel,k){return this.state?.[outputLane(channel)*48+k]??0}
}
// 1,024 frames of every jack are kept before audio monitoring. The rest
// of the displayed state is read at the packet boundary, not the block end.
export class MidiTrace{
 constructor(){this.events=[];this.jacks=new Float32Array(8*1024);this.state=new Float32Array(30)}
 record(m,k,i){
  while(m.cursor<m.outSize&&m.messages[m.cursor]===k){
   const t=m.cursor;m.cursor+=4
   if(this.events.length<16384)this.events.push(i,m.messages[t+1],m.messages[t+2],m.messages[t+3])
   else m.skip++
  }
  for(let j=0;j<8;j++)this.jacks[j*1024+i]=m.read(j,k)
  if(i===1023)for(let j=0;j<30;j++)this.state[j]=m.state[j*48+k]
 }
}
