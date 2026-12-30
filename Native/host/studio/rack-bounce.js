// Local WAV export. Read the delivered PCM itself when drawing the two
// envelopes, so the plot includes the user's actual output level and limits.
export function envelopes(buffer,width){
 const view=new Uint8Array(buffer,44),n=view.length/6
 const peaks=new Float32Array(width*2)
 for(let i=0;i<n;i++){
  const bin=Math.floor(i*width/n)
  for(let ch=0;ch<2;ch++){
   const j=6*i+ch*3,k=bin+ch*width
   const word=(view[j]|view[j+1]<<8|view[j+2]<<16)<<8>>8
   peaks[k]=Math.max(peaks[k],Math.abs(word)/8388608)
  }
 }
 return peaks
}
function draw(canvas,buffer){
 const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height
 const bins=envelopes(buffer,w)
 g.fillStyle='#0048bd';g.fillRect(0,0,w,h)
 g.fillStyle='#ffffff3d'
 for(let i=0;i<9;i++)g.fillRect(Math.round(i*(w-1)/8),0,1,h)
 for(let ch=0;ch<2;ch++){
  const mid=(ch+.5)*h/2
  g.fillStyle='#e1e1e1';g.fillRect(0,mid,w,1)
  for(let j=0;j<w;j++){
   const a=bins[j+w*ch],height=Math.ceil(a*(h/4-3))
   g.fillStyle=a>=.99999?'#fe021e':'#e1e1e1'
   g.fillRect(j,mid-height,1,height*2)
  }
 }
}
const db=x=>x>0?(20*Math.log10(x)).toFixed(1)+' dBFS':'Silence'
export function bounceDesk({box,dialog,rack,volume,name,el,button}){
 const section=el(box,'div','','bounceDesk')
 const sink=rack.nodes.find(n=>n.key===rack.listen)
 const head=el(section,'div','','bounceHead')
 el(head,'b',name(sink))
 el(head,'span','48 kHz   /   24-bit stereo')
 el(section,'p','From the beginning of this patch at '+Math.round(volume*100)+'% level. Running notes and audio buffers start fresh. All processing stays on this device.')
 const field=el(section,'label','Length in seconds')
 const pick=el(field,'input')
 Object.assign(pick,{type:'number',min:1,max:60,step:.1,value:'10'})
 const size=el(field,'output','')
 const range=el(section,'input')
 Object.assign(range,{type:'range',min:1,max:60,step:.1,value:'10'})
 range.setAttribute('aria-label','Length in seconds')
 const graph=el(section,'canvas')
 graph.width=1280;graph.height=208;graph.hidden=true
 graph.setAttribute('aria-label','Rendered left and right channel peaks at full scale')
 const meter=el(section,'progress');meter.max=1;meter.value=0;meter.hidden=true
 meter.setAttribute('aria-label','Rendering progress')
 const result=el(section,'output',volume?'Ready':'Level is zero. The WAV will be silent.','bounceResult')
 result.setAttribute('role','status')
 let job=null,file=null,id=0
 const actions=el(section,'div','','bounceActions')
 const run=button(actions,'Render',start,'commit')
 const cancel=button(actions,'Cancel',()=>{stop();result.textContent='Cancelled.'})
 const download=el(actions,'a','Save WAV','commit')
 const preview=el(section,'audio')
 preview.controls=true;preview.preload='metadata'
 function dismiss(){
  if(file){
   preview.pause();preview.removeAttribute('src');preview.load()
   URL.revokeObjectURL(file);file=null
  }
  preview.hidden=download.hidden=graph.hidden=true
  download.removeAttribute('href')
 }
 function validate(){
  const x=Number(pick.value)
  const ok=Number.isFinite(x)&&x>=1&&x<=60&&Math.abs(x*10-Math.round(x*10))<1e-6
  run.disabled=!ok||!!job
  if(ok)range.value=String(x)
  size.textContent=ok?(x*.288).toFixed(2)+' MB':'1–60 s'
  if(file){dismiss();result.textContent='Length changed. Render again.'}
 }
 range.oninput=()=>{pick.value=range.value;validate()}
 pick.oninput=validate
 function stop(){
  if(job){job.terminate();job=null}
  cancel.hidden=meter.hidden=true
  range.disabled=pick.disabled=false
  validate()
 }
 function start(){
  validate()
  if(run.disabled)return
  dismiss()
  const seconds=Number(pick.value),key=++id
  function fail(t){stop();result.textContent=t||'Unable to render this patch.'}
  try{
   job=new Worker(new URL('./rack-render-worker.js',import.meta.url),{type:'module'})
   run.disabled=pick.disabled=range.disabled=true
   meter.value=0;meter.hidden=cancel.hidden=false
   result.textContent='Loading instruments…'
   job.onerror=()=>{if(job&&id===key)fail('Unable to load the local renderer.')}
   job.onmessage=({data:v})=>{
    if(!job||id!==key||v.id!==key)return
    if(v.type==='progress'){
     meter.value=v.progress
     if(v.phase==='rendering')result.textContent=(v.frames/48000).toFixed(1)+' / '+seconds+' s'
     return
    }
    if(v.type!=='done')return fail(v.type==='cancelled'?'Cancelled.':v.message)
    stop()
    try{
     if(v.wav.byteLength!==44+6*Math.round(seconds*48000))throw Error('Incomplete audio file.')
     draw(graph,v.wav)
     file=URL.createObjectURL(new Blob([v.wav],{type:'audio/wav'}))
     download.href=file;download.download='Dapres-'+sink.p.id+'-'+seconds+'s.wav'
     preview.src=file
     graph.hidden=download.hidden=preview.hidden=false
     result.textContent='Peak '+db(v.peak)+'     /     RMS '+db(v.rms)+'     /     '+v.clipped+' clipped samples'
    }catch(e){dismiss();fail(e.message)}
   }
   job.postMessage({type:'render',id:key,rack,volume,seconds})
  }catch(e){fail(e.message)}
 }
 function dispose(){dismiss();stop();dialog.removeEventListener('close',dispose)}
 dialog.addEventListener('close',dispose)
 dismiss();stop()
}
