import {renderScore,scoreBuffers} from './rack-score.js'
let busy=false
self.onmessage=async({data})=>{
 if(busy)return
 busy=true
 try{
  const score=await renderScore(data,value=>self.postMessage({type:'progress',value}))
  self.postMessage({type:'score',score},scoreBuffers(score))
 }catch(e){self.postMessage({type:'error',message:e.message||'Could not render this score.'})}
 finally{busy=false}
}
