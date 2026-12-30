import {signalPath} from './path-data.js'
import {paths,multiPath} from './path-data.js'
import {diagram} from './diagrams.js'
const $=id=>document.getElementById(id)
const defaults={rings:1,plaits:1,marbles:2,clouds:1,beads:1,warps:1,branches:1,grids:0,elements:1,tides2:1,ripples:1}
export function principle(){
 const c=$('model'),ctrl=$('controls'),seq=$('paths'),box=$('principle'),items=[...seq.children]
 let state,row,k,slider,drag,last='',min=0,max=100,level=0,visible=true
 const additive=()=>state?.id==='plaits'&&state.mode===12&&k===1
 function paint(){
  if(!visible||box.hidden||!row)return
  const w=c.clientWidth,h=c.clientHeight,d=Math.min(2,devicePixelRatio)
  if(!w||!h)return
  if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}
  const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0)
  diagram(g,w,h,additive()?'additive':row[k][2],level,state)
 }
 function render(){
  if(!row)return
  const [name,i,figure,meaning]=row[k],control=ctrl.children[i]
  if(!control)return
  slider=control.querySelector('input[type=range]')
  const can=slider&&!control.hidden&&!slider.disabled
  const label=can?control.firstChild.textContent.trim():name
  const value=can?control.querySelector('output').textContent:''
  for(const [j,btn] of items.entries()){
   btn.setAttribute('aria-pressed',k===j)
   btn.textContent=row[j][0]
  }
  for(const ch of ctrl.children)ch.classList.toggle('linkedParam',can&&visible&&ch===control)
  if(!can)slider=null
  min=+slider?.min||0;max=+slider?.max||100
  level=can?(+slider.value-min)/(max-min):.5
  $('modelName').textContent=label
  $('modelValue').textContent=value
  $('meaning').textContent=additive()?'Harmonics shapes 24 partials. Timbre moves the centre. Morph narrows the band.':meaning
  c.tabIndex=can?0:-1
  c.setAttribute('aria-label',label+' diagram')
  c.setAttribute('aria-disabled',String(!can))
  c.setAttribute('aria-valuenow',Math.round(level*100))
  c.setAttribute('aria-valuetext',value)
  c.title=can?'Drag sideways to change '+label+'. Use the arrow keys for smaller steps.':'Schematic'
  paint()
 }
 function sync(p){
  state=p
  const key=p.id==='yarns'&&p.yarns?.enabled?'multi':p.id
  row=signalPath(p) || (key==='multi'?multiPath:paths[key])
  if(key!==last){
   last=key
   k=defaults[key]??0
   drag=null
  }
  render()
 }
 function show(v){
  visible=v
  $('desk').classList.toggle('wide',!v);$('how').hidden=v
  $('less').setAttribute('aria-expanded',v)
  render()
  window.dispatchEvent(new Event('resize'))
 }
 $('less').onclick=()=>show(false);$('how').onclick=()=>show(true)
 for(const [j,el] of items.entries())el.onclick=()=>{k=j;render()}
 function change(v){
  if(!slider||slider.disabled)return
  slider.value=Math.min(max,Math.max(min,v))
  slider.dispatchEvent(new Event('input',{bubbles:true}))
  render()
 }
 c.onpointerdown=e=>{
  if(!slider||e.button!==0||drag)return
  c.setPointerCapture(e.pointerId);drag=[e.pointerId,e.clientX,+slider.value]
 }
 c.onpointermove=e=>{
  if(drag?.[0]!==e.pointerId)return
  change(drag[2]+(e.clientX-drag[1])*(max-min)/c.clientWidth*(e.shiftKey?.1:1))
 }
 c.onlostpointercapture=()=>{drag=null}
 c.onkeydown=e=>{
  if(!slider)return
  const delta=Math.max(+slider.step||.1,(max-min)/(e.shiftKey?1000:100))
  const dest={ArrowLeft:+slider.value-delta,ArrowDown:+slider.value-delta,ArrowRight:+slider.value+delta,ArrowUp:+slider.value+delta,Home:min,End:max}[e.key]
  if(dest!==undefined){e.preventDefault();change(dest)}
 }
 ctrl.addEventListener('input',e=>{
  if(!row||!visible||!e.isTrusted||e.target.type!=='range')return
  const i=Array.from(ctrl.children).indexOf(e.target.closest('label'))
  const j=row.findIndex(a=>a[1]===i)
  if(j!==-1&&j!==k){k=j;render()}
 })
 new ResizeObserver(paint).observe(c)
 return {paint,sync}
}
