// Stereo PCM / 24 bit / 48 kHz. GPL-3.0-or-later.
export function waveFile(parts){
 const size=parts.reduce((n,a)=>n+a.length*3,0)
 const bytes=new Uint8Array(44+size),v=new DataView(bytes.buffer)
 const tag=(i,s)=>{for(let k=0;k<s.length;k++)bytes[i+k]=s.charCodeAt(k)}
 tag(0,'RIFF');v.setUint32(4,36+size,true);tag(8,'WAVEfmt ');v.setUint32(16,16,true)
 v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,48000,true)
 v.setUint32(28,288000,true);v.setUint16(32,6,true);v.setUint16(34,24,true)
 tag(36,'data');v.setUint32(40,size,true)
 let i=44
 for(const part of parts)for(let a of part){
  const b=Math.round(Math.max(-1,Math.min(1,a))*(a<0?8388608:8388607))
  bytes[i++]=b;bytes[i++]=b>>8;bytes[i++]=b>>16
 }
 return new Blob([bytes],{type:'audio/wav'})
}
