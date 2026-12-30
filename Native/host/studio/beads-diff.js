// Compare callbacks produced by beads-native.mjs. Audio is interleaved
// stereo at the native codec rate and padded to 24 words. Controls run
// exactly once per callback. The timestamp refers to the native sample,
// not a resampled or gain-adjusted monitor value.
export function beadDifferences(port,reference,samplesPerMs){
 if(![24,32,48].includes(samplesPerMs)||port.length!==reference.length||port.length%40||!port.length)throw RangeError('Beads callback dimensions')
 for(const row of [port,reference])if(!(row instanceof Float32Array))throw TypeError('Beads callback type')
 const width=samplesPerMs/4
 const asU32=x=>new Uint32Array(x.buffer,x.byteOffset,x.length)
 const a=asU32(port),b=asU32(reference)
 const ordered=u=>u&0x80000000?0x80000000-(u&0x7fffffff):0x80000000+u
 const at=(index,error,ulp)=>{
  const block=Math.floor(index/40),word=index%40,control=word>=24
  const sample=block*width+(control?0:Math.floor(word/2))
  return {block,sample,ms:sample/samplesPerMs,word,channel:control?'c'+(word-24):word%2?'R':'L',
   wasm:port[index],native:reference[index],error,ulp}
 }
 const channels=[0,0],drift=new Uint32Array(16),counts=new Uint32Array(4)
 let sum=0,changed=0,zeros=0,first=null,firstControl=null,peak=null,last=-1,callbackChanges=0
 for(let base=0;base<port.length;base+=40){
  let dirty=false
  for(let k=0;k<40;k++){
   if(k>=width*2&&k<24)continue
   const i=base+k
   if(!Number.isFinite(port[i])||!Number.isFinite(reference[i]))throw RangeError('Non-finite Beads value at '+i)
   if(a[i]===b[i])continue
   const err=Math.abs(port[i]-reference[i])
   if(!err){zeros++;continue}
   const ulp=Math.abs(ordered(a[i])-ordered(b[i]))
   if(k>=24){
    drift[k-24]++
    if(!firstControl)firstControl=at(i,err,ulp)
    continue
   }
   if(!first)first=at(i,err,ulp)
   if(!peak||peak.error<err)peak=at(i,err,ulp)
   counts[ulp===1?0:ulp<=4?1:ulp<=32?2:3]++
   channels[k%2]++;changed++;sum+=err*err
   last=base/40*width+(k>>1);dirty=true
  }
  if(dirty)callbackChanges++
 }
 const audioValues=port.length/40*width*2
 return {width,callbacks:port.length/40,audioValues,changed,channels,byULP:Array.from(counts),
  callbackChanges,first,peak,last,rms:Math.sqrt(sum/audioValues),drift:Array.from(drift),firstControl,zeros}
}
