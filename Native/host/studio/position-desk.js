// D’APRÈS · Software output monitor. GPL-3.0-or-later.
import {home,interval,maxPoints,clamp,wrap,resample} from './motion.js'
const rad=Math.PI/180,limit=interval*(maxPoints-1)
const blue='#0048bd',silver='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const stationary=(a,d)=>({angle:a,distance:d,track:[]})
const radius=d=>.18+.82*Math.log(d*2)/Math.log(12)
function layout(w,h){return {cx:w/2,cy:h/2,r:Math.min(w,h)/2-17}}
function target(canvas,e,previous){
 const rect=canvas.getBoundingClientRect(),{cx,cy,r}=layout(rect.width,rect.height)
 const x=e.clientX-rect.left-cx,y=e.clientY-rect.top-cy,m=Math.hypot(x,y)
 const angle=m<r*.1?previous:Math.atan2(x,-y)/rad
 return stationary(Math.round(angle*10)/10,Math.round(50*12**clamp((m/r-.18)/.82,0,1))/100)
}
function draw(canvas,point,track){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 const scale=Math.min(window.devicePixelRatio||1,3)
 if(canvas.width!==Math.round(w*scale)||canvas.height!==Math.round(h*scale)){
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
 }
 const c=canvas.getContext('2d'),{cx,cy,r}=layout(w,h)
 c.setTransform(scale,0,0,scale,cx*scale,cy*scale)
 c.fillStyle=blue;c.fillRect(-cx,-cy,w,h)
 const xy=(a,s)=>[Math.sin(a*rad)*s,-Math.cos(a*rad)*s]
 function line(a,b,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()
 }
 function disc([x,y],z,fill){
  c.fillStyle=fill;c.beginPath();c.arc(x,y,z,0,2*Math.PI);c.fill()
 }
 const text=(s,x,y)=>{c.fillStyle=silver;c.fillText(s,x,y)}
 c.font='bold 12px Grotesk, sans-serif';c.textAlign='center';c.textBaseline='middle'
 text('Front',0,-r-10);text('Rear',0,r+11)
 text('L',-r-11,0);text('R',r+11,0)
 for(const d of [.5,1,2,4,6]){
  c.lineWidth=1;c.strokeStyle=d===6?'#e1e1e1cb':'#e1e1e157'
  c.beginPath();c.arc(0,0,r*radius(d),0,Math.PI*2);c.stroke()
 }
 for(let a=0;a<360;a+=5){
  line(xy(a,r),xy(a,a%90===0?r*.17:r-(a%30?3:8)),a%90===0?'#e1e1e175':silver)
 }
 const at=(a,d)=>xy(a,r*radius(d))
 if(track.length>=4){
  c.strokeStyle=silver;c.lineWidth=1.6;c.beginPath()
  for(let j=0;j<track.length;j+=2)c.lineTo(...at(track[j],track[j+1]))
  c.stroke()
  for(let j=0;j<track.length;j+=20)disc(at(track[j],track[j+1]),1.9,silver)
  disc(at(track[0],track[1]),3,silver)
 }
 const {angle:a,distance:d}=point,rr=radius(d)*r
 const width=Math.atan(1.4/Math.sqrt(3)/d)/rad
 if(Number.isFinite(point.renderedAngle)){
  const delayed=at(point.renderedAngle,point.renderedDistance),current=xy(a,rr)
  if(Math.hypot(delayed[0]-current[0],delayed[1]-current[1])>7)disc(delayed,3,yellow)
 }
 line([0,0],xy(a,rr),yellow,1.4)
 c.strokeStyle=yellow;c.lineWidth=2;c.beginPath()
 c.arc(0,0,rr,(a-90-width)*rad,(a-90+width)*rad);c.stroke()
 disc(xy(a-width,rr),4,silver);disc(xy(a+width,rr),4,red)
 disc([0,0],10,blue);disc([0,0],6,silver)
 line([-9,-3],[-9,3],silver,2);line([9,-3],[9,3],silver,2)
 line([0,-6],[0,-10],silver,2)
 disc(xy(a,rr),8,blue);disc(xy(a,rr),6.2,yellow)
}

