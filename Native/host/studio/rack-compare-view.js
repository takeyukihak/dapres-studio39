import {compareName,comparePrompt} from './rack-compare-spec.js'
import {audition,bins,differenceCSV,lengths} from './rack-compare.js'
const blue='#0048bd',silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
const number=k=>k.toLocaleString('en-US')
const scalar=v=>v===0?'0':Math.abs(v)<.0001?v.toExponential(3):v.toFixed(5)
const moment=k=>k<0?'No change':number(k)+'   /   '+(k/48).toFixed(3)+' ms'
function bars(canvas,data,index,peak,highlight=false){
 const w=canvas.width=bins*2,h=canvas.height=64,c=canvas.getContext('2d')
 c.fillStyle=highlight?blue:silver;c.fillRect(0,0,w,h)
 c.fillStyle=highlight?'#e1e1e16f':'#0048bd60';c.fillRect(0,h/2,w,1)
 if(!peak)return
 const scale=(h/2-2)/peak
 c.fillStyle=highlight?yellow:blue
 for(let i=0;i<bins;i++){
  const k=(index*bins+i)*2
  const pos=Math.ceil(data[k+1]*scale),neg=Math.ceil(data[k]*scale)
  if(pos+neg)c.fillRect(i*2,h/2-pos,2,pos+neg)
 }
}
export function zoomWindow(n,first,ms){
 const length=ms?Math.min(n,ms*48):n
 // Show a quarter-window of prior context when the onset permits it.
 const begin=Math.max(0,Math.min(n-length,Math.max(first,0)-length/4))
 return [begin,begin+length]
}
function scope(canvas,out,ms){
 const first=firstIn(out),[begin,stop]=zoomWindow(out.n,first,ms),span=stop-begin
 const w=canvas.width=1520,h=canvas.height=290
 const c=canvas.getContext('2d'),{samples:a,n}=out
 c.fillStyle=blue;c.fillRect(0,0,w,h)
 let peak=1e-12
 for(let ch=0;ch<2;ch++)for(let j=begin+ch*n;j<stop+ch*n;j++)peak=Math.max(peak,Math.abs(a[j]),Math.abs(a[j+n*2]),Math.abs(a[j+n*2]-a[j]))
 const gain=65/peak
 for(let i=0;i<=10;i++){
  c.fillStyle='#e1e1e140';c.fillRect(i*w/10,0,1,h)
 }
 for(let ch=0;ch<2;ch++){
  const mid=73+144*ch
  c.fillStyle='#e1e1e140';c.fillRect(0,mid,w,1)
  for(let mode=0;mode<3;mode++){
   c.fillStyle=mode===0?'#e1e1e19f':mode===1?silver:yellow
   for(let x=0;x<w;x++){
    const from=begin+Math.floor(x*span/w),end=Math.max(from+1,begin+Math.floor((x+1)*span/w))
    let lo=Infinity,hi=-Infinity
    for(let i=from;i<end;i++){
     const k=ch*n+i,u=a[k],v=a[k+n*2],y=mode===0?u:mode===1?v:v-u
     lo=Math.min(lo,y);hi=Math.max(hi,y)
    }
    if((lo||hi)&&Number.isFinite(lo))c.fillRect(x,mid-hi*gain,1,Math.max((hi-lo)*gain,1.7))
   }
  }
 }
 if(first>=0){c.fillStyle=red;c.fillRect(Math.min(w-3,Math.round((first-begin)*w/span)),0,3,h)}
 return (begin/48).toFixed(2)+' – '+(stop/48).toFixed(2)+' ms'
}
function firstIn({rows}){
 const a=rows[0].first,b=rows[1].first
 return a<0?b:b<0?a:Math.min(a,b)
}
export function compareDesk({box,dialog,rack,active,volume,el,button,select,title,rows}){
 const root=el(box,'section','','difference')
 const modes=[],names=rack.nodes.map(n=>[n.key,title(n)])
 for(const n of rack.nodes){
  const label=compareName(n.p,rows.get(n.p.id))
  modes.push([n.key,title(n)+'   /   '+label])
  if(n.strumLag&&rack.edges.some(e=>e.to===n.key&&e.input==='strum'))
   modes.push([n.key+'-delay',title(n)+'   /   Gate delay'])
 }
 const first=rack.nodes.find(n=>n.p.id==='rings'&&rack.edges.some(e=>e.to===n.key&&e.input==='strum'))
 const initial=rack.nodes.find(n=>n.key===active)?.p.id==='marbles'&&first?first.key:active
 const grid=el(root,'div','','dif-grid')
 const target=select(el(grid,'label','Change one setting'),'Setting to compare',modes,initial,edit)
 const destination=select(el(grid,'label','Listen to'),'Compare monitor',names,rack.listen,edit)
 const duration=select(el(grid,'label','Duration'),'Comparison duration',lengths.map(n=>[n,n+' s']),'1',edit)
 const note=el(root,'p')
 const bar=el(root,'div','','dif-tools')
 const start=button(bar,'Render A and B',run,'commit')
 const cancel=button(bar,'Cancel',()=>reset('Cancelled.'))
 const progress=el(bar,'progress');progress.max=1
 const status=el(bar,'output');status.setAttribute('aria-live','polite')
 const result=el(root,'div')
 const card=el(result,'div','','dif-card')
 const stat=el(card,'div','','dif-head')
 el(stat,'b','First difference at the monitor')
 const time=el(stat,'span')
 const address=el(card,'strong')
 const scale=el(card,'div','','dif-scale')
 const windows=[0,100,10],range=el(scale,'output')
 function zoom(ms){
  if(!out)return
  range.textContent=scope(canvas,out,ms)
  for(let i=0;i<windows.length;i++)sizes[i].setAttribute('aria-pressed',String(ms===windows[i]))
 }
 const sizes=windows.map(ms=>button(scale,ms?ms+' ms':'Full',()=>zoom(ms)))
 const canvas=el(card,'canvas')
 canvas.setAttribute('aria-label','Listen left and right. Both renders in silver. Difference in yellow. First changed monitor sample in red.')
 const caption=el(card,'div','','dif-head')
 el(caption,'span','A and B   /   Silver');el(caption,'span','First change   /   Red');el(caption,'b','B − A   /   Yellow')
 const controls=el(result,'div','','dif-tools')
 const selectors=['A','B','Difference'].map((t,i)=>button(controls,t,()=>listen(i)))
 const wav=el(controls,'a','WAV'),csv=el(controls,'a','CSV')
 const player=el(result,'audio')
 player.controls=true;player.preload='metadata'
 el(result,'p','The three previews share 6 dB of headroom. Zoom follows the first monitor change. Audio and row measurements cover the full take.')
 const header=el(result,'div','','dif-row dif-legend')
 el(header,'b','Output');el(header,'b','Difference');el(header,'b','First sample')
 const table=el(result,'div')
 const detail=el(result,'p','','dif-detail')
 detail.setAttribute('aria-live','polite')
 el(result,'p','Each strip uses its own vertical scale. Select a row to read its exact values. FS denotes the stereo monitor. V denotes a virtual socket or a rack signal expressed in volts. Serial MIDI is excluded.')
 let worker,out,file,download,current,closed=false
 function clearAudio(){
  if(file){player.pause();player.removeAttribute('src');player.load();URL.revokeObjectURL(file);file=null}
  wav.removeAttribute('href')
 }
 function stop(){
  worker?.terminate();worker=null
  target.disabled=destination.disabled=duration.disabled=start.disabled=false
  progress.hidden=cancel.hidden=true
 }
 function reset(text=''){
  stop();clearAudio()
  if(download){URL.revokeObjectURL(download);download=null}
  csv.removeAttribute('href');status.textContent=text
  result.hidden=true;table.replaceChildren();out=current=null
 }
 function edit(){
  reset()
  const [key,delay]=target.value.split('-')
  const n=rack.nodes.find(n=>n.key===key)
  const what=comparePrompt(n,delay)
  note.textContent=what+' Both start from rest. Monitor '+Math.round(volume*100)+'%. The live rack stays paused.'
 }
 function listen(i){
  if(!out||closed)return
  clearAudio()
  for(let k=0;k<3;k++)selectors[k].setAttribute('aria-pressed',String(k===i))
  const track=['A','B','Difference'][i]
  file=URL.createObjectURL(new Blob([audition(out,i)],{type:'audio/wav'}))
  wav.href=file;wav.download='Dapres-'+track+'-'+destination.value+'.wav'
  player.src=file;player.setAttribute('aria-label',track+' stereo preview')
 }
 function show(d){
  out=d
  const {n,rows:ports,pixels}=out,k=firstIn(out)
  address.textContent=k<0?'Identical':number(k)
  time.textContent=(k<0?'This window':(k/48).toFixed(3)+' ms')+'   /   48 kHz'
  zoom(0)
  listen(0)
  download=URL.createObjectURL(new Blob([differenceCSV(out)],{type:'text/csv;charset=utf-8'}))
  csv.href=download;csv.download='Dapres-Difference-'+target.value+'.csv'
  const inspected=ports.filter(p=>p.first>=0)
  status.textContent=inspected.length+' of '+ports.length+' signals changed in '+number(n)+' samples.'+(inspected.length&&k<0?' Choose a different monitor or check Level.':'')
  let chosen
  function choose(row,p,i,focus){
   if(current){current.row.setAttribute('aria-pressed','false');bars(current.canvas,pixels,current.i,ports[current.i].peak)}
   row.setAttribute('aria-pressed','true')
   bars(focus,pixels,i,p.peak,true);current={row,canvas:focus,i}
   row.after(detail)
   detail.textContent=p.label+(p.source?'   /   '+p.source:'')+'   /   '+(p.first<0?'Identical over the captured window.':'First '+moment(p.first)+'   ·   A '+scalar(p.a)+'   ·   B '+scalar(p.b)+' '+p.unit+'   ·   Peak difference '+scalar(p.peak)+' '+p.unit+' at '+number(p.at)+'   ·   RMS '+scalar(p.rms)+' '+p.unit)
  }
  ports.forEach((p,i)=>{
   const row=button(table,'',()=>choose(row,p,i,c),'dif-row')
   row.setAttribute('aria-pressed','false')
   el(row,'span',p.label)
   const c=el(row,'canvas')
   bars(c,pixels,i,p.peak)
   el(row,'span',p.first<0?'Same':number(p.first))
   if(!chosen&&p.first>=0)chosen=row
  })
  ;(chosen||table.children[0]).onclick()
  result.hidden=false
 }
 function run(){
  reset('Rendering two fresh runs…')
  const [key,delay]=target.value.split('-')
  const patch=structuredClone(rack);patch.listen=destination.value
  try{
   const w=worker=new Worker(new URL('./rack-compare-worker.js',import.meta.url),{type:'module'})
   target.disabled=destination.disabled=duration.disabled=start.disabled=true
   cancel.hidden=progress.hidden=false;progress.value=0
   w.onerror=w.onmessageerror=()=>{if(worker===w)reset('Could not render. Close the comparison and try again.')}
   w.onmessage=({data:d})=>{
    if(worker!==w||closed)return
    if(d.type==='progress'){progress.value=d.value;return}
    if(d.type!=='result'){reset(d.message||'Comparison stopped.');return}
    stop()
    try{show(d.out)}catch(e){reset(e.message)}
   }
   w.postMessage({rack:patch,key,kind:delay?'delay':'extension',volume,seconds:+duration.value})
  }catch(e){reset(e.message)}
 }
 function dispose(){closed=true;reset();dialog.removeEventListener('close',dispose)}
 dialog.addEventListener('close',dispose)
 edit()
}
