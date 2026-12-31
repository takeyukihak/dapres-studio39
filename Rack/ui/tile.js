// SPDX-License-Identifier: AGPL-3.0-only
import {el,button,fader,curveEditor,clamp} from './parts.js'
import {drawPrint} from './print.js'
import {project} from './plates/score.js'
import {rows,name,pad} from '../web/studio/rack-state.js'
import {patchPorts} from '../web/studio/rack-ports.js'
import {framesLabels} from '../web/studio/frames-panel.js'
import {streamsLabels} from '../web/studio/streams.js'
import {plaitsControl} from '../web/studio/plaits-front.js'

export const percent=x=>Math.round(x*100)+'%'
function editableScore(canvas,p,changed){
 canvas.className='editable'
 canvas.title='Drag the eight marks to change timing and height.'
 let knot=-1
 function point(event){
  const r=canvas.getBoundingClientRect()
  return project((event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height)
 }
 canvas.onpointerdown=event=>{
  if(event.button!==0)return
  const [x,y]=point(event),{t,h}=p.curve
  let best=18
  knot=-1
  for(let i=0;i<t.length;i++){
   const d=Math.hypot((t[i]-x)*canvas.clientWidth*.954,(h[i]-y)*canvas.clientHeight*.77)
   if(d<best){knot=i;best=d}
  }
  if(knot!==-1){event.preventDefault();canvas.setPointerCapture(event.pointerId)}
 }
 canvas.onpointermove=event=>{
  if(knot<0||!canvas.hasPointerCapture(event.pointerId))return
  const [x,y]=point(event),{t,h}=p.curve
  t[knot]=clamp(x,knot?t[knot-1]+.047:.024,knot<7?t[knot+1]-.047:.976)
  h[knot]=clamp(y,0,1);changed('curve')
 }
}
export function sliders(parent,p,set){
 const labels=rows.get(p.id)[3].split(',')
 if(p.id==='plaits')for(let i=0;i<3;i++)labels[i]=plaitsControl(p.mode,i)
 if(p.id==='streams')labels.splice(0,4,...streamsLabels(p.mode,p.extras))
 if(p.id==='frames')labels.splice(0,4,...framesLabels(p))
 return labels.map((label,i)=>{
  if(p.id==='yarns'&&p.yarns?.enabled&&i!==3)return
  const f=fader(parent,label,p.v[i],0,1,.001,x=>{p.v[i]=x;set('v'+i)},percent)
  f.i.disabled=i===4&&p.original
  return ()=>{f.sync(p.v[i]);f.i.disabled=i===4&&p.original}
 })
}
export function makeTile(root,node,index,hardware,change){
 const {p,key}=node,ordinal=pad(index+1),title=rows.get(p.id)[1]
 const box=el(root,'section','','rack-instrument')
 box.dataset.rackNode=key
 const head=button(box,'',null,'rp-head')
 el(head,'span',ordinal,'rp-no');el(head,'b',title,'rp-title');el(head,'span',p.id==='inflection'?'29':name(p.id),'rp-model')
 const changed=type=>change(key,p,type)
 let canvas,cursor,tag
 if(hardware)cursor=curveEditor(box,p,()=>changed('curve'))
 else{
  const ink=el(box,'div','','ink')
  canvas=el(ink,'canvas')
  if(p.id==='inflection')editableScore(canvas,p,changed)
  canvas.setAttribute('aria-label',title+' · Imprint')
  tag=el(ink,'span','','tag')
 }
 let stamp,refresh=[]
 const controls=el(box,'div','','sliders'),ports=el(box,'div','','jackgrid')
 const sync=()=>{
  const io=patchPorts(p),id=JSON.stringify([p.mode,io,p.id==='streams'||p.id==='frames'?p.extras:0])
  if(stamp===id){for(const update of refresh)update?.();return}
  stamp=id;controls.replaceChildren();ports.replaceChildren()
  refresh=sliders(controls,p,changed)
  for(const [dir,ends] of [['in',io.inputs],['out',io.outputs]]){
   const col=el(ports,'div');el(col,'b',dir.toUpperCase())
   for(const port of ends){
    const j=button(col,'',null,'jack')
    j.dataset.node=key;j.dataset[dir]=port.id;j.dataset.signal=port.type
    j.title=(dir==='in'?'Input':'Output')+' · '+port.label+' · '+port.type
    j.setAttribute('aria-label',ordinal+' '+title+' · '+j.title)
    el(j,'i');el(j,'span',port.label)
   }
  }
 }
 sync()
 return {box,sync,cancel(){},light(){},paint(frame,size){
  if(cursor){cursor(frame?.meters?.find(m=>m.key===key)?.phase);return}
  if(p.id==='inflection'){
   const curve={...p.curve,art:Math.round(p.v[0]*100),bpm:p.bpm,root:p.note,span:Math.round(p.v[1]*24)}
   drawPrint(canvas,{key,p:{...p,curve}},frame,size)
  }else drawPrint(canvas,node,frame,size)
  const kind=canvas.dataset.status
  tag.hidden=kind==='Live'||!kind
  if(!tag.hidden)tag.textContent=kind
 }}
}