export function positionDesk(anchor,edit){
 const root=document.createElement('div')
 root.className='da-position';root.hidden=true
 root.setAttribute('role','group');root.setAttribute('aria-label','Binaural position')
 root.innerHTML=`
 <canvas tabindex="0" role="application" aria-label="Move the stereo output around the listener. Left and right rotate. Up moves farther away. Down moves closer."></canvas>
 <div class="da-coordinates">
 <div class="da-pair">
 <label><span>Angle <output></output></span><input type="range" min="-180" max="180" step="0.1" aria-label="Angle in degrees"></label>
 <label><span>Distance <output></output></span><input type="range" min="0.5" max="6" step="0.01" aria-label="Distance in metres"></label>
 </div>
 <div class="da-gestures"><button type="button">Place</button><button type="button">Trace</button><button type="button">Reset</button></div>
 <div class="da-guide"></div>
 </div>`
 anchor.after(root)
 const cv=root.querySelector('canvas'),[a,d]=root.querySelectorAll('input'),[ao,dd]=root.querySelectorAll('output')
 const [place,trace,reset]=root.querySelectorAll('button'),hint=root.querySelector('.da-guide')
 const plane=document.getElementById('binaural')
 root.id='da-position';plane.setAttribute('aria-controls',root.id)
 let value=home,point=home,armed=false,drag=null,tail=[],timeout=null,stamp=0,owner=null
 function paint(){
  if(root.hidden)return
  const track=drag?.tracing?tail:value.track
  const looping=value.track.length>=4
  place.textContent=looping?'Hold':'Place'
  place.setAttribute('aria-pressed',String(!armed&&!looping))
  trace.setAttribute('aria-pressed',String(armed||looping))
  trace.textContent=armed?(drag?'Tracing':'Draw path'):looping?'Retrace':'Trace'
  const angle=point.angle,distance=point.distance
  ao.textContent=(Math.abs(angle)<.5?'0':Math.round(Math.abs(angle))+'')+'°'+(Math.abs(angle)<.5||Math.abs(angle)>179.5?'':angle<0?' L':' R')
  dd.textContent=distance.toFixed(2)+' m'
  a.value=angle;d.value=distance
  hint.textContent=armed?(drag?'Drawing · '+(drag.ms/1000).toFixed(1)+' / 12 s':'Draw a path for up to 12 s. Release to play it back and forth.'):
   looping?'Return trip · '+((value.track.length/2-1)*interval/500).toFixed(2)+' s. Hold to stay here.':
    'Drag to place the sound. Trace keeps the path and timing.'
  draw(cv,point,track)
 }
 function finishGesture(){
  if(drag&&cv.hasPointerCapture(drag.id))cv.releasePointerCapture(drag.id)
  clearTimeout(timeout);drag=null;tail=[]
 }
 function set(p,done=true){
  point=value=p
  if(done)armed=false
  stamp=performance.now()
  edit(p,done)
  paint()
 }
 function apply(e,last){
  if(!drag||e.pointerId!==drag.id)return
  const p=target(cv,e,point.angle)
  drag.ms=clamp(e.timeStamp-drag.start,drag.ms,limit)
  if(drag.tracing){
   drag.points.push({ms:drag.ms,angle:p.angle,distance:p.distance})
   tail.push(p.angle,p.distance)
   if(last||drag.ms>=limit){
    const t=resample(drag.points)
    if(t.length>=4&&t.some((v,i)=>Math.abs(v-t[i%2])>(i%2?.01:.2)))p.track=t
    last=true
   }
  }
  if(last)finishGesture()
  set(p,last)
 }
 cv.onpointerdown=e=>{
  if(drag||e.button!==0)return
  e.preventDefault();cv.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,start:e.timeStamp,ms:0,points:[],tracing:armed}
  apply(e,false)
  if(armed)timeout=setTimeout(()=>{
   if(drag)apply({pointerId:drag.id,timeStamp:drag.start+limit,...drag.last},true)
  },limit)
  if(drag)drag.last={clientX:e.clientX,clientY:e.clientY}
 }
 cv.onpointermove=e=>{
  if(drag?.id===e.pointerId){
   drag.last={clientX:e.clientX,clientY:e.clientY}
   apply(e,false)
  }
 }
 cv.onpointerup=e=>apply(e,true)
 cv.onpointercancel=cv.onlostpointercapture=e=>{
  if(e.pointerId===drag?.id){finishGesture();set(stationary(point.angle,point.distance))}
 }
 cv.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault()
  const step=e.shiftKey?5:1
  const a=point.angle+step*((e.key==='ArrowRight')-(e.key==='ArrowLeft'))
  const d=point.distance+.05*step*((e.key==='ArrowUp')-(e.key==='ArrowDown'))
  set(stationary(wrap(a),clamp(d,.5,6)))
 }
 for(const el of [a,d]){
  el.oninput=()=>set(stationary(+a.value,+d.value),false)
  el.onchange=()=>set(stationary(+a.value,+d.value))
 }
 trace.onclick=()=>{armed=!armed;paint()}
 place.onclick=()=>{finishGesture();set(stationary(point.angle,point.distance))}
 reset.onclick=()=>{finishGesture();set(home)}
 new ResizeObserver(paint).observe(cv)
 return {
  sync(active,p=home,key=''){
   const changed=key!==owner,opened=root.hidden&&active
   if(!active||changed){finishGesture();armed=false;owner=key}
   if(root.hidden===!active&&!changed&&p===value)return
   root.hidden=!active
   if(!active)return
   if(p!==value||changed||opened){point=value=p||home;stamp=0}
   paint()
  },
  reveal(){
   if(root.hidden)return
   requestAnimationFrame(()=>{
    if(root.getBoundingClientRect().bottom>window.innerHeight-12)root.scrollIntoView({block:'nearest',behavior:'instant'})
   })
  },
  meter(m){
   if(root.hidden||drag||!m||!value.track.length||performance.now()-stamp<70)return
   point=m;paint()
  }
 }
}
