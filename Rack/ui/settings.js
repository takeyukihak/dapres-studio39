// SPDX-License-Identifier: AGPL-3.0-only
import {el,button,fader,select,curveEditor} from './parts.js'
import {percent,sliders} from './tile.js'
import {specs} from '../web/studio/panel.js'
import {rows} from '../web/studio/rack-state.js'
import {stageBoard,canJoin,join} from '../web/studio/rack-rear.js'
import {edgeInterval,edgesVisible} from '../web/studio/edges-panel.js'
import {framesVisible} from '../web/studio/frames-panel.js'
import {warpsVisible} from '../web/studio/warps-panel.js'
import {curveVisible} from '../web/studio/blades-curves.js'
import {streamsPair} from '../web/studio/streams.js'
import {makeMulti,partSpecs,globalSpecs,parts,layouts} from '../web/studio/yarns-state.js'
import {scores,preset} from '../web/studio/inflection-core.js'

const pairs=a=>a.map((v,i)=>[i,v])
function choice(root,text,items,value,fn){
 const l=el(root,'label',text)
 return select(l,text,items,value,fn)
}
export function settings(root,rack,node,change,send,title){
 const {key,p}=node,{id,extras:e}=p
 const multi=id==='yarns'&&p.yarns?.enabled
 const update=field=>change(key,p,field)
 const commit=()=>{
  const y=root.scrollTop
  update('setting');root.replaceChildren();settings(root,rack,node,change,send,title);root.scrollTop=y
 }
 const section=text=>{el(root,'h2',text);return el(root,'div','','section')}
 const top=el(root,'div','','bank-tools')
 button(top,p.original?'Extension off':'Extension on',()=>{p.original=!p.original;commit()}).setAttribute('aria-pressed',!p.original)
 if(id==='clouds'||id==='beads')button(top,p.freeze?'Frozen':'Freeze',()=>{p.freeze=!p.freeze;commit()}).setAttribute('aria-pressed',p.freeze)
 if(id==='veils')button(top,'Complement',()=>{p.complement=!p.complement;commit()}).setAttribute('aria-pressed',!!p.complement)
 if(multi)button(top,'Tap tempo',()=>{update('yTap');commit()})
 if(id==='grids')for(const [tag,cmd] of [['Tap tempo','tap'],['Reset pattern','reset'],['Unlock','unlock']])button(top,tag,()=>update('grid-'+cmd))
 button(top,'Strike',()=>send({strike:key}))
 el(root,'p',rows.get(id)[7])
 const ctrl=el(root,'div','','section')
 fader(ctrl,'Note',p.note,12,105,1,v=>{p.note=v;update('note')})
 fader(ctrl,'Local tempo',p.bpm,multi?40:id==='inflection'?30:42,multi||id==='inflection'?240:198,1,v=>{p.bpm=v;update('bpm')})
 sliders(ctrl,p,update)
 if(id==='inflection'){
  const b=section('Score')
  choice(b,'Load score',[['','Choose…'],...pairs(scores.map(s=>s[0]))],'',v=>{
   if(v==='')return
   const q=preset(+v)
   p.note=q.root;p.bpm=q.bpm;p.v[0]=q.art/100;p.v[1]=q.span/24
   p.curve.t.splice(0,8,...q.t);p.curve.h.splice(0,8,...q.h);commit()
  })
  el(root,'p','Drag the eight points to change height and time.')
  curveEditor(root,p,()=>update('curve'))
 }
 if(id==='rings')fader(ctrl,'Strum delay',node.strumLag||0,0,48,1,v=>{node.strumLag=v;update('lag')})
 if(id==='edges'){
  const b=section('MIDI notes')
  const cfg=p.edgesMidi||{mode:0,channel:0}
  const apply=(k,v)=>{cfg[k]=+v;p.edgesMidi=cfg;commit()}
  choice(b,'Assignment',pairs(['Multitimbral','Polyphonic','3 + 1','Chords']),cfg.mode,v=>apply('mode',v))
  choice(b,'Channel',pairs(Array.from({length:16},(_,i)=>i+1)),cfg.channel,v=>apply('channel',v))
  button(b,'Release',()=>send({key,edgeCommand:2}))
 }
 if(stageBoard(node)){
  const ends=rack.nodes.filter(n=>n!==node&&stageBoard(n)&&canJoin(rack.nodes,key,n.key))
  choice(ctrl,'Rear input',[['','None'],...ends.map(n=>[n.key,title(n)])],node.rear||'',v=>{join(rack.nodes,key,v||undefined);commit()})
 }
 if(multi){
  const y=p.yarns,b=section('MIDI layout')
  choice(b,'Layout',pairs(layouts),y.layout,v=>{
   if(+v===y.layout)return
   p.yarns=makeMulti(+v)
   if(+v===4)p.yarns.parts[0].settings[16]=2
   commit()
  })
  const group=(b,specs,data)=>{
   for(const {address:k,label,names,min,max} of specs){
    if(names)choice(b,label,pairs(names),data[k],v=>{data[k]=+v;commit()})
    else fader(b,label,data[k],k===2&&specs===partSpecs?data[1]:k===4&&specs===partSpecs?data[3]:min,k===1&&specs===partSpecs?data[2]:k===3&&specs===partSpecs?data[4]:max,1,v=>{
     data[k]=v;update('part'+k)
    }).i.onchange=()=>{if(k>=1&&k<=4)commit()}
   }
  }
  group(b,globalSpecs,y.global)
  for(let j=0;j<parts[y.layout];j++){
   const b=section('Part '+(j+1)),part=y.parts[j]
   choice(b,'Mode',pairs(['Play','Arpeggio','Sequence']),part.mode,v=>{part.mode=+v;commit()})
   group(b,partSpecs,part.settings)
  }
 }
 if(!specs[id]?.length)return
 const bank=section('Panel')
 for(const [i,label,,names,min=0,max=1] of specs[id]){
  if(id==='rings'&&(i===14||i===15))continue
  if((id==='blades'||id==='ripples')&&(i===12||!curveVisible(p,i)))continue
  if(id==='links'&&i>=3&&i<=8&&e[11]!==2)continue
  if(id==='grids'&&i===13&&!e[12])continue
  if(id==='tides'&&(e[10]===4?![1,2,3,4,5,6,10,11,12,13,14,15].includes(i):i===17||i===16&&!e[10]||e[10]&&e[16]&&i!==10&&i!==16))continue
  if(id==='edges'&&!edgesVisible(p,i)||id==='frames'&&!framesVisible(p,i)||id==='warps'&&!warpsVisible(p,i))continue
  if(id==='streams'&&(i===10&&!e[0]||(i===1||i===2)&&(!e[0]||e[0]===2&&i===2||e[0]===3&&i===1)))continue
  if(names)choice(bank,label,pairs(names.split('|')),e[i],v=>{
   if(id==='streams'&&i<=2&&!e[0]){
    const [a,b]=streamsPair(p);e[1]=a;e[2]=b
    if(i!==0)e[0]=1
   }
   e[i]=+v
   if(id==='rings'&&i===1&&+v===2)e[5]=2
   if(id==='rings'&&i===5&&+v!==2&&e[1]===2)e[1]=0
   if(id==='stages'&&!e[0]&&p.stages)p.stages.listen=Math.min(p.stages.n-1,p.stages.listen)
   commit()
  })
  else fader(bank,label,e[i],min,max,id==='edges'&&edgeInterval(i)?1/128:max===1?.001:1,v=>{
   e[i]=v;update('extra'+i)
  },max===1?percent:v=>String(Math.round(100*v)/100))
 }
}
