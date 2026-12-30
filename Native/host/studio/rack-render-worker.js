// One active job per dedicated module worker. The main thread receives
// progress and the completed WAV buffer, never partial PCM or DSP state.
import {renderRack} from './rack-render.js'

let current=null
self.onmessage=async({data:job})=>{
 const id=job?.id
 const send=(type,data={},transfer=[])=>self.postMessage({id,type,...data},transfer)
 if(!Number.isSafeInteger(id)||id<1)return send('error',{message:'Invalid render ID.'})
 if(job.type==='cancel'){
  if(current?.id===id)current.controller.abort()
  return
 }
 if(job.type!=='render')return send('error',{message:'Unknown render request.'})
 if(current)return send('error',{message:'A render is already running.'})
 const controller=new AbortController(),signal=controller.signal
 current={id,controller}
 try{
  const result=await renderRack(job,info=>send('progress',info),signal)
  if(signal.aborted)send('cancelled')
  else send('done',result,[result.wav])
 }catch(error){
  if(signal.aborted)send('cancelled')
  else{
   controller.abort()
   send('error',{message:error?.message||'Could not render this patch.'})
  }
 }finally{
  current=null
 }
}
