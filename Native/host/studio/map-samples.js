// Studio's 1,024-frame transfer. Voltage arrays are channel-major. The host
// holds 32 kHz Marbles outputs between native ticks. Every held sample is kept.
export const frameSize=1024
export function newMapPacket(){
 return {raw:new Float32Array(4096),out:new Float32Array(4096),
   gates:new Uint8Array(1024),changed:new Uint8Array(1024),edits:new Uint8Array(1024)}
}
export function recordMap(q,s,k,i){
 q.gates[i]=s.gateBits[k]
 q.changed[i]=s.trace[5*k]
 q.edits[i]=s.overlays[k]
 for(let j=0;j<4;j++){
  q.raw[1024*j+i]=s.rawMap[4*k+j]
  q.out[1024*j+i]=s.trace[5*k+j+1]
 }
}
export function newRingPacket(){
 return {odd:new Float32Array(1024),even:new Float32Array(1024),strum:new Uint8Array(1024)}
}
export function recordRings(q,s,k,i){
 q.odd[i]=s.ringsOutputs[k]
 q.even[i]=s.ringsOutputs[k+48]
 q.strum[i]=s.strums[k]
}
// Preview data uses planar IEEE 754 samples. Bytes in masks survive the
// conversion exactly. A fixed-size tail permits the samples to be validated.
const fields=q=>Object.keys(q)
export const count=q=>Object.values(q).reduce((n,x)=>n+x.length,0)
export function flatten(array,offset,q){
 for(const name of fields(q)){
  array.set(q[name],offset);offset+=q[name].length
 }
 return offset
}
export function restore(array,offset,q){
 if(!Number.isInteger(offset)||offset<0||offset+count(q)>array.length)throw Error('Incomplete signal packet')
 for(const name of fields(q)){
  const a=q[name]
  a.set(array.subarray(offset,offset+a.length));offset+=a.length
 }
 return offset
}
export function traceCSV(f){
 const m=f.samples??f.sourceMap?.samples,r=f.ringJacks
 if(!m&&!r)return ''
 const rows=[['sample','time_s',...(m?['T1_V','T2_V','T3_V','X1_V','X2_V','X3_V','Y_V',
  'X1_DSP_V','X2_DSP_V','X3_DSP_V','Y_DSP_V','new_step_bits','rest_bits','pin_bits']:[]),
  ...(r?['strum','odd_V','even_V']:[]),'monitor_L_FS','monitor_R_FS'].join(',')]
 for(let i=0;i<1024;i++){
  const n=f.rendered-1023+i,v=[n,n/48000]
  if(m){
   for(let k=0;k<3;k++)v.push(m.gates[i]&(1<<k)?5:0)
   for(const a of [m.out,m.raw])for(let k=0;k<4;k++)v.push(a[k*1024+i])
   v.push(m.changed[i],m.edits[i]&15,m.edits[i]>>4)
  }
  if(r)v.push(r.strum[i],r.odd[i],r.even[i])
  v.push(f.a[i],f.b[i])
  rows.push(v.join(','))
 }
 return rows.join('\r\n')+'\r\n'
}
export function exportTrace(f){
 if(!f)return
 const csv=traceCSV(f)
 if(!csv)return
 const a=document.createElement('a')
 const name=[f.sourceMap?.samples||f.samples?'Marbles':'',f.ringJacks?'Rings':''].filter(Boolean).join('-')
 a.download='Dapres-'+name+'-'+f.rendered+'.csv'
 a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
 document.body.append(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
