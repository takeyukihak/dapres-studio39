// Live contact plate. Only an intentional touch changes the local input.
// The pressure setting, gestures and display do not become preset fields.
import {inputs} from './circuits.js'
import {crossings,drawRelief} from './ears-ridges.js'
const unit=x=>Math.max(0,Math.min(1,x))
const percent=x=>Math.round(100*x)+'%'
export function touchPoint(event,rect,pressure){
 const {clientX,clientY,pointerType,pressure:reported}=event
 // 0.5 is the standard pressed value for non pressure-sensitive devices.
 const scale=pointerType!=='mouse'&&reported>0&&reported<=1?reported*2:1
 return {x:unit((clientX-rect.left)/rect.width),y:unit((clientY-rect.top)/rect.height),force:unit(pressure*scale)}
}
// One column per 64 samples. A trace contains up to 24 complete 1024-frame
// packets. Hold the last response after the plate has gone quiet.
const columns=384
export class ContactTrace{
 constructor(){this.rows=Array.from({length:5},()=>new Float32Array(columns));this.clear()}
 clear(){for(const row of this.rows)row.fill(0);this.offset=0;this.wait=24;this.ready=false}
 add(f){
  if(f?.ears?.length!==2048||f?.jack?.length!==3072)return false
  const {ears,jack}=f
  let moving=false
  for(let i=0;i<1024;i++)if(ears[1024+i]){moving=true;break}
  if(moving)this.wait=0
  else if(this.wait>=23)return false
  else this.wait++
  this.ready=true
  const [piezo,audio,env,gate,onset]=this.rows
  for(let bin=0;bin<16;bin++){
   const col=this.offset
   let a=0,b=0,c=0,d=0,e=0
   for(let i=bin*64;i<(bin+1)*64;i++){
    a=Math.max(a,Math.abs(ears[i]))
    b=Math.max(b,Math.abs(jack[i]))
    c=Math.max(c,jack[1024+i])
    d=Math.max(d,jack[2048+i])
    e=Math.max(e,ears[1024+i])
   }
   piezo[col]=a;audio[col]=b;env[col]=c;gate[col]=d;onset[col]=e
   this.offset=(col+1)%columns
  }
  return true
 }
 draw(g,w,h){
  const blue='#0048bd',red='#fe021e',silver='#e1e1e1',yellow='#f5ed59'
  const sc=w/columns,base=h*.55
  const [piezo,audio,env,gate,onset]=this.rows
  const peak=this.rows.map(row=>Math.max(...row))
  const amp=.36*h/Math.max(1,peak[0],peak[1])
  g.fillStyle=blue;g.fillRect(0,0,w,h)
  g.fillStyle=silver;g.globalAlpha=.25
  for(let j=1;j<8;j++)g.fillRect(w*j/8,0,1,h)
  g.fillRect(0,base,w,1);g.globalAlpha=1
  for(let j=0;j<columns;j++){
   const i=(j+this.offset)%columns,x=sc*j,b=Math.max(1,sc+.25)
   if(gate[i]>4){g.fillStyle=red;g.fillRect(x,0,b,h*.08)}
   if(onset[i]){g.fillStyle=yellow;g.fillRect(x,h*.12,b+1,h*.78)}
   if(audio[i]){g.fillStyle=silver;g.fillRect(x,base-audio[i]*amp,b,audio[i]*amp)}
   if(piezo[i]){g.fillStyle=yellow;g.fillRect(x,base,b,piezo[i]*amp)}
  }
  g.beginPath()
  for(let j=0;j<columns;j++){
   const i=(j+this.offset)%columns
   g.lineTo(sc*j,base-env[i]*amp)
  }
  g.strokeStyle=red;g.lineWidth=1.6;g.stroke()
  return peak
 }
}
export function createEarDesk(root,{get,post,apply,live,start,blocked,automatic}){
 const make=(tag,parent,cl,label)=>{
  const el=document.createElement(tag)
  if(tag==='button')el.type='button'
  el.className='ec-'+cl
  if(label)el.textContent=label
  parent.append(el)
  return el
 }
 const tools=make('div',root,'tools')
 make('strong',tools,'title','Contact mic')
 const label=make('label',tools,'pressure','Pressure')
 const pressure=make('input',label,'input')
 Object.assign(pressure,{type:'range',min:1,max:100,step:1,value:86})
 const amount=make('output',label,'amount','86%')
 const status=make('span',tools,'status')
 status.setAttribute('role','status')
 const back=make('button',tools,'back','Return')
 const pad=make('button',root,'pad')
 pad.setAttribute('aria-label','Tap or rub the virtual contact plate. Move with the cursor keys. Press Space or Enter to strike.')
 const ridges=make('canvas',pad,'ridges')
 ridges.setAttribute('aria-hidden','true')
 let drawn=false,entries=0
 const pin=make('i',pad,'point')
 const coordinate=make('span',pad,'xy')
 const capture=make('div',root,'capture')
 const head=make('div',capture,'line')
 make('strong',head,'window','Peak · 512 ms')
 const gate=make('span',head,'gate','Gate')
 const chart=make('canvas',capture,'chart')
 chart.setAttribute('aria-label','Peak volts over 512 milliseconds. Silver audio above zero, yellow piezo below. Red envelope and gate strip.')
 const figures=make('div',capture,'line')
 const values=['Piezo','Audio','Env'].map(name=>{
  const pair=make('div',figures,'pair')
  make('span',pair,'name',name)
  return make('b',pair,'volts','—')
 })
 const message=make('span',root,'hint')
 const trace=new ContactTrace()
 let active=false,previous=0,current=null,queue=[],last={x:.5,y:.5},target=null
 const pointers=new Map()
 const force=()=>Number(pressure.value)/100
 function locate(pt){
  last={x:pt.x,y:pt.y}
  pin.style.left=percent(pt.y);pin.style.top=percent(1-pt.x)
  coordinate.textContent='X '+percent(pt.y)+'   Y '+percent(1-pt.x)+(entries?'   /   '+entries+(entries===1?' ridge':' ridges'):'')
  const actual=pt.force??force()
  amount.textContent=percent(actual)
  pin.style.width=(1.3+1.55*actual)+'em'
  if(target){
   target.style.setProperty('--ex',percent(pt.x))
   target.style.setProperty('--ey',percent(pt.y))
  }
 }
 pressure.oninput=()=>locate(last)
 function paint(){
  if(root.hidden)return
  const w=chart.clientWidth,h=chart.clientHeight
  if(w<1||h<1)return
  const scale=Math.min(globalThis.devicePixelRatio||1,2)
  if(chart.width!==Math.round(w*scale))chart.width=Math.round(w*scale)
  if(chart.height!==Math.round(h*scale))chart.height=Math.round(h*scale)
  const g=chart.getContext('2d')
  g.setTransform(chart.width/w,0,0,chart.height/h,0,0)
  const peaks=trace.draw(g,w,h)
  for(let i=0;i<3;i++)values[i].textContent=trace.ready?peaks[i].toFixed(2)+' V':'—'
  gate.dataset.high=peaks[3]>4?'1':'0'
  gate.textContent=peaks[3]>4?'Gate detected':'Gate'
 }
 const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(paint):null
 observer?.observe(chart)
 function reset(){
  if(active)post({ears:{kind:'stop'}})
  active=false;current=null;queue=[];entries=0;pointers.clear()
  pad.dataset.down='0';target?.removeAttribute('data-contact')
  trace.clear();paint();locate(last)
 }
 function sync(){
  const p=get()
  root.hidden=p?.id!=='ears'
  if(root.hidden){if(current)reset();return}
  if(!drawn){drawRelief(ridges);drawn=true}
  const locked=blocked()
  // In particular, a pinned Audio in needs the previous Left or Right
  // selection restored. An open local jack would mask that feed.
  if(active&&locked&&current===p&&p.wires.inputs[0]===0){leave();return}
  if(current!==p||active&&p.wires.inputs[0]!==0){
   reset();current=p
  }
  if(active&&live())while(queue.length)post({ears:queue.shift()})
  pad.disabled=locked
  back.hidden=!active
  back.textContent=previous?'Restore '+inputs[previous]:'Auto strikes'
  status.textContent=locked?'Input patched':active?'Manual · Input open':'Input · '+inputs[p.wires.inputs[0]]
  message.textContent=locked?'Unpatch the input to play the contact plate.':active?'Tap for impact. Drag to rub. Panel sets piezo level and decay.':'Tap or rub to open the local input and play the plate. No microphone needed.'
 }
 function leave(){
  if(!active)return
  const p=get(),restore=current===p&&p.wires.inputs[0]===0
  reset()
  if(restore){p.wires.inputs[0]=previous;apply(true)}
 }
 back.onclick=leave
 function send(kind,pt){
  const p=get()
  if(!p||p.id!=='ears'||blocked()||kind==='rub'&&!active)return
  const event={kind,...pt}
  if(!active){
   automatic()
   previous=p.wires.inputs[0];current=p;active=true
   p.wires.inputs[0]=0
   apply(false)
  }
  if(live())post({ears:event})
  else{
   if(queue.length<64)queue.push(event)
   if(queue.length===1)start()
  }
 }
 function tap(pt){locate(pt);send('tap',pt)}
 function strike(){
  if(!active||blocked())return false
  tap({...last,force:force()});return true
 }
 function attach(el,select){
  const point=e=>{
   const pt=touchPoint(e,el.getBoundingClientRect(),force())
   return el===pad?{x:1-pt.y,y:pt.x,force:pt.force}:pt
  }
  if(el!==pad){target=el;locate(last)}
  el.onpointerdown=e=>{
   if(e.button!==0)return
   select?.()
   if(blocked())return
   e.preventDefault()
   el.setPointerCapture(e.pointerId)
   const pt=point(e)
   entries=0
   pointers.set(e.pointerId,{...pt,time:e.timeStamp})
   pad.dataset.down='1';target?.setAttribute('data-contact','1')
   tap(pt)
  }
  el.onpointermove=e=>{
   const old=pointers.get(e.pointerId)
   if(!old)return
   const pt=point(e)
   const d=Math.hypot(pt.x-old.x,pt.y-old.y)
   const duration=Math.max(1,e.timeStamp-old.time||16)
   const speed=1000*d/Math.max(4,duration)
   const ridges=crossings(old,pt)
   entries+=ridges.length
   locate(pt)
   if(!d)return
   pointers.set(e.pointerId,{...pt,time:e.timeStamp})
   send('rub',{...pt,duration,ridges,force:pt.force*Math.sqrt(unit(speed/2.7))})
  }
  const end=e=>{
   if(!pointers.delete(e.pointerId)||pointers.size)return
   pad.dataset.down='0';target?.removeAttribute('data-contact');locate(last)
  }
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=end
  el.onclick=e=>{
   if(!e.detail){select?.();tap({...last,force:force()})}
  }
  el.onkeydown=e=>{
   const dx=+(e.key==='ArrowRight')-(e.key==='ArrowLeft')
   const dy=+(e.key==='ArrowDown')-(e.key==='ArrowUp')
   if(!dx&&!dy)return
   e.preventDefault();e.stopPropagation()
   const s=e.shiftKey ? .01 : .05
   locate({x:unit(last.x+s*(el===pad?-dy:dx)),y:unit(last.y+s*(el===pad?dx:dy))})
  }
 }
 attach(pad)
 locate(last)
 return {attach,sync,reset,leave,strike,startup:()=>queue.splice(0),add(f){if(active&&trace.add(f))paint()}}
}
