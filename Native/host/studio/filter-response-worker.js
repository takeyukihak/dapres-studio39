import {measure,bins} from './filter-response.js'
self.onmessage=({data})=>{
 try{
  for(let i=0;i<bins.length;i++)postMessage({row:measure(data,i)})
  postMessage({done:true})
 }catch(e){postMessage({error:e.message})}
}
