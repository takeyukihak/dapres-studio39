// Cable endpoints are measured from the two different panel layouts.
// The svg is purely visual. Only the larger, transparent pick path is interactive.
export function lines({rack,link,highlight,select,status,describe}){
 const wrap=document.getElementById('desk'),svg=document.getElementById('wires')
 const parent=document.getElementById('nodes')
 const terminals='button[data-node][data-in],button[data-node][data-out]'
 const same=(a,b)=>a&&a.key===b.key&&a.id===b.id&&a.dir===b.dir
 let held=null,drag=null,preview=null,ignore=false,raf=0,ports=new Map()
 const traces=new Map(),buttons=()=>Array.from(parent.querySelectorAll(terminals))
 const endpoint=b=>({key:b.dataset.node,dir:'out' in b.dataset?'out':'in',id:b.dataset.out??b.dataset.in})
 const key=(n,dir,id)=>n+'|'+dir+'|'+id
 const pick=(e,dir)=>ports.get(key(dir==='out'?e.from:e.to,dir,dir==='out'?e.out:e.input))
 function pos(b,r){
  const j=b.matches('.r-jack')?b.querySelector('i'):b,a=j.getBoundingClientRect()
  return [a.left+a.width/2-r.left,a.top+a.height/2-r.top]
 }
 const add=(tag,attrs)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const k in attrs)el.setAttribute(k,attrs[k])
  svg.append(el);return el
 }
 const color=i=>['#f5ed59','#fe021e','#e1e1e1','#fe021e'][i%4]
 function curve([x,y],[u,v],i,r){
  const dx=u-x,dy=v-y
  if(parent.classList.contains('studio')){
   if(dx>0&&dx<r.width*.24&&Math.abs(dy)<r.height*.58){
    const d=Math.max(20,Math.min(70,dx*.61))
    return 'M'+x+' '+y+' C'+(x+d)+' '+y+' '+(u-d)+' '+v+' '+u+' '+v
   }
   const offset=9+i%4*3,exit=x+offset,entry=u-offset
   const a=pick(rack().edges[i]||{},'out')?.closest('.r-module')
   const bounds=a?.getBoundingClientRect()
   const bridge=bounds?(dy>50?bounds.bottom-r.top+10+i%4*3:bounds.top-r.top-8-i%4*3):Math.max(y,v)+24
   return 'M'+x+' '+y+' C'+exit+' '+y+' '+exit+' '+y+' '+exit+' '+(y+Math.sign(bridge-y)*10)+' V'+bridge+' H'+entry+' V'+(v+Math.sign(bridge-v)*10)+' Q'+entry+' '+v+' '+u+' '+v
  }
  // On a stacked rack, keep the long run off the next instrument's dials.
  const src=pick(rack().edges[i],'out')?.closest('.rack-instrument')?.getBoundingClientRect()
  const dst=pick(rack().edges[i],'in')?.closest('.rack-instrument')?.getBoundingClientRect()
  if(src&&dst&&Math.abs(src.top-dst.top)>40){
   const lane=(x+u<r.width)?-3-i%4*3:r.width+3+i%4*3
   const bend=dy>0?24:-24
   return 'M'+x+' '+y+' Q'+x+' '+(y+bend)+' '+lane+' '+(y+bend)+' V'+(v-bend)+' Q'+u+' '+(v-bend)+' '+u+' '+v
  }
  const bottom=Math.min(r.height+10,Math.max(y,v)+Math.min(115,Math.max(50,Math.abs(dx)*.21))+i%4*13)
  return 'M'+x+' '+y+' C'+(x+dx*.08)+' '+bottom+' '+(u-dx*.08)+' '+bottom+' '+u+' '+v
 }
 function draw(){
  raf=0
  const r=wrap.getBoundingClientRect(),s=rack(),chosen=highlight()
  svg.replaceChildren();ports.clear();traces.clear();preview=null
  const hardware=!parent.classList.contains('studio')
  for(const b of buttons()){
   const j=endpoint(b)
   ports.set(key(j.key,j.dir,j.id),b)
   b.classList.remove('patched','chosen')
   b.classList.toggle('selected',!!same(held,j))
  }
  const edges=s.edges.map((e,i)=>({e,i})).sort((a,b)=>Number(a.e.id===chosen)-Number(b.e.id===chosen))
  for(const {e,i} of edges){
   const a=pick(e,'out'),b=pick(e,'in')
   if(!a||!b)continue
   const on=e.id===chosen
   for(const j of [a,b]){j.classList.add('patched');if(on)j.classList.add('chosen')}
   const d=curve(pos(a,r),pos(b,r),i,r)
   const width=hardware?5:3
   add('path',{d,stroke:hardware?'#001542':'#00328a','stroke-width':width+2,opacity:chosen&&!on?.25:.6})
   const path=add('path',{d,stroke:color(i),'stroke-width':width+(on?2:0),opacity:chosen&&!on?.42:1})
   if(e.out==='din')path.setAttribute('stroke-dasharray','7 4')
   const line=add('path',{d,stroke:'transparent','stroke-width':hardware?9:12,class:'pick'})
   line.style.strokeDasharray='0 12 '+Math.max(0,line.getTotalLength()-24)+' 12'
   line.onclick=()=>select(on?null:e.id)
   if(hardware){
    for(const j of [a,b]){
     const [cx,cy]=pos(j,r)
     add('circle',{cx,cy,r:6,fill:color(i),stroke:'#102444','stroke-width':1.5})
     add('circle',{cx,cy,r:2.1,fill:'#102444'})
    }
   }
   traces.set(e.id,{path,i,width,on})
  }
  if(drag?.moved)pointer(drag.x,drag.y)
 }
 const request=()=>{if(!raf)raf=requestAnimationFrame(draw)}
 function hint(){return held?describe(held)+(held.dir==='in'?'   /   Choose an output.':'   /   Choose an input.') : ''}
 function clear(keep=false){
  if(!keep)held=null
  ports.clear();drag=null;preview?.remove();preview=null;ignore=false
  document.getElementById('cancel').hidden=!held
  request()
 }
 function cancel(){clear(false)}
 function choose(b){
  const t=endpoint(b)
  if(same(held,t)){cancel();status('Connection cancelled.');return}
  if(!held||held.dir===t.dir){
   held=t;document.getElementById('cancel').hidden=false
   status(hint());request();return
  }
  const a=t.dir==='out'?t:held,z=t.dir==='in'?t:held
  cancel();link(a.key,a.id,z.key,z.id)
 }
 function pointer(x,y){
  const r=wrap.getBoundingClientRect(),[a,b]=pos(drag.b,r)
  preview??=add('path',{stroke:'#f5ed59','stroke-width':4,'stroke-dasharray':'6 4'})
  preview.setAttribute('d','M'+a+' '+b+' L'+(x-r.left)+' '+(y-r.top))
 }
 parent.addEventListener('pointerdown',e=>{
  const b=e.target.closest(terminals)
  if(!b||e.button!==0)return
  drag={b,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};ignore=false
  b.setPointerCapture(e.pointerId)
 })
 parent.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return
  if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return
  drag.moved=true;drag.x=e.clientX;drag.y=e.clientY
  pointer(drag.x,drag.y)
 })
 parent.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)clear(true)})
 parent.addEventListener('pointerup',e=>{
  if(drag?.id!==e.pointerId)return
  const {b,moved}=drag
  drag=null
  if(!moved)return
  preview?.remove();preview=null
  const t=document.elementsFromPoint(e.clientX,e.clientY).map(el=>el.closest(terminals)).find(Boolean)
  held=null;choose(b)
  if(t&&b!==t)choose(t)
  ignore=true
 })
 parent.addEventListener('click',e=>{
  const b=e.target.closest(terminals)
  if(!b)return
  if(!ignore||!e.detail)choose(b)
  ignore=false
 })
 document.getElementById('cancel').onclick=()=>{cancel();status('Connection cancelled.')}
 new ResizeObserver(request).observe(parent)
 document.fonts.ready.then(request)
 window.addEventListener('resize',request)
 return {request,cancel,color,clear,hint,meter(values){
  for(const {path,i,width,on} of traces.values()){
   const v=values[i*2+1]||0
   path.setAttribute('stroke-width',width+(on?2:0)+Math.min(1.4,v*.26))
  }
 }}
}
