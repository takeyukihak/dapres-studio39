// Instrument plate controls. Hole numbers refer directly to the unmodified
// CAD stencil, including internal fixing holes and the MIDI DIN cutouts.
import {peakGestureBinding,peakTable as families,peakNames as familyNames} from './peaks-gestures.js'
import {peaksDefaults,peaksFunctions} from './peaks.js'
import {stagePatch} from './stages.js'
import {streamsLabels,streamsNames,streamsPair} from './streams.js'

const roman=['I','II','III','IV']
const holes=(...ids)=>ids.map(i=>[i,'screw',null,'Mount'])
const tap=(slot,kind,i,name)=>[slot,kind,'flow'+i,name]
const input=(i,name)=>[i,'in',null,name]
const output=(i,name)=>[i,'out',null,name]
const led=(i,name,size=8)=>[i,'led',null,name,{size}]
const fixed=(i,style,name,detail,size)=>[i,style,null,name,{detail,...(size?{size}:{})}]
const row=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const select=(i,target,name,size=15,detail)=>[i,'button',target,name,{size,detail}]
const ordered=entries=>entries.sort((a,b)=>Number(a[0])-Number(b[0]))

export const control={
 peaks:ordered([
  ...holes(0,18),select(1,'peakLayout','Split'),led(3,'Split indicator'),
  select(4,'peakFn','Function'),...['Envelope','LFO','Tap','Drums'].map((n,i)=>led([5,6,8,9][i],n)),
  ...[2,7,11,13].map((h,i)=>[h,'knob','peakPot'+i,'Parameter '+(i+1),{size:42}]),
  select(10,'peakGate0','Trigger 1',23),select(14,'peakGate1','Trigger 2',23),
  tap(12,'in',2,'Trigger 1'),tap(15,'in',3,'Trigger 2'),tap(16,'out',0,'Out 1'),tap(17,'out',1,'Out 2')
 ]),
 grids:ordered([
  ...holes(0,1,27,28),
  input(2,'Clock'),[3,'knob','bpm','Tempo'],input(5,'Reset'),select(6,'tap','Tap tempo',23),
  input(8,'Map X'),[9,'knob','gridCoord0','Map X'],input(14,'Map Y'),[15,'knob','gridCoord1','Map Y'],
  input(22,'Chaos'),[23,'knob','gridCoord2','Chaos / swing'],
  ...['Kick','Snare','Hat'].flatMap((name,k)=>[
   [4+3*k,'knob','density'+k,name+' fill'],led(11+k,name),
   input(16+k,name+' fill'),[19+k,'out','avr'+k,name+' trigger'],[24+k,'out','avr'+(3+k),name+' aux']
  ])
 ]),
 branches:ordered([
  ...holes(0,15),
  ...[1,8].flatMap((h,i)=>[
   select(h,'toggle'+i,'Mode '+roman[i],14),
   [h+1,'knob','v'+i,'Probability '+roman[i],{size:36}],
   input(h+2,'Gate '+roman[i]),input(h+3,'Probability '+roman[i]),
   [h+4,'out','avr'+i,roman[i]+' A'],led(h+5,'Decision '+roman[i]),[h+6,'out','avr'+(i+2),roman[i]+' B']
  ])
 ]),
 edges:ordered([
  ...holes(0,1,38,39),
  ...[2,9,16,23].flatMap((h,k)=>{
   const name=roman[k],v=k===3
   return [input(h,'Gate '+name),input(h+1,'V/oct '+name),input(h+2,'Mod '+name),
    [h+3,'knob','e'+(v?15:4*k),'Frequency '+name,{size:33}],
    [h+(v?4:5),'out','avr'+k,'Out '+name],[h+(v?5:6),'knob','v'+k,'Level '+name,{size:33}],
    led(29+k,'Wave '+name),
    select(33+k,v?'mode':'e'+(4*k+1),'Waveform '+name)]
  }),
  [6,'switch','e12','Hard sync',{detail:'Oscillator I resets oscillator II.'}],
  ...[13,20].map((h,k)=>[h,'switch','e'+(16+k),'XOR I + '+roman[k+1],
   {detail:'Combine the two pulse waves. The result is high while exactly one input is high.'}]),
  [37,'out','avr4','Mix']
 ]),
 stages:ordered([
  ...holes(0,1,10,13,52,53),
  ...row(6,k=>[
   [2+k,'trim','shape'+k,'Shape / time '+(k+1),{size:24}],
   led([8,9,11,12,14,15][k],'Type '+(k+1)),
   select(16+k,'kind'+k,'Type '+(k+1)),
   [22+k,'slider','stage'+k,'Time / level '+(k+1)],
   [28+k,'in','e'+(8+k),'CV '+(k+1)],[34+k,'in','e'+(1+k),'Gate '+(k+1)],
   led(40+k,'Activity '+(k+1)),[46+k,'out','segment'+k,'Out '+(k+1)]
  ]).flat()
 ]),
 frames:ordered([
  ...holes(0,1,29,30),
  ...roman.flatMap((name,k)=>[
   [2+k,'knob','frameGain'+k,'Gain '+name],led(6+k,'Level '+name),
   tap(18+k,'in',6+k,'In '+name),tap(24+k,'out',k,'Out '+name)
  ]),
  led(10,'Frame colour',12),select(11,'frameAdd','Add',27),led(12,'Edit',12),
  [13,'big','framePosition','Frame',{size:41}],
  [14,'knob','frameMod','Modulation',{detail:'Frame CV depth. Studio 15 timing uses Orbit depth.'}],
  select(15,'frameDel','Delete',27),
  [16,'switch','e12','All normal',{detail:'Select the voltage at an open All jack. Studio uses a unity sum.'}],
  tap(17,'in',10,'All'),tap(22,'in',11,'Frame'),tap(23,'out',5,'Mix'),tap(28,'out',4,'Frame step')
 ]),
 streams:ordered([
  ...holes(0,1,29,30),
  ...[0,1].flatMap(k=>[
   select(2+k,'streamFn'+k,'Function '+roman[k]),
   [4+k,'knob','stream'+(2*k),'Shape '+roman[k]],
   [14+k,'knob','stream'+(2*k+1),'Mod '+roman[k]],
   ...['Envelope','Vactrol','Follower','Compressor'].map((name,i)=>led(6+k+2*i,name+' '+roman[k])),
   [17+3*k,'trim','e'+(3+k),'Response '+roman[k]],
   [18+k,'knob','e'+(5+k),'Level mod '+roman[k]],
   tap(21+3*k,'in',4+k,'Excite '+roman[k]),tap(22+k,'in',2+k,'In '+roman[k]),
   tap(25+3*k,'in',6+k,'Level '+roman[k]),tap(26+k,'out',k,'Out '+roman[k])
  ]),
  select(16,'e7','Meter')
 ]),
 yarns:[
  ...holes(0,1),...row(4,k=>[[2,3,5,6][k],'screw',null,'Display mount',{size:5}]),
  [[48.8,77.9,67,54],'screen',null,'Display'],
  [4,'knob','e0','Edit',{step:1,detail:'Select the tuning system. Other parameters are in Panel.'}],
  fixed(7,'button','Record','Accord uses four tuning voices. Select MIDI / CV in Studio to record a phrase.',27),
  select(8,'play','Start / stop',27),select(9,'tap','Tap tempo',27),
  ...holes(10,18,26),
  [14,'in',null,'MIDI in',{size:47}],[22,'out',null,'MIDI out',{size:47}],
  ...roman.flatMap((name,k)=>[
   led(11+4*k,'Voice '+name),output(12+4*k,'CV '+name),output(13+4*k,'Gate / trig '+name)
  ]),
  ...holes(27,28)
 ]
}

