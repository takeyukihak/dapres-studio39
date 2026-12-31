// SPDX-License-Identifier: AGPL-3.0-only
import {$,svg,clamp} from './parts.js'
const panel=$('nodes'),art=$('wires'),terminal='button[data-node][data-in],button[data-node][data-out]'
const endpoint=e=>({key:e.dataset.node,dir:'out' in e.dataset?'out':'in',id:e.dataset.out??e.dataset.in})
const label=e=>e.key+'|'+e.dir+'|'+e.id
export const colour=i=>['#f5ed59','#fe021e','#e1e1e1','#fe021e','#f5ed59'][i%5]
export function connections({rack,active,select,link,status,describe,values}){
 let held,drag,hover,request=0,lines=[],ignore=false
 const location=(clientX,clientY)=>{
  const r=art.getBoundingClientRect(),z=r.width/(art.clientWidth||1)||1
  return [(clientX-r.left)/z,(clientY-r.top)/z]
 }
 function centre(e){
  const j=e.querySelector('i')||e,b=j.getBoundingClientRect()
  return location(b.left+b.width/2,b.top+b.height/2)
 }
 function path(a,b,i){
  const [x,y]=a,[u,v]=b
  const h=Math.min(art.clientHeight-8,Math.max(y,v)+clamp(Math.abs(x-u)*.24,56,115)+i%4*7)
  if(art.classList.contains('inkCables')){
   const dx=u-x
   if(dx>0)return 'M'+x+' '+y+' C'+(x+dx*.64)+' '+y+' '+(u-dx*.64)+' '+v+' '+u+' '+v
   const bend=14+i%6*2
   return 'M'+x+' '+y+' C'+(x+2*bend)+' '+y+' '+(x+bend)+' '+h+' '+x+' '+h+' L'+u+' '+h+' Q'+(u-2*bend)+' '+h+' '+u+' '+v
  }
  return 'M'+x+' '+y+' C'+(x+(u-x)*.09)+' '+h+' '+(u-(u-x)*.09)+' '+h+' '+u+' '+v
 }
 function paint(){
  request=0;art.replaceChildren();lines=[];hover=null
  const ports=new Map()
  for(const e of panel.querySelectorAll(terminal)){
   const ep=endpoint(e);ports.set(label(ep),e)
   e.classList.remove('chosen','patched');e.classList.toggle('selected',!!held&&label(ep)===label(held))
  }
  const picked=active()
  const ink=rack().view==='imprint'
  art.classList.toggle('inkCables',ink)
  for(const {e,i} of rack().edges.map((e,i)=>({e,i})).sort((x,y)=>+(x.e.id===picked)- +(y.e.id===picked))){
   const a=ports.get(e.from+'|out|'+e.out),b=ports.get(e.to+'|in|'+e.input)
   if(!a||!b)continue
   const on=e.id===picked,aa=centre(a),bb=centre(b),d=path(aa,bb,i),w=(ink?3:4.6)+(on?1.6:0)
   for(const e of [a,b]){e.classList.add('patched');if(on)e.classList.add('chosen')}
   const g=svg(art,'g',{opacity:picked&&!on?.39:1,'data-cable':e.id})
   svg(g,'path',{d,stroke:'#0c2450','stroke-width':w+2,opacity:.81})
   const cable=svg(g,'path',{d,stroke:colour(i),'stroke-width':w})
   if(e.out==='din')cable.setAttribute('stroke-dasharray','7 4')
   lines.push({cable,w,i})
   const hit=svg(g,'path',{d,stroke:'transparent','stroke-width':11,class:'pick'})
   const len=hit.getTotalLength()
   if(len>29)hit.style.strokeDasharray='0 14 '+(len-28)+' 14'
   hit.onclick=()=>{cancel();select(on?null:e.id)}
   for(const [x,y] of [aa,bb]){
    svg(g,'circle',{cx:x,cy:y,r:6,fill:colour(i),stroke:'#102444','stroke-width':1.5})
    svg(g,'circle',{cx:x,cy:y,r:2.3,fill:'#102444'})
   }
  }
  if(!document.hidden){clip();meter(values())}
  if(drag?.moved)preview()
 }
 function draw(){if(!request)request=requestAnimationFrame(paint)}
 function preview(){
  if(!drag?.b.isConnected)return
  if(!hover)hover=svg(art,'path',{stroke:'#f5ed59','stroke-width':4,'stroke-dasharray':'6 4'})
  hover.setAttribute('d','M'+centre(drag.b).join(' ')+' L'+location(drag.x,drag.y).join(' '))
 }
 function cancel(keep=false){
  if(!keep)held=null;drag=null;hover?.remove();hover=null;ignore=false
  $('cancel').hidden=!held;draw()
 }
 function choose(b){
  const t=endpoint(b)
  if(held&&label(held)===label(t)){cancel();status('Connection cancelled.');return}
  if(!held||held.dir===t.dir){
   held=t;$('cancel').hidden=false
   status(describe(t)+(t.dir==='in'?'   /   Choose an output.':'   /   Choose an input.'));draw();return
  }
  const a=t.dir==='out'?t:held,z=t.dir==='in'?t:held
  cancel();link(a.key,a.id,z.key,z.id)
 }
 panel.addEventListener('pointerdown',e=>{
  const b=e.target.closest(terminal);if(!b||e.button!==0)return
  drag={b,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};ignore=false
  b.setPointerCapture(e.pointerId)
 })
 panel.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return
  if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return
  drag.moved=true;drag.x=e.clientX;drag.y=e.clientY;preview()
 })
 panel.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)cancel(true)})
 panel.addEventListener('pointerup',e=>{
  if(drag?.id!==e.pointerId)return
  const {b,moved}=drag;drag=null
  if(!moved)return
  hover?.remove();hover=null
  const t=document.elementsFromPoint(e.clientX,e.clientY).map(el=>el.closest(terminal)).find(Boolean)
  held=null;choose(b);if(t&&b!==t)choose(t);ignore=true
 })
 panel.addEventListener('click',e=>{
  const b=e.target.closest(terminal);if(!b)return
  if(!ignore||!e.detail)choose(b);ignore=false
 })
 $('cancel').onclick=()=>{cancel();status('Connection cancelled.')}
 // Bound the actual curves, including those whose sockets are both
 // outside the view. Leave room for the widest stroke at maximum zoom.
 function clip(){
  if(!lines.length)return
  const r=$('viewport').getBoundingClientRect(),pad=12
  for(const line of lines){
   const b=line.cable.getBoundingClientRect()
   line.visible=b.left<r.right+pad&&b.right>r.left-pad&&b.top<r.bottom+pad&&b.bottom>r.top-pad
  }
 }
 function meter(data){
  if(!data)return
  for(const line of lines){
   if(!line.visible)continue
   const width=line.w+Math.min(1.3,Math.abs(data[line.i*2+1]||0)*.24)
   if(width===line.width)continue
   line.width=width
   line.cable.setAttribute('stroke-width',width)
  }
 }
 return {draw,cancel,clip,meter,get held(){return !!held}}
}
