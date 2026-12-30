// D’APRÈS / two clocks. The voltage lanes are taken after cable gain,
// before the stereo monitor, never reconstructed from a drawing.
import {fields,span} from './rack-strum.js'
const cap=4*48000
const bound=(x,l,h)=>Math.max(l,Math.min(x,h))
export class StrumHistory{
 constructor(){
  this.a=fields.map(()=>new Float32Array(cap))
  this.reset()
 }
 reset(){
  this.start=this.end=this.position=0;this.hold=false
  this.last=-1
 }
 add({end,count,data}){
  if(this.hold||!count||count>span)return false
  if(this.end!==end-count){this.reset();this.start=end-count}
  const from=(end-count)%cap,limit=Math.min(count,cap-from)
  for(let j=0;j<this.a.length;j++){
   this.a[j].set(data.subarray(j*span,j*span+limit),from)
   if(limit<count)this.a[j].set(data.subarray(j*span+limit,j*span+count),0)
  }
  this.end=end;this.start=Math.max(this.start,end-cap)
  // Lock to a real host edge, including an edge rejected by Strummer.
  // With no such edge in memory, follow the last rendered sample.
  const edge=this.seek(3,end,-1,end-count)
  if(edge>=0)this.last=edge
  this.position=this.last>=this.start?this.last:end-1
  return true
 }
 seek(lane,origin,step,low=this.start){
  for(let i=origin+step;i>=low&&i<this.end;i+=step)if(this.a[lane][i%cap])return i
  return -1
 }
 at(lane,t){return this.a[lane][t%cap]}
 view(n){
  const length=Math.min(n,this.end-this.start)
  const lo=bound(this.position-Math.floor(length/4),this.start,this.end-length)
  return {lo,hi:lo+length}
 }
 csv(lo,hi){
  const lines=['rings_sample,'+fields.join(',')]
  for(let k=lo;k<hi;k++)lines.push([k,...this.a.map(row=>Number.isFinite(row[k%cap])?row[k%cap]:'')].join(','))
  return lines.join('\n')+'\n'
 }
}
const silver='#e1e1e1',red='#fe021e',blue='#0048bd',yellow='#f5ed59'
function plot(canvas,history,lo,hi,cursor){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const scale=Math.min(3,window.devicePixelRatio||1)
 if(canvas.width!==Math.round(w*scale))canvas.width=Math.round(w*scale)
 if(canvas.height!==Math.round(h*scale))canvas.height=Math.round(h*scale)
 const c=canvas.getContext('2d')
 c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
 c.fillStyle=blue;c.fillRect(0,0,w,h)
 if(hi===lo)return
 const x=t=>2+(t-lo)*(w-4)/Math.max(1,hi-lo-1),step=(hi-lo)>576?240:24
 c.fillStyle='#e1e1e14d'
 for(let t=lo+(step-lo%step)%step;t<hi;t+=step)c.fillRect(x(t),0,.8,h)
 const unit=h/5
 // The two trigger shapes share a scale. Odd and Even use a shared
 // symmetric range so their relative amplitude survives zooming.
 let trigger=1,pitch=1,volts=.0001
 for(let k=lo;k<hi;k++){
  trigger=Math.max(trigger,Math.abs(history.at(0,k)),Math.abs(history.at(1,k)))
  pitch=Math.max(pitch,Math.abs(history.at(2,k))||0)
  volts=Math.max(volts,Math.abs(history.at(5,k)),Math.abs(history.at(6,k)))
 }
 for(let j=0;j<5;j++){
  const mid=(j+.5)*unit
  c.fillStyle='#e1e1e145';c.fillRect(0,mid,w,.75)
  if(j===2){
   for(let k=lo;k<hi;k++){
    if(history.at(3,k)){c.fillStyle=silver;c.fillRect(x(k)-1,mid-.4*unit,2,.38*unit)}
    if(history.at(4,k)){c.fillStyle=red;c.fillRect(x(k)-2,mid,4,.4*unit)}
   }
   continue
  }
  for(const lane of (j===0?[0,1]:j===1?[2]:[j+2])){
   c.beginPath();c.lineWidth=lane===0?2.8:1.15
   c.strokeStyle=lane===0?'#e1e1e18f':lane===1?yellow:silver
   const factor=.41*unit/(j===0?trigger:j===1?pitch:volts)
   let previous=0
   for(let k=lo;k<hi;k++){
    const y=mid-factor*history.at(lane,k)
    if(!Number.isFinite(y))continue
    if(k===lo)c.moveTo(x(k),y)
    else{
     if(j<2)c.lineTo(x(k),previous)
     c.lineTo(x(k),y)
    }
    previous=y
   }
   c.stroke()
  }
 }
 c.fillStyle=yellow
 c.fillRect(x(cursor)-.5,0,1,unit*2)
 c.fillRect(x(cursor)-.5,unit*3,1,unit*2)
}
const volts=v=>Number.isFinite(v)?v.toFixed(4)+' V':'Open'
export function strumDesk(root,get,audio,ui){
 const {el,button,select,title,change,report}=ui
 let key=null,signature='',token=0,history,enabled=false,rewired=false
 const panel=el(root,'div','','st-head')
 const toggle=button(panel,'Strum study',()=>open(!enabled))
 toggle.setAttribute('aria-pressed','false')
 const summary=el(panel,'b')
 const from=el(panel,'span')
 const body=el(root,'div');body.hidden=true
 const top=el(body,'div','','st-controls')
 const receiver=select(top,'STRUM receiver',[],'',v=>{key=v;refresh()})
 const width=select(top,'Time window',[[96,'2 ms'],[576,'12 ms'],[2304,'48 ms']],'576',draw)
 const freeze=button(top,'Hold',()=>{
  if(history.hold)start()
  else{stopTrace();draw()}
 })
 const jumps=[]
 for(const [lane,dir,label] of [[3,-1,'Prev edge'],[4,-1,'Prev strum'],[4,1,'Next strum'],[3,1,'Next edge']]){
  const b=button(top,label,()=>move(history.seek(lane,history.position,dir)))
  jumps.push({lane,dir,b})
 }
 if(ui.bench)button(top,'Rings bench',()=>ui.bench(key))
 const download=button(top,'CSV',()=>{
  const {lo,hi}=history.view(+width.value)
  const url=URL.createObjectURL(new Blob([history.csv(lo,hi)],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='Rings-'+key+'-'+lo+'-'+(hi-1)+'.csv'
  a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
 })
 const line=el(body,'div','','st-numbers')
 const stamp=el(line,'strong'),legend=el(line,'span')
 const fig=el(body,'div','','st-figure')
 const labels=el(fig,'div')
 const rows=['STRUM','V/oct','Edge / Strum','Odd','Even'].map(t=>{
  const row=el(labels,'div');el(row,'b',t);return el(row,'span')
 })
 const canvas=el(fig,'canvas')
 canvas.setAttribute('aria-label','Cable sum and STRUM, V/oct, host edges over accepted strums, Odd and Even')
 const scan=el(body,'input');scan.type='range';scan.step=1;scan.setAttribute('aria-label','Inspect sample in four-second history')
 scan.oninput=()=>move(+scan.value)
 canvas.onpointerdown=e=>{
  if(!history?.end)return
  const {lo,hi}=history.view(+width.value),rect=canvas.getBoundingClientRect()
  move(lo+Math.round(bound((e.clientX-rect.left-2)/(rect.width-4),0,1)*(hi-lo-1)))
 }
 const bar=el(body,'div','','st-shift')
 const tag=el(bar,'label','Gate delay')
 const lag=el(tag,'input');lag.type='range';lag.min=0;lag.max=48;lag.step=1;lag.setAttribute('aria-label','STRUM delay in samples')
 const lagText=el(bar,'output')
 for(const [t,v] of [['Straight',0],['0.5 ms',24],['1 ms',48]])button(bar,t,()=>setLag(v))
 lag.oninput=()=>setLag(+lag.value)
 el(body,'p','Silver shows the cable sum. Yellow follows the delayed jack. The upper ticks mark the first edge in each 24-sample frame. Red marks an accepted strum. A ringing tail can cross either mark. Hold stops the display only.')
 function picked(){return get().nodes.find(n=>n.key===key&&n.p.id==='rings')}
 function setLag(v){
  const n=picked()
  if(!n||v===(n.strumLag||0))return
  if(v)n.strumLag=v
  else delete n.strumLag
  showLag(n);change('lag'+key)
  if(history?.hold){rewired=true;report('The cable changed. Resume the trace to see new samples.')}
 }
 function showLag(n){
  const value=n?.strumLag||0
  lag.value=value;lagText.textContent=value+' samples'
  const active=get().nodes.filter(n=>n.strumLag&&get().edges.some(e=>e.to===n.key&&e.input==='strum'))
  summary.textContent=active.length?active.map(n=>title(n)+' +'+n.strumLag+' samples').join('   /   '):''
  summary.hidden=!active.length
 }
 function stopTrace(){
  if(!history.hold)audio.study(null,++token)
  history.hold=true
 }
 function move(k){
  if(!history?.end||k<history.start||k>=history.end)return
  stopTrace();history.position=k;draw()
 }
 function start(){
  if(rewired)report('Gate delay updated. The live trace follows playback.')
  rewired=false
  history??=new StrumHistory()
  history.reset();audio.study(key,++token);draw()
 }
 function open(on){
  enabled=on;body.hidden=!on;toggle.setAttribute('aria-pressed',String(on))
  if(on)start()
  else{audio.study(null,++token);history=null;rewired=false}
 }
 function refresh(){
  const rack=get(),wires=rack.edges.filter(e=>e.input==='strum')
  const options=rack.nodes.filter(n=>n.p.id==='rings'&&wires.some(e=>e.to===n.key))
  root.hidden=!options.length
  if(!options.length){
   if(enabled)open(false)
   key=null;signature='';return
  }
  if(!options.some(n=>n.key===key))key=options[0].key
  receiver.replaceChildren(...options.map(n=>new Option(title(n),n.key)))
  receiver.value=key;receiver.hidden=options.length<2
  const edges=wires.filter(e=>e.to===key)
  const next=JSON.stringify([key,...rack.nodes.map(n=>[n.key,n.p.id,n.rear]),...rack.edges.map(e=>[e.id,e.from,e.out,e.to,e.input])])
  const source=edges.map(e=>ui.source(e)).join(' + ')
  from.textContent=source+'   /   '+title(picked())+'   /   48 kHz'
  showLag(picked())
  if(enabled&&next!==signature)start()
  signature=next
 }
 function draw(){
  if(!enabled)return
  const t=history.position,has=!!history.end,{lo,hi}=history.view(+width.value)
  scan.disabled=freeze.disabled=download.disabled=!has
  freeze.textContent=history.hold?'Resume':'Hold'
  for(const {lane,dir,b} of jumps)b.disabled=!has||history.seek(lane,t,dir)<0
  scan.min=history.start;scan.max=has?history.end-1:0;scan.value=t
  stamp.textContent=has?'Sample '+t.toLocaleString('en-US'):'Waiting for audio'
  legend.textContent=has?(hi-lo)+' samples   /   '+history.at(7,t)+' delayed   /   '+(history.hold?'Held':history.last>=history.start?'Edge lock':'Live'):'Press Play to record.'
  rows[0].textContent=has?volts(history.at(1,t)):''
  rows[1].textContent=has?volts(history.at(2,t)):''
  rows[2].textContent=has?history.at(3,t)+' / '+history.at(4,t):''
  rows[3].textContent=has?volts(history.at(5,t)):''
  rows[4].textContent=has?volts(history.at(6,t)):''
  plot(canvas,history,lo,hi,t)
 }
 return {refresh,draw,receive(packet,more=false){
  if(enabled&&packet?.key===key&&packet.token===token&&history.add(packet)&&!more)draw()
 }}
}
