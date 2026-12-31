// SPDX-License-Identifier: AGPL-3.0-only
import {$,clamp} from './parts.js'
import {patchPorts} from '../web/studio/rack-ports.js'
import {geometry} from '../web/studio/hw-geometry.js'
import {face} from '../web/studio/hw-map.js'
const viewport=$('viewport'),panel=$('nodes'),desk=$('desk'),extent=$('extent')
const px=n=>Math.round(n)+'px',gap=21
export function layout({rack,commit,draw,focus,invalidate}){
 let boxes=new Map(),drag,width,height,z=1,scrollFrame
 const fitZoom=()=>clamp(Math.min(viewport.clientWidth/width,viewport.clientHeight/height,1.3),.08,2.4)
 const fitted=()=>Math.abs(z-fitZoom())<.001
 const observer=new ResizeObserver(()=>{if(!drag&&boxes.size)place()})
 const position=({x,y,key})=>{
  const box=boxes.get(key)
  box.style.left=px(x);box.style.top=px(y)
 }
 function attach(){
  observer.disconnect()
  drag=null;cancelAnimationFrame(scrollFrame)
  boxes=new Map([...panel.querySelectorAll('[data-rack-node]')].map(e=>[e.dataset.rackNode,e]))
  for(const n of rack().nodes){
   const box=boxes.get(n.key)
   const faceWidth=geometry[face(n.p)]?.w||0
   box.style.setProperty('--width',px(Math.max(315,Math.ceil(1.2*faceWidth),Math.ceil(1.2*Number(box.style.getPropertyValue('--rp-w'))))))
   const monitor=box.querySelector('.rail-host')
   if(monitor){monitor.open=true;monitor.querySelector('summary').hidden=true}
   observer.observe(box)
  }
  arrange(false)
 }
 function arrange(all=true){
  const nodes=rack().nodes,cols=Math.max(3,Math.ceil(Math.sqrt(nodes.length*1.65)))
  let x=gap,y=gap,h=0
  const taken=[]
  nodes.forEach((n,i)=>{
   const b=boxes.get(n.key)
   if(i&&i%cols===0){x=gap;y+=h+gap;h=0}
   const io=patchPorts(n.p)
   const bh=Math.max(b.offsetHeight,426+21*Math.max(io.inputs.length,io.outputs.length),n.p.id==='volts'?1100:653)
   if(all||!Number.isFinite(n.x)||!Number.isFinite(n.y)){
    n.x=x;n.y=y
    let hit
    while((hit=taken.find(a=>n.x<a.right&&n.x+b.offsetWidth+gap>a.x&&n.y<a.bottom&&n.y+bh+gap>a.y))){
     n.x=hit.right
     if(n.x>cols*360){n.x=gap;n.y=Math.max(hit.bottom,n.y)}
    }
   }
   taken.push({x:n.x,y:n.y,right:n.x+b.offsetWidth+gap,bottom:n.y+bh+gap})
   h=Math.max(h,bh)
   x+=b.offsetWidth+gap
   position(n)
  })
  place(all||!rack().zoom)
 }
 function place(fit=false){
  width=height=1
  for(const n of rack().nodes){
   const box=boxes.get(n.key)
   width=Math.max(width,n.x+box.offsetWidth+gap)
   height=Math.max(height,n.y+box.offsetHeight+gap)
  }
  const w=viewport.clientWidth,h=viewport.clientHeight
  z=clamp(fit?fitZoom():rack().zoom||1,.08,2.4)
  rack().zoom=z
  Object.assign(desk.style,{width:px(width),height:px(height),transform:'scale('+z+')',left:px(Math.max(0,(w-width*z)/2)),top:px(Math.max(0,(h-height*z)/2))})
  extent.style.width=px(width*z);extent.style.height=px(height*z)
  $('scale').textContent=Math.round(z*100)+'%'
  invalidate();draw()
 }
 function reveal(key){
  const b=boxes.get(key);if(!b)return
  const x=b.offsetLeft*z,y=b.offsetTop*z
  if(x<viewport.scrollLeft||x+b.offsetWidth*z>viewport.scrollLeft+viewport.clientWidth)viewport.scrollLeft=x-gap*z
  if(y<viewport.scrollTop||y+b.offsetHeight*z>viewport.scrollTop+viewport.clientHeight)viewport.scrollTop=y-gap*z
  invalidate()
 }
 function zoom(by){
  rack().zoom=z*by;place(!by)
  if(by)reveal(rack().active)
  commit('zoom')
 }
 $('minus').onclick=()=>zoom(1/1.2);$('plus').onclick=()=>zoom(1.2)
 $('scale').onclick=()=>zoom(0)
 $('arrange').onclick=()=>{arrange();commit()}
 panel.addEventListener('dblclick',e=>{
  const head=e.target.closest('.rp-head')
  if(!head)return
  const box=head.closest('[data-rack-node]')
  const next=Math.min(1.45,(viewport.clientWidth-2*gap)/box.offsetWidth,(viewport.clientHeight-2*gap)/box.offsetHeight)
  zoom(Math.abs(z-next)<.01?0:next/z)
 })
 window.addEventListener('resize',()=>{if(boxes.size)place()})
 panel.addEventListener('pointerdown',e=>{
  if(e.button!==0)return
  const box=e.target.closest('[data-rack-node]');if(!box)return
  const key=box.dataset.rackNode
  focus(key)
  const head=e.target.closest('.rp-head')
  if(!head)return
  const n=rack().nodes.find(o=>o.key===key)
  drag={head,n,x:n.x,y:n.y,s:e.clientX,t:e.clientY,id:e.pointerId,
   sx:viewport.scrollLeft,sy:viewport.scrollTop}
  head.setPointerCapture(e.pointerId)
 },true)
 panel.addEventListener('click',e=>{
  if(!e.detail&&e.target.closest('.rp-head'))focus(e.target.closest('[data-rack-node]').dataset.rackNode)
 })
 function move(){
  if(!drag)return
  const {n,x,y,s,t,mx,my,sx,sy}=drag,r=viewport.getBoundingClientRect()
  const dx=mx>r.right-24?10:mx<r.left+24?-10:0,dy=my>r.bottom-24?10:my<r.top+24?-10:0
  if(dx>0&&viewport.scrollLeft+viewport.clientWidth>=viewport.scrollWidth-1)
   extent.style.width=px(viewport.scrollWidth+dx)
  if(dy>0&&viewport.scrollTop+viewport.clientHeight>=viewport.scrollHeight-1)
   extent.style.height=px(viewport.scrollHeight+dy)
  if(dx||dy){
   viewport.scrollBy(dx,dy);scrollFrame=requestAnimationFrame(move)
  }
  n.x=clamp(Math.round(x+(mx-s+viewport.scrollLeft-sx)/z),0,99000)
  n.y=clamp(Math.round(y+(my-t+viewport.scrollTop-sy)/z),0,99000)
  position(n);invalidate();draw()
 }
 panel.addEventListener('pointermove',e=>{
  if(e.pointerId!==drag?.id)return
  drag.mx=e.clientX;drag.my=e.clientY
  if(Math.hypot(drag.mx-drag.s,drag.my-drag.t)<3&&!drag.moved)return
  drag.moved=true
  cancelAnimationFrame(scrollFrame);move()
 })
 function release(e){
  if(e.pointerId!==drag?.id)return
  const {x,y,n}=drag;drag=null;cancelAnimationFrame(scrollFrame)
  place()
  if(x!==n.x||y!==n.y){reveal(n.key);commit()}
  else commit('focus')
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])panel.addEventListener(event,release)
 return {attach,reveal,place,fitted,boxes:()=>boxes}
}
