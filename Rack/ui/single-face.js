// SPDX-License-Identifier: AGPL-3.0-only
// CAD measurements and layouts are CC BY-SA 3.0. See faces/README.txt.
import {layout} from '../web/studio/hw-map.js'
import {geometry} from '../web/studio/hw-geometry.js'
import {scores,Curve} from '../web/studio/inflection-core.js'
import {binding} from './single-layout.js'

const size={screw:9,button:15,knob:38,big:51,trim:22,mini:18,led:8,switch:14,in:22,out:22}
const percent=t=>100*t+'%'
function reference(){
 const parts=[[72,110],[36,191],[108,191],[36,267],[108,267]].map(([x,y],i)=>({x,y,kind:i?'knob':'big',key:'v'+i}))
 parts.push({kind:'screen',x:72,y:48,w:108,h:32})
 for(const x of [17,127])for(const y of [9,355])parts.push({kind:'screw',x,y})
 return parts
}
function score(root,model,api){
 const {element,clamp,value,set,start,finish,show}=api
 const ctl=id=>model.controls.get(id)
 const group=element(root,'div',null,'score')
 const menu=element(group,'div',null,'score-tools')
 const presets=element(menu,'select')
 presets.setAttribute('aria-label','Score')
 presets.append(new Option('Custom',''))
 presets.options[0].disabled=true
 scores.forEach(([name],i)=>presets.append(new Option(name,i)))
 function apply(index){
  const [,h,t,art,tempo,base,range]=scores[index]
  const values={art:art/100,tempo,root:base,span:range}
  h.forEach((v,i)=>{values['h'+i]=v;values['t'+i]=t[i]})
  return values
 }
 presets.onchange=()=>{for(const [name,v] of Object.entries(apply(+presets.value)))set(ctl(name),v,true)}
 const rotate=element(menu,'button','Rotate')
 rotate.onclick=()=>{
  const old=Array.from({length:8},(_,i)=>value(ctl('h'+i)))
  for(let i=0;i<8;i++)set(ctl('h'+i),old[(i+7)%8])
 }
 const panel=element(group,'div',null,'score-box')
 const line=element(panel,'canvas')
 const nodes=Array.from({length:8},(_,i)=>{
  const b=element(panel,'button',i+1,'point'),x=ctl('t'+i),y=ctl('h'+i)
  b.onpointerdown=e=>{
   if(e.button!==0)return
   b.setPointerCapture(e.pointerId);start(x);start(y)
  }
  b.onpointermove=e=>{
   if(!b.hasPointerCapture(e.pointerId))return
   const r=panel.getBoundingClientRect()
   const lo=i?value(ctl('t'+(i-1)))+.047:.024,hi=i<7?value(ctl('t'+(i+1)))-.047:.976
   set(x,clamp(((e.clientX-r.left)/r.width-.05)/.9,lo,hi))
   set(y,clamp((.9-(e.clientY-r.top)/r.height)/.8,0,1));show(y)
  }
  b.onlostpointercapture=()=>{finish(x);finish(y)}
  b.onkeydown=e=>{
   if(!e.key.startsWith('Arrow'))return
   e.preventDefault()
   const axis=['ArrowLeft','ArrowRight'].includes(e.key)?x:y
   set(axis,value(axis)+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)*(e.shiftKey?.001:.01))
  }
  return {b,x,y}
 })
 const sync=()=>{
  const d=Math.min(2,window.devicePixelRatio||1),w=panel.clientWidth,h=panel.clientHeight
  if(!w||!h)return
  line.width=w*d;line.height=h*d
  const c=line.getContext('2d')
  c.scale(d,d)
  const t=[]
  nodes.forEach(({x},i)=>t.push(clamp(value(x),i?t[i-1]+.047:.024,.976-(7-i)*.047)))
  const curve=new Curve({h:nodes.map(({y})=>value(y)),t,art:value(ctl('art'))*100,bpm:value(ctl('tempo')),root:value(ctl('root')),span:value(ctl('span'))})
  c.lineWidth=2;c.strokeStyle='#f5ed59';c.fillStyle='#fe021e';c.beginPath()
  const samples=Math.ceil(w*d)
  for(let i=0;i<=samples;i++){
   const f=i/samples,x=w*(.05+.90*f)
   c.lineTo(x,h*(.90-.80*curve.at(f)))
   if(curve.gate(f))c.fillRect(x,h*.963,1,3)
  }
  c.stroke()
  for(const [i,{b,x,y}] of nodes.entries()){
   const u=.05+.90*t[i],v=.90-.80*value(y)
   b.style.left=percent(u);b.style.top=percent(v)
   b.setAttribute('aria-label',x.name+' '+value(x).toFixed(3)+' / '+y.name+' '+value(y).toFixed(3))
   c.lineTo(w*u,h*v)
  }
  const idx=scores.findIndex((_,i)=>Object.entries(apply(i)).every(([name,v])=>Math.abs(value(ctl(name))-v)<.0001))
  presets.value=idx<0?'':idx
 }
 const observer=new ResizeObserver(sync)
 observer.observe(panel)
 return {sync,dispose:()=>observer.disconnect()}
}
export function surface(root,model,api){
 if(model.kind===29)return score(root,model,api)
 const {element,value,low,set,text,show,start,finish,clamp}=api
 const {face,controls}=model
 const box=element(root,'div',null,'rack-instrument'),plate=element(box,'div',null,'rp-plate')
 const g=geometry[face]||{w:144,h:364.25},list=geometry[face]?layout(face):reference()
 const syncs=[]
 box.style.setProperty('--rp-w',g.w);box.style.setProperty('--rp-h',g.h)
 box.dataset.face=face
 if(geometry[face])plate.style.backgroundImage='url("./faces/'+face+'.svg")'
 function at(el,x,y,w,h){
  Object.assign(el.style,{left:percent(x/g.w),top:percent(y/g.h),width:percent(w/g.w),height:percent(h/g.h)})
 }
 let blend=0
 for(const part of list){
  const {kind,key,x,y,opts={}}=part
  if(kind==='slot')continue
  const socket=kind==='in'||kind==='out'
  const partWidth=opts.size??size[kind]??part.w
  const read=()=>controls.get(binding(model,part,blend))
  const fixed=['screw','pad','screen','led'].includes(kind)||socket
  const modeButton=model.kind===4&&key==='e7'
  const active=!fixed&&(!!read()||modeButton)
  const el=element(plate,active?'button':'span',null,socket?'rp-port':'rp-piece rp-'+kind)
  const cap=element(el,'i',null,socket?'rp-nut':null)
  at(el,x,y,kind==='slider'?22:kind==='pad'?54:partWidth,kind==='switch'?26:['slider','screen'].includes(kind)?part.h:kind==='pad'?117:partWidth)
  if(socket){
   el.style.setProperty('--rp-outer',partWidth+'em')
   if(kind==='out')el.dataset.out=''
  }
  if(kind==='screen')syncs.push(()=>{
   const c=controls.get('mode')||controls.get('model')
   cap.textContent=c?text(c).slice(0,6).toUpperCase():face==='volts'?'+5 V REF':''
  })
  if(kind==='led'){
   syncs.push(()=>{
    let lamp=0
    if(face==='rings'&&key==='mode')lamp=model.p.model.value===12?3:1+model.p.model.value%3
    if(face==='plaits'&&model.ix<24&&[4,7,8,9,10,11,14,15].indexOf(part.slot)===model.ix%8)lamp=1+Math.floor(model.ix/8)
    if(face==='clouds'&&part.slot===3+blend)lamp=1
    el.dataset.lamp=String(lamp)
   })
  }
  if(!active){
   if(!fixed)el.classList.add('unbound')
   el.setAttribute('aria-hidden','true')
   continue
  }
  if(modeButton){
   el.title='Blend destination';el.setAttribute('aria-label',el.title)
   el.onclick=()=>{blend=(blend+1)%4;sync();show(controls.get(['mix','spread','feedback','reverb'][blend]))}
   continue
  }
  const wheel=['big','trim','knob','mini','slider'].includes(kind)
  if(face==='volts')at(element(plate,'span',read().name,'rp-legend'),x,y+32,68,14)
  const reverse=opts.reverse?-1:1
  let drag
  el.onfocus=el.onmouseenter=()=>show(read())
  if(wheel){
   el.setAttribute('role','slider');el.setAttribute('aria-orientation','vertical')
   el.onpointerdown=e=>{
    if(e.button!==0)return
    e.preventDefault();el.setPointerCapture(e.pointerId)
    const c=read()
    drag={x:e.clientX,y:e.clientY,c,v:value(c)}
    start(c);el.classList.add('rp-drag');show(c)
   }
   el.onpointermove=e=>{
    if(!drag||!el.hasPointerCapture(e.pointerId))return
    const {x,y,v,c}=drag
    const d=(y-e.clientY+e.clientX-x)*reverse/(e.shiftKey?1500:150)
    set(c,clamp(v+d*(c.param.max-low(c)),low(c),c.param.max));show(c)
   }
   el.onlostpointercapture=()=>{
    if(!drag)return
    const {c}=drag;drag=null;el.classList.remove('rp-drag');finish(c)
   }
   el.onkeydown=e=>{
    const c=read(),v=value(c),step=c.param.step||(e.shiftKey?.001:.01)
    const next={ArrowUp:v+step,ArrowRight:v+step,ArrowDown:v-step,ArrowLeft:v-step,Home:low(c),End:c.param.max}[e.key]
    if(next==null)return
    e.preventDefault();set(c,clamp(next,low(c),c.param.max));show(c)
   }
   el.ondblclick=()=>{const c=read();set(c,c.inherited!=null?c.param.min:c.param.initial);show(c)}
  }else el.onclick=e=>{
   const c=read(),v=value(c),first=low(c),last=face==='plaits'?23:c.param.max
   const delta=(e.shiftKey?-1:1)*(face==='plaits'&&part.slot===2?-1:1)
   const next=v+delta
   set(c,next>last?first:next<first?last:next);show(c)
  }
  syncs.push(()=>{
   const c=read(),p=c.param,v=value(c)
   const u=clamp((v-low(c))/(p.max-low(c)||1),0,1),t=reverse===1?u:1-u
   el.dataset.param=p.id
   el.title=c.name+'  /  '+text(c)
   el.setAttribute('aria-label',c.name)
   el.style.setProperty('--rp-level',percent(wheel?1-t:.24+.52*t))
   if(wheel){
    el.style.setProperty('--rp-turn',(t-.5)*288+'deg')
    el.setAttribute('aria-valuenow',v);el.setAttribute('aria-valuetext',text(c))
    el.setAttribute('aria-valuemin',low(c));el.setAttribute('aria-valuemax',p.max)
   }else if(p.max-low(c)===1){
    el.setAttribute('aria-pressed',String(!!v));el.classList.toggle('rp-on',!!v)
   }
  })
 }
 const sync=()=>syncs.forEach(f=>f())
 let observer
 if(!CSS.supports('width','1cqw')){
  const resize=()=>{
   const unit=Math.min((root.clientWidth-20)/g.w,(root.clientHeight-20)/g.h)
   box.style.setProperty('--unit',Math.max(.01,unit)+'px')
  }
  observer=new ResizeObserver(resize);observer.observe(root);resize()
 }
 return {sync,dispose:()=>observer?.disconnect()}
}
