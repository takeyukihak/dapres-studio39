// Rack ADC and gate adapters for the two 48-frame AVR wrappers. The patched
// input overrides the local clock even when the cable level is exactly zero.
const unit=x=>Math.min(1,Math.max(0,x))
const names=['Clock','Reset','Map X','Map Y','Kick fill','Snare fill','Hat fill','Chaos']
const holes=[2,5,8,14,16,17,18,22]
function ports(p,input,output){
 if(p.id==='grids')names.forEach((s,i)=>input('grids:'+i,s,holes[i],i<2?'gate':'cv'))
 else{
  for(let j=0;j<4;j++)for(let k=0;k<3;k++){
   input('edges:'+(3*j+k),['Gate ','V/oct ','Mod '][k]+['I','II','III','IV'][j],2+7*j+k,['gate','pitch','cv'][k])
  }
  output(5,'Mix',37,'audio')
 }
}
function prepare(s){
 const r=s.avrPatch??={pins:Array(12),mask:0,high:0,normal:Array(16),manual:false,gate:false}
 r.mask=0
}
function send(s,j,bus){
 return ()=>{const r=s.avrPatch;r.pins[j]=bus;r.mask|=1<<j}
}
function scan(s,r,j,channel){
 const bit=1<<j
 if(!(r.mask&bit)){r.high&=~bit;return false}
 let high=!!(r.high&bit),rise=false
 const b=r.pins[j]
 for(let k=0;k<48;k++){
  const next=b[k]>=(high?.5:1)
  if(next&&!high)rise=true
  high=next
  if(channel>=0)s.mem[s.inputPtr+48*channel+k]=+high
 }
 if(high)r.high|=bit
 else r.high&=~bit
 return rise
}
function apply(s){
 const r=s.avrPatch,p=s.p,e=p.extras,m=r.mask,w=r.pins
 r.high&=m
 if(!m)return
 for(let i=0;i<16;i++)r.normal[i]=e[i]
 if(s.id==='edges'){
  let mask=0,rises=0
  for(let h=0;h<4;h++){
   const j=h*3,k=h*4
   if(m&(1<<j))mask|=1<<h
   if(scan(s,r,j,h))rises|=1<<h
   if(m&(2<<j))s.edgesPins.set(w[j+1],h*96)
   if(m&(4<<j))s.edgesPins.set(w[j+2],h*96+48)
  }
  s.dsp.edgesPatch(m)
  s.dsp.gatePatch(mask,rises)
 }else{
  // Preserve every control sample from the summed rack buses. The AVR
  // wrapper reads the CV bank at each edge and retains the gate history.
  const inputs=s.gridInputs??=new Float32Array(s.mem.buffer,s.dsp.gridInputs(),8*48)
  for(let j=0;j<8;j++)if(m&(1<<j))inputs.set(w[j],j*48)
  s.dsp.gridPatch(m)
  if(!s.ms&&(m&1))s.forced=false
 }
}
function restore(s){
 const r=s.avrPatch
 if(!r?.mask)return
 const e=s.p.extras
 for(let i=0;i<16;i++)e[i]=r.normal[i]
 if(s.id==='edges'){s.dsp.gatePatch(0,0);s.dsp.edgesPatch(0)}
 else s.dsp.gridPatch(0)
}
export const avrBank={ports,prepare,send,apply,restore}
