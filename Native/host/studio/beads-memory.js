import {freezeTime,imageBytes,inspectFreeze,setFreeze} from './beads-backup.js'

export function beadsMemory(el,{get,ready,running,post,apply}){
 el.innerHTML='<strong>Freeze memory</strong><span class="bmTime"></span><button type="button">Save file</button><button type="button">Restore file</button><input type="file" accept=".frzz" hidden><small role="status"></small>'
 const [save,restore]=el.querySelectorAll('button')
 const file=el.querySelector('input'),counter=el.querySelector('span'),status=el.querySelector('small')
 const hint='Play with Freeze on for 10 s. Audio stays on this device.'
 let serial=0,busy=false,ms=0,shown='',message=''
 function sync(){
  const p=get()
  el.hidden=p?.id!=='beads'
  if(el.hidden)return
  const active=!!p.extras[16]&&p.extras[9]!==2
  if(!active)ms=0
  shown=active?(Math.floor(ms/100)/10).toFixed(1)+' / 10 s':'Unavailable'
  counter.textContent=shown
  save.disabled=busy||!active||ms<freezeTime||!ready()
  restore.disabled=busy
  status.textContent=message||(!save.disabled?'Ready to save. Audio stays on this device.':active?hint:'Use Firmware with Input or Delay. Restoring a file enables Firmware and Freeze.')
 }
 function live(n){
  ms=Math.max(0,Math.min(freezeTime,n||0))
  const p=get()
  if(p?.id!=='beads'||!p.extras[16]||p.extras[9]===2)return
  const next=(Math.floor(ms/100)/10).toFixed(1)+' / 10 s'
  if(next===shown)return
  if(!busy)message=''
  sync()
 }
 function reset(){++serial;busy=false;ms=0;message='';shown='';file.value=''}
 function finish(text){message=text;busy=false;sync()}
 function handle(r){
  if(!busy||serial!==r.id||get()?.id!=='beads')return
  if(!r.ok){finish(r.error);return}
  const label=r.format+' · '+(r.mono?'Mono':'Stereo')
  if(r.action==='load'){
   setFreeze(get(),r);ms=freezeTime;apply()
   finish('Restored · '+label+' · Freeze on')
  }else{
   try{
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([r.bytes],{type:'application/octet-stream'}))
    a.download='beads-'+r.format.toLowerCase().replaceAll(' ','-')+(r.mono?'-mono':'-stereo')+'.frzz'
    a.href=url
    try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),30000)}
    finish('File ready · '+label)
   }catch{finish('Could not download this freeze file.')}
  }
 }
 save.onclick=()=>{
  if(save.disabled)return
  busy=true;message='Preparing file…';sync()
  post({beadsBank:{id:++serial,action:'save'}})
 }
 restore.onclick=()=>{if(!busy)file.click()}
 file.onchange=async()=>{
  const selected=file.files?.[0];file.value=''
  if(!selected||busy)return
  const id=++serial
  busy=true;message='Checking freeze file…';sync()
  try{
   if(selected.size!==imageBytes)throw new Error('Choose a Beads .frzz file.')
   const bytes=new Uint8Array(await selected.arrayBuffer())
   if(id!==serial)return
   inspectFreeze(bytes)
   if(!ready())await running()
   if(id!==serial||get()?.id!=='beads')return
   if(!ready())throw new Error('Start Studio and try again.')
   post({beadsBank:{id,action:'load',bytes}})
  }catch(e){if(id===serial)finish(e.message)}
 }
 return {sync,live,handle,reset}
}
