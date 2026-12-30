// Frames and Streams. Rack buses are volts. Host monitors alone use ±1.
// The EAGLE analog stages are approximations, with nominal 5 V normals.
// A connected 0 V always overrides the corresponding jack normal.
export function levelPorts(p,input,output){
 if(p.id==='streams'){
  input('streams:0','In I',22,'audio')
  input('streams:1','In II',23,'audio')
  input('streams:2','Level I',25,'cv')
  input('streams:3','Level II',28,'cv')
  input('streams:4','Excite I',21,'cv')
  input('streams:5','Excite II',24,'cv')
 }
 if(p.id==='frames'){
  input('frames:0','All',17,'audio')
  for(let i=0;i<4;i++)input('frames:'+(i+1),'In '+['I','II','III','IV'][i],18+i,'audio')
  if(p.mode!==4)input('frames:5',p.mode===2?'Frame trigger':'Frame CV',22,p.mode===2?'gate':'cv')
 }
}
export function levelInit(s){
 if(s.id!=='frames'&&s.id!=='streams')return
 const frame=s.id==='frames'
 const ptr=frame?s.dsp.framesPins():s.dsp.streamsPins()
 s.levelPins=new Float32Array(s.mem.buffer,ptr,frame?49:193)
 s.levelWires=new Array(6).fill(null)
 s.levelMask=0
 if(frame)s.frameOutputs=new Float64Array(240)
}
export function levelPrepare(s){
 if(!s.levelPins)return
 s.levelMask=0;s.levelPins[0]=0
}
export function levelSend(s,num,bus){
 if(!s.levelPins||!Number.isInteger(num)||num<0||num>5||bus.length!==48)throw Error('Invalid level jack')
 const bit=1<<num
 return ()=>{s.levelWires[num]=bus;s.levelMask|=bit}
}
export function levelApply(s){
 const w=s.levelWires,b=s.levelPins,mask=s.levelMask
 if(!b)return
 if(s.id==='streams'){
  b[0]=mask
  for(let j=2;j<6;j++)if(mask&(1<<j))b.set(w[j],1+(j-2)*48)
 }else if(mask&32){
  b.set(w[5],1);b[0]=1
 }
}
export function levelRestore(s){
 if(!s.levelPins)return
 s.levelPins[0]=0;s.levelMask=0
}
// Replace the dry and detector inputs after Instrument.input has generated
// the audition signal. An unconnected partner is quiet unless fed by Studio.
export function levelAudio(s){
 if(!(s.levelMask&3))return
 for(let j=0;j<2;j++){
  const bus=s.levelMask&(1<<j)?s.levelWires[j]:null
  if(!bus&&(s.feed||s.source))continue
  const out=s.inputs[j]
  for(let i=0;i<48;i++)out[i]=bus?Math.max(-1,Math.min(1,.2*bus[i])):0
  s.mem.set(out,s.inputPtr+j*96)
 }
}
// Frames VCA output monitor. Each individual input overrides All. With
// no source use SW5 and JP1. The legacy setting uses +5 V with a unity mix.
// A tap on an individual socket removes that signal from the Mix bus.
export function frameSample(s,i,z){
 const mask=s.levelMask,w=s.levelWires,taps=s.frameTaps||0
 const setting=s.p.extras[12]
 const common=mask&1?w[0][i]:setting===1?0:setting===2?10:5
 s.frameCommon[i]=common
 let mix=0
 for(let j=0;j<4;j++){
  const x=mask&(2<<j)?w[1+j][i]:!(mask&1)&&(s.feed||s.source)?s.inputs[j%2][i]*5:common
  s.frameInputs[j*48+i]=x
  const y=x*s.mem[z+96*j]
  s.frameOutputs[j*48+i]=y
  if(!(taps&(1<<j)))mix+=y
 }
 s.frameOutputs[192+i]=setting?mix*.499:mix
}
