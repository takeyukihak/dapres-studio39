// Portable patch state. Node keys identify instances, not instrument types.
import {catalog,settings,restoreSettings} from './catalog.js'
import {makeMulti} from './yarns-state.js'
import {ribbons} from './rack-rear.js'
import {edgeMidiConfig} from './edges-midi.js'
import {acceptDin} from './rack-din.js'
import {rackPorts,patchPorts} from './rack-ports.js'
export const rows=new Map(catalog.map(r=>[r[0],r]))
export const faces={tides2:'Tides II',tides:'Tides',yarns:'Yarns',volts:'Volts'}
export const name=id=>faces[id]||id[0].toUpperCase()+id.slice(1)
export const pad=n=>String(n).padStart(2,'0')
export const limits={modules:32,cables:128}
export function makeNode(key,id){
 const p=settings(rows.get(id))
 if(id==='yarns'){
  p.yarns=makeMulti(4)
  p.yarns.parts[0].settings[16]=2
 }
 return {key,p}
}
export const port=(node,dir,id)=>patchPorts(node.p)[dir==='out'?'outputs':'inputs'].find(t=>t.id===id)
export function wire(id,from,out,to,input,amount=1){
 return {id,from,out:String(out),to,input:String(input),amount}
}
export function startRack(){
 const a=makeNode('n1','marbles'),b=makeNode('n2','rings'),c=makeNode('n3','clouds')
 b.p.note=46;b.p.v[1]=.8;b.p.v[2]=.90;b.p.original=true;c.p.extras[6]=.55
 c.p.extras[1]=.52
 return {version:1,nodes:[a,b,c],listen:c.key,edges:[
  wire('w1',a.key,1,b.key,'pitch',.55),
  wire('w2',a.key,5,b.key,'strum'),
  wire('w3',b.key,1,c.key,'clouds:6'),
  wire('w4',b.key,2,c.key,'clouds:7')]}
}
export function defaultWire(a,b,id='w1'){
 const {outputs}=rackPorts(a.p),{inputs}=rackPorts(b.p)
 const stim=outputs.find(x=>x.type==='audio'&&x.slot!==null)||outputs[0]
 const candidate=inputs.find(i=>i.type===stim.type&&i.slot!==null)||
  inputs.find(i=>i.type===stim.type)||inputs.find(i=>i.slot!==null)||inputs.find(i=>i.id==='0')||inputs[0]
 return wire(id,a.key,stim.id,b.key,candidate.id,stim.type===candidate.type?1:.35)
}
export function makePair(a,b){
 const x=makeNode('n1',a),y=makeNode('n2',b)
 if(a==='yarns'&&(b==='yarns'||b==='grids'||b==='edges')){
  // Grids reads real-time messages. Other receivers start with Thru.
  if(b!=='grids')x.p.yarns.parts[0].settings[5]=1
  if(b==='edges'){
   y.p.edgesMidi={mode:1,channel:0}
   y.p.note=60
   for(const i of [0,4,8,15])y.p.extras[i]=0
  }
  return {version:1,nodes:[x,y],edges:[wire('w1',x.key,'din',y.key,'din')],listen:y.key}
 }
 const edges=a==='marbles'&&b==='rings'?startRack().edges.slice(0,2):[defaultWire(x,y)]
 return {version:1,nodes:[x,y],edges,listen:y.key}
}
export function validEdges(state){
 const info=new Map(state.nodes.map(n=>[n.key,patchPorts(n.p)]))
 const found=new Set(),parents=new Map(),byKey=new Map(state.nodes.map(n=>[n.key,n.p]))
 return state.edges.filter(e=>{
  const a=info.get(e.from),b=info.get(e.to)
  if(!a?.outputs.some(x=>x.id===e.out)||!b?.inputs.some(x=>x.id===e.input))return false
  if(!acceptDin(parents,e,byKey.get(e.from),byKey.get(e.to)))return false
  const key=[e.from,e.out,e.to,e.input].join('/')
  if(found.has(key))return false
  found.add(key);return true
 })
}
export function readRack(input){
 const ok=(test,msg='Invalid patch')=>{if(!test)throw Error(msg)}
 ok(input?.version===1&&Array.isArray(input.nodes)&&Array.isArray(input.edges))
 ok(input.nodes.length>0&&input.nodes.length<=limits.modules&&input.edges.length<=limits.cables)
 const ids=new Set(),keys=new Set()
 const nodes=input.nodes.map(({key,p,rear,strumLag,x,y})=>{
  ok(typeof key==='string'&&/^n[0-9]{1,8}$/.test(key)&&!keys.has(key)&&rows.has(p.id))
  keys.add(key)
  const r=restoreSettings(rows.get(p.id),p)
  ok(r,'Incompatible instrument settings')
  if(p.id==='edges'&&p.edgesMidi!==undefined){
   r.edgesMidi=edgeMidiConfig(p.edgesMidi)
   ok(r.edgesMidi,'Invalid Edges MIDI settings')
  }
  const n=rear===undefined?{key,p:r}:{key,p:r,rear}
  for(const [a,v] of [['x',x],['y',y]])if(v!==undefined){
   ok(Number.isFinite(v)&&Math.abs(v)<=100000,'Invalid panel position')
   n[a]=v
  }
  if(strumLag!==undefined){
   ok(p.id==='rings'&&Number.isInteger(strumLag)&&strumLag>=0&&strumLag<=48,'Invalid STRUM delay')
   if(strumLag)n.strumLag=strumLag
  }
  return n
 })
 ribbons(nodes)
 ok(keys.has(input.listen))
 const edges=input.edges.map(({id,from,out,to,input,amount})=>{
  ok(typeof id==='string'&&/^w[0-9]{1,8}$/.test(id)&&!ids.has(id)&&keys.has(from)&&keys.has(to))
  ok(typeof input==='string'&&typeof out==='string'&&Number.isFinite(amount)&&Math.abs(amount)<=1)
  ids.add(id)
  return wire(id,from,out,to,input,amount)
 })
 const result={version:1,nodes,edges,listen:input.listen}
 if(input.view==='hardware'||input.view==='imprint')result.view=input.view
 if(Number.isFinite(input.volume))result.volume=Math.max(0,Math.min(1,input.volume))
 if(Number.isFinite(input.zoom)&&input.zoom>0)result.zoom=input.zoom
 if(input.midi==='off'||input.midi==='auto'||keys.has(input.midi))result.midi=input.midi
 if(keys.has(input.active))result.active=input.active
 for(const key of ['running','muted','sync'])if(typeof input[key]==='boolean')result[key]=input[key]
 ok(validEdges(result).length===edges.length,'Duplicate or unavailable connection')
 return result
}

// A pulse starts a contour at the very left. All other gate sockets start
// open, so every additional board contributes six segments to the same head.
export function appendStage(key,previous,board=0){
 const n=makeNode(key,'stages'),p=n.p
 p.mode=1;p.bpm=48
 p.extras.fill(1,1,7)
 if(previous)n.rear=previous
 else p.extras[1]=3
 p.stages={mode:p.mode,n:6,listen:0,rows:Array.from({length:6},(_,k)=>{
  const u=(k+board*3)%6
  return [previous||k?0:8,[.13,.23,.18,.25,.19,.14][u],[.1,.86,.23,.71,.17,.47][u]]
 })}
 return n
}
export function stageLine(size){
 if(!Number.isInteger(size)||size<2||size>6)throw Error('Choose 2–6 Stages.')
 const nodes=[]
 for(let i=0;i<size;i++)nodes.push(appendStage('n'+(i+1),nodes.at(-1)?.key,i))
 return {version:1,nodes,edges:[],listen:nodes[0].key}
}
