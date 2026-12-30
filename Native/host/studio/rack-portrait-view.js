import {PortraitHistory} from './rack-portrait.js'
import {rackPorts} from './rack-ports.js'

const silver='#e1e1e1',blue='#0048bd',red='#fe021e',yellow='#f5ed59'
const fmt=n=>n.toLocaleString('en-US')
const round=x=>x===0?'0':Math.abs(x)<.0001?x.toExponential(2):x.toFixed(4)
const name=d=>[d.key,d.bus?'bus':'out',d.port].join('/')
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export function portraitTaps(rack,title){
 const list=[]
 for(const node of rack.nodes){
  const {key,p}=node,{inputs,outputs}=rackPorts(p)
  function put(t,bus){
   const point={id:p.id,key,port:String(t.id),bus}
   const type=bus?'Sum':t.slot==null?'Studio':'Out'
   list.push({name:name(point),kind:t.type,slot:t.slot,label:title(node)+'   /   '+type+'   /   '+t.label,point})
  }
  for(const t of outputs)if(/^\d+$/.test(t.id))put(t,false)
  for(const t of inputs)if(rack.edges.some(e=>e.to===key&&e.input===String(t.id)))put(t,true)
 }
 return list
}
function line(c,x0,y0,x1,y1,colour,width=1){
 c.beginPath();c.strokeStyle=colour;c.lineWidth=width;c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke()
}
function dot(c,x,y,r,colour){
 c.fillStyle=colour;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
}
// A common volts scale preserves gain and sign. Never stretch the two
// axes separately. The last twelfth of the trajectory is highlighted.
export function drawPortrait(xy,scope,data,frame){
 const a=xy.getContext('2d'),b=scope.getContext('2d')
 a.fillStyle=blue;a.fillRect(0,0,960,960)
 b.fillStyle=silver;b.fillRect(0,0,1440,380)
 for(let j=0;j<=8;j++){
  const p=80+100*j
  const colour=j===4?'#e1e1e1a8':'#e1e1e13d'
  line(a,p,80,p,880,colour,1.4);line(a,80,p,880,p,colour,1.4)
  line(b,20+175*j,10,20+175*j,370,'#0048bd36',1.5)
 }
 line(a,80,880,880,80,'#e1e1e164',1.3)
 for(const mid of [95,285])line(b,20,mid,1420,mid,'#0048bd90',1.4)
 if(!frame)return 0
 const {lo,hi,pos,lag,xpk,ypk}=frame
 const n=hi-lo,peak=Math.max(xpk,ypk,.001)
 const decade=10**Math.floor(Math.log10(peak))
 const range=decade*([1,2,5,10].find(m=>m*decade>=peak)||10)
 const u=t=>480+400*data.X(t)/range,v=t=>480-400*data.Y(t,lag)/range
 const x=t=>20+1400*(t-lo)/Math.max(1,n-1)
 const tail=Math.max(lo,hi-Math.max(1,Math.round(n/12)))
 for(let j=0;j<2;j++){
  const start=j?tail:lo,end=j?hi:tail
  a.beginPath();a.lineWidth=j?3.6:2.25;a.strokeStyle=j?yellow:silver
  if(start>lo)a.moveTo(u(start-1),v(start-1))
  for(let t=start;t<end;t++){
   if(t===lo)a.moveTo(u(t),v(t))
   else a.lineTo(u(t),v(t))
  }
  a.stroke()
  const y=t=>(j?285:95)-78*(j?data.Y(t,lag):data.X(t))/range
  b.beginPath();b.lineWidth=2.7;b.strokeStyle=blue
  for(let t=lo;t<hi;t++){
   if(t===lo)b.moveTo(x(t),y(t))
   else b.lineTo(x(t),y(t))
  }
  b.stroke()
  dot(b,x(pos),y(pos),7,red)
 }
 line(b,x(pos),0,x(pos),380,red,3)
 const px=u(pos),py=v(pos)
 line(a,px,py,px,480,'#f5ed59b8',2);line(a,px,py,480,py,'#f5ed59b8',2)
 dot(a,px,py,12,silver);dot(a,px,py,8,red)
 a.font='700 33px Grotesk, sans-serif';a.fillStyle=silver
 a.fillText('Y',470,49);a.fillText('X',906,490)
 return range
}
export function portraitDesk(root,toggle,get,audio,{el,button,select,title}){
 let data=null,frame=null,token=0,choices=[],key='',enabled=false,held=false,focus=null,x=null,y=null
 const head=el(root,'div','','pt-head')
 el(head,'h2','Portrait')
 const state=el(head,'span')
 const hold=button(head,'Hold',()=>held?resume():freeze())
 const save=button(head,'CSV',download)
 const layout=el(root,'div','','pt-layout')
 const xy=el(layout,'canvas','','pt-xy')
 xy.width=xy.height=960
 xy.setAttribute('aria-label','Y voltage plotted against X. The red point marks the selected pair.')
 const desk=el(layout,'div','','pt-desk')
 const bar=el(desk,'div','','pt-bar')
 const A=select(el(bar,'label','X'),'X signal',[],'',v=>change(v,B.value))
 const B=select(el(bar,'label','Y'),'Y signal',[],'',v=>change(A.value,v))
 const tools=el(desk,'div','','pt-tools')
 const route=select(tools,'Follow cable',[],'',follow)
 button(tools,'Swap',()=>change(B.value,A.value))
 const scales=el(desk,'div','','pt-values')
 const values=['X','Y'].map(t=>{const q=el(scales,'div');el(q,'b',t);return el(q,'strong','—')})
 const scope=el(desk,'canvas','','pt-time')
 scope.width=1440;scope.height=380
 scope.setAttribute('aria-label','X on top, Y below. Tap to hold a sample.')
 const ruler=el(desk,'div','','pt-rule')
 const units=el(ruler,'span'),where=el(ruler,'span')
 const pos=el(desk,'input')
 pos.type='range';pos.step=1;pos.min=pos.max=0;pos.setAttribute('aria-label','Inspect X sample')
 const params=el(desk,'div','','pt-params')
 const size=select(el(params,'label','Span'),'Portrait span',[2,12,48,192].map(m=>[m*48,m+' ms']),576,()=>{if(!held)focus=null;draw()})
 const lock=select(el(params,'label','Lock'),'Portrait trigger',[['free','Free'],['rise','X rises'],['fall','X falls']],'free',()=>{focus=null;draw()})
 let lag=0,trigger=0
 function number(name,label,low,high,step,commit){
  const i=el(el(params,'label',label),'input')
  Object.assign(i,{type:'number',min:low,max:high,step,value:'0'})
  i.setAttribute('aria-label',name)
  i.onchange=()=>{
   let n=Number(i.value)
   if(!Number.isFinite(n))n=0
   i.value=String(clamp(step===1?Math.round(n):n,low,high))
   commit(+i.value);if(!held||step!==1)focus=null;draw()
  }
  return i
 }
 number('Trigger volts','Level · V',-24,24,.1,x=>trigger=x)
 const offset=number('Y offset in samples','Y · samples',-480,480,1,x=>lag=x)
 const metrics=el(desk,'div','','pt-metrics')
 const stats=el(metrics,'output')
 const peak=button(metrics,'Peak',()=>freeze(frame?.at))
 button(metrics,'+48',()=>{offset.value=48;offset.onchange()})
 button(metrics,'Zero',()=>{offset.value=0;offset.onchange()})
 const fit=el(desk,'div','','pt-metrics pt-fit')
 const model=el(fit,'span'),find=button(fit,'Find delay',()=>{
  if(!frame)return
  freeze()
  const match=data.findDelay(frame)
  if(match.reason){message.textContent=match.reason+'   /   Offset unchanged';return}
  offset.value=match.lag
  offset.onchange()
  message.textContent='X '+fmt(match.lo)+'–'+fmt(match.hi-1)+'   /   r '+round(match.corr)+'   /   Y '+(lag>0?'+':'')+lag+' samples'
 })
 const message=el(desk,'div','','pt-result')
 message.setAttribute('role','status')
 el(root,'p','Silver traces the two voltages together. Yellow follows the last part of the window. X is above Y in the time view. Hold stops the display only. Tap either plot to inspect a point.')
 el(root,'p','Sum measures all cables at one input, before the receiver. A positive Y offset reads Y later. Try +48 for a feedback cable. This shifts the view only.')
 el(root,'p','Fit estimates a multiplier from the displayed samples. Residual measures what remains after scaling X. Find delay holds the plot and checks both polarities within 10 ms. A correlation match can have more than one physical cause.')
 function ask(on){audio.probe(on?x:null,on?y:null,++token)}
 function resume(){
  data??=new PortraitHistory()
  data.reset();focus=frame=null;held=false
  ask(true);draw()
 }
 function freeze(at){
  if(!frame)return
  if(!held){held=true;ask(false)}
  const t=clamp(Number.isFinite(at)?at:frame.pos,frame.lo,frame.hi-1)
  focus=t
  frame={...frame,pos:t}
  draw(true)
 }
 function reset(){
  data?.reset();frame=focus=null
  if(enabled)resume()
 }
 function choice(k){return choices.find(t=>t.name===k)?.point}
 function change(a,b){
  const rack=get()
  x=choice(a)||choices[0].point
  y=choice(b)||choices.find(q=>q.point.id==='rings'&&q.point.port==='2'&&!q.point.bus)?.point||choices.at(-1).point
  A.value=name(x);B.value=name(y)
  const cable=rack.edges.find(e=>!x.bus&&y.bus&&e.from===x.key&&e.out===x.port&&e.to===y.key&&e.input===y.port)
  route.value=cable?.id||''
  reset()
 }
 function follow(id){
  const v=get().edges.find(e=>e.id===id&&e.out!=='din')
  if(v)change(v.from+'/out/'+v.out,v.to+'/bus/'+v.input)
 }
 function refresh(){
  if(!enabled)return
  const rack=get(),items=portraitTaps(rack,title)
  const cables=rack.edges.filter(e=>e.out!=='din')
  const sig=JSON.stringify([items,rack.nodes.map(n=>n.rear),rack.edges.map(e=>[e.id,e.from,e.out,e.to,e.input])])
  if(sig===key)return
  key=sig;choices=items
  const options=()=>items.map(q=>new Option(q.label,q.name))
  A.replaceChildren(...options());B.replaceChildren(...options())
  route.replaceChildren(new Option('Follow cable',''),...cables.map(e=>new Option(title(rack.nodes.find(n=>n.key===e.from))+'   /   Cable '+e.id.slice(1)+'   /   '+title(rack.nodes.find(n=>n.key===e.to)),e.id)))
  route.disabled=!cables.length
  const test=items.find(v=>v.point.id==='rings'&&v.point.port==='1'&&!v.point.bus)?.point
  change(x?name(x):test?name(test):items[0].name,y?name(y):'')
 }
 function draw(still=false){
  if(!enabled)return
  if(!still){
   frame=data.view(+size.value,lag,focus,lock.value,trigger)
   if(held&&frame)focus=frame.pos
  }
  const range=drawPortrait(xy,scope,data,frame)
  hold.textContent=held?'Resume':'Hold'
  hold.disabled=!frame&&!held
  save.disabled=peak.disabled=pos.disabled=find.disabled=!frame
  message.textContent=''
  model.textContent=!frame?'':frame.gain===null?'Fit unavailable   /   X is silent':'Fit   × '+round(frame.gain)+'   /   Residual '+(frame.residual<.0001?'< 0.0001 V':round(frame.residual)+' V')+' RMS'
  if(!frame){
   state.textContent=held?'Reduce Y offset':audio.playing()?'Collecting samples':'Press Play'
   for(const v of values)v.textContent='—'
   pos.min=pos.max=pos.value=0
   stats.textContent=where.textContent=units.textContent=''
   return
  }
  state.textContent=held?'Held':!audio.playing()?'Paused':lock.value==='free'?'Live':frame.locked?'Locked':'Seeking edge'
  const {lo,hi,pos:k,rms,peak:pk}=frame
  values[0].textContent=round(data.X(k))
  values[1].textContent=round(data.Y(k,lag))
  units.textContent='±'+Number(range.toPrecision(5))+' V   /   '+fmt(hi-lo)+' samples'
  where.textContent='X '+fmt(k)+'   /   Y '+fmt(k+lag)
  pos.min=lo;pos.max=hi-1;pos.value=k
  stats.textContent='Y − X   /   RMS '+round(rms)+' V   /   Peak '+round(pk)+' V'
 }
 pos.oninput=()=>freeze(+pos.value)
 scope.onclick=e=>{
  if(!frame)return
  const r=scope.getBoundingClientRect()
  if(r.width)freeze(frame.lo+Math.round((frame.hi-frame.lo-1)*((e.clientX-r.left)/r.width*1440-20)/1400))
 }
 xy.onclick=e=>{
  if(!frame)return
  const r=xy.getBoundingClientRect()
  if(!r.height||!r.width)return
  const range=drawPortrait(xy,scope,data,frame)
  const u=((e.clientX-r.left)*960/r.width-480)*range/400,v=(480-(e.clientY-r.top)*960/r.height)*range/400
  let at=frame.lo,best=Infinity
  for(let t=frame.lo;t<frame.hi;t++){
   const dist=(data.X(t)-u)**2+(data.Y(t,lag)-v)**2
   if(dist<=best){best=dist;at=t}
  }
  freeze(at)
 }
 function download(){
  if(!frame)return
  const text=data.csv(frame,x,y),link=document.createElement('a')
  link.download='Dapres-Portrait-'+x.key+'-'+y.key+'-'+frame.lo+'.csv'
  const url=link.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}))
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1500)
 }
 toggle.onclick=()=>{
  enabled=!enabled;root.hidden=!enabled;toggle.setAttribute('aria-pressed',String(enabled))
  if(enabled){key='';refresh()}
  else{ask(false);data=frame=focus=null;held=false}
 }
 return {refresh,draw:()=>draw(true),receive(p,more=false){
  if(enabled&&!held&&p?.token===token&&data.add(p)&&!more)draw()
 }}
}
