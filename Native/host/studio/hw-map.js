import {gridBinding} from './grid-settings.js'
import {beadsFeed,assignDial} from './beads-media.js'
import {modelSwitch,plaitsLayers,plaitsControl,plaitsPanelName} from './plaits-front.js'
import {plaitsDisplay} from './plaits-panel.js'
import {frontPanel} from './marbles-panel.js'
import {elementsDisplay} from './elements-panel.js'
import {braidsDisplay} from './braids-panel.js'
import {cloudsDisplay} from './clouds-panel.js'
import {lengthOf,setLength} from './marbles-length.js'
// CAD indices, control identity and scaling. Both views use the same model.
import {geometry} from './hw-geometry.js'
import {control,specialBind} from './hw-control.js'
import {voices} from './hw-voices.js'
import {analog,analogFace} from './hw-analog.js'
import {inputs,models} from './circuits.js'
import {catalog} from './catalog.js'
import {specs} from './panel.js'
import {ringNames} from './ring-panel.js'
import {stepResonator} from './ring-voices.js'
const led=(n,k,l)=>[n,'led',k,l]
const port=(n,t,k,l)=>[n,t,k,l]
const rings=[
 [2,'button','e0','Polyphony'],led(3,'e0','Voices'),led(4,'mode','Model'),[5,'button','mode','Resonator',{detail:'Tap for Modal, Sympathetic, String or Slack. Blue marks Slack. Select other modes from the engine list.'}],
 [6,'big','frequency','Frequency',{min:12,max:72,detail:'Five octaves. Higher MIDI notes display at the top stop.'}],[7,'big','v0','Structure'],
 [8,'knob','v1','Brightness'],[9,'knob','v2','Damping'],[10,'knob','v3','Position'],
 ...ringNames.flatMap((n,i)=>[[11+i,'trim','amt'+i,n+' CV depth'],port(16+i,'in','cv'+i,n+' CV')]),
 [21,'in','strike','Strum'],port(22,'in',null,'V/oct'),[23,'in','load','Audio input'],port(24,'out','listen0','Odd'),port(25,'out','listen1','Even')
]
const lanes=['T1','T2','T3','Y','X1','X2','X3']
const marbles=[
 [2,'button','e3','T memory'],[3,'button','e12','X memory'],[4,'knob','v2','Déjà vu'],
 led(5,'e0','T model'),led(6,'e9','X link'),[7,'big','bpm','Rate'],[8,'big','v1','Spread'],
 [9,'button','e0','T model'],[10,'button','e9','X distribution'],[11,'knob','length','Length'],
 led(12,'e10','Clock range'),led(13,'e8','Voltage range'),[14,'knob','v0','T bias'],[15,'knob','e1','X bias'],
 [16,'button','e10','Clock range'],[17,'button','e8','Voltage range'],[18,'button','e13','External processing'],
 [19,'knob','e7','Jitter'],[20,'knob','e2','Steps'],led(21,'e13','External processing'),
 [22,'in','clockT','T clock'],[23,'in','clockX','X clock'],
 ...['T bias','Rate','Jitter','Déjà vu','Steps','Spread','X bias'].map((n,i)=>port(24+i,'in',null,n+' CV')),
 ...lanes.flatMap((n,i)=>[led(31+i,'read'+i,n),port(38+i,'out','read'+i,n)])
]
const ears=[
 port(1,'in','in0','Input'),port(2,'out','out0','Audio'),port(3,'out','out1','Envelope'),port(4,'out','out2','Gate'),
 [5,'knob','v0','Gain'],led(6,'clip','Clip'),led(7,'out1','Envelope'),led(8,'out2','Gate'),
 [9,'pad','piezo','Contact surface',{detail:'Tap to switch the local input to the piezo model and excite it.'}]
]
const panels={...control,...voices,...analog,rings,marbles,ears}
export const face=p=>analogFace(p)
export function layout(id,shift='normal'){
 const g=geometry[id],rows=panels[id]?.slice()
 if(!g||!rows)return []
 g.holes.forEach(([x,y],i)=>{if((y<13||y>350)&&!rows.some(c=>c[0]===i))rows.push([i,'screw',null,'Mount'])})
 return rows.map(([slot,kind,key,name,opts={}])=>{
  if(id==='plaits'){
   const alt=plaitsLayers[shift]?.[slot]
   if(alt){[key,name]=alt;opts={...opts,detail:alt[2]}}
  }
  if(id==='marbles'&&shift!=='normal'){
   const alt=(shift==='t'?{14:['e5','Pulse width'],19:['e6','Pulse variation']}:{7:['e11','Y divider'],8:['e16','Y spread'],15:['e17','Y bias'],17:['e19','Y range'],20:['e18','Y steps']})[slot]
   if(alt)[key,name]=alt
  }
  const [x,y,w,h]=typeof slot==='number'?g.holes[slot]:slot
  return {slot,kind,key,name,opts,x,y,w,h}
 })
}
const pitch=n=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n%12]+(Math.floor(n/12)-1)
const percent=n=>+(n*100).toFixed(1)+'%'
const range=(min,max,step,read,write,format=n=>String(n))=>({min,max,step,read,write,format})
const choice=(items,read,write)=>range(0,items.length-1,1,read,write,v=>items[v])
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export function binding(p,c){
 const {key:k,kind,opts:o}=c
 if(!k||kind==='led'||kind==='screen')return null
 if(p.id==='grids'){
  const panel=gridBinding(p,k)
  if(panel)return panel
 }
 const physical=frontPanel(p,c)
 if(physical)return physical
 const j=+k.match(/\d+$/)?.[0],id=p.id
 let b
 if(k==='blend'){
  const index=1+p.extras[7]
  b=range(0,1,.001,()=>p.extras[index],v=>p.extras[index]=v,percent)
  b.detail=['Dry / wet balance','Stereo spread','Feedback','Reverb'][index-1]+' · Use Blend mode to change destination.'
 }else if(/^v\d+$/.test(k)){
  if(id==='beads'&&j===1&&p.extras[9]===1)return null
  const display=id==='shelves'&&j<4?v=>+(30*v-15).toFixed(1)+' dB':percent
  b=range(0,1,.001,()=>p.v[j],v=>p.v[j]=v,display)
 }else if(/^e\d+$/.test(k)){
  if(id==='beads'&&j>=2&&j<=4){const assigned=assignDial(p,j);if(assigned)return assigned}
  if(id==='beads'&&j===3){const feed=beadsFeed(p);if(feed)return feed}
  const spec=specs[id]?.find(a=>a[0]===j)
  if(!spec)throw Error('Unknown control '+id+'/'+k)
  const [,,,labels,min=0,max=1]=spec
  const read=()=>id==='shades'&&o.min===1&&!p.extras[j]?p.mode+1:p.extras[j]
  const write=v=>{p.extras[j]=v}
  b=labels?choice(labels.split('|'),read,write):range(min,max,max===1?.001:1,read,write,v=>(id==='plaits'&&plaitsDisplay(p,j))||(id==='stages'&&j>=8&&(v*8).toFixed(2)+' V')||(id==='clouds'&&cloudsDisplay(p,j))||(id==='braids'&&braidsDisplay(p,j))||(id==='elements'&&elementsDisplay(p,j))||models[id]?.display?.(j,v,p)||(max===1?percent(v):String(v)))
 }else if(k==='mode')b=choice(catalog.find(row=>row[0]===id)[5].split('|'),()=>p.mode,v=>p.mode=v)
 else if(k==='frequency'){
  const adc=p.extras[10]>=1
  b=range(12,72,1,()=>clamp(adc?p.extras[8]:p.note,12,72),v=>adc?p.extras[8]=v:p.note=v,adc?v=>(v>36?'+':'')+(v-36)+' st':pitch)
  b.detail=adc?'Frequency moves around the incoming pitch. At 0 st the incoming pitch is unchanged.':o.detail
 }
 else if(k==='note'&&id==='plaits'&&p.extras[23])b=range(0,1,.0001,()=>p.extras[24],v=>p.extras[24]=v,()=>plaitsDisplay(p,24))
 else if(k==='note')b=range(12,105,1,()=>clamp(p.note,o.min??12,o.max??105),v=>p.note=v,['beads','clouds'].includes(id)?n=>(n-60)+' st':pitch)
 else if(k==='yTempo')b=range(40,240,1,()=>p.bpm,v=>p.bpm=v,n=>n+' BPM')
 else if(k==='bpm')b=range(42,198,1,()=>p.bpm,v=>p.bpm=v,n=>n+' BPM')
 else if(k==='freeze')b=choice(['Off','On'],()=>+p.freeze,v=>p.freeze=!!v)
 else if(k==='length')b=range(1,16,1,()=>lengthOf(p),n=>setLength(p,n),v=>v===1?'1 step':v+' steps')
 else if(k.startsWith('amt'))b=range(-1,1,.001,()=>p.ring.amount[j],n=>p.ring.amount[j]=n,percent)
 else if(k.startsWith('cv'))b=range(-10,10,.01,()=>p.ring.input[j]??(j===1?(p.extras[10]?3.3/34:1/12):0),n=>p.ring.input[j]=n,v=>p.ring.input[j]==null?'Open':v.toFixed(2)+' V')
 else if(k.startsWith('clock')){
  const bit=k==='clockT'?1:2
  b=choice(['Internal','External'],()=>+(!!(p.extras[20]&bit)),n=>p.extras[20]=(p.extras[20]&~bit)|(n?bit:0))
 }else if(/^in\d/.test(k))b=choice(inputs,()=>p.wires.inputs[j],n=>p.wires.inputs[j]=n)
 else if(/^out\d/.test(k))b=choice(['Monitor','L + R'],()=>+(p.wires.monitor.every(i=>i===j)),()=>p.wires.monitor=[j,j])
 else b=specialBind(p,k)
 if(!b)return null
 if(id==='marbles'&&c.slot===9)b.detail='Hold and turn T bias or Jitter for pulse width and variation. Hold for two seconds to change banks.'
 if(id==='marbles'&&c.slot===10)b.detail='Hold and turn Rate, Spread, X bias or Steps to shape Y. Alt-drag also works.'
 if(id==='marbles'&&(c.slot===2||c.slot===3))b.detail='Tap to switch memory. Hold for two seconds to lock. Tap again to unlock.'
 if(id==='rings'){
  if(k==='mode'&&p.extras[14]!==1)b.advance=(direction=1)=>stepResonator(p.mode,direction)
  if(p.mode===12)b.detail=({
   mode:'Slack · Blue marks the loose resonator. Yellow marks contact. Tap to return to Modal.',
   v0:'Widen the gap until the loose part stops touching the vibrating surface.',
   v1:'Set the hardness of each contact.',
   v2:'Set how long the surface rings after a strike.',
   v3:'Move the point of contact across the vibrating surface.'
  })[k]
 }
 if(id==='plaits'&&k==='mode')Object.assign(b,modelSwitch(p,c.slot-2))
 if(id==='plaits'&&/^v[0-2]$/.test(k)){
  b.detail=plaitsPanelName(j)+' controls '+plaitsControl(p.mode,j).toLowerCase()+' on the selected model. Hold a model button and turn, or Alt-drag. LPG and Pitch give direct access.'
 }
 return {...b,min:o.min??b.min,max:o.max??b.max,step:o.step??b.step,format:b.format||percent,detail:b.detail||o.detail}
}
export function setValue(b,value){
 const n=clamp(Math.round(value/b.step)*b.step,b.min,b.max)
 b.write(+n.toFixed(6))
}
