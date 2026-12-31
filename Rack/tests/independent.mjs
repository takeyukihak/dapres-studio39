// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from "node:fs"
import assert from 'node:assert/strict'
const source=readFileSync(new URL('../web/studio/parallel.js',import.meta.url))
const {partition,advance}=await import("data:text/javascript;base64,"+source.toString('base64'))
globalThis.audioIO=new Float32Array(293)
for(const need of [1,2,3])for(const legacy of [false,true])for(const feedback of [false,true]){
 const memory=new Float64Array(128*48*8),calls=[]
 const instances=[0,1,2].map(rank=>{
  const order=[0,1,2].map(owner=>{
   const s={id:'plaits',owner}
   const lane={s,ch:0,data:new Float64Array(48)}
   const row={key:'n'+owner,s,outputs:[lane],lanes:new Map([[0,lane]]),next:[]}
   row.root=row
   return row
  })
  const rows=new Map(order.map((v,i)=>[String(i),v]))
  const edges=[0,1].filter(k=>need&(1<<k)).map(k=>({id:k,from:String(k),out:0,to:"2"}))
  const routes=new Map(edges.map(e=>[e.id,{}]))
  for(const i of [0,1])if(need&(1<<i))order[i].next.push(order[2])
  const graph={rows,order,edges,routes,delayed:new Set(),feedback:[],dinFeedback:[]}
  if(feedback)graph.dinFeedback=[{remote:true}]
  const wait=(...args)=>calls.push([rank,...args])
  if(!legacy)wait.postProducer=true
  partition(graph,rank,memory,wait)
  return graph
 })
 for(let n=0;n<17;++n){
  calls.length=0
  for(let rank=0;rank<3;++rank){
   const g=instances[rank],slot=n%8
   audioIO[292]=slot
   advance(g.split,row=>{
    assert.equal(row.s.owner,rank)
    row.outputs[0].data.fill(n*10+rank)
    if(rank===2)for(let t=0;t<2;++t)if(need&(1<<t))for(const v of g.routes.get(t).samples)assert.equal(v,n*10+t)
   },()=>{})
   assert.equal(audioIO[292],rank===2||feedback||legacy?slot:-1)
  }
  assert.deepEqual(calls,feedback?[[0],[1],[2]]:legacy?[[0,n%8,true],[1,n%8,true],[2,n%8,false]]:[[2,n%8,false,need]])
 }
}
console.log("204 dispatches and 13,056 voltage samples matched, consumer/producer/legacy/feedback paths checked")

// A cold reordering can leave the first context with its original row
// order while the other contexts see the new order. Both the writer and
// the reader of every jack must still choose the same address.
function layout(keys,rank){
 const rows=new Map()
 for(const key of keys){
  const s={id:'plaits'}
  const outputs=(rank===1?[1,0]:[0,1]).map(ch=>({s,ch,data:new Float64Array(48)}))
  const row={key,s,outputs,lanes:new Map(outputs.map(l=>[l.ch,l])),next:[]}
  row.root=row
  rows.set(key,row)
 }
 const graph={rows,order:[...rows.values()],edges:[],routes:new Map(),
  delayed:new Set(),feedback:[],dinFeedback:[]}
 partition(graph,rank,new Float64Array(128*48*8),()=>{})
 return Object.fromEntries([...rows].map(([key,r])=>[key,[
  r.s.owner,r.lanes.get(0).blocks[0].byteOffset,r.lanes.get(1).blocks[0].byteOffset]]))
}
const ids=Array.from({length:29},(_,k)=>'n'+(k+1))
const first=layout(ids,0)
assert.deepEqual(layout([...ids].reverse(),1),first)
assert.deepEqual(layout(ids.slice(13).concat(ids.slice(0,13)),2),first)
assert.equal(new Set(Object.values(first).flatMap(a=>a.slice(1))).size,58)
console.log('29 assignments and 58 jack addresses match across reordered contexts')
