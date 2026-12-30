import {decodeWave} from './rings-wave.js'
import {benchProfile,decode,replay,generated} from './rings-bench.js'
import {instruments} from './rack-render.js'
self.onmessage=async({data})=>{
 try{
  const {raw,file,ratio,probe,rate,phase,format,calibration,startMs}=data
  const p=benchProfile(raw,probe)
  let recorded=null
  if(file&&format==='wave'){
   if(!calibration||calibration.size>262144)throw Error('Choose a calibration JSON up to 256 KiB.')
   if(file.size>64000000)throw Error('Choose a WAV up to 64 MB.')
   const config=await calibration.text()
   recorded=decodeWave(await file.arrayBuffer(),config,phase,startMs)
  }else if(file){
   if(file.size>32000000)throw Error('Choose a CSV up to 32 MB.')
   recorded=decode(await file.text(),rate,phase)
  }
  const {rings}=await instruments({nodes:[{p}]})
  const q=replay(p,rings,recorded||generated(p,rings,ratio),ratio)
  self.postMessage({q},[...q.a,q.odd,q.even].map(v=>v.buffer))
 }catch(e){self.postMessage({error:e.message||'Could not read recording.'})}
}
