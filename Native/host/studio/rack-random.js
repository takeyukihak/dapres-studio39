// Copyright 2015 Emilie Gillet.
//
// Author: Emilie Gillet (emilie.o.gillet@gmail.com)
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.
//
// See http://creativecommons.org/licenses/MIT/ for more information.
//
// -----------------------------------------------------------------------------

// D’APRÈS rack port of the physical Marbles CV response. See upstream
// marbles/cv_reader.cc, cv_reader_channel.h, note_filter.h and settings.cc.
// Studio dial values are already effective parameters. Apply the firmware's
// filter to the external contribution and keep existing dial calibration.
const names=['T clock','X clock','T bias CV','Rate CV','Jitter CV','Déjà vu CV','Steps CV','Spread CV','X bias CV']
export function randomPorts(p,input,output){
 const reset=p.extras[23]===1
 for(let j=0;j<9;j++){
  const hidden=reset&&(j===4||j===6)
  const name=hidden?(j===4?'T reset':'X reset'):j===7&&p.extras[13]?'Register CV':names[j]
  input('marbles:'+j,name,22+j,j<2||hidden?'gate':j===3||j===7&&p.extras[13]?'pitch':'cv')
 }
}
const alpha=[0,0,.05,.2,.05,.05,.05,.1,.1]
const margin=[0,0,0,.001,0,0,.02,.01,.02]
const adjust=8*.51*.51*.51
const unit=n=>Math.min(1,Math.max(0,n))
function create(){
 return {mask:0,buses:Array(9),cv:new Float64Array(9),depth:new Float64Array(9),
  value:new Float64Array(9),median:new Float64Array(7),work:new Float64Array(7),
  lp1:0,lp2:0,reset:0,high:0,base:0,seen:0}
}
export function randomPrepare(s){
 if(s.randomPanel)s.randomPanel.mask=0
}
export function randomSend(s,num,bus){
 if(!Number.isInteger(num)||num<0||num>8)throw new Error('Invalid Marbles input')
 const r=s.randomPanel??=create()
 return ()=>{r.buses[num]=bus;r.mask|=1<<num}
}
export function randomApply(s){
 const r=s.randomPanel
 if(!r)return
 const e=s.p.extras
 // A disconnected clock must not leave a stale high level in the WASM
 // event buffer. The legacy clock reader overwrites both lanes when active.
 if((r.seen&3)&&!(r.mask&3)&&!e[20])s.mem.fill(0,s.jacks,s.jacks+16)
 r.high&=r.mask
 if(!(r.mask&128)){
  r.median.fill(0);r.lp1=r.lp2=0
 }
 r.base=e[24]===1?120*e[25]-60:12*Math.log2(s.p.bpm/(e[22]?120:60))
 r.reset=0
 // These channels start with the front-panel attenuverters settled.
 for(let j=2;j<9;j++)if(!(r.mask&r.seen&(1<<j))){
  r.cv[j]=r.value[j]=0
  r.depth[j]=amount(e,j)
 }
 r.seen=r.mask
 s.randomBlock=r.mask?clockblock:null
}
export function randomRestore(s){
 s.randomBlock=null
}
const amount=(e,j)=>j===3?1:j===7?(e[13]?0:1):e[23]&&(j===4||j===6)?0:adjust
// NoteFilter uses a seven-sample running median followed by two IIR stages.
// Both Spread ADC channels see the same ideal, noiseless jack voltage here.
function note(r,u){
 const a=r.median,b=r.work
 for(let i=0;i<6;i++)a[i]=a[i+1]
 a[6]=u
 for(let i=0;i<7;i++){
  const n=a[i]
  let k=i
  while(k>0&&b[k-1]>n){b[k]=b[k-1];k--}
  b[k]=n
 }
 r.lp1+=.65*(b[3]-r.lp1)
 r.lp2+=.65*(r.lp1-r.lp2)
}
function scan(r,e,k){
 for(let j=2;j<9;j++){
  const bit=1<<j
  if(!(r.mask&bit))continue
  // One nominal ±5 V jack spans the virtual 16-bit ADC.
  const code=Math.min(65535,Math.max(0,Math.floor(32768-r.buses[j][k]*6553.6)))
  const raw=(32768-code)*(j===3?60:1)/32768
  if(j===4||j===6){
   const high=raw>((r.high&bit)?.1:.2)
   if(high&&!(r.high&bit)&&e[23])r.reset|=j===4?1:2
   if(high)r.high|=bit
   else r.high&=~bit
  }
  if(j===7)note(r,.5*(raw+1))
  r.cv[j]+=alpha[j]*(raw-r.cv[j])
  r.depth[j]+=.01*(amount(e,j)-r.depth[j])
  const x=r.cv[j]*r.depth[j],h=margin[j],v=r.value[j]
  r.value[j]=x>v+h?x-h:x<v-h?x+h:v
 }
}
// One firmware ADC snapshot per closed group of five native samples.
// The core owns the resampler phase, including when a rack input is plugged
// into an already-running instrument. Never infer its phase from wall time.
function clockblock(s,j,length){
 const r=s.randomPanel,e=s.p.extras,m=s.mem,k=s.controlPtr
 const a=j*8,mask=r.mask,b=r.buses
 m[k+20]=e[20]|(mask&3)
 for(let i=0;i<8;i++){
  if(mask&1)m[s.jacks+i]=b[0][a+i]*.2
  else if(!(e[20]&1))m[s.jacks+i]=0
  if(mask&2)m[s.jacks+8+i]=b[1][a+i]*.2
  else if(!(e[20]&2))m[s.jacks+8+i]=0
 }
 if(mask&~3||s.marblesClock){
  const at=s.dsp.clockScan()
  // In a double closure the two bits are 0 and 7. Consume the first
  // group before even reading the second voltage or reset edge.
  if(at===0x81)generate(s,length,a,0)
  return generate(s,length,a+31-Math.clz32(at),at===0x81?1:-1)
 }
 return generate(s,length,-1,-1)
}
function generate(s,length,offset,part){
 const r=s.randomPanel,p=s.p,e=p.extras,m=s.mem,k=s.controlPtr,val=r.value
 if(offset>=0){
  scan(r,e,offset)
  if(r.reset){s.dsp.clockReset(r.reset);r.reset=0}
  m[k+1]=unit(e[1]+val[8]);m[k+2]=unit(e[2]+val[6])
  m[k+7]=unit(e[7]+val[4])
  if((r.mask&128)&&e[13])m[k+14]=r.lp2
 }
 const rate=Math.min(120,Math.max(-120,r.base+val[3]))
 const bias=unit(p.v[0]+val[2]),deja=unit(p.v[2]+val[5]),spread=unit(p.v[1]+val[7])
 const mode=s.marblesClock?s.marblesClock.route(s,e[20]|(r.mask&3),offset,part):p.mode
 return part<0?s.dsp.clockblock(rate,length,bias,deja,spread,mode):
  s.dsp.clockPart(part,rate,length,bias,deja,spread,mode)
}
