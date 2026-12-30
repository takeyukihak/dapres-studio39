// Default Marbles preview. Each column records changes in IEEE 754 bits or
// gate/step masks. No CV rounding or time decimation. The Map and Duo prints
// may share this file only after passing an independent, byte-for-byte render.
const frames=188,N=1024,length=frames*N
const signature=0x44415031
export function printHistory(packets,sample){
 if(packets.length!==frames)throw Error('Map history needs 188 packets')
 const data=[signature,sample,frames]
 for(const q of packets){
  if(q.edits.some(Boolean)||q.out.some((v,i)=>!Number.isFinite(v)||!Object.is(v,q.raw[i])))throw Error('Expected unedited Map print')
 }
 for(let lane=0;lane<6;lane++){
  let prior
  for(let j=0;j<frames;j++){
   const q=packets[j],a=lane<4?new Uint32Array(q.out.buffer,q.out.byteOffset+lane*N*4,N):lane===4?q.gates:q.changed
   for(let i=0;i<N;i++)if(a[i]!==prior){prior=a[i];data.push(j*N+i,prior)}
  }
  data.push(length)
 }
 return new Uint32Array(data)
}
export function readHistory(bytes,sample,last){
 const a=new Uint32Array(bytes)
 const fail=()=>{throw Error('Invalid or outdated Map history')}
 if(a[0]!==signature||a[1]!==sample||a[2]!==frames)fail()
 const packets=Array.from({length:frames},()=>{
  const out=new Float32Array(N*4)
  return {raw:out,out,gates:new Uint8Array(N),changed:new Uint8Array(N),edits:new Uint8Array(N)}
 })
 const row=new Uint32Array(length),f=new Float32Array(row.buffer)
 let at=3
 for(let lane=0;lane<6;lane++){
  if(a[at]!==0)fail()
  while(a[at]!==length){
   const start=a[at++],v=a[at++],end=a[at]
   if(!(end>start&&end<=length)||lane>=4&&v>(lane===4?7:15))fail()
   row.fill(v,start,end)
  }
  at++
  if(lane<4&&!f.every(Number.isFinite))fail()
  for(let j=0;j<frames;j++){
   const q=packets[j],slice=j*N
   if(lane<4)q.out.set(f.subarray(slice,slice+N),lane*N)
   else (lane===4?q.gates:q.changed).set(row.subarray(slice,slice+N))
  }
 }
 if(at!==a.length)fail()
 for(const [key,plane] of Object.entries(packets.at(-1))){
  if(!last?.[key]||last[key].length!==plane.length||plane.some((v,i)=>!Object.is(v,last[key][i])))fail()
 }
 return packets
}
export function loadHistory(timeline,bytes,map,sound){
 const packets=readHistory(bytes,map.sample,map.samples)
 timeline.add(null)
 for(let j=0;j<frames;j++)timeline.add({...sound?.[j],sample:map.sample-(frames-j-1)*N,samples:packets[j]})
}
// Before Play, recover precisely the same monitor values and unprocessed
// jack voltages that live packets would supply for the selected sample.
export function soundHistory(bytes,duo,store,strikes){
 const data=new Float32Array(bytes)
 if(data.length!==frames*2*N||!data.every(Number.isFinite))throw Error('Incomplete audio history')
 const result=[]
 for(let i=0;i<frames;i++){
  const k=i*2*N,j=i+4,start=j*2176
  const l=data.subarray(k,k+N),r=data.subarray(k+N,k+2*N)
  if(!duo){result.push({a:l,b:r});continue}
  const strum=new Uint8Array(N)
  for(const z of strikes[j])strum[z]=1
  const a=store.subarray(start,start+N),b=store.subarray(start+N,start+2*N)
  if(a.length!==N||b.length!==N)throw Error('Incomplete monitor')
  result.push({a,b,ringJacks:{odd:l,even:r,strum}})
 }
 return result
}
