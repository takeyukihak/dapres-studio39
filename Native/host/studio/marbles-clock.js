// Copyright 2015 Emilie Gillet. Additional code D’APRÈS, 2026.
//
// Permission is hereby granted, free of charge, to any person obtaining a
// copy of this software and associated documentation files (the "Software"),
// to deal in the Software without restriction, including without limitation
// the rights to use, copy, modify, merge, publish, distribute, sublicense,
// and/or sell copies of the Software, and to permit persons to whom the
// Software is furnished to do so, subject to the following conditions:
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
// -----------------------------------------------------------------------------
// Marbles ClockInputs::ReadNormalization, ClockSelfPatchingDetector::Process
// and the source selection preceding TGenerator::Process in marbles.cc.
// The detector consumes sampled levels, never a graph label. The rack sends
// each feedback cable one block late, so use the same delayed observation of
// the instrument's three physical gates. At entry to a batch, those 8 bytes
// still hold the preceding block. See marbles-clock-notes.txt.
const translate=[0,2,1,3] // Internal enum and Studio Shared selector are inverses.
const rise=Math.fround(.1),fall=Math.fround(.03)
export class MarblesClock{
 constructor(){
  this.trace=new Float64Array(48*8)
  this.sequence=0
  this.count=0
  this.errors=new Uint8Array(2)
  this.patched=3
  this.t=false
  this.x=false
  this.score=new Uint32Array(3)
  this.mismatch=new Uint32Array(3)
  this.matches=new Uint32Array(3)
  this.pairs=new Uint8Array(5)
  this.n=0
  this.source=4
 }
 close(mode){
  // In the original driver, the decision precedes comparison of this
  // group's final level. Both open jack contacts share the same probe.
  const errors=this.errors
  if(++this.count===64){
   this.count=0
   this.patched=+(errors[0]>=8)+2*(errors[1]>=8)
   errors[0]=errors[1]=0
  }
  const expected=this.sequence>>>31
  errors[0]+=expected^this.t
  errors[1]+=expected^this.x
  this.sequence=(Math.imul(1103515245,this.sequence)+12345)>>>0
  this.source=translate[mode]
  if(this.patched&2){
   this.source=4
   let best=8
   for(let i=0;i<3;i++){
    for(let k=0;k<this.n;k++){
     const input=this.pairs[k]
     if(input&16){
      if(this.matches[i]>=12)this.score[i]++
      this.mismatch[i]=this.matches[i]=0
     }
     // Mismatches accumulate until the next rising edge, even when
     // separated by good samples. They are not a consecutive run.
     if(((input>>i)&1)!==((input>>3)&1)){
      if(++this.mismatch[i]>=6)this.score[i]=0
     }else this.matches[i]++
    }
    if(this.score[i]>=best){this.source=i+1;best=this.score[i]}
   }
  }
  this.n=0
 }
 // One and only one group closes in a part. Consume any trailing input
 // into the next group with the newly generated probe bit. The core's
 // clockScan() supplies the closure, including the rare 0 and 7 pair.
 route(s,mask,offset,part){
  const start=offset&~7,m=s.mem,base=s.jacks,mode=s.p.mode
  const end=part===0?start:start+7
  for(let t=start+(part===1?1:0);t<=end;t++){
   const j=base+(t&7),probe=this.sequence>>>31
   if(!(mask&1))m[j]=probe
   if(!(mask&2))m[j+8]=probe
   // The core starts phase32 at 1 and advances by 2 modulo 3. All
   // 48-frame calls begin in the same phase. Held samples do not vote.
   if(t%3!==1){
    this.t=m[j]>(this.t?fall:rise)
    const x=m[j+8]>(this.x?fall:rise)
    this.pairs[this.n++]=s.gateBits[t]|(x?8:0)|(x&&!this.x?16:0)
    this.x=x
    if(t===offset)this.close(mode)
   }
   const k=t*8,z=this.trace
   z[k]=this.source
   z[k+1]=this.score[0];z[k+2]=this.score[1];z[k+3]=this.score[2]
   z[k+4]=this.patched;z[k+5]=mask
   z[k+6]=this.count;z[k+7]=+(t===offset)
  }
  // Selecting a recovered internal ramp also restores the firmware rule
  // propagating T reset to X. Keep the actual input flags flowing for when
  // the external ramp extractor is selected again.
  m[s.controlPtr+20]=(this.patched&1)|(this.source===4?2:0)
  return this.source===4?mode:translate[this.source]
 }
 block(s,j,length,rate){
  const scan=s.dsp.clockScan(),base=j*8
  if(scan===129)this.render(s,length,rate,base,0)
  return this.render(s,length,rate,base+31-Math.clz32(scan),scan===129?1:-1)
 }
 render(s,length,rate,offset,part){
  const v=s.p.v,mode=this.route(s,s.p.extras[20],offset,part)
  return part<0?s.dsp.clockblock(rate,length,v[0],v[2],v[1],mode):
   s.dsp.clockPart(part,rate,length,v[0],v[2],v[1],mode)
 }
}
