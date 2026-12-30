// Read-only inspection of the queue that releases rack traces.
// Buffered traces include the measured queue depth at each page boundary.
const capacity=128
const ms=frames=>(frames/48).toFixed(2)
export function timingCSV(rows){
 const lines=['buffer_setting_ms,packet_end_frame,output_estimate_frame,render_head_frame,release_age_ms,render_lead_ms,source,pending_traces,discarded_traces,selected_for_paint']
 const measured=rows.some(p=>p.depth!==undefined)
 if(measured)lines[0]+=',ready_frames,minimum_ready_frames,silent_frames,silent_frames_total'
 for(const r of rows){
  const values=[r.mode,r.end,r.output,r.head,r.age/48,r.lead/48,r.source,r.waiting,r.lost,+!r.more]
  if(measured)values.push(r.depth,r.low,r.silent,r.total)
  lines.push(values.join(','))
 }
 return lines.join('\r\n')+'\r\n'
}
export function timingDesk(root,toggle,{el,button}){
 if(!root||!toggle)return null
 const rows=[]
 let mode=0,running=false,held=false,at=0
 const bar=el(root,'div','','tm-bar')
 el(bar,'h2','Clock')
 const stamp=el(bar,'span')
 const hold=button(bar,'Hold',()=>{held=!held;at=rows.length-1;draw()})
 const clear=button(bar,'Clear',clearReadings)
 const save=button(bar,'CSV',download)
 const block=el(root,'div','','tm-study')
 const metrics=el(block,'div','','tm-numbers')
 const age=el(metrics,'strong','—')
 el(metrics,'span','Release age   /   ms')
 const lead=el(metrics,'strong','—')
 el(metrics,'span','Render lead   /   ms')
 const field=el(block,'div','','tm-field')
 const key=el(field,'div','','tm-key')
 const detail=el(key,'span'),scale=el(key,'span')
 const plot=el(field,'canvas')
 plot.width=1280;plot.height=250
 plot.setAttribute('aria-label','Meter releases, oldest on the left. Age rises above the centre line. Render lead extends below it.')
 plot.setAttribute('role','img')
 const cursor=el(field,'input')
 cursor.type='range';cursor.min=0;cursor.step=1;cursor.max=0
 cursor.setAttribute('aria-label','Inspect a held clock reading')
 cursor.oninput=()=>{if(rows.length){held=true;at=Math.min(rows.length-1,Math.max(0,+cursor.value));draw()}}
 const foot=el(field,'div','','tm-key')
 const frame=el(foot,'span'),events=el(foot,'span')
 el(root,'p','Above the line, the time from the last sample of a trace to its release for drawing. Below, the distance from estimated output to the browser’s render head. Each column is one trace. Only the newest trace due at each refresh is drawn. Hold to inspect a column while the patch plays.')
 el(root,'p','The browser estimates playback. This view cannot measure the screen or speakers. Discarded traces count visual queue overflows only.')
 const supply=el(root,'section','','tm-reserve')
 const cap=el(supply,'div','','tm-key')
 el(cap,'h3','Audio reserve')
 const measured=el(cap,'output')
 const area=el(supply,'canvas')
 area.width=1280;area.height=122
 area.setAttribute('role','img')
 area.setAttribute('aria-label','Playable audio in the queue at each trace. Red marks inserted silence.')
 const meta=el(supply,'div','','tm-key')
 const empty=el(meta,'span'),maximum=el(meta,'span')
 el(supply,'p','Each bar shows audio already waiting to play. The lower segment shows the minimum between trace reports. A short line marks capacity. Red marks inserted silence. The cursor follows the Clock above.')
 function depth(row,n){
  supply.hidden=row?.depth===undefined
  if(supply.hidden)return
  const peak=rows.reduce((m,p)=>Math.max(m,p.mode),1),unit=112/(48*peak)
  measured.textContent=ms(row.depth)+' ms ready   /   '+ms(row.low)+' ms minimum'
  empty.textContent=ms(row.silent)+' ms silent   /   '+ms(row.total)+' ms since start'
  maximum.textContent='Scale   0 – '+peak+' ms'
  const ctx=area.getContext('2d')
  ctx.clearRect(0,0,1280,122)
  for(let i=0;i<n;i++){
   const t=rows[i]
   if(t.depth===undefined)continue
   const x=held&&n>1?1+1270*i/(n-1):10*i+1
   ctx.fillStyle='#e1e1e1'
   ctx.fillRect(x,114-48*unit*t.mode,7,2)
   ctx.fillRect(x+2,116-unit*t.depth,3,unit*t.depth)
   ctx.fillStyle=i===at?'#f5ed59':'#e1e1e1'
   ctx.fillRect(x,116-unit*t.low,7,unit*t.low)
   if(i===at)ctx.fillRect(x,116-unit*t.depth,7,3)
   if(t.silent){ctx.fillStyle='#fe021e';ctx.fillRect(x,99,7,22)}
  }
 }
 function clearReadings(){rows.length=0;at=0;held=false;draw()}
 function draw(){
  if(root.hidden)return
  const n=rows.length,r=rows[at]
  depth(r,n)
  save.disabled=hold.disabled=clear.disabled=!n
  hold.textContent=held?'Follow':'Hold'
  hold.setAttribute('aria-pressed',String(held))
  stamp.textContent=(mode===-1?'Auto '+(r?.mode||64)+' ms':mode?'Buffer '+mode+' ms':'Direct')+'   /   '+(held?'Held':running?'Live':n?'Paused':'Idle')
  cursor.hidden=!held||n<2;cursor.max=Math.max(0,n-1);cursor.value=at
  age.textContent=r?ms(r.age):'—'
  lead.textContent=r?ms(r.lead):'—'
  detail.textContent=r?r.source+'   /   '+(at+1)+' of '+n:running?'Waiting for a complete trace':'Press Play to collect traces'
  frame.textContent=r?'Last sample   '+r.end.toLocaleString('en-US')+(r.more?'   /   History':'   /   Draw'):'48 kHz'
  events.textContent=r?r.waiting+' queued   /   '+rows.reduce((a,x)=>a+x.lost,0)+' discarded in view':'128 traces'
  let above=8,below=8
  for(const p of rows){
   while(p.age>above*48)above*=2
   while(p.lead>below*48)below*=2
  }
  scale.textContent=r?'Top '+above+' ms   /   Bottom '+below+' ms':''
  const ctx=plot.getContext('2d')
  ctx.clearRect(0,0,1280,250)
  ctx.fillStyle='#e1e1e1';ctx.fillRect(0,124,1280,2)
  for(let i=0;i<n;i++){
   const p=rows[i],x=held&&n>1?1+1270*i/(n-1):10*i+1
   const a=120*p.age/(48*above),b=120*p.lead/(48*below)
   ctx.fillStyle=i===at?'#f5ed59':'#e1e1e1'
   ctx.fillRect(x,124-a,p.more?2:7,a);ctx.fillRect(x,126,3,b)
   if(p.lost){ctx.fillStyle='#fe021e';ctx.fillRect(x,116,7,18)}
   if(i===at){ctx.fillStyle='#f5ed59';ctx.fillRect(x,0,7,4);ctx.fillRect(x,246,7,4)}
  }
 }
 function download(){
  if(!rows.length)return
  const link=document.createElement('a')
  link.download='Dapres-Clock-'+rows[0].end+'.csv'
  const url=link.href=URL.createObjectURL(new Blob([timingCSV(rows)],{type:'text/csv;charset=utf-8'}))
  link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 function observe(end,output,head,source,waiting,lost,more=false,reserveMs,queue){
  if(root.hidden||held||!running)return
  if(rows.length===capacity)rows.shift()
  rows.push({mode:mode===-1?(reserveMs||64):mode,end,output,head,source,waiting,lost,more,age:output-end,lead:head-output,
   depth:queue?.queuedFrames,low:queue?.lowFrames,silent:queue?.silenceFrames,total:queue?.silenceTotal})
  at=rows.length-1;if(!more)draw()
 }
 root.hidden=true
 toggle.onclick=()=>{
  root.hidden=!root.hidden
  toggle.setAttribute('aria-pressed',String(!root.hidden));clearReadings()
 }
 return {observe,transport(value){running=value;draw()},reset(ms=0){mode=ms;clearReadings()}}
}
