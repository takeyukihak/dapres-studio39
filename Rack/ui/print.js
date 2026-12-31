// SPDX-License-Identifier: GPL-3.0-or-later
import {numbers} from './ids.js'
import {first} from './plates/print-openings.js'
import {voices} from './plates/print-voices.js'
import {rhythm} from './plates/print-rhythm.js'
import {circuit} from './plates/print-circuit.js'
import {voiceLabel} from './plates/voices.js'
import {rhythmLabel} from './plates/rhythm.js'
import {circuitLabel} from './plates/circuit.js'
import {page,drawContacts,drawPartial} from './plates/surface.js'
import {atlas} from './plates/score.js'
import {Curve,preset} from '../web/studio/inflection-core.js'

const paper='#0048bd'
const cache=new WeakMap()
function score(c,w,h,p,phase,s,level){
 const key=JSON.stringify([w,h,c.canvas.width,c.canvas.height,p])
 if(s.key!==key){
  const plate=document.createElement('canvas')
  plate.width=c.canvas.width;plate.height=c.canvas.height
  const pen=plate.getContext('2d')
  pen.scale(plate.width/w,plate.height/h)
  atlas(pen,w,h,p)
  s.plate=plate;s.key=key;s.curve=new Curve(p)
 }
 c.drawImage(s.plate,0,0,w,h)
 if(phase>=0&&phase<1){
  const x=w*(.023+.954*phase),y=h*(.888-.77*(Number.isFinite(level)?level:s.curve.at(phase)))
  c.fillStyle='#fe021e';c.fillRect(x-1.1,.06*h,2.2,.91*h)
  c.beginPath();c.arc(x,y,w<480?6:8,0,2*Math.PI);c.fill()
  c.lineWidth=2;c.strokeStyle='#f5ed59';c.stroke()
 }
}

export function drawPrint(canvas,node,frame,size){
 const model=node.p,id=model.id,n=numbers[id]
 const w=size?.w??canvas.clientWidth,h=size?.h??canvas.clientHeight
 if(!n||!w||!h)return
 const ratio=Math.min(2,window.devicePixelRatio||1)
 const pw=Math.round(w*ratio),ph=Math.round(h*ratio)
 const m=frame?.meters?.find(x=>x.key===node.key&&(!x.id||x.id===id))
 const slack=n===17&&model.mode===12
 const live=slack?m?.slack?.length:n===29?Number.isFinite(m?.phase)&&m.ms>0:m?.print
 const status=live?m.held||frame?.playing===false?'Hold':'Live':'Preview'
 let s=cache.get(canvas)
 if(!s){s={};cache.set(canvas,s)}
 if(canvas.width!==pw||canvas.height!==ph){
  canvas.width=pw;canvas.height=ph;s.stamp=null
 }
 if(!slack&&n!==29){
  const stamp=[node.key,id,model.mode,status,m?.print?.time,w,h].join('/')
  if(stamp===s.stamp)return
  s.stamp=stamp
 }else s.stamp=null
 if(canvas.dataset.status!==status)canvas.dataset.status=status
 const c=canvas.getContext('2d')
 c.save()
 try{
  c.setTransform(pw/w,0,0,ph/h,0,0)
  c.fillStyle=paper;c.fillRect(0,0,w,h)
  if(n===29)return score(c,w,h,model.curve||preset(),live?m.phase:undefined,s,m?.info?.[1])
  c.translate(8,3)
  const W=w-16,H=h-6
  if(slack){
   if(!s.history)s.history=new Float32Array(1500)
   const history=s.history,points=m?.slack||[],start=Math.max(0,1500-points.length)
   history.fill(0,0,start)
   for(let j=start;j<1500;j++)history[j]=Math.min(1,Math.max(0,points[j+points.length-1500]))
   return drawContacts(c,W,H,{history,cursor:0,params:model.v,monitor:1},0,0)
  }
  const data={id,x:.68,y:.58,press:false,monitor:1,preview:!live,...(live||first[id])}
  if(n===17)return drawPartial(c,W,H,data,0,0)
  const plate=n<8?voices:n<19?rhythm:circuit
  const label=n<8?voiceLabel:n<19?rhythmLabel:circuitLabel
  const attack=n===14&&data.frame[85] ? .4 + data.frame[84]:1
  plate(page(c,W,H,str=>live?label(n,str,data):str,attack),data)
 }finally{c.restore()}
}
