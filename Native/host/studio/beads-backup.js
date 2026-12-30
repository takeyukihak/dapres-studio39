// File-only transfer for the Beads delay memory. No persistence in presets.
// The first ten bytes and the exact 24,000 data words follow the MI backup.
export const imageBytes=768032
export const freezeTime=10000
const formats=['Scorched cassette','Sunny tape','Cold digital','Bright digital']
const fault=()=>{throw new Error('Invalid Beads freeze file.')}
function header(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength!==imageBytes)fault()
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const media=bytes[8],mono=bytes[9],source=bytes[11],pointer=d.getUint32(4,true)
 if(d.getUint32(0,true)!==0x5a5a5246||media>3||mono>1||
    pointer>=[384000,256000,256000,192000][media]*(mono+1)||
    bytes[10]!==1||source>1||d.getUint32(16,true)!==0x52504144)fault()
 for(let k=20;k<32;k++)if(bytes[k])fault()
 return {media,mono,source,pointer,format:formats[media]}
}
// The GUI checks file integrity before starting a worklet. WASM performs
// its own full check before Configure. Keep the worklet JS header-only.
export function inspectFreeze(bytes){
 const result=header(bytes),d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 // Adler-32. Exclude the checksum field itself. Used to catch file errors.
 let a=1,b=0
 for(let i=0;i<12;i++){a+=bytes[i];b+=a}
 for(let i=16;i<bytes.length;){
  const end=Math.min(i+4096,bytes.length)
  while(i<end){a+=bytes[i++];b+=a}
  a%=65521;b%=65521
 }
 if(d.getUint32(12,true)!==b*65536+a)throw new Error('Damaged Beads freeze file.')
 return result
}
export function setFreeze(p,r){
 p.freeze=true
 const e=p.extras
 e[0]=3-r.media;e[1]=r.mono;e[9]=r.source;e[15]=0;e[16]=1
 // A single jack forces mono in the firmware, even with Mono input off.
 if(!r.mono&&(e[22]===1||e[22]===2))e[22]=0
}
export function beadsBackup(s,request,patch){
 const {action,id}=request,r={action,id,ok:false}
 try{
  const v=s.dsp
  if(!v?.beadsImage||s.id!=='beads')throw new Error('Reload Beads to access freeze files.')
  const image=new Uint8Array(v.memory.buffer,v.beadsImage(),imageBytes)
  if(action==='save'){
   if(!v.beadsSave())throw new Error('Keep Freeze active for 10 seconds of playback.')
   r.bytes=image.slice()
   Object.assign(r,header(r.bytes))
  }else if(action==='load'){
   Object.assign(r,header(request.bytes))
   let pair=s.beadsConnected&192
   if(patch){
    pair=0
    for(const r of [patch,...(patch.routes||[]).slice(0,3)]){
     if(r?.target==='beads:6')pair|=64
     if(r?.target==='beads:7')pair|=128
    }
   }
   if(!r.mono&&(pair===64||pair===128))throw new Error('Connect both audio inputs or remove the single cable before restoring stereo.')
   image.set(request.bytes)
   if(!v.beadsLoad())fault()
   setFreeze(s.p,r)
  }else fault()
  r.ok=true
 }catch(e){r.error=e.message}
 return r
}
