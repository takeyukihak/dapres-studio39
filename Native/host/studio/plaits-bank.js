// Plaits has one shared 4 KiB flash page, even though five slots accept it.
// Keep the incoming data intact. Only the playback copy gets a transport tag.
const slots=[2,3,4,5,13],size=4096
const hex=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'))
function safe(bytes,slot){
 if(!slots.includes(slot)||bytes.length!==size)return false
 if(slot<=4)for(let i=0;i<4094;i++)if(bytes[i]>127)return false
 // 192 ROM waves + 15 complete 132-word custom tables starting at byte 64.
 if(slot===13)for(let i=0;i<64;i++)if(bytes[i]>=207)return false
 return true
}
function unpack(str){
 const output=new Uint8Array(size)
 for(let i=0;i<size;i++)output[i]=parseInt(str.slice(2*i,2*i+2),16)
 return output
}
export function validBank(page){
 return !!page&&typeof page.enabled==='boolean'&&Number.isInteger(page.turn)&&
  page.turn>=0&&page.turn<=3&&slots.includes(page.slot)&&typeof page.hex==='string'&&
  page.hex.length===8192&&!/[^0-9a-f]/.test(page.hex)&&safe(unpack(page.hex),page.slot)
}
export function readBank(bytes,slot,type){
 if(!slots.includes(slot)||!(bytes instanceof Uint8Array))throw Error('Select FM bank, Terrain or Wavetable.')
 if(type==='syx'){
  if(slot>4||bytes.length!==4104||bytes[0]!==240||bytes[1]!==67||bytes[2]>15||
    bytes[3]!==9||bytes[4]!==32||bytes[5]!==0||bytes[4103]!==247)
   throw Error('Use a single 32-voice DX7 bulk dump.')
  let sum=0
  for(let i=6;i<=4102;i++){
   if(bytes[i]>127)throw Error('Invalid 7-bit FM data.')
   sum+=bytes[i]
  }
  if(sum&127)throw Error('FM bank checksum failed.')
  bytes=bytes.subarray(6,4102)
 }else if(type==='raw'||type==='bin'){
  if(bytes.length!==size)throw Error('Expected a 4096-byte page.')
  if(type==='bin'&&!(bytes[4094]===85&&bytes[4095]===32+slot)&&!(bytes[4094]<=slot&&slot<=bytes[4095]))
   throw Error('This page targets a different model. Use .raw for untagged data.')
 }else throw Error('Choose .bin, .raw or .syx.')
 if(!safe(bytes,slot))throw Error(slot===13?'Map references an unavailable wave.':'Invalid 7-bit FM patch.')
 return {slot,hex:Array.from(bytes,b=>hex[b]).join(''),enabled:true,turn:0}
}
export function bankBytes(page,original=false){
 let b=unpack(page.hex)
 const turns=original?0:page.turn
 if(turns&&page.slot<=4){
  // Keep the last two transport bytes out of the middle of the name strip.
  if(b[4094]<32||b[4094]>=127||b[4095]<32||b[4095]>=127)b[4094]=b[4095]=32
  const next=new Uint8Array(size),start=1024*turns
  next.set(b.subarray(start));next.set(b.subarray(0,start),size-start);b=next
 }else if(turns){
  const n=page.slot===5?64:8
  for(let k=0;k<turns;k++){
   const old=b.slice(0,n*n)
   for(let y=0;y<n;y++)for(let x=0;x<n;x++)b[x*n+n-1-y]=old[y*n+x]
  }
 }
 b[4094]=b[4095]=page.slot
 return b
}
// Original parameter studies, no audio samples. FM pages are 32 distinct
// packed voices. The wavetable is an 8x8 selection from the 192 ROM entries.
export function demoBank(slot){
 const b=new Uint8Array(size)
 if(slot===5){
  for(let k=0;k<size;k++){
   const x=(k%64-31)/31,y=((k>>6)-31)/31
   b[k]=Math.round(81*Math.sin(20*Math.hypot(x-.24,y+.1))+43*Math.cos(13*x-21*y))
  }
 }else if(slot===13){
  for(let i=0;i<64;i++)b[i]=((i%8)*23+(i>>3)*9+4)%192
 }else if(slot>=2&&slot<=4){
  for(let i=0;i<32;i++){
   const pos=128*i
   for(let j=0;j<6;j++){
    const carrier=j===5
    b.set([98,64+i%24,51,57,99,82,carrier?75:47,0,39,0,0,0,56,0,
     carrier?86:54+(j*7+i*5+slot*3)%27,2*(carrier?1:1+(i+slot*j)%8),0],pos+17*j)
   }
   b.set([99,99,99,99,50,50,50,50,(i+8*(slot-2))%32,i%5,35,0,0,0,0,24],pos+102)
   b.set(Array.from('FACET '+slot+' '+String(i+1).padStart(2,'0'),c=>c.charCodeAt(0)),pos+118)
  }
 }
 return readBank(b,slot,'raw')
}
export function applyPlaitsBank(s,p){
 const d=s.dsp,page=p.userBank
 if(!page?.enabled){
  if(s.bankPage){d.plaitsInstall(-1);s.bankPage=null}
  return
 }
 const turn=p.original?0:page.turn
 if(page.hex===s.bankPage&&page.slot===s.bankSlot&&turn===s.bankTurn)return
 if(!d.plaitsInstall||!validBank(page))return
 const b=bankBytes(page,p.original)
 new Uint8Array(d.memory.buffer,d.plaitsBuffer(),size).set(b)
 if(d.plaitsInstall(page.slot,turn)){
  s.bankPage=page.hex;s.bankSlot=page.slot;s.bankTurn=turn
 }
}
