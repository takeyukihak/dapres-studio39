// SPDX-License-Identifier: AGPL-3.0-only
// Exercise every available voltage-jack pair on the 29 default panels.
// This covers routing, not the sound of individual patches or DIN traffic.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {rows,makeNode,wire,limits} from '../web/studio/rack-state.js'
import {rackPorts} from '../web/studio/rack-ports.js'
globalThis.audioIO=new Float32Array(291)
globalThis.loadWasm=name=>{
 const data=readFileSync(new URL((name==='core.wasm'?'../web/engine/':'../web/studio/')+name,import.meta.url))
 return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
}
await import('../core/rack.js')
rackStart();audioIO[96]=120;audioIO[97]=1
const nodes=[...rows.keys()].map((id,i)=>makeNode('n'+(i+1),id))
const p={version:1,nodes,listen:'n29',edges:[]}
const sources=[],sinks=[]
for(const n of nodes){
 const {inputs,outputs}=rackPorts(n.p)
 for(const o of outputs)sources.push([n.key,o.id])
 for(const i of inputs)sinks.push([n.key,i.id])
}
let count=0,batches=0
function apply(){
 if(!p.edges.length)return
 rackSet(JSON.stringify(p))
 for(let t=0;t<3;t++)rackRender()
 const f=JSON.parse(rackFrame())
 assert.ok(f.values.every(Number.isFinite))
 assert.ok(f.meters.every(m=>Number.isFinite(m.l)&&Number.isFinite(m.r)))
 assert.equal(f.values.length,p.edges.length*2)
 count+=p.edges.length;batches++;p.edges=[]
}
for(const [src,out] of sources)for(const [dst,input] of sinks){
 p.edges.push(wire('w'+(p.edges.length+1),src,out,dst,input,.04))
 if(p.edges.length===limits.cables)apply()
}
apply()
assert.equal(nodes.length,29)
assert.equal(count,sources.length*sinks.length)
console.log('PASS',JSON.stringify({sources:sources.length,sinks:sinks.length,count,batches}))
