import {compareRack} from './rack-compare.js'
let busy=false
self.onmessage=async({data})=>{
 if(busy)return
 busy=true
 try{
  const out=await compareRack(data,value=>self.postMessage({type:'progress',value}))
  self.postMessage({type:'result',out},[out.samples.buffer,out.pixels.buffer])
 }catch(e){
  self.postMessage({type:'error',message:e.message||'Comparison failed.'})
 }finally{busy=false}
}
