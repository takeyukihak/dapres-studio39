import {supportsResponse,spec,inputCount,frequencies,compare,csv,reference,settingsKey} from './filter-response.js'
const blue='#0048bd',silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const label=(v,unit)=>v==null?'—':(v>0?'+':'')+(Math.abs(v)<.005?'0.00':v.toFixed(2))+unit
const coord=f=>Math.log2(f/31.25)/9
const left=64,right=20
export function drawResponse(c,W,H,rows,index,lane,ref){
 const compact=W<660,l=compact?39:left,r=compact?8:right,w=W-l-r
 const a=26,b=Math.round(H*.52),d=b+33,e=H-31
 const x=j=>l+w*coord(frequencies[j])
 const amp=v=>a+(b-a)*(24-clamp(v,-72,24))/96
 const phase=v=>d+(e-d)*(180-clamp(v,-180,180))/360
 const line=(x,y,x2,y2,col=silver,width=1)=>{
  c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.lineWidth=width;c.strokeStyle=col;c.stroke()
 }
 const text=(s,x,y,align='right',col=silver)=>{
  c.fillStyle=col;c.textAlign=align;c.fillText(s,x,y)
 }
 c.fillStyle=blue;c.fillRect(0,0,W,H)
 c.font='700 '+(compact?11:14)+'px Grotesk,sans-serif';c.textBaseline='middle'
 c.lineJoin='round'
 for(let j=0;j<=9;j++){
  const x0=x(6*j)
  c.globalAlpha=.24;line(x0,a,x0,e);c.globalAlpha=1
  if(!compact||j%2===1||j===0&&w>343)
   text(['31','62','125','250','500','1k','2k','4k','8k','16k'][j],x0,e+18,j===9?'right':j===0?'left':'center')
 }
 for(const [unit,scale,marks] of [['dB',amp,[24,0,-24,-48,-72]],['°',phase,[180,0,-180]]]){
  text(unit,l-9,scale(marks[0])-15)
  for(const v of marks){
   const z=scale(v)
   c.globalAlpha=v===0?.8:.26;line(l,z,W-r,z);c.globalAlpha=1
   text((v>0?'+':'')+v,l-9,z)
  }
 }
 function trace(source,key,map,col,weight,alpha,points=false){
  c.globalAlpha=alpha
  c.strokeStyle=col;c.lineWidth=weight;c.beginPath()
  let last=null
  for(let j=0;j<source.length;j++){
   const v=source[j]?.[key]
   if(v==null){last=null;continue}
   const px=x(j),py=map(v)
   if(last===null||key==='phase'&&Math.abs(v-last)>180)c.moveTo(px,py)
   else c.lineTo(px,py)
   if(points){c.fillStyle=col;c.fillRect(px-2,py-2,4,4)}
   last=v
  }
  c.stroke();c.globalAlpha=1
 }
 if(rows.length){
  for(let j=0;j<rows[0].lanes.length;j++){
   if(j===lane)continue
   const src=rows.map(z=>z.lanes[j])
   trace(src,'db',amp,silver,1.25,.56);trace(src,'phase',phase,silver,1,.42)
  }
 }
 if(ref){
  trace(ref,'db',amp,silver,2,1,true)
  trace(ref,'phase',phase,silver,1.8,1,true)
 }
 const primary=rows.map(z=>z.lanes[lane])
 trace(primary,'db',amp,yellow,compact?2.4:3.4,1)
 trace(primary,'phase',phase,yellow,compact?2:2.6,1)
 const ix=x(index)
 line(ix,a-12,ix,e,red,2.8)
 for(const [key,map] of [['db',amp],['phase',phase]]){
  const val=primary[index]?.[key]
  if(val==null)continue
  const y=map(val)
  c.fillStyle=silver;c.beginPath();c.arc(ix,y,6,0,Math.PI*2);c.fill()
  c.fillStyle=red;c.beginPath();c.arc(ix,y,4,0,Math.PI*2);c.fill()
 }
 return f=>frequencies.reduce((best,h,j)=>Math.abs(x(j)-f)<Math.abs(x(best)-f)?j:best,0)
}
export function responseDesk(root,get){
 let id='',version=0,task=null,progress=[],last=null,ref=null,locate=null,index=30,result=null,raf=0,importToken=0
 function el(parent,tag,cls='',text=''){
  const v=document.createElement(tag)
  v.className=cls;v.textContent=text;parent.append(v);return v
 }
 const btn=(parent,title,action,cls='')=>{
  const u=el(parent,'button',cls,title);u.onclick=action;return u
 }
 const list=(v,labels)=>{v.replaceChildren(...labels.map(([val,name])=>new Option(name,String(val))));v.value=String(labels[0][0])}
 const toggle=btn(root,'Frequency response',()=>{
  body.hidden=!body.hidden;toggle.setAttribute('aria-expanded',String(!body.hidden))
  if(body.hidden){cancel();return}
  if(!result)run()
  else draw()
 },'fr-toggle')
 toggle.setAttribute('aria-expanded','false')
 el(root,'span','fr-tag','55 frequencies   /   31.25 Hz – 16 kHz')
 const body=el(root,'div','fr-body');body.hidden=true
 const top=el(body,'div','fr-top')
 const controls=el(top,'div','fr-controls')
 function select(name,choices,change){
  const label=el(controls,'label','',name)
  const v=el(label,'select')
  v.setAttribute('aria-label','Sweep '+name.toLowerCase());list(v,choices);v.onchange=change
  return v
 }
 const input=select('Input',[[0,'In I']],changed),level=select('Peak',[[1,'1 V'],[.05,'50 mV'],[.25,'250 mV'],[5,'5 V']],changed)
 const output=select('Output',[[0,'Main']],()=>{importToken++;draw()})
 const runBtn=btn(controls,'Run sweep',()=>task?cancel():run(),'fr-run')
 const note=el(top,'span','fr-note');note.setAttribute('role','status')
 const plot=el(body,'div','fr-plot'),graph=el(plot,'canvas')
 graph.setAttribute('aria-label','Gain and phase versus frequency. Select a frequency to read values.')
 const ruler=el(plot,'input');ruler.type='range';ruler.min=0;ruler.max=54;ruler.step=1;ruler.value=index
 ruler.setAttribute('aria-label','Sweep frequency')
 const data=el(body,'div','fr-data')
 const metrics=['Frequency · Hz','Gain · dB','Phase · °','Residual · dB'].map(t=>{
  const k=el(data,'div');el(k,'span','',t);return el(k,'strong','','—')
 })
 const info=el(body,'div','fr-info')
 const commands=el(body,'div','fr-cmd')
 const hold=btn(commands,'Keep trace',()=>{
  if(task||!result)return
  const i=+output.value
  ref={desc:'Saved   /   '+describe(result.test,i),points:result.rows.map(r=>r.lanes[i])}
  importToken++;draw()
 })
 const clear=btn(commands,'Clear reference',()=>{importToken++;ref=null;draw()})
 const save=btn(commands,'Export CSV',()=>{
  if(!result||task)return
  const a=document.createElement('a'),n=+output.value
  a.href=URL.createObjectURL(new Blob([csv(result.test,result.rows,n)],{type:'text/csv'}))
  a.download='Dapres-'+id+'-response-'+(n+1)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 })
 const read=btn(commands,'Load reference',()=>{file.value='';file.click()})
 const file=el(commands,'input');file.hidden=true;file.type='file';file.accept='.csv,text/csv'
 const report=el(body,'div','fr-msg');report.setAttribute('role','status')
 file.onchange=async()=>{
  const f=file.files?.[0]
  if(!f||task||!result)return
  const token=++importToken,lane=+output.value,job=result.test
  try{
   if(f.size>65536)throw Error('Choose a response CSV under 64 KiB.')
   const v=await f.text()
   if(token!==importToken||task||job!==result?.test)return
   const points=reference(v,job,lane)
   ref={desc:'File   /   '+f.name+'   /   '+describe(job,lane),points}
   report.textContent='';draw()
  }catch(e){if(token===importToken)report.textContent=e.message}
 }
 el(body,'p','','Yellow shows the selected output. Silver lines show the others. Squares mark a reference. Keep a trace, adjust the instrument, then run the sweep again. Tap the graph for exact values.')
 el(body,'p','','A separate model plays silent test tones with the current controls. CV and audio cables are removed. Each frequency starts from rest. Residual includes everything left after removing DC and the fundamental. Load reference accepts a local CSV in the exported format.')
 function describe(job,i){
  return job.outputs[i]+'   /   In '+(job.input+1)+'   /   '+job.level+' V   /   '+(job.panel.original?'Original':'Extended')+'   /   Mode '+(job.panel.mode+1)
 }
 const choose=j=>{index=clamp(j,0,54);ruler.value=index;draw()}
 ruler.oninput=()=>choose(+ruler.value)
 graph.onclick=e=>{if(locate)choose(locate(e.clientX-graph.getBoundingClientRect().left))}
 function changed(){importToken++;stale()}
 function matches(q){return q&&q.key===settingsKey(get())&&q.level===+level.value&&q.input===+input.value}
 function stale(){
  const snap=task?last:result?.test
  note.textContent=task?'Measuring   '+progress.length+' / 55'+(matches(snap)?'':'   /   Settings changed'):snap?(matches(snap)?'Complete   /   55 points':'Settings changed   /   Run again'):'Ready'
 }
 function draw(){
  if(body.hidden||root.hidden)return
  if(raf){cancelAnimationFrame(raf);raf=0}
  const rows=task?progress:result?.rows||[],idx=+output.value,job=task?last:result?.test
  const box=graph.getBoundingClientRect(),W=Math.max(200,box.width),H=Math.max(240,box.height),dpr=Math.min(2,globalThis.devicePixelRatio||1)
  graph.width=Math.round(W*dpr);graph.height=Math.round(H*dpr)
  const c=graph.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0)
  locate=drawResponse(c,W,H,rows,index,idx,ref?.points)
  const a=rows[index]?.lanes[idx]
  ruler.setAttribute('aria-valuetext',frequencies[index]+' Hz')
  metrics[0].textContent=frequencies[index].toLocaleString('en-US',{maximumFractionDigits:3})
  metrics[1].textContent=label(a?.db,'')
  metrics[2].textContent=label(a?.phase,'')
  metrics[3].textContent=a?.residual==null||a.residual< -140?(a?'≤ −140':'—'):label(a.residual,'')
  const diff=compare(a,ref?.points[index])
  info.textContent=(job?describe(job,idx):'')+(a?.drift!=null&&a.drift> -40?'   /   Changing response':'')+(ref?'\n'+ref.desc+'   /   Difference '+label(diff.db,' dB')+'   '+label(diff.phase,'°'):'')
  runBtn.textContent=task?'Cancel':'Run sweep'
  hold.disabled=save.disabled=read.disabled=!!task||!result
  clear.disabled=!ref
  stale()
 }
 function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})}
 function cancel(){
  task?.terminate();task=null;version++;importToken++;progress=[];last=null
  if(raf)cancelAnimationFrame(raf);raf=0
  if(result){
   const i=+output.value
   list(output,result.test.outputs.map((v,i)=>[i,v]))
   if(i<result.test.outputs.length)output.value=String(i)
  }
  draw()
 }
 function run(){
  cancel();report.textContent=''
  const turn=version
  const job=last=spec(get(),+level.value,+input.value)
  const i=+output.value;list(output,job.outputs.map((v,i)=>[i,v]));if(i<job.outputs.length)output.value=String(i)
  try{
   task=new Worker(new URL('./filter-response-worker.js',import.meta.url),{type:'module'})
   task.onmessage=({data:d})=>{
    if(version!==turn)return
    if(d.error){cancel();report.textContent=d.error;return}
    if(d.row){progress.push(d.row);schedule();return}
    if(d.done){
     if(progress.length===55)result={test:job,rows:progress}
     else report.textContent='Incomplete sweep. Run again.'
     task.terminate();task=null;progress=[];last=null;draw()
    }
   }
   task.onerror=()=>{if(turn===version){cancel();report.textContent='The measurement worker could not start.'}}
   task.postMessage(job)
   draw()
  }catch(e){cancel();report.textContent=e.message}
 }
 function reset(){
  body.hidden=true;toggle.setAttribute('aria-expanded','false')
  result=null;ref=null;id='';cancel();root.hidden=true;report.textContent=''
 }
 let previousCount=0
 function sync(){
  const p=get()
  if(p.id!==id){
   reset();id=p.id;previousCount=0;level.value='1';index=30;ruler.value=30
   if(!supportsResponse(id))return
   root.hidden=false
   list(output,spec(p).outputs.map((v,i)=>[i,v]))
  }
  if(root.hidden)return
  const count=inputCount(p)
  if(previousCount!==count){
   list(input,count===2?[[0,'In I'],[1,'In II']]:[[0,id==='shelves'?'Signal':'In I']])
   previousCount=count
  }
  if(!body.hidden)stale()
 }
 if(globalThis.ResizeObserver)new ResizeObserver(()=>{if(!body.hidden)schedule()}).observe(plot)
 return {sync,reset}
}
