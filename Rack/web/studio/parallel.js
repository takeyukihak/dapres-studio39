// SPDX-License-Identifier: AGPL-3.0-only
// The layout belongs to one processor. An instrument stays on its worker
// through rewires and moves. Only voltage lanes cross worker boundaries.
// Linked boards and decoded MIDI endpoints always run in the same VM.
const serial=new Set(['stages','edges','yarns','grids'])
const weights={inflection:6,elements:4,rings:3,beads:3,clouds:3,warps:3,tides:2,marbles:2,stages:3,frames:2,streams:2,tides2:2}
export function wide(graph,listen){
 if(graph.nodes.size<12)return false
 const live=new Set([listen]),parents=new Map()
 for(const e of graph.edges){
  if(!parents.has(e.to))parents.set(e.to,[])
  parents.get(e.to).push(e.from)
 }
 let count=0
 for(const k of live){
  if(graph.nodes.get(k).id==='volts')continue
  if(!parents.has(k))count++
  else for(const from of parents.get(k))live.add(from)
 }
 return count>=10
}
export function partition(graph,rank,memory,wait){
 const assigned=[0,0,0],groups=new Map()
 const cost=s=>weights[s.id]||1
 for(const row of graph.rows.values()){
  const {s}=row
  if(serial.has(s.id))s.owner=0
  if(s.owner!==undefined)assigned[s.owner]+=cost(s)
  if(!groups.has(row.root))groups.set(row.root,[])
  groups.get(row.root).push(row)
 }
 const stages=new Map()
 const work=[[]],links=new Map(),local=new Map()
 // A cold edit may keep the original graph in the first context and
 // construct the other two from a reordered patch. Do not assign wires
 // or equally expensive instruments by the order of their screens.
 const compare=(a,b)=>a.length-b.length||(a<b?-1:a>b?1:0)
 const wires=new Map()
 for(const [,row] of [...graph.rows].sort(([a],[b])=>compare(a,b))){
  for(const lane of [...row.outputs].sort((a,b)=>a.ch-b.ch))wires.set(lane,wires.size)
 }
 // Place expensive unassigned voices first. Keep the dependency order
 // for rendering and preserve the worker of every running voice.
 for(const row of [...graph.order].sort((a,b)=>cost(b.s)-cost(a.s)||compare(b.key,a.key))){
  const {s}=row
  if(s.owner===undefined){
   s.owner=assigned.indexOf(Math.min(...assigned));assigned[s.owner]+=cost(s)
  }
 }
 for(const [key,row] of graph.rows){
  const {s}=row
  s.remote=s.owner!==rank
  if(!s.remote&&!s.sleeping&&!s.railOnly)local.set(key,s)
  for(const lane of row.outputs){
   if(!lane.interconnect){
    const start=wires.get(lane)*48
    lane.blocks=Array.from({length:memory.length/(128*48)},(_,k)=>
     memory.subarray(k*128*48+start,k*128*48+start+48))
    lane.interconnect=lane.blocks[0]
    if(!s.remote)lane.interconnect.set(lane.data)
   }
  }
 }
 // Edges inside a component are already delayed by one block. Read their
 // previous values before any worker starts producing this block.
 const reads=[],receive=new Set(),cross=[]
 for(const e of graph.edges){
  const r=graph.routes.get(e.id)
  const from=graph.rows.get(e.from),to=graph.rows.get(e.to)
  r.remote=from.s.remote
  if(r.midi||from.s.owner===to.s.owner)continue
  const lane=from.lanes.get(+e.out)
  if(!links.has(from))links.set(from,new Set())
  links.get(from).add(lane)
  if(graph.delayed.has(e.id)){
   if(!to.s.remote)reads.push(lane)
  }else if(!to.s.remote){receive.add(lane);cross.push([r,lane])}
 }
 const roots=new Set()
 for(const row of graph.order){
  if(roots.has(row.root))continue
  roots.add(row.root)
  const group=groups.get(row.root)
  const step=stages.get(row.root)||0
  if(!work[step])work[step]=[]
  for(const src of group){
   for(const dst of src.next){
    if(src.root===dst.root)continue
    const level=step+Number(src.s.owner!==dst.s.owner)
    stages.set(dst.root,Math.max(stages.get(dst.root)||0,level))
   }
  }
 }
 for(const row of graph.order){
  if(row.s.remote||row.s.sleeping)continue
  const step=stages.get(row.root)||0
  const writes=[]
  for(const item of groups.get(row.root)){
   if(item!==row&&(!item.follower||item.s.owner!==row.s.owner))continue
   for(const lane of links.get(item)||[])writes.push(lane)
  }
  work[step].push({row,writes})
 }
 const feedback=(graph.livePlan||graph).feedback.filter(lane=>!lane.s.remote)
 const din=(graph.livePlan||graph).dinFeedback.filter(r=>!r.remote)
 const independent=!graph.feedback.length&&!graph.dinFeedback.length&&work.length<=2
 for(const [r,lane] of cross)r.samples=independent?lane.data:lane.interconnect
 if(!independent)receive.clear()
 // A native worker can publish an independent producer when its render
 // returns. Consumers and older hosts retain the existing barrier.
 const post=independent&&work.length===2&&!work[1].length&&
  wait?.postProducer===true&&globalThis.audioIO?.length>292
 // Input owners are fixed for this topology. A terminal reader needs
 // only the producers that write its incoming cables this interval.
 let need=0
 if(independent&&wait?.postProducer===true){
  for(const lane of receive)need|=1<<lane.s.owner
 }
 graph.split={need,syncPrevious:graph.feedback.length>0,independent,post,work,reads,wait,
  receive:Array.from(receive),feedback,din,view:{nodes:local,rows:graph.rows}}
}
export function advance(split,render,din){
 const {work,reads,wait,feedback}=split
 for(const r of split.din)din(r)
 for(const lane of feedback)lane.past.set(lane.data)
 for(const lane of reads)lane.past.set(lane.interconnect)
 if(feedback.length||reads.length||split.syncPrevious)wait()
 for(let j=0;j<work.length;j++){
  const phase=work[j],slot=split.independent?globalThis.audioIO[292]|0:0
  if(j){
   // Producers may start the next interval as soon as their own outputs
   // are ready. The final stage still waits for every input to this slot.
   // The first phase has written this slot. No consumer work remains
   // in a producer, so the slot number is free until the host returns.
   if(split.post)globalThis.audioIO[292]=-1
   else if(split.independent&&split.need)wait(slot,false,split.need)
   else if(split.independent)wait(slot,phase.length===0)
   else wait()
   if(phase.length)for(const lane of split.receive)lane.data.set(lane.blocks[slot])
  }
  for(let k=0;k<phase.length;k++){
   const {row,writes}=phase[k]
   render(row)
   for(let i=0;i<writes.length;i++)writes[i].blocks[slot].set(writes[i].data)
  }
 }
}
