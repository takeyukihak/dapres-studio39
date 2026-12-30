// Shared by the actual sample loops in Studio and Rack. One separate
// persistent state per device. Latch transients until the packet is sent.
export const hasAvrLamps=id=>id==='grids'||id==='branches'||id==='edges'
export const avrLampMemory=()=>({mask:0,hold:0,pattern:0,delay:[0,0],decision:[0,0]})
export function avrLampSample(s,m,k,a,n){
 if(s.id==='edges'){
  // Ui::Poll, MODE_NORMAL, independent of pulse width, volume and XOR.
  const wired=s.avrPatch?.mask||0
  for(let j=0;j<4;j++){
   const gate=wired&(1<<(j*3))?s.mem[s.inputPtr+48*j+k]>.5:s.edgesTrace[k*32+j*8+4]
   if(gate)a[n+j]=1
  }
 }else if(s.id==='branches'){
  for(let j=0;j<2;j++){
   const t=s.branchesTrace,i=k*16+8*j
   // One Studio decision pass maps to one host sample. The real main
   // loop runs asynchronously. Its wall time is not implied here.
   if(t[i]||s.p.extras[j])m.delay[j]=511
   if(t[i+1])m.decision[j]=t[i+2]?-1:1
   if(m.delay[j]&&!--m.delay[j])m.decision[j]=0
   if(m.decision[j])a[n+j]=m.decision[j]
  }
 }else{
  // UpdateShiftRegister precedes UpdateLeds on the 8 kHz timer. Retain
  // even off-grid pulses on the optional Studio 48 kHz input path.
  const mask=s.gridLedStates?s.gridLedStates[k]:s.gridState[k]&63
  if(m.mask!==mask){
   m.mask=mask
   if(mask){m.hold=0;m.pattern=mask&7}
   else m.hold=(200-1)*6+1
  }
  if(m.hold&&!--m.hold)m.pattern=0
  for(let j=0;j<3;j++)if(m.pattern&(1<<j))a[n+j]=1
 }
}
export function captureAvrLamps(s,a,n,b){
 if(!b)for(let j=0;j<4;j++)a[n+j]=0
 const m=s.avrLight
 for(let k=0;k<48;k++)avrLampSample(s,m,k,a,n)
}
