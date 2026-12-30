import {columns,residualCSV} from './rings-bench.js'
const fmt=x=>x===0?'0':Math.abs(x)<.0001?x.toExponential(3):x.toFixed(5)
const loc=k=>k<0?'—':k.toLocaleString('en-US')
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e',blue='#0048bd'
// Rings FillBuffer uses 24 samples at 48 kHz. The internal exciter
// returns one flag per block. It cannot locate an edge within that block.
const block=24
function lowerBound(list,k){
 let lo=0,hi=list.length
 while(lo<hi){
  const m=(lo+hi)>>1
  if(list[m]<k)lo=m+1
  else hi=m
 }
 return lo
}
export function clockWindow(q,k){
 const len=Math.min(q.n,block*6)
 const a=Math.min(q.n-len,Math.max(0,(Math.floor(k/block)-2)*block))
 return [a,a+len]
}
function drawTiming(canvas,q,k){
 const [a,b]=clockWindow(q,k),h=192
 const aspect=canvas.clientWidth&&canvas.clientHeight?canvas.clientWidth/canvas.clientHeight:7.5
 const w=Math.max(288,Math.min(3072,Math.round(h*aspect)))
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const c=canvas.getContext('2d'),dx=w/(b-a)
 c.fillStyle=blue;c.fillRect(0,0,w,h)
 for(let i=a;i<b;i+=block){
  const x=(i-a)*dx
  c.fillStyle='#e1e1e167';c.fillRect(x,0,2,h)
  for(let j=4;j<block;j+=4)c.fillRect(x+j*dx,0,1.6,8)
 }
 for(const y of [32,96,160]){c.fillStyle='#e1e1e18a';c.fillRect(0,y-1,w,2)}
 for(const [row,points] of [q.t2,q.gate,q.fires].entries()){
  for(let j=lowerBound(points,a);j<points.length&&points[j]<b;j++){
   const x=(points[j]-a)*dx
   if(row===2){c.fillStyle=yellow;c.fillRect(x,141,block*dx,38)}
   else{
    c.fillStyle=silver;c.beginPath()
    c.arc((x+dx*.5),row*64+32,Math.min(10,Math.max(5,dx*.95)),0,Math.PI*2);c.fill()
   }
  }
 }
 c.fillStyle=red;c.fillRect((k-a+.5)*dx-1.5,0,3,h)
 return [a,b-1]
}
function draw(canvas,q,k){
 const w=canvas.width=1460,h=canvas.height=500,c=canvas.getContext('2d')
 c.fillStyle=blue;c.fillRect(0,0,w,h)
 const first=Math.max(0,Math.min(q.n-1,Math.floor(k-288)))
 const from=Math.max(0,Math.min(q.n-1152,first)),len=Math.min(q.n,1152)
 const peak=Math.max(.0001,q.stats[2].peak,q.stats[3].peak)
 let top=.1
 for(let j=from;j<from+len;j++)top=Math.max(top,Math.abs(q.a[4][j]),Math.abs(q.a[5][j]),Math.abs(q.odd[j]),Math.abs(q.even[j]))
 for(let j=0;j<len;j+=48){c.fillStyle='#e1e1e141';c.fillRect(j*(w-1)/(len-1),0,1,h)}
 for(let side=0;side<2;side++){
  const mid=side*250+83,ref=q.a[4+side],model=side?q.even:q.odd
  c.fillStyle='#e1e1e17e';c.fillRect(0,mid,w,1);c.fillRect(0,mid+114,w,1)
  for(let line=0;line<3;line++){
   c.beginPath();c.strokeStyle=[silver,yellow,silver][line];c.lineWidth=[4.6,2,1.8][line]
   for(let j=0;j<len;j++){
    const x=j*(w-1)/(len-1),v=ref[from+j],y=model[from+j]
    const pt=mid+(line===2?114-41*(v-y)/peak:-76*(line?y:v)/top)
    if(j)c.lineTo(x,pt);else c.moveTo(x,pt)
   }
   c.stroke()
  }
 }
 c.fillStyle=red;c.fillRect(Math.min(w-4,(k-from)*(w-1)/(len-1)),0,4,h)
 return [from,from+len-1]
}
export function benchDesk({box,dialog,node,el,button,select,title}){
 const root=el(box,'section','','rb')
 const p=node.p
 el(root,'p',title(node)+'   /   Mode '+(p.mode+1)+'   /   Note '+p.note+'   /   Internal exciter')
 el(root,'p','Replay STRUM and V/oct through a fresh Rings. Your patch stays paused. The test uses the current knobs and voice count, with Double strike off and both outputs connected.')
 const entry=el(root,'div','','rb-set')
 const probe=select(el(entry,'label','Control response'),'Bench control response',[[2,'ADC · Jack probe'],[1,'Firmware · ADC']],'2',changed)
 const ratio=el(el(entry,'label','X2 gain'),'input')
 Object.assign(ratio,{type:'number',step:'any',min:-2,max:2,value:'0.55'})
 ratio.oninput=changed
 const fixture=button(root,'Run virtual check',()=>run(null),'commit')
 const info=el(root,'details')
 el(info,'summary','Use a recording')
 el(info,'p','Load six synchronized, DC-coupled channels. Use a PCM WAV with a calibration file, or a CSV in volts. Both stay on this device.')
 const file=el(el(info,'label','Recording','rb-path'),'input')
 file.type='file';file.accept='.wav,.wave,audio/wav,.csv,text/csv';file.setAttribute('aria-label','Six-channel recording')
 const csvHelp=el(info,'div')
 el(csvHelp,'p','CSV   /   Up to 32 MB. Start at sample 0. Use 1–2000 complete milliseconds and the column names below.')
 el(csvHelp,'code',columns)
 const waveHelp=el(info,'div','','rb-wave')
 el(waveHelp,'p','WAV   /   Up to 64 MB. Integer PCM, 16, 24 or 32 bits. Use the measured calibration for this take. The replay begins from rest and covers up to two seconds.')
 const calibration=el(el(waveHelp,'label','Channel calibration · JSON','rb-path'),'input')
 calibration.type='file';calibration.accept='.json,application/json'
 calibration.setAttribute('aria-label','Channel calibration JSON')
 calibration.onchange=changed
 const rates=el(info,'div','','rb-set')
 const rateLabel=el(rates,'label','Recorder rate')
 const rate=select(rateLabel,'Recorder rate',[[48000,'48 kHz'],[96000,'96 kHz'],[192000,'192 kHz']],'96000',updatePhase)
 const phase=select(el(rates,'label','Phase'),'Sampling phase',[[0,'0'],[1,'1']],'0',changed)
 const windowLabel=el(rates,'label','Start · ms')
 const start=el(windowLabel,'input')
 Object.assign(start,{type:'number',step:'1',min:'0',value:'0'})
 start.setAttribute('aria-label','Start of replay in milliseconds')
 start.oninput=changed
 const notes=el(info,'p')
 let wave=false,priorRate=rate.value
 function format(){
  const f=file.files?.[0]
  wave=!!f&&(/\.wave?$/i.test(f.name||'')||/^audio\/(?:x-)?wave?$/i.test(f.type||''))
  waveHelp.hidden=windowLabel.hidden=!wave;csvHelp.hidden=wave
  if(!rate.disabled)priorRate=rate.value
  rate.disabled=wave
  rateLabel.hidden=wave
  if(!wave)rate.value=priorRate
  calibration.value='';start.value='0'
  notes.textContent=(wave?'The WAV header supplies the rate. For 48, 96 and 192 kHz choose phase 0, 0–1 and 0–3 respectively. Measured skew may trim the window. ':'')+'Use band-limited signals. One phase applies to all six channels. No gain fitting or output alignment. See rings-bench-notes.txt.'
 }
 format()
 file.onchange=()=>{const before=wave;format();if(wave||before)updatePhase();else changed()}
 const verify=button(info,'Test recording',()=>{if(file.files?.[0])run(file.files[0])},'commit')
 const cancel=button(root,'Cancel',()=>clear('Cancelled.'))
 const status=el(root,'output','','rb-status');status.setAttribute('aria-live','polite')
 const body=el(root,'div')
 const card=el(body,'div','','rb-plot')
 const count=el(card,'strong'),span=el(card,'div')
 const graph=el(card,'canvas')
 graph.setAttribute('aria-label','Odd and Even. Recorded or virtual source overlaid with the model. Each channel has a separate residual trace.')
 const labels=el(card,'div')
 el(labels,'span','Input trace   /   Silver');el(labels,'b','Replay   /   Yellow')
 const position=el(body,'input','','rb-pos')
 position.type='range';position.min=0;position.step=1;position.setAttribute('aria-label','Bench sample')
 const sample=el(body,'div','','rb-table')
 const readings=['Odd','Even'].map(x=>{
  const r=el(sample,'div');el(r,'b',x);return el(r,'output')
 })
 const clock=el(body,'section','','rb-clock')
 const clockHead=el(clock,'div','','rb-head')
 el(clockHead,'b','Control clock')
 const spanClock=el(clockHead,'span')
 const band=el(clock,'div','','rb-band')
 const names=el(band,'div')
 for(const name of ['T2','STRUM','Rings'])el(names,'span',name)
 const strip=el(band,'canvas')
 strip.setAttribute('aria-label','T2 and STRUM rises as dots. Accepted 24-sample control blocks in yellow.')
 const detail=el(clock,'output','','rb-detail')
 const nav=el(clock,'div','','rb-nav')
 const prev=button(nav,'Previous event',()=>go(-1)),next=button(nav,'Next event',()=>go(1))
 el(clock,'p','Each dot marks a gate rise. A yellow bar spans the 24 samples processed together by Rings (0.5 ms). It shows the whole accepted block, not an onset time.')
 let points=[]
 function go(step){
  if(!q)return
  const k=+position.value
  const v=points[step<0?lowerBound(points,k)-1:lowerBound(points,k+1)]
  if(v!==undefined)seek(v)
 }
 strip.onclick=e=>{
  if(!q)return
  const [a,b]=clockWindow(q,+position.value),r=strip.getBoundingClientRect()
  if(r.width>0)seek(Math.max(a,Math.min(b-1,a+Math.floor((e.clientX-r.left)*(b-a)/r.width))))
 }
 const stats=el(body,'div','','rb-table')
 const head=el(stats,'div')
 for(const h of ['Difference','RMS · V','Peak · V','Sample'])el(head,'b',h)
 const cells=['STRUM − T2','Pitch − scaled X2','Odd','Even'].map((v,i)=>{
  const r=button(stats,'',()=>seek(Math.max(0,q.stats[i].at)))
  el(r,'b',v)
  return {r,a:el(r,'span'),b:el(r,'span'),k:el(r,'span')}
 })
 const events=el(body,'p')
 const links=el(body,'div','','rb-files')
 const csv=el(links,'a','Residuals · CSV'),meta=el(links,'a','Settings · JSON')
 el(body,'p','The lower line in each pair is the signed difference, drawn at its own scale. A dash means zero difference. Tap a row to inspect its largest error. All frame positions use 48 kHz.')
 let job=null,q=null,closed=false
 function idle(){
  job?.terminate();job=null
  fixture.disabled=false
  cancel.hidden=true;verify.disabled=!file.files?.length||(wave&&!calibration.files?.length)
 }
 function clear(text=''){
  idle();status.textContent=text;body.hidden=true;q=null;points=[]
  for(const link of [csv,meta]){
   if(link.href)URL.revokeObjectURL(link.href)
   link.removeAttribute('href')
  }
 }
 function changed(){clear()}
 function updatePhase(){
  phase.replaceChildren()
  for(let i=0;i<(wave?4:+rate.value/48000);i++)phase.add(new Option(String(i),i))
  phase.value='0';clear()
 }
 function seek(k){
  if(!q)return
  position.value=k
  const [left,right]=drawTiming(strip,q,k)
  spanClock.textContent=loc(left)+' – '+loc(right)+'   /   48 kHz'
  const begin=k-k%block
  const here=(v,i)=>v[lowerBound(v,i)]===i
  const labels=[here(q.t2,k)&&'T2 rise',here(q.gate,k)&&'STRUM rise',here(q.fires,begin)?'Strum accepted':'No strum']
  detail.textContent=labels.filter(Boolean).join('   /   ')+'   ·   Block '+loc(begin)+' – '+loc(begin+block-1)
  prev.disabled=lowerBound(points,k)===0
  next.disabled=lowerBound(points,k+1)===points.length
  count.textContent=loc(k)
  const [a,b]=draw(graph,q,k)
  span.textContent='Sample   /   '+(k/48).toFixed(3)+' ms       ·       Window '+loc(a)+' – '+loc(b)
  if(q.wave)span.textContent+='   /   Source '+loc(q.wave.firstSample+k*q.rate/48000)
  for(let i=0;i<2;i++){
   const x=q.a[4+i][k],y=(i?q.even:q.odd)[k]
   readings[i].textContent=fmt(x)+' V   /   '+fmt(y)+' V   /   Δ '+fmt(x-y)+' V'
  }
 }
 position.oninput=()=>seek(+position.value)
 function show(data,isFile){
  q=data;position.max=q.n-1
  points=[...new Set([...q.t2,...q.gate,...q.fires])].sort((u,v)=>u-v)
  status.textContent=(isFile?'Imported recording · unverified provenance':'Virtual check · no hardware')+'   /   '+(q.n/48)+' ms'
  if(q.wave){
   const w=q.wave
   status.textContent+='   /   '+q.rate/1000+' kHz · '+w.validBits+' bit   /   Source '+loc(w.firstSample)+' – '+loc(w.lastSample)
   if(w.trimStart||w.trimEnd)status.textContent+='   /   Trimmed '+w.trimStart+' + '+w.trimEnd+' source frames'
   if(w.railCount)status.textContent+='   /   PCM rail hits '+loc(w.railCount)+' · check levels'
  }
  cells.forEach(({r,a,b,k},i)=>{
   const t=q.stats[i]
   a.textContent=fmt(t.rms);b.textContent=fmt(t.peak);k.textContent=loc(t.at);r.disabled=t.at<0
  })
  const first=v=>v.length?loc(v[0]):'none'
  const firstBlock=q.fires.length?first(q.fires)+' – '+loc(q.fires[0]+block-1):'none'
  events.textContent='First T2 rise '+first(q.t2)+'   /   STRUM rise '+first(q.gate)+'   /   First accepted block '+firstBlock+'.  Accepted blocks in take   /   '+loc(q.fires.length)
  if(q.initialGateUnknown?.length)events.textContent+=' '+q.initialGateUnknown.join(' and ')+' started above or at the release threshold. No rise counted at frame 0. Cold replay may trigger there.'
  if(!q.gate.length||!q.stats[2].input&&!q.stats[3].input)events.textContent+=' Check the recording for absent triggers or silent outputs.'
  const id=isFile?'input':'virtual'
  const {a,odd,even,...report}=q
  const save=(el,ext,content,type)=>{
   el.download='Rings-'+id+'.'+ext
   el.href=URL.createObjectURL(new Blob([content],{type}))
  }
  save(csv,'csv',residualCSV(q),'text/csv')
  save(meta,'json',JSON.stringify({kind:id,clock:48000,blockSize:block,firesUnit:'first sample of accepted block',...report},null,2),'application/json')
  body.hidden=false
  const [u,v]=q.stats.slice(2)
  seek(u.peak||v.peak?(v.peak>u.peak?v:u).at:q.fires[0]??0)
 }
 function run(recording){
  clear()
  if(!ratio.value.trim()||!Number.isFinite(+ratio.value)||Math.abs(+ratio.value)>2){status.textContent='Choose an X2 gain between −2 and 2.';return}
  const pcm=!!recording&&wave
  if(pcm&&(!start.value.trim()||!Number.isSafeInteger(+start.value)||+start.value<0)){status.textContent='Start must be a whole number of milliseconds from zero.';return}
  if(pcm&&!calibration.files?.[0]){status.textContent='Choose the calibration for this take.';return}
  status.textContent=recording?'Reading the file locally…':'Checking two software paths…'
  try{
   const w=job=new Worker(new URL('./rings-bench-worker.js',import.meta.url),{type:'module'})
   fixture.disabled=verify.disabled=true;cancel.hidden=false
   w.onerror=w.onmessageerror=()=>{if(job===w)clear('Could not run this check.')}
   w.onmessage=({data})=>{
    if(closed||w!==job)return
    idle()
    try{if(data.error)clear(data.error);else show(data.q,!!recording)}catch(e){clear(e.message)}
   }
   w.postMessage({raw:p,ratio:+ratio.value,probe:+probe.value,file:recording,rate:+rate.value,phase:+phase.value,
    ...(pcm?{format:'wave',calibration:calibration.files[0],startMs:+start.value}:{})})
  }catch(e){clear(e.message)}
 }
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(()=>{
  if(q&&!closed)drawTiming(strip,q,+position.value)
 }):null
 resize?.observe(strip)
 function dispose(){closed=true;resize?.disconnect();clear();dialog.removeEventListener('close',dispose)}
 dialog.addEventListener('close',dispose)
 clear()
}
