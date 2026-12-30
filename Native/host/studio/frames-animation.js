// Frames / Edit light. The lamp is sampled from Keyframer::SampleAnimation
// in a read-only display instance. Never change a sounding bank for a plot.
import {pot} from './frames-scan.js'
let loading
function display(){
 if(!loading)loading=(async()=>{
  const response=await fetch(new URL('./frames.wasm',import.meta.url))
  if(!response.ok)throw Error('Frames display unavailable')
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer())
  const v=instance.exports
  v._initialize()
  if(!v.frameAnimation)throw Error('Frames display unavailable')
  return v.frameAnimation
 })().catch(()=>{loading=undefined;return null})
 return loading
}
const colors=[[255,16,32],[16,192,32]]
const rgb=(layer,level)=>'rgb('+colors[layer].map(n=>n*level>>16).join(',')+')'
const names=['I','II','III','IV']
const rows=240
const y=level=>133-123*level/65535

export function framePreview(make,box,curves){
 const wrap=make('div',box,'frame-preview')
 wrap.hidden=true
 Object.assign(wrap.style,{flex:'0 0 100%',minWidth:'0',boxSizing:'border-box',
   background:'#0048bd',color:'#e1e1e1',padding:'10px 13px',fontSize:'12px',lineHeight:'1.35'})
 const lamp=make('span',wrap,'frame-edit-lamp')
 lamp.setAttribute('aria-hidden','true')
 Object.assign(lamp.style,{float:'right',width:'20px',height:'12px',marginTop:'2px'})
 const label=make('b',wrap,'frame-animation-caption')
 const canvas=make('canvas',wrap,'frame-animation')
 canvas.width=600;canvas.height=144
 Object.assign(canvas.style,{width:'100%',maxWidth:'500px',height:'72px',verticalAlign:'middle'})
 canvas.setAttribute('role','img')
 const values=new Float64Array(rows+1)
 let task,token=0,previous,owner
 function stop(){
  if(task!=null)globalThis.cancelAnimationFrame?.(task)
  task=null;token++
 }
 return function refresh(p,s){
  const layer=s?.layer==='curve'?0:s?.layer==='response'?1:-1
  wrap.hidden=layer<0||!!s.clear
  if(wrap.hidden){if(previous){previous=owner=null;stop()}return}
  const i=s.lastChannel
  const curve=i>=0?p.extras[i]:0,response=i>=0?pot(p.extras[i+4])>>8:0
  const motion=!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&!!globalThis.requestAnimationFrame
  const key=[layer,i,curve,response,s.previewEpoch,motion].join('/')
  if(owner===s&&previous===key)return
  previous=key;owner=s
  stop()
  const generation=token,start=s.previewEpoch
  const title=(layer?'Response':'Curve')+' light · '+(i>=0?names[i]+' · '+(layer?response+' / 255':curves[curve]):'Turn a gain')
  label.textContent=title
  lamp.style.background=rgb(layer,65535)
  canvas.hidden=true
  if(!(i>=0)||!canvas.getContext)return
  const g=canvas.getContext('2d')
  if(!g)return
  display().then(sample=>{
   if(token!==generation)return
   if(!sample){label.textContent=title+' · Graph unavailable';return}
   for(let j=0;j<=rows;j++)values[j]=y(sample(Math.round(j*65535/rows),curve,response,layer))
   canvas.setAttribute('aria-label',title+'. One cycle of the edit indicator at 48 counter steps per millisecond.')
   canvas.hidden=false
   function draw(){
    task=null
    if(token!==generation)return
    if(canvas.isConnected===false||box.hidden||box.parentElement?.hidden){previous=null;return}
    const phase=(Math.max(0,Math.floor(performance.now())-start)*48)&65535
    g.fillStyle='#0048bd';g.fillRect(0,0,600,144)
    g.strokeStyle='#e1e1e1';g.lineWidth=3
    g.beginPath();g.moveTo(6,values[0])
    for(let j=1;j<=rows;j++)g.lineTo(6+588*j/rows,values[j])
    g.stroke()
    if(!motion)return
    const value=sample(phase,curve,response,layer)
    lamp.style.background=rgb(layer,value)
    g.fillStyle='#f5ed59'
    g.fillRect(1+588*phase/65535,y(value)-5,10,10)
    task=requestAnimationFrame(draw)
   }
   draw()
  })
 }
}