// An absent binding means that the current function does not use the part.
// Keep reads side-effect free so opening a plate never changes a patch.
const unit=(read,write,detail)=>({min:0,max:1,step:.001,read,write,detail})
const position=(v,i,detail)=>unit(()=>v[i],x=>{v[i]=x},detail)
const choice=(items,read,write,detail)=>({
 min:0,max:items.length-1,step:1,read,write,detail,format:v=>items[v]
})

function stageBinding(p,key,k){
 // Ask the canonical adapter for the mode defaults if the user has not yet
 // opened the segment editor. Don't commit that state until the first edit.
 const temp={...p}
 if(!temp.stages||temp.stages.mode!==p.mode)
  stagePatch({mem:new Float32Array(20),inputPtr:0,beat:0},temp)
 const st=temp.stages
 if(!p.extras[0]&&k>=st.n)return null
 const r=st.rows[k]
 const set=(i,v)=>{p.stages=st;r[i]=v}
 if(p.extras[0]===2&&key.startsWith('kind'))return choice(
  ['Sine','Triangle','Square · 2','Square · 3','Saw','Pulse 75%','Pulse 90% · 6','Pulse 90% · 7'],
  ()=>r[0]&7,v=>set(0,(r[0]&24)|v),'Ouroboros waveform')
 if(key.startsWith('kind'))return choice(['Ramp','Step','Hold','Alt'],()=>r[0]&3,
  v=>set(0,(r[0]&~3)|v),'Loop and gate grouping remain as set in Panel.')
 const shape=key.startsWith('shape')
 const env=!p.mode&&st.n===5&&[8,0,0,6,0].every((x,i)=>x===st.rows[i][0])
 const seq=st.n>=3&&(st.rows[0][0]&3)!==1&&!(st.rows[0][0]&4)&&
  st.rows.slice(1,st.n).every(a=>(a[0]&27)===1)
 if(p.extras[0]===2&&!k)return position(p.v,+shape,'First oscillator')
 if(p.extras[0]===2||k>=st.n)return unit(()=>r[shape?2:1],v=>set(shape?2:1,v),'Segment '+(k+1))
 if(st.n===1)return position(p.v,+shape,'Single segment, before CV modulation.')
 if(!shape&&env&&k!==2)return position(p.v,[0,1,null,2,3][k],'Envelope')
 if(seq&&!k){
  if(!shape)return position(p.v,0,r[2]>=6/7?'Address':'Reset above 80%.')
  return choice(['Forward','Reverse','Pendulum','Alternate','Random','No repeats','Address'],
   ()=>Math.min(6,Math.floor(7*r[2])),v=>set(2,(v+.5)/7),'Sequence direction')
 }
 const slot=shape?2:1
 return unit(()=>r[slot],v=>set(slot,v),'Segment '+(k+1)+' before global trims.')
}

