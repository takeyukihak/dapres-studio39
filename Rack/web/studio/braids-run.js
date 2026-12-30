// D’APRÈS / Alloy. Physical voltages and the original block-aligned render.
const tau=Math.PI*2
export class BraidsRun{
 constructor(s){
  const {mem:m,dsp:v}=s
  this.pins=new Float32Array(m.buffer,v.braidsInputs(),6*48)
  this.state=new Float32Array(m.buffer,v.braidsState(),12*48)
  this.inputs=new Float32Array(m.buffer,v.braidsJacks(),5*48)
  this.outputs=new Float32Array(48)
  this.trace={jacks:new Float32Array(6*1024),state:new Float32Array(12*1024),legacy:false}
  if(v.braidsPanel){
   this.screens=Array.from({length:4},(_,j)=>new Float32Array(m.buffer,v.braidsPanel()+24*j,6))
   this.panel=this.screens[3]
   this.trace.panel=new Float32Array(6)
  }
  this.lastCal=undefined
  this.mask=0;this.high=false;this.strikes=0;this.timbre=0;this.out=0;this.phase=0
 }
 patch(jack,volts){
  if(!Number.isInteger(jack)||jack<0||jack>4||volts?.length!==48)return false
  const start=48*jack,bit=1<<jack
  if(this.mask&bit)for(let i=0;i<48;i++)this.pins[start+i]+=volts[i]
  else this.pins.set(volts,start)
  this.mask|=bit
  return true
 }
 prepare(s,p,gate,hit,extAudio){
  const {mask,pins}=this,e=p.extras,m=s.mem,offset=s.pendingOffset||0
  s.pendingOffset=0;this.mask=0;this.legacy=!!e[18];this.timbre=p.v[0]
  const cal=this.legacy?undefined:p.braidsFace?.cal
  if(cal!==this.lastCal){
   this.lastCal=cal
   s.dsp.braidsCal?.(cal?.[0]??50,cal?.[1]??15401,cal?.[2]??2048)
  }
  if(this.legacy){
   this.strikes=0;this.high=false
   m.fill(0,s.inputPtr,s.inputPtr+96)
   return
  }
  const x=p.original?0:p.v[4],inc=(.1+7*p.v[3])/48000
  let connected=mask
  if(e[21]!==1)connected|=1
  for(let j=1;j<5;j++)if(e[21+j])connected|=1<<j
  m[s.controlPtr+30]=connected
  if(globalThis.nativeMix&&e.length===30){
   const controls=this.sourceControls??=new Float64Array(33)
   controls.set(e);controls[30]=this.phase;controls[31]=+this.high;controls[32]=this.strikes
   if(globalThis.nativeMix.braidsPins(m,pins.byteOffset/4,mask,controls,extAudio,s.inputs[0],s.inputs[1],
     gate,hit,offset,inc,x,p.v[0])){
    this.phase=controls[30];this.high=!!controls[31];this.strikes=controls[32]
    return
   }
  }
  for(let k=0;k<48;k++){
   const l=extAudio?s.inputs[0][k*2]*5:0,r=extAudio?s.inputs[1][k*2]*5:0
   const g=gate?5:0,lfo=5*Math.sin(this.phase*tau)
   this.phase+=inc;if(this.phase>=1)this.phase-=1
   if(!(mask&1))pins[k]=e[21]===0?(hit&&k===offset?5:0):e[21]===2?g:e[21]===3?l:e[21]===4?r:0
   for(let j=1;j<5;j++)if(!(mask&(1<<j))){
    const src=e[21+j]
    pins[48*j+k]=src===1?l:src===2?r:src===3?g:src===4?lfo:src===5?e[25+j]/10:0
   }
   // Mirror follows physical trigger edges as well as the studio strike.
   const high=pins[k]>=(this.high?.5:1)
   if(high&&!this.high)this.strikes++
   this.high=high
   pins[240+k]=this.strikes&&!(this.strikes&1)?x*(1-2*p.v[0]):0
  }
 }
 sample(s,q,i){
  const k=q+2*i,m=s.mem
  this.out=(m[k]+m[k+1])*.5
  this.outputs[i]=this.out*5
  for(let h=0;h<4;h++)s.info[h]=this.state[i*12+h]
 }
 record(k,pos){
  const t=this.trace
  if(this.panel&&(k===47||pos===1023))t.panel.set(this.screens[(k/12)|0])
  t.legacy=this.legacy;t.jacks[pos]=this.outputs[k]
  for(let j=0;j<5;j++)t.jacks[(j+1)*1024+pos]=this.inputs[k*5+j]
  for(let j=0;j<12;j++)t.state[12*pos+j]=this.state[12*k+j]
 }
}
