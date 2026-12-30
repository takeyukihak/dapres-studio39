// Packed Yamaha DX7 32-voice VMEM. Store the complete message so recall can recheck it.
export function readDX(data){
 if(data.length!==4104||data[0]!==240||data[1]!==67||data[2]>15||
    data[3]!==9||data[4]!==32||data[5]!==0||data[4103]!==247)
  throw Error('Choose a 32-voice DX7 bulk dump (.syx, 4,104 bytes).')
 let sum=0
 for(let i=6;i<=4102;i++){
  if(data[i]>127)throw Error('Invalid DX7 data byte.')
  sum+=data[i]
 }
 if(sum&127)throw Error('DX7 checksum mismatch.')
 return String.fromCharCode(...data)
}
export function validDX(x){
 if(!Array.isArray(x)||x.length!==3)return false
 for(const s of x){
  if(s===null)continue
  if(typeof s!=='string'||s.length!==4104)return false
  try{if(readDX(Uint8Array.from(s,c=>c.charCodeAt(0)))!==s)return false}catch{return false}
 }
 return true
}
export function voiceDX(s,i){
 const start=124+i*128
 return String(i+1).padStart(2,'0')+'  '+(s.slice(start,start+10).replace(/[^ -~]/g,' ').trim()||'Untitled')
}
