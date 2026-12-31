// SPDX-License-Identifier: AGPL-3.0-only
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {makeMulti} from '../web/studio/yarns-state.js'
import {rows,makeNode,wire,startRack,stageLine,makePair} from '../web/studio/rack-state.js'
globalThis.audioIO=new Float32Array(292)
globalThis.loadWasm=name=>{
 const data=readFileSync(new URL((name==='core.wasm'?'../web/engine/':'../web/studio/')+name,import.meta.url))
 return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
}
await import(process.argv[2]?pathToFileURL(resolve(process.argv[2])):'../core/rack.js')
rackStart();audioIO[96]=120;audioIO[97]=1
function set(p){rackSet(JSON.stringify(p))}
const frame=()=>JSON.parse(rackFrame())
function render(ms){
 const out=new Float32Array(ms*96)
 for(let i=0;i<ms;i++){
  rackRender()
  out.set(audioIO.subarray(0,96),i*96)
 }
 assert.ok(out.every(Number.isFinite))
 return out
}
function awake(){
 const f=frame()
 for(const m of f.meters)if(m.sleeping){
  assert.equal(m.peak,0)
  assert.equal(m.held,true)
 }
 return f.meters.filter(m=>!m.sleeping).map(m=>m.key)
}
function compare(p,expected,ms=300){
 audioIO[291]=0;set(p);rackReset()
 const baseline=render(ms)
 assert.equal(awake().length,p.nodes.length)
 audioIO[291]=1;rackReset()
 const monitored=render(ms)
 assert.deepEqual(awake(),expected)
 assert.deepEqual(monitored,baseline,'Listen audio changed')
 assert.equal(frame().meters.filter(m=>m.sleeping).every(m=>m.ms===0),true)
}
const all=[...rows.keys()].map((id,i)=>makeNode('n'+(i+1),id))
const big={version:1,nodes:all,edges:[],listen:'n29',view:'imprint'}
compare(big,['n29'])
set({...big,listen:'n2'});render(25)
assert.deepEqual(awake(),['n2'])
assert.equal(frame().meters[28].ms,300)
assert.equal(frame().meters[1].ms,25)
audioIO[291]=0;render(10)
assert.equal(awake().length,29)
assert.equal(frame().meters[28].ms,310)
assert.equal(frame().meters[1].ms,35)
const start=startRack()
start.nodes.push(makeNode('n4','plaits'),makeNode('n5','inflection'))
start.edges.push(wire('w5','n2',1,'n4','pitch',.1))
compare(start,['n1','n2','n3'],650)
// Incoming zero-amount connections still break physical jack normalizations.
start.edges.push(wire('w6','n5',2,'n3',1,0))
set(start);render(20)
assert.deepEqual(awake(),['n1','n2','n3','n5'])
start.edges.pop();set(start);render(8)
assert.deepEqual(awake(),['n1','n2','n3'])
assert.equal(frame().meters[4].ms,20)
const loop={version:1,nodes:['plaits','inflection','rings','tides2','plaits'].map((id,i)=>makeNode('n'+(i+1),id)),edges:[
 wire('w1','n1',1,'n2',0,.05),wire('w2','n2',2,'n1',0,.2),wire('w3','n2',4,'n3','strum'),
 wire('w4','n4',0,'n5',0,.1),wire('w5','n5',0,'n4',0,.1)
],listen:'n3'}
compare(loop,['n1','n2','n3'])
assert.equal(frame().delayed.length,4)
set({...loop,listen:'n4'});render(40)
assert.deepEqual(awake(),['n4','n5'])
const rear=stageLine(3)
rear.nodes.push(makeNode('n4','plaits'),makeNode('n5','volts'))
rear.listen='n2'
rear.edges.push(wire('w1','n5',0,'n3','pitch',.1))
compare(rear,['n1','n2','n3','n5'])
const din=makePair('yarns','edges')
din.nodes.push(makeNode('n3','clouds'))
compare(din,['n1','n2'])
// A note released under the pedal while disconnected must still end.
const mono={version:1,nodes:[makeNode('n1','yarns'),makeNode('n2','plaits')],edges:[],listen:'n2'}
set(mono);rackReset()
function message(...events){
 audioIO[98]=events.length
 audioIO.set(events.flat(),99)
 rackRender();audioIO[98]=0;render(145)
 return frame().voices.slice(4,8).some(Boolean)
}
assert.equal(message([144,52,90],[176,64,127],[128,52,0]),false)
set({...mono,listen:'n1'})
assert.equal(message(),true)
assert.equal(message([176,64,0]),false)
// Wiring a silent DIN source resets the receiver. A held key from the
// host must survive on the same instrument, including pitch and pedal.
audioIO[97]=0
for(const change of ['connect','disconnect','wake'])for(const pedal of [false,true]){
 const receiver=makePair('yarns','yarns'),din=receiver.edges
 receiver.nodes[0].p.yarns.external=true
 receiver.midi='n2'
 if(change!=='disconnect')receiver.edges=[]
 set(receiver);rackReset()
 const press=[[224,0,96],[144,60,100]]
 if(pedal)press.push([176,64,127],[128,60,0])
 message(...press)
 const held=()=>{
  const f=frame()
  assert.equal(f.target,'n2');assert.equal(f.midiNote,60)
  assert.equal(f.voices[8],61);assert.equal(f.voices[12],5)
 }
 held()
 if(change==='wake'){set({...receiver,listen:'n1'});render(30)}
 else receiver.edges=change==='connect'?din:[]
 set(receiver)
 render(120)
 assert.ok(render(120).some(v=>Math.abs(v)>1e-4))
 held()
 message(pedal?[176,64,0]:[128,60,0])
 assert.equal(frame().midiNote,-1)
 assert.ok(!frame().voices.slice(12,16).some(Boolean))
}
// Reset All Controllers must release only pedal-held notes. Multi still
// needs the pedal edge even though CC121 returns the pitch wheel to zero.
for(const ch of [0,15])for(const held of [false,true]){
 const p={version:1,nodes:[makeNode('n1','yarns')],edges:[],listen:'n1',midi:'n1'}
 const y=p.nodes[0].p.yarns=makeMulti(0)
 y.external=true;y.parts[0].settings[0]=ch
 audioIO[97]=1
 function take(explicit){
  set(p);rackReset()
  const press=[[224+ch,0,96],[144+ch,60,100],[176+ch,64,127]]
  if(!held)press.push([128+ch,60,0])
  assert.ok(message(...press))
  const reset=[[176+ch,121,0]]
  if(explicit)reset.unshift([176+ch,64,0])
  assert.equal(message(...reset),held)
  const out=render(72)
  assert.equal(out.some(v=>Math.abs(v)>1e-4),held)
  if(held)assert.equal(frame().voices[0],60)
  assert.ok(!message([128+ch,60,0]))
  assert.ok(message([144+ch,67,90]))
  assert.ok(!message([128+ch,67,0]))
  return out
 }
 assert.deepEqual(take(false),take(true))
}
// A Multi reset can occur without changing a DIN route. Restore the
// host stack once, with its wheel and pedal, before the next gesture.
for(const selection of [0,1])for(const ch of [0,15])for(const edit of ['layout','clock','enable','return'])for(const pedal of [false,true]){
 audioIO[291]=selection;audioIO[97]=0
 const p={version:1,nodes:[makeNode('n1','yarns')],edges:[],listen:'n1',midi:'n1'}
 const settings=layout=>{
  const y=p.nodes[0].p.yarns=makeMulti(layout)
  y.external=true;y.parts[0].settings[0]=ch
  return y
 }
 const y=settings(0)
 y.enabled=edit!=='enable'
 set(p);rackReset()
 const press=[[224+ch,0,96],[144+ch,60,100]]
 if(pedal)press.push([176+ch,64,127],[128+ch,60,0])
 message(...press)
 if(edit==='return'){y.enabled=false;set(p);render(60);y.enabled=true}
 if(edit==='enable')y.enabled=true
 if(edit==='clock')y.external=false
 if(edit==='layout')settings(4)
 set(p)
 render(120)
 const sound=render(48)
 const f=frame()
 assert.equal(f.midiNote,60)
 assert.equal(f.voices[0],61)
 assert.equal(f.voices[4],5)
 assert.ok(sound.some(v=>Math.abs(v)>1e-4))
 message(pedal?[176+ch,64,0]:[128+ch,60,0])
 assert.equal(frame().midiNote,-1)
 assert.ok(!frame().voices.slice(4,8).some(Boolean))
 assert.ok(message([144+ch,67,90]))
 assert.ok(!message([128+ch,67,0]))
}
audioIO[291]=1;audioIO[97]=1
console.log('PASS held MIDI across Multi layout, clock and mode changes')
audioIO[97]=1
console.log('PASS host MIDI across DIN changes and Listen suspension')
const full={version:1,nodes:all,edges:all.map((n,i)=>wire('w'+(i+1),n.key,0,all[(i+1)%all.length].key,'pitch',.08)),listen:'n29'}
// The final source before Inflection is a fixed voltage rail. Supplying
// Monitor pitch does not alter that lane. Its first delayed block is zero.
compare(full,['n28','n29'],300)
assert.equal(frame().meters[27].railOnly,true)
assert.equal(frame().meters[27].held,true)
assert.equal(frame().values[26*2],0)
assert.equal(frame().values[27*2],Math.fround(.4))
const parallel={...full,edges:[...full.edges,wire('w30','n27',0,'n29','pitch',.08)]}
compare(parallel,all.map(n=>n.key),300)
assert.equal(frame().meters[27].railOnly,false)
// Listen at the monitor itself and verify that the entire loop wakes.
compare({...full,listen:'n28'},all.map(n=>n.key),300)
compare(full,['n28','n29'],300)
set({...full,listen:'n28'});render(25)
assert.deepEqual(awake(),all.map(n=>n.key))
audioIO[291]=2;set(full);rackReset();render(40)
assert.deepEqual(awake(),['n28','n29'])
set(parallel);render(40)
assert.deepEqual(awake(),all.map(n=>n.key))
const fan={...full,edges:all.slice(0,-1).map((n,i)=>wire('w'+(i+1),n.key,0,'n29','pitch',.04))}
compare(fan,all.map(n=>n.key),300)
assert.equal(frame().meters.every(m=>m.ms===300&&!m.railOnly),true)
console.log('PASS Listen dependencies: 29 active, fixed rail, monitor selection, 29 isolated, feedback, zero amount, DIN, rear ribbon, rewiring and offline restore')
// Compare exact page hits, level changes and a simultaneous change of
// connection against full validation. Empty command lists force a read.
function levelEdits(validate){
 const p=startRack()
 set(p);rackReset()
 const results=[],initial=frame().serial
 for(const [i,volume] of [.5,0,.5,0,.75,1.25,-.1,undefined,.4,.7,.4].entries()){
  const edit={...p,view:i%2?'imprint':'hardware',volume}
  if(i===8)p.edges[0].amount=-.4
  if(validate)edit.actions=[]
  const state=JSON.parse(rackSet(JSON.stringify(edit)))
  assert.equal(state.volume,Math.max(0,Math.min(1,volume??.5)))
  assert.equal(state.view,edit.view)
  assert.equal(state.edges[0].amount,p.edges[0].amount)
  const samples=render(48),display=frame()
  // Two consecutive passes start from different session counters.
  display.serial-=initial
  assert.equal(display.serial,i<8?0:1)
  results.push([state,samples,display])
 }
 return results
}
assert.deepEqual(levelEdits(false),levelEdits(true))
console.log('PASS level edits, page changes and cable polarity with full state, audio and meter comparison')
// Compare the edit shortcut against a distinct, ignored field that
// forces complete validation. Repeated gestures must not be cached.
function gestureEdits(full){
 const base=startRack()
 const p={...base,view:'hardware',active:'n2',zoom:1}
 set(p);rackReset()
 const initial=frame().serial
 const events=[{}, {actions:[{strike:'n2'}]}, {actions:[{strike:'n2'}]},
  {view:'imprint',zoom:1.25,active:'n3'}, {}, {active:'n9',zoom:-1},
  {view:'imprint',actions:[{strike:'n2'}],volume:.32,active:'n3'},
  {actions:[{strike:'n2'}]}, {active:undefined,zoom:undefined}, {}]
 return events.map((event,i)=>{
  const edit={...p,...event}
  if(full)edit.validationPass=i
  const saved=JSON.parse(rackSet(JSON.stringify(edit)))
  assert.equal(saved.zoom,edit.zoom>0?edit.zoom:1)
  assert.equal(saved.active,p.nodes.some(n=>n.key===edit.active)?edit.active:p.listen)
  assert.ok(!('actions' in saved))
  const audio=render(48),display=frame()
  display.serial-=initial
  return [saved,audio,display]
 })
}
assert.deepEqual(gestureEdits(false),gestureEdits(true))
console.log('PASS repeated strikes, selection, zoom and page changes with full state, audio and meter comparison')
