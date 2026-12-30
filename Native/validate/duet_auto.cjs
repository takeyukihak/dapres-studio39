// Test the actual generated QuickJS bundle against Studio's original WASM.
// Run with Node 24. Pass the Studio 39 source directory as the only argument.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const source=process.argv[2]
assert(source,'Specify the Studio 39 source directory')
const read=f=>fs.readFileSync(path.join(__dirname,'../host',f),'utf8')
const header=read('program.inc').trim()
const script=new Function(JSON.parse(header.slice(header.indexOf('=')+1,-1).replaceAll('\\?','?')))
const wasm=WebAssembly, modules=new Map()
const spec=JSON.parse('['+read('test.inc').trim().slice(0,-1).replaceAll('{','[').replaceAll('}',']')+']').find(row=>row[0]===7)
function run(program,modern,manual=null,second=false){
 globalThis.productIndex=7;globalThis.sharedIO=new ArrayBuffer(1024)
 globalThis.makeUnit=key=>{
  assert(['peaks','altpeaks'].includes(key))
  if(!modules.has(key)){
   const file=key==='peaks'?'peaks.wasm':'alternate/peaks.wasm'
   modules.set(key,new wasm.Module(fs.readFileSync(path.join(source,'studio',file))))
  }
  return new wasm.Instance(modules.get(key)).exports
 }
 script()
 const io=new Float32Array(globalThis.sharedIO),c=io.subarray(192)
 c[0]=program;c.set(spec[4],1);c[6]=spec[3];c[7]=112;c.fill(-.01,12,20);c[61]=+modern
 if(manual)c.set(manual,12)
 let peak=0,first=-1
 const pcm=new Float32Array(96*400)
 for(let ms=0;ms<400;ms++){
  c[9]=c[10]=+(ms>=20);c[11]=+(ms===20||second&&ms===220)
  step()
  pcm.set(io.subarray(96,192),ms*96)
  for(let j=96;j<192;j++){
   const value=Math.abs(io[j]);assert(Number.isFinite(value))
   if(value>1e-6 && first<0)first=ms
   peak=Math.max(peak,value)
  }
 }
 return {peak,first,pcm}
}
for(const [program,defaults] of [[11,[.2,.5,.34,.72,.25,.31,.3,.42]],[23,[.76,.17,.34,0,.69,.1,.3,0]]]){
 const old=run(program,false),fresh=run(program,true),manual=run(program,false,defaults)
 console.log('Duet',program,'legacy / modern peak',old.peak,fresh.peak,'first sound (ms after note)',fresh.first-20)
 assert.equal(old.peak,0);assert(fresh.peak>1e-5);assert(fresh.first>=20&&fresh.first<220)
 assert.deepEqual(fresh.pcm,manual.pcm)
 const explicit=Array(8).fill(.2)
 assert.deepEqual(run(program,true,explicit,true).pcm,run(program,false,explicit,true).pcm)
}
for(let i=0;i<spec[1];++i){
 if(i!==11&&i!==23)assert.deepEqual(run(i,false).pcm,run(i,true).pcm,'unexpected change to '+i)
}
console.log('PASS Duet Auto, both new defaults, explicit controls and unchanged results for 30 other programs')
