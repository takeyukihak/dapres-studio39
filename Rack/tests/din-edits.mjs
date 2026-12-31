// SPDX-License-Identifier: AGPL-3.0-only
// The next 48-frame block is the first opportunity to retire a stale
// delayed event or report a lost release, even after another graph edit.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makeNode,makePair,wire} from '../web/studio/rack-state.js'
import {makeMulti} from '../web/studio/yarns-state.js'
import {RackEngine} from '../web/studio/rack-engine.js'
globalThis.audioIO=new Float32Array(293)
globalThis.loadWasm=name=>new Uint8Array(readFileSync(new URL(
 (name==='core.wasm'?'../web/engine/':'../web/studio/')+name,import.meta.url)))
await import('../core/rack.js')
rackStart()
function pair(delayed){
 const p=makePair('yarns','yarns')
 for(const n of p.nodes){
  const y=n.p.yarns=makeMulti(0)
  y.external=true;y.parts[0].settings[5]=1
 }
 p.midi='n1'
 if(delayed)p.edges.push(wire('w2','n2',0,'n1','0',0))
 return p
}
function rebuild(p,set){
 if(p.nodes.length===2)p.nodes.push(makeNode('n3','volts'));else p.nodes.pop()
 set()
 p.edges[0].id=p.edges[0].id==='w1'?'w3':'w1';set()
}
const gate=()=>JSON.parse(rackFrame()).voices[12]
for(const demand of [0,1])for(const disable of [true,false]){
 const run=edit=>{
  const p=pair(true),set=()=>rackSet(JSON.stringify(p))
  audioIO.fill(0);audioIO[97]=1;audioIO[291]=demand
  set();rackReset()
  const out=new Float32Array(480*96)
  for(let t=0;t<480;t++){
   if(t===61||t===241){
    if(disable){p.nodes[0].p.yarns.parts[0].settings[5]=t===61?0:1;set()}
    if(edit)rebuild(p,set)
   }
   const on=t===60||t===275,off=t===160||t===362
   audioIO[98]=+(on||off)
   if(on||off)audioIO.set(on?[144,60,110]:[128,60,0],99)
   rackRender()
   out.set(audioIO.subarray(0,96),t*96)
   if(t===150)assert.equal(gate(),disable?0:5)
   if(t===235||t===479)assert.equal(gate(),0)
   if(t===352)assert.equal(gate(),5)
  }
  assert.ok(out.every(Number.isFinite))
  assert.ok(out.subarray(300*96,350*96).some(v=>Math.abs(v)>1e-4))
  if(disable)assert.ok(out.subarray(60*96,240*96).every(v=>v===0))
  return out
 }
 assert.deepEqual(run(true),run(false))
}
// Exercise the receiver's own event budget, independently of the
// smaller limit on messages in an individual host callback.
const yarns=new WebAssembly.Module(loadWasm('yarns.wasm'))
for(const delayed of [false,true]){
 const p=pair(delayed),g=new RackEngine()
 const update=()=>g.update(p.nodes,p.edges,{yarns})
 update()
 const sender=g.nodes.get('n1').midi,receiver=g.nodes.get('n2').midi
 const send=(status,key,v)=>sender.event([sender.frame,status,key,v])
 const advance=()=>{for(let j=0;j<10;j++)g.block();return g.read('n2',4,47)}
 advance()
 send(144,61,110);assert.equal(advance(),5)
 for(let k=0;k<1024;k++)send(176,1,0)
 send(128,61,0)
 assert.equal(sender.skip,1)
 rebuild(p,update)
 assert.equal(advance(),0)
 assert.equal(receiver.skip,1)
 send(144,64,95);assert.equal(advance(),5)
 send(128,64,0);assert.equal(advance(),0)
 assert.equal(receiver.skip,1)
}
console.log('Pending DIN flush, loss, release and retrigger survived graph edits')