import {frameGestureBinding} from './frames-gestures.js'
function frameBinding(p,key,k){
 const gesture=frameGestureBinding(p,key)
 if(gesture!==undefined)return gesture
 if(key==='framePosition'){
  if(p.mode===4||p.mode===2&&!p.extras[10])return null
  return position(p.v,0,p.mode===3?'Poly LFO rate':p.mode===2?'Frame CV':'Keyframe position')
 }
 if(key==='frameMod'&&p.extras[15]&&p.mode!==4)return {min:-1,max:1,step:.001,read:()=>p.extras[13],write:v=>{p.extras[13]=v},format:v=>Math.round(v*100)+'%'}
 if(key==='frameMod')return p.mode===0?position(p.v,1,'Orbit depth'):null
 if(key.startsWith('frameGain')){
  if(p.mode===4)return position(p.v,k,'Direct gain')
  if(p.mode===3)return position(k<2?p.v:p.extras,[1,2,8,9][k],
   ['Shape','Shape spread','Phase / rate spread','Coupling'][k])
 }
 if(p.mode>=3||!p.keys?.length)return null
 // Keyframes remain strictly sorted, with at least two members, matching
 // the Studio editor. New frames are interpolated between their neighbours.
 const t=p.v[0],keys=p.keys
 let a=keys.findIndex(r=>r[0]>=t)
 if(a<0)a=keys.length
 const l=keys[a-1],r=keys[a]
 const n=!l?a:!r||t-l[0]<=r[0]-t?a-1:a
 const nearest=keys[n]
 if(key==='frameAdd'){
  if(keys.length>=64||Math.abs(nearest[0]-t)<.0001)return null
  return choice(['Add','Add'],()=>0,v=>{
   if(!v||keys!==p.keys)return
   const next=[t,...row(4,j=>!l?r[j+1]:!r?l[j+1]:
    l[j+1]+(r[j+1]-l[j+1])*(t-l[0])/(r[0]-l[0]))]
   p.keys=[...keys.slice(0,a),next,...keys.slice(a)]
  },'Insert at the Frame knob position.')
 }
 if(key==='frameDel'){
  if(keys.length<=2)return null
  return choice(['Delete','Delete'],()=>0,v=>{
   if(v&&keys===p.keys)p.keys=keys.filter((_,i)=>i!==n)
  },'Remove nearest keyframe '+(n+1)+'.')
 }
 if(!key.startsWith('frameGain'))return null
 return unit(()=>p.keys[n][k+1],v=>{
  // Instrument uses identity to decide when to rebuild the WASM bank.
  p.keys=p.keys.map((r,i)=>i===n?r.map((x,j)=>j===k+1?v:x):r)
 },'Edit keyframe '+(n+1)+' at '+Math.round(nearest[0]*100)+'%.')
}

