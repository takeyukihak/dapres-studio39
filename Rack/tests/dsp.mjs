// SPDX-License-Identifier: AGPL-3.0-only
// Run after bundling core/render.js in IIFE format. No audio device required.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {makeNode, wire, startRack, rows, readRack} from '../web/studio/rack-state.js'
globalThis.audioIO=new Float32Array(99+3*64)
globalThis.loadWasm=name=>{
 const bytes=readFileSync(new URL((name==='core.wasm'?'../web/engine/':'../web/studio/')+name,import.meta.url))
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
}
await import('../core/rack.js')
const set=p=>JSON.parse(rackSet(JSON.stringify(p)))
const frame=()=>JSON.parse(rackFrame())
const run=(t,events=[],out=null)=>{
 audioIO[98]=events.length
 audioIO.set(events.flat(),99)
 let peak=0
 for(let i=0;i<t;i++){
  rackRender()
  audioIO[98]=0
  if(out)out.set(audioIO.subarray(0,96),i*96)
  for(let j=0;j<96;j++)peak=Math.max(peak,Math.abs(audioIO[j]))
 }
 assert.ok(Number.isFinite(peak)&&peak<=1,'Non-finite samples or clip')
 return peak
}
const patch=(...ids)=>({version:1,nodes:ids.map((id,i)=>makeNode('n'+(i+1),id)),listen:'n'+ids.length,edges:[]})
const init=JSON.parse(rackStart())
assert.equal(run(120),0,'Starts silent')
assert.deepEqual(readRack(init),init)
assert.equal(init.nodes.length,3)
assert.equal(frame().target,'n2')
assert.equal(frame().playing,false)
const report={isolated:0,imprint:0,ring:0,largestPatchBytes:0}
audioIO[97]=1
for(const [id] of rows){
 const p=patch(id)
 p.view='imprint'
 set(p);rackReset()
 const a=run(900),f=frame(),m=f.meters[0]
 assert.ok(a>0&&a<=1,id+' inactive')
 assert.equal(m.ms,900,id)
 assert.equal(m.id,id)
 assert.ok(Number.isFinite(m.l)&&Number.isFinite(m.r)&&m.peak>0,id)
 assert.ok(m.phase>=0&&m.phase<1,id+' phase')
 assert.equal(f.lamps.length,16)
 if(id!=='inflection')assert.ok(m.print&&m.print.time>0,id+' print')
 report.isolated++;report.imprint++
}
assert.equal(report.isolated,29)
// A complete 32-machine feedback ring, including duplicate voice engines.
const ids=[...rows.keys(),'inflection','plaits','rings'],full=patch(...ids)
for(let i=0;i<full.nodes.length;i++){
 const n=full.nodes[i],dest=full.nodes[(i+1)%full.nodes.length]
 full.edges.push(wire('w'+(i+1),n.key,0,dest.key,'pitch',.08))
}
set(full);rackReset()
assert.ok(run(1100)>0)
const all=frame()
assert.equal(all.meters.length,32)
assert.equal(all.values.length,64)
assert.ok(all.values.every(Number.isFinite))
assert.ok(all.meters.every(m=>m.ms===1100))
assert.equal(all.delayed.length,32)
report.ring=all.delayed.length
report.hardwareBytes=rackFrame().length
set({...full,view:'imprint'})
assert.equal(frame().serial,all.serial)
report.largestPatchBytes=rackFrame().length
assert.throws(()=>set(patch(...ids,'plaits')))
assert.throws(()=>set({...full,edges:[...full.edges,wire('w90','n1',0,'n2','invalid')]}))
assert.throws(()=>set({...full,nodes:[full.nodes[0],full.nodes[0]]}))
assert.equal(frame().meters.length,32)
assert.ok(run(25)>0)
// Replaying a patch with changes to the selected page and placement must
// be sample-identical, including the tail of an effect.
function compare(pass){
 const p=startRack()
 p.running=true
 set(p);rackReset()
 const a=new Float32Array(96*380)
 run(220)
 const before=frame()
 if(pass){
  p.nodes[1].x=888;p.nodes[2].y=13.5;p.view='imprint';p.active='n2';p.zoom=.6
  set(p)
  const f=frame()
  assert.equal(f.serial,before.serial)
  assert.equal(f.meters[0].ms,before.meters[0].ms)
 }
 run(380,[],a)
 return a
}
assert.deepEqual(compare(0),compare(1))
// Alternate the exact two editor payloads repeatedly. A later patch or
// reset must invalidate both even when a previous page is opened again.
{
 const scene={...startRack(),view:'hardware',volume:.39}
 const front=set(scene),back=set({...scene,view:'imprint'})
 const initial=frame()
 for(let j=0;j<12;j++){
  const next=j%2?back:front
  assert.deepEqual(set({...scene,view:next.view}),next)
  assert.equal(frame().serial,initial.serial)
  assert.equal(!!frame().meters[0].print,next.view==='imprint')
 }
 assert.equal(set({...scene,volume:.75}).volume,.75)
 assert.deepEqual(set(scene),front)
 set(patch('rings'));rackReset()
 assert.deepEqual(set({...scene,view:'imprint'}),back)
 assert.deepEqual(frame().keys,scene.nodes.map(n=>n.key))
}
const edit=set(patch('inflection','rings'))
edit.view='imprint'
set(edit);rackReset()
run(175)
edit.nodes[0].p.v[0]=.9
set(edit);run(35)
assert.equal(frame().meters[0].ms,210)
edit.edges=[wire('w1','n1',2,'n2',0,.65),wire('w2','n1',4,'n2','strum'),wire('w3','n1',5,'n2','pitch')]
set(edit);run(400)
assert.equal(frame().meters[0].ms,610)
assert.equal(frame().meters[1].ms,610)
assert.ok(frame().values[0]>0);assert.ok(Math.abs(frame().values[4]-(frame().meters[0].info[3]-48)/12)<.00001)
edit.edges[0].amount=-.65
set(edit);run(2);assert.ok(frame().values[0]<0)
edit.nodes[0].p.mode=1;edit.listen='n1'
set(edit);assert.ok(run(350)>.001)
edit.nodes[0].p.curve.t[0]=1
assert.throws(()=>set(edit))
assert.equal(frame().meters[0].ms,962)
const slate=patch('rings')
slate.nodes[0].p.mode=12;slate.view='imprint'
set(slate);rackReset()
assert.ok(run(640)>.001)
let m=frame().meters[0]
assert.equal(m.slack.length,1500)
assert.ok(m.slack.some(v=>v>0)&&m.contacts>0)
// Host clock at bar start. One Inflection cycle takes four beats.
audioIO[96]=120
const tempo=patch('inflection')
set(tempo);rackReset();run(501)
assert.ok(Math.abs(frame().meters[0].phase-.25)<.002)
set({...tempo,sync:false});rackReset();run(501)
assert.ok(Math.abs(frame().meters[0].phase-104/480)<.002)
audioIO[96]=0
// Host note stack, sustain pedal and pitch bend, release, panic and idle.
const live=patch('plaits')
audioIO[97]=0
set(live);rackReset()
assert.equal(run(100),0)
assert.ok(run(150,[[144,60,96]])>.001)
assert.equal(frame().midiNote,60)
run(25,[[144,69,85],[224,0,96]])
assert.equal(frame().midiNote,69)
run(10,[[128,69,0],[176,64,127],[128,60,0]])
assert.equal(frame().midiNote,60)
run(10,[[176,64,0]])
assert.equal(frame().midiNote,-1)
run(1200);assert.equal(run(10),0)
assert.ok(run(50,[[144,48,122]])>0)
assert.equal(run(12,[[176,120,0]]),0)
assert.equal(frame().midiNote,-1)
assert.equal(run(25),0)
audioIO[97]=1
assert.ok(run(100)>0)
run(30,[[144,66,123],[144,70,112]])
run(250,[[176,123,0]])
assert.ok(run(100)<1e-7,'No stuck notes on running transport')
assert.equal(frame().midiNote,-1)
audioIO[97]=0
set({...live,midi:'off'});assert.equal(run(60,[[144,60,111]]),0)
set({...live,running:true,volume:2})
assert.ok(run(90)>0)
assert.equal(set({...live,running:true,volume:3}).volume,1)
set({...live,running:true,muted:true});run(300)
assert.ok(run(50)<1e-7)
set({...live,running:false});assert.equal(run(5),0)
const action=set({...live,actions:[{strike:'n1'}]})
assert.equal(action.actions,undefined);assert.ok(run(40)>.0001)
const y=patch('plaits','yarns')
set(y);rackReset()
run(150,[[144,48,95],[144,55,108],[144,60,119]])
assert.equal(frame().target,'n2')
assert.ok(frame().voices.slice(12,16).filter(v=>v>0).length>=3)
run(150,[[128,48,0],[128,55,0],[128,60,0]])
assert.ok(frame().voices.slice(12,16).every(v=>v===0))
console.log('PASS',JSON.stringify(report))
