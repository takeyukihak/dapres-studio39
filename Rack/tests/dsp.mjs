// SPDX-License-Identifier: AGPL-3.0-only
// Run after bundling core/render.js in IIFE format. No audio device required.
import "./scaler.mjs"
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {makeNode, wire, startRack, rows, readRack} from '../web/studio/rack-state.js'
globalThis.audioIO=new Float32Array(99+3*64+1)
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
// Navigation on an unplayed graph has no audio history to retire.
assert.ok(rackIdle())
set(init)  // Normalize the host state including its page and defaults.
assert.deepEqual(JSON.parse(rackReset()),init)
for(const view of ['hardware','imprint','hardware','imprint']){
 const raw=JSON.stringify({...init,view,volume:.41})
 assert.equal(JSON.parse(rackSet(raw)).view,view)
 assert.ok(rackIdle())
 assert.equal(JSON.parse(rackReset()).view,view)
 assert.ok(rackIdle())
}
rackSet(JSON.stringify({...init,actions:[{strike:init.listen}]}))
assert.equal(rackIdle(),false)
rackReset()
assert.equal(run(3),0)
set(patch('plaits'))
assert.equal(rackIdle(),false)
rackReset()
assert.ok(rackIdle())
audioIO[97]=1;run(1)
set({...patch('plaits'),view:'imprint'})
assert.equal(rackIdle(),false)
set(init);rackReset()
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
// Pitch follows the selected key's channel, including its release.
set(live)
function phrase(...steps){
 rackReset()
 const samples=new Float32Array(steps.length*8*96)
 steps.forEach((events,i)=>run(8,events,samples.subarray(i*8*96)))
 assert.ok(samples.some(x=>Math.abs(x)>1e-7))
 return samples
}
{
 const on=[144,60,111],off=[128,60,0],up=[224,0,96],center=[224,0,64]
 const pedal=[176,64,127],lift=[176,64,0],reset=[176,121,0]
 const other=[159,67,104],release=[143,67,0],down=[239,0,32],clear=[191,121,0]
 const straight=phrase([on])
 assert.deepEqual(phrase([up],[on]),phrase([],[[144,61,111]]))
 assert.notDeepEqual(phrase([on,up]),straight)
 assert.deepEqual(phrase([on]),straight)
 assert.deepEqual(phrase([down],[on],[down]),phrase([],[on],[]))
 assert.deepEqual(phrase([on],[off],[down]),phrase([on],[off],[]))
 assert.deepEqual(phrase([on,up],[pedal,off],[down],[lift]),phrase([on,up],[pedal,off],[],[lift]))
 // The earlier key must regain its own pitch when the later key lifts.
 assert.deepEqual(phrase([on,up],[other,down],[release]),phrase([on,up],[other,down],[release,up]))
 assert.deepEqual(phrase([on],[other,down],[],[release,up]),phrase([on],[other,down],[up],[release]))
 // CC121 centres the wheel and releases only pedal-held notes on that channel.
 assert.deepEqual(phrase([on,up],[center]),phrase([on,up],[reset]))
 assert.equal(frame().midiNote,60)
 const two=[pedal,[144,67,104],[128,67,0]]
 assert.deepEqual(phrase([on,up],two,[center,lift]),phrase([on,up],two,[reset]))
 assert.equal(frame().midiNote,60)
 assert.deepEqual(phrase([on,up],[pedal,off],[center,lift]),phrase([on,up],[pedal,off],[reset]))
 assert.equal(frame().midiNote,-1)
 run(1200);assert.equal(run(8),0)
 assert.deepEqual(phrase([on,up],[pedal,off],[]),phrase([on,up],[pedal,off],[clear]))
 assert.equal(frame().midiNote,60)
 const held=[other,down,[191,64,127],release]
 assert.deepEqual(phrase([on,up],held,[[191,64,0],up]),phrase([on,up],held,[clear]))
 assert.equal(frame().midiNote,60)
}
// A later channel's mute must not cancel a complete tap in this step.
{
 const on=[144,60,111],off=[128,60,0],other=[159,67,78],release=[143,67,0]
 const mute=[191,120,0],pedal=[191,64,127],lift=[191,64,0]
 const tap=phrase([on,off])
 // Cancelling a second channel must leave the current gate and release intact.
 for(const id of ['plaits','braids','edges','tides','tides2','inflection','elements']){
  set(patch(id))
  for(const cc of [120,123]){
   const stop=[191,cc,0],held=[[176,64,127],off]
   assert.deepEqual(phrase([on],[],[off],[other,stop]),phrase([on],[],[off],[]))
   assert.deepEqual(phrase([on],[],[other,stop]),phrase([on],[],[]))
   assert.deepEqual(phrase([on],[],held,[other,stop]),phrase([on],[],held,[]))
   assert.deepEqual(phrase([on],[other,stop,other]),phrase([on],[stop,other]))
  }
 }
 set(live)
 // Releasing an older key last must not replace a completed attack.
 const quiet=[144,52,1],end=[128,52,0]
 assert.deepEqual(phrase([quiet,on,off,end]),tap)
 assert.deepEqual(phrase([quiet],[on,off,end]),phrase([quiet],[end,on,off]))
 assert.deepEqual(phrase([quiet,on,off,[176,64,127],end,[176,64,0]]),tap)
 assert.deepEqual(phrase([[144,60,1],[159,60,111],[143,60,0],off]),tap)
 for(const cc of [120,123])assert.deepEqual(phrase([quiet,on,off,other,[191,cc,0],end]),tap)
 assert.equal(frame().midiNote,-1)
 assert.deepEqual(phrase([on,off,other,mute]),tap)
 // A muted note must not restart the output ramp on a ringing voice.
 assert.deepEqual(phrase([on],[],[off],[],[on,off,other,mute]),phrase([on],[],[off],[],[on,off]))
 assert.deepEqual(phrase([on,off,other,[191,123,0]]),tap)
 assert.deepEqual(phrase([other,pedal,release],[on,off,lift]),phrase([other,pedal,release],[lift,on,off]))
 rackReset()
 assert.equal(run(16,[on,off,other,mute,[176,120,0]]),0)
}
// A complete gesture on a second key gets one render step before
// returning to the held key. Compare its attack and the following 15 ms.
// Test both the ordinary packet and a recovery packet with 65 messages.
{
 function passage(first,hit,after,packed,key){
  rackReset()
  const samples=new Float32Array(24*96)
  run(8,first,samples)
  if(packed){
   const pad=Array(65-hit.length).fill([208,0,0])
   audioIO[98]=16;audioIO[99]=(65<<8)|176
   audioIO.set(pad.concat(hit).map(([s,a,b])=>(s<<16)|(a<<8)|b),147)
   rackRender()
   samples.set(audioIO.subarray(0,96),8*96)
  }else run(1,hit,samples.subarray(8*96))
  run(15,after,samples.subarray(9*96))
  assert.equal(frame().midiNote,key)
  assert.ok(samples.every(Number.isFinite)&&samples.some(x=>Math.abs(x)>1e-7))
  return samples
 }
 for(const id of ['plaits','braids','edges','tides','tides2','inflection','elements']){
  set(patch(id))
  for(const ch of [0,15])for(const packed of [false,true]){
   const held=[144+ch,60,39]
   for(const style of ['same','other','pedal'])for(const zero of [false,true]){
    const j=style==='same'?ch:15-ch
    const first=[held,[224+j,0,96]]
    if(style==='pedal')first.push([176+ch,64,127],[128+ch,60,0])
    const on=[144+j,67,118],off=[(zero?144:128)+j,67,0]
    assert.deepEqual(passage(first,[on,off],[],packed,60),passage(first,[on],[off],packed,60))
   }
   for(const cc of [120,123]){
    const on=[144+ch,72,85],mute=[176+ch,cc,0]
    assert.deepEqual(passage([held],[on,mute],[],packed,-1),passage([held],[mute],[],packed,-1))
   }
  }
 }
 set(live)
}
// A sleeping source keeps panel strikes but must not play a key sent
// to its former MIDI target. Compare the entire first 80 ms on return.
{
 audioIO[291]=1;audioIO[97]=1;audioIO[96]=120
 const on=[144,65,111],off=[128,65,0],pedal=[176,64,127],lift=[176,64,0]
 const same=(a,b,msg)=>assert.ok(a.every((x,j)=>Object.is(x,b[j])),msg)
 const actions=[{strike:'n1'}]
 for(const id of ['rings','braids','elements','inflection','peaks','ears','plaits','edges','tides','tides2']){
  const p={...patch(id,'plaits'),listen:'n1',midi:'n1'}
  const away={...p,listen:'n2'}
  function wake({asleep=[],before=[],at=[],move=false,strike,warm=72}={}){
   set(warm?p:away);rackReset()
   if(warm){run(warm);set(away)}
   if(strike==='prior')set({...away,actions})
   run(8)
   assert.ok(frame().meters[0].sleeping)
   run(13,asleep)
   if(strike==='asleep')set({...away,actions})
   run(2);run(4,before)
   if(strike==='late')set({...away,actions})
   run(4)
   assert.equal(frame().meters[0].ms,warm)
   if(strike==='separate')set(p)
   set({...p,midi:move?'n2':'n1',actions:strike==='at'||strike==='separate'?actions:undefined})
   const samples=new Float32Array(80*96)
   run(80,at,samples)
   assert.equal(frame().meters[0].ms,warm+80)
   return samples
  }
  const plain=wake({move:true}),hit=wake({move:true,strike:'at'})
  if(!['plaits','edges','tides','tides2'].includes(id))assert.notDeepEqual(hit,plain,id+' strike reference')
  same(wake({move:true,asleep:[on]}),plain,id+' target changed')
  same(wake({move:true,asleep:[on],strike:'asleep',before:[off]}),hit,id+' panel strike')
  const held=wake({at:[on]}),up=wake({asleep:[on],before:[off]})
  assert.notDeepEqual(held,up,id+' key reference')
  same(wake({asleep:[on]}),held,id+' held key')
  same(wake({asleep:[on,pedal,off]}),held,id+' held by pedal')
  same(wake({asleep:[on],at:[off]}),up,id+' release on return')
  same(wake({asleep:[on,pedal,off],at:[lift]}),up,id+' pedal release on return')
  if(['braids','inflection','plaits','edges','tides','tides2'].includes(id)){
   // An unrendered panel strike must survive the release of a MIDI key.
   const press={asleep:[on],strike:'asleep'}
   const panel=wake({asleep:[on],before:[off],strike:'late'})
   assert.ok(panel.some(x=>Math.abs(x)>.001),id+' panel reference')
   assert.ok(up.every(x=>!x),id+' closed gate')
   same(wake({...press,before:[off]}),panel,id+' strike before release')
   same(wake({...press,at:[off]}),panel,id+' strike before release on return')
   same(wake(press),held,id+' strike with held key')
   same(wake({...press,before:[pedal,off]}),held,id+' strike with pedal')
   same(wake({...press,before:[[176,120,0]]}),up,id+' panic')
   same(wake({strike:'prior',asleep:[on],before:[off]}),panel,id+' strike before first key')
   const first={...press,warm:0},hit=wake({warm:0,strike:'at'})
   assert.ok(hit.some(x=>Math.abs(x)>.001),id+' initial strike reference')
   same(wake({...first,before:[off]}),hit,id+' initial strike before release')
   same(wake({...first,strike:'prior',before:[off]}),hit,id+' initial strike before key')
   same(wake({...first,at:[off]}),hit,id+' initial release on return')
   same(wake({...first,before:[pedal,off,[176,121,0]]}),hit,id+' initial pedal reset')
   same(wake({...first,before:[[191,120,0],off]}),hit,id+' other channel panic')
   same(wake({...first,before:[[176,120,0]]}),up,id+' initial panic')
   same(wake({...first,before:[pedal,off]}),wake({warm:0,at:[on]}),id+' initial sustain')
   // A panel strike delivered with Listen or immediately after it
   // precedes the same first audible block. An active key still wins.
   for(const warm of [0,72]){
    const resume={warm,asleep:[on],strike:'at'},reference=warm?panel:hit
    same(wake({...resume,at:[off]}),reference,id+' strike at Listen')
    same(wake({...resume,strike:'separate',at:[off]}),reference,id+' strike after Listen')
    same(wake({...resume,before:[pedal,off],at:[lift]}),reference,id+' strike and pedal lift')
    same(wake({...resume,before:[pedal,off],at:[[176,121,0]]}),reference,id+' strike and pedal reset')
    same(wake({...resume,at:[[191,120,0],off]}),reference,id+' strike and other channel mute')
    same(wake({...resume,at:[[176,123,0]]}),reference,id+' strike and all notes off')
    same(wake({...resume,at:[[176,120,0]]}),up,id+' strike cancelled by panic')
    same(wake({...resume,at:[pedal,off]}),wake({warm,at:[on]}),id+' strike and held pedal')
   }
  }
 }
 audioIO[291]=0;audioIO[97]=0;audioIO[96]=0
}
// A silent strum cable prevents the automatic startup strike. The first
// Listen block must distinguish a held key from an old target's key.
{
 audioIO[291]=1;audioIO[96]=120
 const on=[144,65,111],off=[128,65,0],pedal=[176,64,127],lift=[176,64,0]
 const actions=[{strike:'n2'}]
 for(const start of [false,true]){
  // Keep the source clock running even when the host starts on return.
  function first({sleep=[],release=[],at=[],move=true,panel='',plugged=true}={}){
   audioIO[97]=start?0:1
   const p={...startRack(),listen:'n1',midi:'n2',running:start}
   if(plugged)p.edges.find(e=>e.id==='w2').amount=0
   else p.edges=p.edges.filter(e=>e.id!=='w2')
   set(p);rackReset();run(8)
   if(panel==='before')set({...p,actions})
   run(1,sleep)
   if(panel==='during')set({...p,actions})
   run(1);run(5,release)
   const meter=frame().meters[1]
   assert.ok(meter.sleeping&&meter.ms===0)
   set({...p,listen:'n2',midi:move?'n1':'n2',actions:panel==='at'?actions:undefined})
   audioIO[97]=1
   const audio=new Float32Array(80*96)
   run(80,at,audio)
   assert.equal(frame().meters[1].ms,80)
   return audio
  }
  const same=(a,b,msg)=>assert.ok(a.every((x,i)=>Object.is(x,b[i])),msg)
  const silent=first(),hit=first({panel:'at'}),held=first({move:false,at:[on]})
  assert.ok(!silent.some(Boolean)&&hit.some(Boolean)&&held.some(Boolean))
  same(first({sleep:[on]}),silent,'Unplayed source received an old key')
  same(first({move:false,sleep:[on]}),held,'First held note lost')
  same(first({move:false,sleep:[on,pedal,off]}),held,'First sustained key lost')
  same(first({move:false,sleep:[on],at:[off]}),silent,'First release caused attack')
  same(first({move:false,sleep:[on,pedal,off],at:[lift]}),silent,'First pedal release caused attack')
  for(const panel of ['before','during'])
   same(first({panel,sleep:[on],release:[off]}),hit,'First panel strike lost')
  assert.ok(first({plugged:false}).some(Boolean),'Missing natural startup')
  if(!start)assert.ok(!first({plugged:false,move:false,sleep:[on],release:[off]}).some(Boolean),'Released key retriggered startup')
 }
 audioIO[291]=0;audioIO[97]=0;audioIO[96]=0
}
// A cancelled note must not strum a connected resonator. Keep the
// independent panel event, ordinary taps and notes after the reset.
{
 audioIO[291]=1;audioIO[97]=1;audioIO[96]=120
 const p={...startRack(),listen:'n2',midi:'n2'}
 p.edges.find(e=>e.id==='w2').amount=0
 const on=[144,65,111],off=[128,65,0],other=[159,72,81]
 for(const warm of [0,72]){
  function play(events=[],prior=[],panel=false){
   set(p);rackReset()
   if(warm)run(warm,prior)
   if(panel)set({...p,actions:[{strike:'n2'}]})
   const out=new Float32Array(80*96)
   run(80,events,out)
   return out
  }
  const silent=play(),held=play([on]),tap=play([on,off])
  assert.ok(!silent.some(Boolean)&&held.some(Boolean)&&tap.some(Boolean))
  for(const cc of [120,123]){
   const stop=[176,cc,0],mute=[191,cc,0],panel=play([stop],[],true)
   assert.ok(panel.some(Boolean))
   assert.deepEqual(play([on,stop]),silent,'Cancelled strum')
   assert.deepEqual(play([on,stop],[],true),panel,'Independent strike')
   assert.deepEqual(play([on,stop,on]),play([stop,on]),'Strum after reset')
   assert.deepEqual(play([on,off,other,mute]),tap,'Tap on another channel')
   if(warm){
    assert.deepEqual(play([other,mute],[on]),play([],[on]),'Held key retrigger')
    assert.deepEqual(play([other,mute],[on,off]),play([],[on,off]),'Release retrigger')
    assert.deepEqual(play([on,stop],[on]),play([stop],[on]),'Same-channel retrigger')
   }
  }
 }
 audioIO[291]=0;audioIO[97]=0;audioIO[96]=0
}
console.log('PASS',JSON.stringify(report))
