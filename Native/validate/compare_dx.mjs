import {readDX, voiceDX, validDX} from '../host/studio/dx-bank.js'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
let accepted = 0, rejected = 0, names = 0, previous
for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  const [hex, status, ...labels]=line.split('\t')
  const data=Uint8Array.from(Buffer.from(hex,'hex'))
  let raw
  try { raw = readDX(data) } catch { raw = undefined }
  assert.equal(status,raw===undefined?'reject':'accept','validation discrepancy')
  if(raw===undefined){assert.equal(labels.length,0);++rejected;continue}
  ++accepted
  assert.equal(labels.length,32)
  assert.equal(Buffer.from(raw,'latin1').toString('hex'),hex)
  for(let i=0; i<32; ++i){
    assert.equal(labels[i],voiceDX(raw,i),'voice name mismatch at '+i)
    ++names
  }
  previous=raw
}
assert.equal(accepted,273)
assert.equal(rejected,257)
assert.ok(validDX([previous,null,previous]))
assert.ok(!validDX([previous,null,previous.slice(1)]))
console.log('PASS  Studio 39 JS readDX compared with independent C++17 DXBank on '+(accepted+rejected)+' vectors ('+accepted+' accepted, '+rejected+' rejected).')
console.log('PASS  All '+names+' Studio 39 voiceDX labels matched, including two leading index digits, two separators, trimming, internal spaces and Untitled fallback.')
console.log('Scope: synthetic 4,104-byte messages and malformed variants, no sound generation, physical devices or DAW. This is a reference comparison, not a test of the native plug-in binary.')
