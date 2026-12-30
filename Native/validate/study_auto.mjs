// Run with Node 24 and a Studio 39 source directory (contains engine/ and studio/).
// Capture actual settings at DSP entry, before audio-dependent state can change.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { Instrument } from '../host/studio/engine.js'
import { initial } from '../host/studio/variations.js'
const root=process.argv[2]
assert(root, 'Specify the Studio 39 source directory')
const native=WebAssembly
const rows=readFileSync(new URL('../Programs.tsv',import.meta.url),'utf8')
 .trimEnd().split('\n').slice(1).map(x=>x.split('\t')).filter(r=>r[3].startsWith('Study / '))
const instruments=[...new Set(rows.map(r=>r[0]))]
const defaults=initial().values
let current,count=0
const render=Instrument.prototype.block
Instrument.prototype.block=function(){
 current=this.p.study
 return render.call(this)
}
globalThis.makeUnit=key=>{
 assert(/^[a-z0-9_]+$/i.test(key))
 const path=key==='core'?'engine/core':key.startsWith('alt')?'studio/alternate/'+key.slice(3):'studio/'+key
 return new native.Instance(new native.Module(readFileSync(join(root,path+'.wasm')))).exports
}
for(const product of instruments){
 globalThis.productIndex=+product
 globalThis.sharedIO=new ArrayBuffer(1024)
 await import('../host/bridge.js?product='+product)
 const ctl=new Float32Array(sharedIO,192*4)
 ctl.fill(.5,1,6);ctl[6]=57;ctl[7]=112
 for(const row of rows.filter(r=>r[0]===product)){
  ctl[0]=+row[2];ctl.fill(-.01,12,18);step()
  assert.deepEqual(current.values,defaults)
  for(let j=0;j<row[4].split(' / ').length;++j){
   ctl[12+j]=.875;step()
   assert.equal(current.values[j],.875)
   ctl[12+j]=-.01;step()
   assert.deepEqual(current.values,defaults,row[1]+' / '+row[3]+' / '+j)
   ++count
  }
 }
}
assert.equal(rows.length,27);assert.equal(instruments.length,16)
console.log('PASS return to Auto:',count,'control resets in',rows.length,'studies on',instruments.length,'instruments')
