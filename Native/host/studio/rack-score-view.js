import {lengths,scoreWave,scoreCSV,silhouettes} from './rack-score.js'
import {scorePlayer} from './rack-score-player.js'
const blue='#0048bd',silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
const fmt=k=>k.toLocaleString('en-US')
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
const volts=v=>Math.abs(v)<.00005?'0':v.toFixed(4)
const w=1600,h=604,margin=80,tilt=130/850,shift=Math.round((h-2*margin)*tilt),columns=w-100-shift
const ordinate=(j,count)=>count===1?h/2:margin+(h-margin*2)*j/(count-1)
const start=y=>80+Math.round((h-margin-y)*tilt)
const xAt=(x,y)=>start(y)+x*(columns-1)
export function fromPage(node,e,n){
 const r=node.getBoundingClientRect()
 const x=w*(e.clientX-r.left)/r.width,y=h*(e.clientY-r.top)/r.height
 return clamp(Math.round((x-start(y))*(n-1)/(columns-1)),0,n-1)
}
function line(c,x1,y1,x2,y2,color,width){
 c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()
}
function drawPage(canvas,tracks,shapes,chosen){
 canvas.width=w;canvas.height=h
 const g=canvas.getContext('2d')
 g.fillStyle=blue;g.fillRect(0,0,w,h)
 for(let i=0;i<=8;i++)line(g,xAt(i/8,margin),margin,xAt(i/8,h-margin),h-margin,'#e1e1e149',1)
 const count=tracks.length
 const gain=count===1?225:Math.min(76,Math.max(18,465/count))
 const order=tracks.map((_,i)=>i).filter(i=>i!==chosen)
 order.push(chosen)
 for(const i of order){
  const t=tracks[i],v=shapes[i],focus=i===chosen,y=ordinate(i,count),x=start(y)
  const ink=focus?yellow:silver,scale=gain/Math.max(1e-7,t.peak)
  const size=Math.max(16,Math.min(28,420/count))
  g.font='700 '+size+'px Grotesk, sans-serif';g.fillStyle=ink
  g.fillText(String(i+1).padStart(2,'0'),x-53,y+size*.34)
  line(g,x,y,x+columns-1,y,ink,focus?2:1)
  g.fillStyle=focus?'#f5ed596a':'#e1e1e142'
  for(let j=0;j<columns;j++){
   const mid=y-v[j*2+1]*scale
   g.fillRect(x+j,mid,1,(v[j*2+1]-v[j*2])*scale)
  }
  g.strokeStyle=ink;g.lineWidth=focus?2.7:1.35
  g.beginPath()
  for(let j=0;j<columns;j++){
   const a=y-v[2*j+1]*scale
   if(!j)g.moveTo(x+j,a);else g.lineTo(x+j,a)
  }
  for(let j=columns-1;j>=0;j--)g.lineTo(x+j,y-v[2*j]*scale)
  g.stroke()
 }
}
function guide(c,k,n,y){
 const pos=k/(n-1)
 c.clearRect(0,0,w,h)
 line(c,xAt(pos,0),0,xAt(pos,h),h,red,5)
 c.fillStyle=red;c.fillRect(xAt(pos,y)-7,y-7,14,14)
}
function detail(c,t,k){
 const width=1440,height=210
 const from=clamp(k-120,0,t.left.length-480),scale=47/Math.max(t.peak,1e-7)
 c.fillStyle=blue;c.fillRect(0,0,width,height)
 for(let i=0;i<=10;i++)c.fillStyle='#e1e1e139',c.fillRect(i*144,0,1,height)
 for(let ch=0;ch<2;ch++){
  const data=ch?t.right:t.left,mid=ch?158:52
  line(c,0,mid,width,mid,'#e1e1e18a',1)
  c.strokeStyle=ch?silver:yellow;c.lineWidth=2.6;c.beginPath()
  for(let j=0;j<480;j++){
   const y=mid-data[from+j]*scale
   if(j===0)c.moveTo(0,y);else c.lineTo(j*3,y)
  }
  c.stroke()
 }
 c.fillStyle=red;c.fillRect(Math.min(width-4,(k-from)*3),0,4,height)
 return from
}
function jackGraph(c,q){
 const width=c.width=780,height=c.height=70
 const g=c.getContext('2d'),size=q.range.length/2
 g.fillStyle=silver;g.fillRect(0,0,width,height)
 g.fillStyle='#0048bd77';g.fillRect(0,35,width,1)
 if(!q.peak)return
 const scale=32/q.peak
 g.fillStyle=blue
 for(let i=0;i<width;i++){
  let lo=Infinity,hi=-Infinity
  const end=Math.floor((i+1)*size/width)
  for(let j=Math.floor(i*size/width);j<end;j++){
   lo=Math.min(lo,q.range[j*2]);hi=Math.max(hi,q.range[j*2+1])
  }
  g.fillRect(i,35-hi*scale,1,Math.max(2,(hi-lo)*scale))
 }
}
export function scoreDesk({box,dialog,rack,volume,el,button,select,title,playerFactory=scorePlayer}){
 const root=el(box,'section','','score')
 const menu=el(root,'div','','sc-menu')
 const length=select(menu,'Score duration',lengths.map(n=>[n,n+(n===1?' second':' seconds')]),'4',()=>reset('Ready.'))
 const startButton=button(menu,'Render score',render,'commit')
 const cancel=button(menu,'Cancel',()=>reset('Cancelled.'))
 const bar=el(menu,'progress');bar.max=1;bar.setAttribute('aria-label','Score render')
 const status=el(root,'output','','sc-status');status.setAttribute('aria-live','polite')
 const body=el(root,'div')
 const visual=el(body,'div','','sc-visual')
 const strap=el(visual,'div','','sc-flex')
 const address=el(strap,'strong')
 const selected=el(strap,'b')
 const area=el(visual,'div','','sc-area')
 const layers=el(area,'canvas')
 layers.setAttribute('aria-label','One stereo envelope per module, in rack order. Yellow is the selected monitor.')
 const cursor=el(area,'canvas');cursor.width=w;cursor.height=h
 cursor.setAttribute('aria-hidden','true')
 const g=cursor.getContext('2d')
 const sub=el(visual,'div','','sc-flex')
 const frame=el(sub,'span'),peak=el(sub,'span')
 const transport=el(body,'div','','sc-transport')
 const play=button(transport,'Play score',()=>playing?player.pause():player.play(),'commit')
 const pick=select(transport,'Score monitor',rack.nodes.map(n=>[n.key,title(n)]),rack.listen,key=>{
  revoke()
  player.choose(rack.nodes.findIndex(n=>n.key===key))
 })
 function requested(){
  return score.tracks.find(t=>t.key===pick.value)||score.tracks[which]
 }
 const resetBtn=button(transport,'Start',()=>player.seek(0))
 resetBtn.title='Return to the first sample'
 button(transport,'Peak',()=>player.seek(requested().at))
 const slider=el(body,'input','','sc-position')
 slider.type='range';slider.min=0;slider.step=1;slider.setAttribute('aria-label','Sample position')
 const note=el(body,'div','','sc-flex sc-read')
 const span=el(note,'span'),amplitude=el(note,'span')
 const slice=el(body,'canvas','','sc-slice');slice.width=1440;slice.height=210
 slice.setAttribute('aria-label','Ten milliseconds. Left above, right below.')
 const d=slice.getContext('2d')
 const lower=el(body,'div','','sc-flex sc-outputs')
 el(lower,'b','Output voltages')
 const files=el(lower,'div')
 function exportFile(csv){
  const t=requested()
  const btn=csv?csvLink:wav
  if(btn.href)return
  const blob=csv?new Blob([scoreCSV(t)],{type:'text/csv;charset=utf-8'}):new Blob([scoreWave(t)],{type:'audio/wav'})
  btn.download='Dapres-Score-'+t.key+'-'+t.id+(csv?'.csv':'.wav')
  btn.href=URL.createObjectURL(blob)
 }
 const wav=el(files,'a','WAV'),csvLink=el(files,'a','CSV')
 for(const a of [wav,csvLink]){
  a.setAttribute('role','link');a.tabIndex=0
  a.onclick=()=>exportFile(a===csvLink)
  a.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();a.click()}}
 }
 const channels=el(body,'div')
 el(body,'p','Choose a monitor to hear another instrument at the same time position. Tap the score to seek. Peak locates the strongest stereo sample. Each output row jumps to its own absolute peak.')
 el(body,'p','Every trace has its own scale. Values on the right are signed extremes over 1 ms. CSV gives both sample positions. WAV saves the selected stereo monitor. DIN messages are excluded from the voltage table.')
 const intro=el(root,'p','Render all modules together from rest. The red line follows playback. The live patch stays paused and keeps its settings.','sc-intro')
 let score,worker,player,playing=false,closed=false,which=-1,shapes=[],meters=[]
 function revoke(){
  for(const link of [wav,csvLink]){
   if(link.href)URL.revokeObjectURL(link.href)
   link.removeAttribute('href')
  }
 }
 function idle(){
  worker?.terminate();worker=null
  startButton.disabled=length.disabled=false;cancel.hidden=bar.hidden=true
 }
 function reset(text){
  idle();player?.close();player=null;revoke()
  score=null;shapes=[];meters=[];which=-1;playing=false
  body.hidden=true;intro.hidden=false;channels.replaceChildren();status.textContent=text
 }
 function setTrack(i){
  revoke();which=i
  const t=score.tracks[i]
  selected.textContent=t.label
  peak.textContent=t.peak?(20*Math.log10(t.peak)).toFixed(1)+' dBFS peak':'Silent monitor'
  drawPage(layers,score.tracks,shapes,i)
  channels.replaceChildren()
  csvLink.hidden=!t.jacks.length
  if(!t.jacks.length)el(channels,'p','This study has no voltage outputs.')
  meters=t.jacks.map(q=>{
   const row=button(channels,'',()=>player.seek(q.at),'sc-row')
   row.title=q.source+' · Peak at sample '+fmt(q.at)
   el(row,'span',q.label)
   jackGraph(el(row,'canvas'),q)
   return el(row,'output')
  })
 }
 function paint(k,i,on,waiting){
  if(!score||closed)return
  // The menu keeps the most recent request while the yellow trace
  // follows the monitor that has actually reached the output.
  if(!on)pick.value=score.tracks[i].key
  if(which!==i)setTrack(i)
  playing=on;play.disabled=waiting
  play.textContent=waiting?'Starting…':on?'Pause score':'Play score'
  slider.value=String(k)
  address.textContent=(k/48000).toFixed(4)+' s'
  frame.textContent=fmt(k)+' / '+fmt(score.n)+' samples'
  const t=score.tracks[i]
  guide(g,k,score.n,ordinate(i,score.tracks.length))
  const first=detail(d,t,k)
  span.textContent=(first/48).toFixed(2)+' – '+((first+480)/48).toFixed(2)+' ms'
  amplitude.textContent='L '+t.left[k].toFixed(4)+'   R '+t.right[k].toFixed(4)
  const j=Math.floor(k/48)*2
  for(let a=0;a<meters.length;a++){
   const vals=t.jacks[a].range
   meters[a].textContent=volts(vals[j])+' / '+volts(vals[j+1])+' V'
  }
 }
 function ready(data){
  score=data
  shapes=score.tracks.map(t=>silhouettes(t,columns))
  slider.max=String(score.n-1)
  const count=score.tracks.reduce((k,t)=>k+t.jacks.length,0)
  status.textContent=score.tracks.length+' monitors   /   '+count+' outputs   /   48 kHz   /   Level '+Math.round(volume*100)+'%'
  intro.hidden=true;body.hidden=false
  player=playerFactory(score,paint,text=>status.textContent=text)
  player.refresh()
 }
 function render(){
  reset('Rendering from rest…')
  try{
   const w=worker=new Worker(new URL('./rack-score-worker.js',import.meta.url),{type:'module'})
   startButton.disabled=length.disabled=true;bar.hidden=cancel.hidden=false;bar.value=0
   w.onerror=w.onmessageerror=()=>{if(worker===w)reset('Render interrupted. Try a shorter score.')}
   w.onmessage=({data})=>{
    if(worker!==w||closed)return
    if(data.type==='progress'){bar.value=data.value;return}
    if(data.type!=='score'){reset(data.message||'Score unavailable.');return}
    idle()
    try{ready(data.score)}catch(e){reset(e.message)}
   }
   w.postMessage({rack,volume,seconds:+length.value})
  }catch(e){reset(e.message)}
 }
 slider.oninput=()=>player?.seek(+slider.value)
 cursor.onclick=e=>{if(score)player.seek(fromPage(cursor,e,score.n))}
 function close(){closed=true;reset('');dialog.removeEventListener('close',close)}
 dialog.addEventListener('close',close)
 reset('From rest   /   '+rack.nodes.length+' modules   /   Level '+Math.round(volume*100)+'%'+(volume===0?'   /   Muted':''))
}