// Peaks' original function pairs and half-control mode, from peaks/ui.cc.
const held=new WeakMap()
function peakBinding(p,key,k){
 const on=p.peaks?.enabled
 const state=on?p.peaks:peaksDefaults(p)
 const ch=state.channels
 const layout=on?(ch.every(a=>a.half)?1:[2,3,4].includes(state.plate)?state.plate:3):0
 if(key==='peakLayout')return choice(['Studio','Split','Twin','Edit A','Edit B'],()=>layout,v=>{
  if(!v){p.peaks={...state,enabled:false};return}
  const pots=layout===1?[...ch[0].values.slice(0,2),...ch[1].values.slice(0,2)]:
    layout?ch[layout===4?1:0].values.slice():p.v.slice(0,4)
  for(let j=0;j<2;j++){
   ch[j].half=+(v===1)
   if(v===1)ch[j].values.splice(0,2,...pots.slice(2*j,2*j+2))
   if(v===2)ch[j].values=pots.slice()
  }
  p.peaks={...state,enabled:true,plate:v}
 },'Cycle between two knobs per channel, shared knobs and individual editing.')
 if(key.startsWith('peakGate')){
  return {...choice(['Released','Pressed'],()=>+(p.peaks?.enabled&&p.peaks.channels[k].manual===1||false),v=>{
   let h=held.get(p)
   if(v){
    if(!h){
     h={old:on?null:p.peaks,temp:!on,active:[false,false],manual:ch.map(c=>c.manual)}
     held.set(p,h)
    }
    h.active[k]=true
    if(!p.peaks?.enabled)p.peaks=state
    p.peaks.channels[k].manual=1
   }else if(h){
    h.active[k]=false
    if(p.peaks?.enabled)p.peaks.channels[k].manual=h.manual[k]
    if(!h.active.some(Boolean)){
     if(h.temp)p.peaks=h.old
     held.delete(p)
    }
   }
  },'Manual gate, held while pressed.'),momentary:true}
 }
 const voice=layout===4?1:0
 if(key==='peakFn'){
  const active=families.findIndex(a=>a[voice]===ch[voice].fn)
  return choice(familyNames,()=>Math.max(0,active),v=>{
   for(let j=0;j<2;j++)if(layout<3||j===voice)ch[j].fn=families[v][j]
   if(!layout){
    for(const c of ch)c.values=p.v.slice(0,4)
   }
   p.peaks={...state,enabled:true,plate:layout||2}
  },layout<3?'Function pair for both processors.':'Function for channel '+(voice?'B':'A'))
 }
 if(!key.startsWith('peakPot'))return null
 if(!layout)return (3+(p.mode+(k>>1))%4)===5?null:position(p.v,k,['Tune A','Colour A','Tune B','Colour B'][k])
 const j=layout===1?k>>1:voice,knob=layout===1?k%2:k
 const labels=peaksFunctions[ch[j].fn][ch[j].half?2:1]
 if(!labels||!labels.split(',')[knob])return null
 return unit(()=>ch[j].values[knob],v=>{
  ch[j].values[knob]=v
  if(layout===2)ch[1-j].values[knob]=v
 },peaksFunctions[ch[j].fn][0]+' · '+labels.split(',')[knob])
}

export function specialBind(p,key){
 if(typeof key!=='string')return null
 const k=Number(key.at(-1))
 if(p.id==='peaks'&&key.startsWith('peak'))return peakGestureBinding(p,key)||peakBinding(p,key,k)
 if(p.id==='stages'&&/^(stage|shape|kind)[0-5]$/.test(key))return stageBinding(p,key,k)
 if(p.id==='frames'&&key.startsWith('frame'))return frameBinding(p,key,k)
 if(p.id==='grids'&&/^gridCoord[0-2]$/.test(key)){
  const detail=p.mode?['Kick length','Snare length','Hat length'][k]:['Map X','Map Y',p.extras[10]?'Swing':'Chaos'][k]
  if(p.mode&&p.extras[4])return {
   min:1,max:32,step:1,read:()=>p.extras[5+k],write:v=>{p.extras[5+k]=v},detail,format:v=>v+' steps'
  }
  return position(p.v,[0,1,3][k],detail)
 }
 if(p.id==='grids'&&/^density[0-2]$/.test(key))return unit(()=>p.extras[0]?p.extras[1+k]:p.v[2],v=>{
  if(!p.extras[0]){
   p.extras[0]=1
   for(let i=1;i<=3;i++)p.extras[i]=p.v[2]
  }
  p.extras[k+1]=v
 },'Editing this fill switches the three drum voices to individual density.')
 if(p.id==='branches'&&/^toggle[01]$/.test(key))return choice(['Direct','Toggle'],
  ()=>(p.mode>>k)&1,v=>{p.mode=(p.mode&~(1<<k))|(v<<k)},'Tap for Toggle. Hold 800 ms for Latch. Panel shows both latch states.')
 if(p.id==='streams'&&/^streamFn[01]$/.test(key))return choice(streamsNames,()=>streamsPair(p)[k],v=>{
  const pair=streamsPair(p)
  p.extras[1]=pair[0];p.extras[2]=pair[1];p.extras[0]=1;p.extras[1+k]=v
 },'Link or split by pressing both buttons, leader first, or use Shift + Space on the leader. Hold 1 s to change banks. Meter restores levels.')
 if(p.id==='streams'&&/^stream[0-3]$/.test(key)){
  const i=!p.extras[0]&&p.mode<4?[2,0,3,1][k]:k
  return position(p.v,i,streamsLabels(p.mode,p.extras)[i])
 }
 return null
}
