// A slide moves in physical Hardware coordinates. Studio rotates the same
// panel counter-clockwise. The bitmap is an adaptation under CC BY-SA 3.0.
import {plateWidth as w,plateHeight as h,relief} from './ears-relief.js'
let mask
export function raised(x,y){
 mask??=atob(relief)
 const i=Math.min(w-1,Math.max(0,x*w|0)),j=Math.min(h-1,Math.max(0,y*h|0))
 const at=j*w+i
 return mask.charCodeAt(at>>3)>>(at&7)&1
}
// Fractional times of ridge entries, sampled at half a cell or finer.
export function crossings(a,b){
 const dx=b.x-a.x,dy=b.y-a.y
 const count=Math.ceil(2*Math.max(Math.abs(dx)*w,Math.abs(dy)*h))
 let on=raised(a.x,a.y)
 const times=[]
 for(let i=1;i<=count;i++){
  const u=i/count,high=raised(a.x+u*dx,a.y+u*dy)
  if(high&&!on)times.push(u)
  on=high
 }
 return times
}
export function drawRelief(el){
 el.width=h;el.height=w
 const g=el.getContext('2d')
 g.fillStyle='#e1e1e1'
 for(let i=0;i<w;i++){
  let start=-1
  for(let j=0;j<=h;j++){
   const on=j<h&&raised((i+.5)/w,(j+.5)/h)
   if(on&&start<0)start=j
   if(!on&&start>=0){
    g.fillRect(start,w-1-i,j-start,1)
    start=-1
   }
  }
 }
}
