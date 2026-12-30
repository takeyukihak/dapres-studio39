// SPDX-License-Identifier: AGPL-3.0-only
import {describe} from './single-layout.js'
import {surface} from './single-face.js'
const $=id=>document.getElementById(id)
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const asObject=value=>typeof value==='string'?JSON.parse(value):value
function element(parent,tag,text,cls){
 const el=document.createElement(tag)
 if(cls)el.className=cls
 if(text!=null)el.textContent=text
 if(tag==='button')el.type='button'
 parent.append(el)
 return el
}

let state,model,face,stamp='',views=[]
const held=new Map()
function send(param,gesture){
 window.studioPost(JSON.stringify({id:param.id,value:param.value,gesture}))
}
function start(c){
 if(!held.has(c.param.id)){
  held.set(c.param.id,c.param)
  send(c.param,'begin')
 }
}
function finish(c){
 if(held.delete(c.param.id))send(c.param,'end')
 if(!held.size)refresh()
}
function release(){
 for(const p of held.values())send(p,'end')
 held.clear()
}
window.addEventListener('blur',()=>{release();if(state)refresh()})
window.addEventListener('pagehide',release)
const choices=c=>c.choices||c.param.choices||[]
const low=c=>c.inherited==null?c.param.min:0
const value=c=>c.inherited!=null&&c.param.value<0?c.inherited:c.param.value
function text(c){
 const p=c.param,v=p.value
 if(c.inherited!=null&&v<0)return 'Auto'
 if(choices(c).length)return choices(c)[Math.round(v-p.min)]||p.text||String(v)
 if(c.bins)return String(Math.round(Math.fround(v)*c.bins))
 if(p.text&&!/^-?\d+(?:\.\d{5,})$/.test(p.text))return p.text
 return String(+v.toFixed(p.step>=1?0:p.step>=.1?1:3))
}
function write(c,v,gesture){
 if(!c||!Number.isFinite(v))return
 const p=c.param
 if(p.step>0)v=p.min+p.step*Math.round((v-p.min)/p.step)
 v=clamp(+v.toFixed(7),p.min,p.max)
 if(Math.abs(v-p.value)<1e-8)return
 p.value=v;p.text=''
 send(p,gesture)
}
function set(c,v,free=false){
 if(!free&&model.kind===29&&/^t[0-7]$/.test(c.param.id)){
  const i=+c.param.id[1],p=model.p
  v=clamp(v,i?p['t'+(i-1)].value+.047:.024,i<7?p['t'+(i+1)].value-.047:.976)
 }
 write(c,v,held.has(c.param.id)?'change':'set')
 refresh()
}
function show(c){
 $('readout').textContent=c.name+'   /   '+text(c)
}
function selectProgram(index){
 const setOne=(key,v)=>write(model.controls.get(key),v,'set')
 if(index<137)setOne('mode',index)
 setOne('padProgram',index>=137&&index<233?index-136:0)
 setOne('dubProgram',index>=233?index-232:0)
 refresh()
}
function programPicker(c){
 const s=element($('bank'),'select')
 s.setAttribute('aria-label','Program')
 let label='',group=s
 for(const [id,offset] of [['mode',0],['padProgram',136],['dubProgram',232]]){
  const v=model.controls.get(id)
  if(!v)continue
  choices(v).forEach((title,i)=>{
   if(i===0&&offset)return
   const ix=offset+i
   const route=model.product.routes.find(r=>ix<=r.end)
   const name=(route?.group||c.name)+(id==='padProgram'?' / '+['Original','Alt','Techno'][Math.floor((i-1)/32)]:'')
   if(label!==name){
    label=name;group=element(s,'optgroup');group.label=name
   }
   group.append(new Option(title,ix))
  })
 }
 s.onchange=()=>selectProgram(+s.value)
 views.push(()=>{s.value=String(model.ix)})
}
function addField(c){
 const p=c.param,id=p.id
 const menu=['mode','model','study','snap'].includes(id)
 if(model.kind===1&&model.controls.has('padProgram')){
  if(id==='mode')return programPicker(c)
  if(id==='padProgram'||id==='dubProgram')return
 }
 const parent=menu?$('bank'):id==='level'||id==='bypass'?$(id):$('controls')
 const entry=element(parent,'div',null,'field')
 entry.dataset.param=id
 const items=choices(c)
 const bool=['bypass','sync','freeze'].includes(id)
 if(bool){
  entry.classList.add('toggle')
  const b=element(entry,'button',c.name,'switch')
  b.onclick=()=>set(c,+(p.value<.5))
  views.push(()=>{b.setAttribute('aria-pressed',String(p.value>=.5))})
  return
 }
 const title=element(entry,'label',c.name)
 title.htmlFor='param-'+id;title.title=c.name
 if(items.length>1){
  const s=element(entry,'select');s.id=title.htmlFor
  items.forEach((name,i)=>s.append(new Option(name,p.min+i)))
  s.onchange=()=>set(c,+s.value)
  views.push(()=>{s.value=String(Math.round(p.value));s.title=text(c)})
  return
 }
 const input=element(entry,'input')
 Object.assign(input,{type:'range',id:title.htmlFor,min:low(c),max:p.max,step:p.step||.0001})
 input.onpointerdown=e=>{
  if(e.button!==0)return
  start(c);input.setPointerCapture(e.pointerId)
 }
 input.ondblclick=()=>set(c,p.initial)
 input.oninput=()=>{set(c,+input.value);show(c)}
 input.onpointerup=input.onlostpointercapture=input.onpointercancel=input.onblur=()=>{if(held.has(id))finish(c)}
 const out=element(entry,c.inherited!=null?'button':'output')
 if(c.inherited!=null){
  out.title='Return to Auto';out.setAttribute('aria-label',c.name+' · Auto')
  out.onclick=input.ondblclick=()=>set(c,p.min)
 }
 views.push(()=>{
  input.value=value(c)
  const printed=text(c)
  if(printed!==out.textContent)out.textContent=printed
  input.setAttribute('aria-valuetext',printed)
  input.style.setProperty('--value',100*(value(c)-low(c))/(p.max-low(c)||1)+'%')
 })
}
function build(){
 face?.dispose?.()
 views=[]
 for(const id of ['bank','controls','level','bypass','surface'])$(id).replaceChildren()
 const {product,id,kind,controls,route}=model
 $('number').textContent=String(kind).padStart(2,'0')
 $('name').textContent=product.title
 $('subtitle').textContent=product.desc
 $('face').textContent=kind===29?'Score   /   08':id==='tides2'?'Tides II':id[0].toUpperCase()+id.slice(1)
 $('hint').textContent=kind===29?'Drag a point to edit its time and height.':route?.prior.length?'Click a value to return to Auto.':'Use Studio Rack to patch jacks.'
 $('readout').textContent=route?.group||product.title
 for(const c of controls.values())addField(c)
 face=surface($('surface'),model,{element,clamp,low,value,text,set,start,finish,show})
}
function refresh(force=false){
 const next=describe(state)
 const key=[next.kind,next.ix,next.p.study?.value,next.p.alt4?.value>=1/6&&next.kind===6].join('/')
 if(force||stamp!==key&&!held.size){
  model=next;stamp=key;build()
 }
 for(const view of views)view()
 face?.sync()
}
function activity(a){
 const value=clamp(Number(a)||0,0,1)
 $('activity').setAttribute('aria-valuenow',value)
 $('activity').firstElementChild.style.transform='scaleX('+Math.sqrt(value)+')'
}
window.studioRestore=arg=>{
 release()
 state=asObject(arg)
 refresh(true);activity(state.activity)
}
window.studioFrame=arg=>{
 if(!state)return
 const f=asObject(arg)
 let changed=false
 state.params.forEach((p,i)=>{
  if(held.has(p.id)||!Number.isFinite(f.values?.[i]))return
  const text=f.texts?.[i]||''
  if(p.value!==f.values[i]||p.text!==text){p.value=f.values[i];p.text=text;changed=true}
 })
 if(changed)refresh()
 activity(f.activity)
}
window.studioPost('ready')
