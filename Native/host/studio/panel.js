import {gridMemoryDesk} from './grid-memory.js'
import {gridSettings as currentGridPage} from './grid-settings.js'
import {panelLabel} from './marbles-panel.js'
import {branchesSpec} from './branches-panel.js'
import {cloudsSpecs,cloudsVisible,cloudsDisplay} from './clouds-panel.js'
import {warpsSpec,warpsDisplay,warpsVisible} from './warps-panel.js'
import {warpsDesk} from './warps-button.js'
import {stageSpec} from './stages.js'
import {plaitsSpecs,plaitsVisible,plaitsDisplay} from './plaits-panel.js'
import {tidesSpec} from './tides-panel.js'
import {tides2Spec} from './tides2-panel.js'
import {elementsSpec,elementsVisible,elementsDisplay} from './elements-panel.js'
import {models} from './circuits.js'
import {curveVisible} from './blades-curves.js'
import {braidsSpec,braidsVisible,braidsDisplay} from './braids-panel.js'
import {beadsMediaDesk} from './beads-media.js'
import {beadsSpec} from './beads-panel.js'
import {framesSpec,framesVisible} from './frames-panel.js'
import {streamsSpec,streamsPair} from './streams.js'
import {peaksSpec} from './peaks.js'
import {edgesSpec,edgesVisible,edgeInterval} from './edges-panel.js'
import {yarnsSpec} from './yarns-panel.js'
// The first field is the offset into the firmware adapter's parameter bank.
const toggle='Off|On', env='Loop|Attack release|Attack decay'
const deja='Knob|Off|Locked',ranges='0 to 2 V|0 to 5 V|±5 V'
export const specs={
 ...Object.fromEntries(Object.entries(models).map(([k,m])=>[k,m.spec])),
 peaks:peaksSpec,streams:streamsSpec,edges:edgesSpec,yarns:yarnsSpec,
 grids:[[0,'Density',0,'Shared|Individual'],[1,'Kick density',.68],[2,'Snare density',.54],[3,'Hat density',.81],[4,'Euclidean cycles',0,'X / Y / Chaos|Individual'],[5,'Kick steps',16,null,1,32],[6,'Snare steps',12,null,1,32],[7,'Hat steps',7,null,1,32],[8,'Output',0,'Trigger|Gate'],[9,'Aux outputs',0,'Accents / resets|Common / clock / reset'],[10,'Chaos knob',0,'Chaos|Swing'],[11,'Clock',1,'4 PPQN|8 PPQN|24 PPQN'],[12,'Pin timing',0,'Studio 48 kHz|AVR 8 kHz'],[13,'Scan phase',0,'0|1|2|3|4|5'],[14,'Panel button',0,'Tap tempo|Reset']],
 branches:branchesSpec,
 plaits:plaitsSpecs,
 elements:elementsSpec,
 clouds:cloudsSpecs,
 braids:braidsSpec,beads:beadsSpec,
 warps:warpsSpec,stages:stageSpec,
 frames:framesSpec,
 tides:tidesSpec,
 tides2:tides2Spec,
 rings:[
  [10,'Control response',1,'Studio 10 · Direct|Firmware · ADC|ADC · Jack probe'],
  [14,'Model button',0,'Studio · Four resonators|Firmware · Tap and hold'],
  [15,'Rings lamps',0,'Standard|Pulse count'],
  [0,'Polyphony',0,'1 voice|2 voices|4 voices|3 voices'],
  [1,'Strum',0,'Trigger|Pitch change|Audio onset|Direct'],
  [5,'Exciter',0,'Impulse|Internal|Audio input'],
  [2,'Input gate',1,toggle],[3,'16-bit out',1,toggle],
  [8,'Tonic · st',36,null,0,72],[6,'FM · st',0,null,-12,12],
  [9,'Chord follows Structure',1,toggle],[4,'Chord',0,null,0,10]
 ],
 marbles:[
  [24,'Control law',0,'Studio tempo|Panel rate'],[25,'Rate',.5],[26,'Y divider knob',.502],
  [22,'Pulse unit',1,'Eighth · legacy|Quarter'],[20,'Clock source',0,'Internal|T · Left|X · Right|Both'],
  [27,'Clock detection',0,'Studio direct|Firmware probe'],
  [15,'Power-up lamps',0,'Standard|Pulse count'],
  [0,'T model',0,'Complementary|Clusters|Drums|Independent|Divider|Three states|Markov'],
  [10,'Clock range',1,'Quarter|Normal|Quadruple'],[3,'T déjà vu',0,deja],
  [5,'Pulse width',.4],[6,'Width random',0],[7,'Jitter',0],
  [23,'Jitter / Steps inputs',0,'CV|T / X reset'],
  [12,'X déjà vu',0,deja],[1,'X bias',.5],[2,'X steps',.5],
  [4,'Scale',0,'Major|Minor|Pentatonic|Pelog|Bhairav|Shri'],
  [8,'X range',0,ranges],[9,'X link',0,'Identical|Bump|Tilt'],
  [13,'X register',0,toggle],[14,'Register value',.5],
  [11,'Y divider',4,null,1,64],[16,'Y spread',.5],[17,'Y bias',.5],
  [18,'Y steps',0],[19,'Y range',2,ranges]
 ]
}
export function defaults(id){
 const x=new Array(id==='elements'?64:id==='beads'?24:id==='edges'?55:id==='braids'?30:models[id]?32:id==='yarns'||id==='marbles'||id==='plaits'||id==='clouds'?28:16).fill(0)
 for(const [i,,v] of specs[id]||[])x[i]=v
 if(id==='streams')x[15]=1
 return x
}
export const keyDefaults=()=>Array.from({length:4},(_,j)=>[j/3,...Array.from({length:4},(_,i)=>j===i?1:i===(j+1)%4?20000/65535:0)])
const $=id=>document.getElementById(id)
function elem(tag,parent,text=''){const e=document.createElement(tag);e.textContent=text;parent.append(e);return e}
let beadsRefresh
let warpsRefresh,gridMemoryRefresh
let owner
export function panel(p,apply){
 const root=$('panel'),body=$('params'),spec=specs[p.id]
 root.hidden=!spec?.length
 if(!spec?.length){owner=null;return}
 if(owner!==p){
  owner=p
  body.replaceChildren()
  $('paramCount').textContent=p.id==='frames'?'Keyframe editor':String(spec.length).padStart(2,'0')+' parameters'
  for(const [i,name,,choices,min=0,max=1] of spec){
   const l=elem('label',body,name)
   const out=elem('output',l)
   const input=elem(choices?'select':'input',l)
   input.setAttribute('aria-label',name)
   if(choices)choices.split('|').forEach((s,k)=>elem('option',input,s).value=k)
   else Object.assign(input,{type:'range',min,max,step:p.id==='edges'&&edgeInterval(i)?1/128:max===1?p.id==='marbles'||p.id==='plaits'?.0001:.01:1})
   input.oninput=()=>{
    if(p.id==='streams'){
     if(i===0&&+input.value&&!p.extras[0]){
      const [a,b]=streamsPair(p);p.extras[1]=a;p.extras[2]=b
     }
     if((i===1||i===2)&&p.extras[0]===0){
      const [a,b]=streamsPair(p);p.extras[1]=a;p.extras[2]=b;p.extras[0]=1
     }
    }
    p.extras[i]=+input.value
    if(p.id==='stages'&&!p.extras[0]&&p.stages)p.stages.listen=Math.min(p.stages.listen,p.stages.n-1)
    if(p.id==='rings'){
     if(i===1&&p.extras[1]===2)p.extras[5]=2
     if(i===5&&p.extras[5]!==2&&p.extras[1]===2)p.extras[1]=0
    }
    apply();panel(p,apply)
   }
  }
  $('keys').replaceChildren()
  beadsRefresh=null
  gridMemoryRefresh=null
  if(p.id==='grids'){
   $('keys').hidden=false
   gridMemoryRefresh=gridMemoryDesk($('keys'),p,()=>{apply();panel(p,apply)},()=>currentGridPage(p))
  }
  if(p.id==='beads'){
   $('keys').hidden=false
   const box=elem('div',$('keys'));box.className='branch-desk'
   beadsRefresh=beadsMediaDesk(box,p,()=>apply())
  }
  warpsRefresh=p.id==='warps'?warpsDesk($('keys'),()=>p,()=>apply()):null
  if(warpsRefresh)$('keys').hidden=false
  if(p.id==='frames')drawKeys(p,apply)
 }
 beadsRefresh?.()
 warpsRefresh?.()
 gridMemoryRefresh?.()
 spec.forEach(([i,,,choices,,max=1],j)=>{
  const l=body.children[j]
  l.lastChild.value=p.extras[i]
  l.hidden=!!(p.id==='yarns'&&i>=16&&p.extras[0]!==33||p.id==='grids'&&(i>=1&&i<=3&&!p.extras[0]||i>=5&&i<=7&&!p.extras[4]))
  if(p.id==='blades'||p.id==='ripples')l.hidden=!curveVisible(p,i)
  if(p.id==='links'&&i>=3&&i<=8)l.hidden=p.extras[11]!==2
  if(p.id==='grids'&&i===13)l.hidden=!p.extras[12]
  if(p.id==='grids'&&((i>=4&&i<=7&&!p.mode)||(i===10&&p.mode)))l.hidden=true
  if(p.id==='yarns'&&p.yarns?.enabled)l.hidden=i<16
  if(p.id==='streams'&&i>=10&&i<=12)l.hidden=!p.extras[0]||i>10&&!p.extras[10]||i>11&&!p.extras[11]
  if(p.id==='streams'&&(i===1||i===2))l.hidden=!p.extras[0]||p.extras[0]===2&&i===2||p.extras[0]===3&&i===1
 if(p.id==='frames')l.hidden=!framesVisible(p,i)
  if(p.id==='clouds')l.hidden=!cloudsVisible(p,i)
  if(p.id==='warps')l.hidden=!warpsVisible(p,i)
  if(p.id==='stages'&&!p.extras[0]&&i>0)l.hidden=true
  if(p.id==='edges')l.hidden=!edgesVisible(p,i)
  if(p.id==='plaits')l.hidden=!plaitsVisible(p,i)
  if(p.id==='tides')l.hidden=p.extras[10]===4?![1,2,3,4,5,6,10,11,12,13,14,15].includes(i):!p.extras[10]?i>1&&i!==10:p.extras[16]?![10,16,17].includes(i):i===17
  if(p.id==='tides2'&&p.extras[5]===1&&![0,1,3,5,7].includes(i))l.hidden=true
  if(p.id==='rings')l.hidden=i===4&&!!p.extras[9]
  if(p.id==='marbles')l.hidden=i===14&&!p.extras[13]||((i===25||i===26)&&!p.extras[24])||((i===11||i===22)&&!!p.extras[24])
  if(p.id==='elements')l.hidden=!elementsVisible(p,i)
  if(p.id==='braids')l.hidden=!braidsVisible(p,i)
  if(p.id==='beads')l.hidden=i>16&&!p.extras[16]||i>=19&&i<=21&&p.extras[18]!==3||i===11&&p.extras[10]<3||p.extras[9]===2&&(i===1||i===15)
  l.children[0].textContent=(p.id==='marbles'&&p.extras[24]&&panelLabel(i,p.extras[i]))||(p.id==='elements'&&elementsDisplay(p,i))||(p.id==='braids'&&braidsDisplay(p,i))||(p.id==='stages'&&i>=8&&i<14&&(p.extras[i]*8).toFixed(2)+' V')||(p.id==='clouds'&&cloudsDisplay(p,i))||(p.id==='warps'&&warpsDisplay(p,i))||(p.id==='plaits'&&plaitsDisplay(p,i))||models[p.id]?.display?.(i,p.extras[i],p)||(choices?'':max===1?Math.round(100*p.extras[i])+'%':p.extras[i])
 })
 if(p.id==='frames'){
  $('keys').hidden=p.mode>=3
  $('paramCount').textContent=p.mode===3?'Poly LFO':p.mode===4?'Direct gains':'Keyframe editor'
 }
}
function drawKeys(p,apply){
 const box=$('keys'),a=p.keys
 box.replaceChildren()
 const head=elem('div',box);head.className='keyrow'
 elem('b',head,'Position')
 for(const n of ['I','II','III','IV'])elem('b',head,n)
 const btn=elem('button',head,'Add +')
 btn.disabled=a.length>=64
 btn.onclick=()=>{
 let best=0,loc=0
 for(let i=0;i<=a.length;i++){
 const d=(a[i]?.[0]??1)-(a[i-1]?.[0]??0)
 if(d>best){best=d;loc=i}
 }
 const l=a[loc-1]||a[0],r=a[loc]||a.at(-1)
 a.splice(loc,0,[(a[loc-1]?.[0]??0)+best*.5,...l.slice(1).map((n,j)=>(n+r[j+1])*.5)])
 drawKeys(p,apply);apply()
 }
 a.forEach((row,k)=>{
 const line=elem('div',box);line.className='keyrow'
 row.forEach((n,j)=>{
 const x=elem('input',line)
 Object.assign(x,{type:'range',min:0,max:1,step:.0001,value:n})
 x.setAttribute('aria-label','Key '+(k+1)+(j?' gain '+j:' position'))
 x.oninput=()=>{row[j]=j?+x.value:Math.max(k?a[k-1][0]+.0001:0,Math.min(k+1<a.length?a[k+1][0]-.0001:1,+x.value));x.value=row[j];apply()}
 })
 const del=elem('button',line,'Remove')
 del.disabled=a.length<=2
 del.onclick=()=>{a.splice(k,1);drawKeys(p,apply);apply()}
 })
}
