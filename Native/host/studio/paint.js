import {lengthOf} from './marbles-length.js'
// A reversible edit layer above Marbles. It never writes to the random generator.
export const blank=()=>({steps:Array.from({length:4},()=>Array(16).fill(null)),mute:Array.from({length:4},()=>Array(16).fill(false))})
export const columns=lengthOf
export const range=(p,j=0)=>{const r=p.extras[j===3?19:8];return [r===2?-5:0,r?5:2]}
export function createPaint({get,send,play}){
 const $=id=>document.getElementById(id)
 const canvas=$('editMap'),bar=$('painter'),modes=['draw','rest','erase'],lanes=['X1','X2','X3','Y']
 const history=[]
 let layer=null,held=null,head=[-1,-1,-1,-1],last=blank(),stroke=null
 const stored=()=>get().paint??=blank()
 function remember(){
  history.push(structuredClone(stored()));if(history.length>80)history.shift()
  $('stepsUndo').disabled=false
 }
 function draw(){
  if(!get()||!layer)return
  const p=get(),n=columns(p),data=p.paint||blank()
  const W=canvas.clientWidth,H=canvas.clientHeight,r=Math.min(devicePixelRatio,2),x0=W>510?64:38,w=(W-x0)/n,h=H/4
  if(!W||!H)return
  if(canvas.width!==Math.round(W*r)||canvas.height!==Math.round(H*r)){canvas.width=Math.round(W*r);canvas.height=Math.round(H*r)}
  const g=canvas.getContext('2d')
  g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,W,H)
  const silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
  function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
  function text(x,y,str,size,color){g.fillStyle=color;g.font='bold '+size+'px Grotesk';g.fillText(str,x,y)}
  for(let j=0;j<4;j++){
   const y=j*h,[lo,hi]=range(p,j)
   rect(0,y,W,1,'#ffffff88')
   text(0,y+h*.58,lanes[j],Math.min(22,h*.35),silver)
   for(let i=0;i<n;i++){
    const x=x0+i*w,selected=held&&held.j===j&&held.i===i
    const pin=data.steps[j][i]!=null,muted=data.mute[j][i],v=pin?data.steps[j][i]:last.steps[j][i]
    const active=head[j]>=0&&head[j]%n===i
    rect(x,y,1,h,'#ffffff61')
    if(active)rect(x,y+1,w-1,4,red)
    if(muted){
     g.beginPath();g.moveTo(x+4,y+h-7);g.lineTo(x+w-4,y+7);g.strokeStyle=red;g.lineWidth=2;g.stroke()
    }else if(v!=null){
     const Y=y+7+(h-14)*Math.max(0,Math.min(1,(hi-v)/(hi-lo)))
     if(pin)rect(x+3,Y,w-6,Math.max(1,y+h-Y-3),'#ffffff28')
     rect(x+2,Y-2,w-4,pin?5:2,active?red:pin?yellow:silver)
     if(w>72&&h>56)text(x+6,Y>y+h*.6?y+18:y+h-7,v.toFixed(2),12,pin?yellow:silver)
    }else rect(x+w/2-1.5,y+h*.5,3,3,silver)
    if(selected)rect(x+1,y,2,h,yellow)
   }
  }
 }
 function edit(mode){
  layer=mode
  const solo=get()?.id==='marbles'&&bar.dataset.solo==='1'
  if(solo)$('scope').hidden=!!mode
  else if(get())$('sourceScope').hidden=!!mode
  canvas.hidden=!mode
  $('returnLive').hidden=!mode
  for(const k of modes)$(k).setAttribute('aria-pressed',k===mode)
  bar.parentElement.classList.toggle('editing',!!mode)
  $('cursor').textContent=mode?'Drag to edit · '+columns(get())+(columns(get())===1?' step':' steps'):''
  draw()
 }
 function reset(solo){
  $('scope').hidden=false
  bar.hidden=!get()
  bar.dataset.solo=solo?'1':'0'
  held=null;history.length=0;head.fill(-1);last=blank();$('stepsUndo').disabled=true
  edit(null)
 }
 function receive(events){
  if(!events?.length||!get())return
  const n=columns(get())
  for(const row of events)for(let j=0;j<4;j++)if(row[1]&(1<<j)){
   head[j]=row[8+j]??head[j]+1
   if(!(row[7]&(1<<j)))last.steps[j][head[j]%n]=row[2+j]
  }
  draw()
 }
 function point(e,first){
  const p=get(),r=canvas.getBoundingClientRect(),x0=r.width>510?64:38,n=columns(p)
  const i=Math.max(0,Math.min(n-1,Math.floor(n*(e.clientX-r.left-x0)/(r.width-x0))))
  const h=r.height/4,j=first?Math.max(0,Math.min(3,Math.floor((e.clientY-r.top)/h))):held.j
  const [lo,hi]=range(p,j),data=stored()
  if(first){remember();stroke=!data.mute[j][i]}
  let v=hi-(hi-lo)*Math.max(0,Math.min(1,(e.clientY-r.top-j*h-7)/(h-14)))
  if(!e.shiftKey)v=Math.round(12*v)/12
  const start=first?i:held.i
  for(let k=Math.min(start,i);k<=Math.max(start,i);k++){
   if(layer==='rest'){data.mute[j][k]=stroke;continue}
   data.mute[j][k]=false
   data.steps[j][k]=layer==='erase'?null:start===i?v:held.v+(v-held.v)*(k-start)/(i-start)
   if(layer==='draw'&&!e.shiftKey)data.steps[j][k]=Math.round(data.steps[j][k]*12)/12
  }
  held={j,i,v}
  $('cursor').textContent=lanes[j]+' / '+String(i+1).padStart(2,'0')+'   '+(data.mute[j][i]?'Rest':layer==='erase'?'Live':v.toFixed(3)+' V')
  draw();send()
 }
 canvas.onpointerdown=e=>{if(held)return;canvas.setPointerCapture(e.pointerId);point(e,true);play()}
 canvas.onpointermove=e=>{if(held&&canvas.hasPointerCapture(e.pointerId))point(e,false)}
 canvas.onlostpointercapture=()=>{held=null;draw()}
 for(const k of modes)$(k).onclick=()=>edit(k)
 $('returnLive').onclick=()=>{edit(null);window.dispatchEvent(new Event('resize'))}
 $('take').onclick=()=>{
  remember()
  const a=stored()
  let count=0
  for(let j=0;j<4;j++)for(let i=0;i<columns(get());i++)if(a.steps[j][i]==null&&last.steps[j][i]!=null){a.steps[j][i]=last.steps[j][i];count++}
  edit('draw');$('cursor').textContent=count?count+(count===1?' step captured':' steps captured'):'No new steps yet'
  send()
 }
 $('wipe').onclick=()=>{remember();get().paint=blank();draw();send();$('cursor').textContent='Original signals'}
 $('stepsUndo').onclick=()=>{if(!history.length)return;get().paint=history.pop();$('stepsUndo').disabled=!history.length;draw();send();$('cursor').textContent='Edit undone'}
 return {reset,receive,draw,active:()=>!!layer}
}
