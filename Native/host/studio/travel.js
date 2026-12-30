// Two editable examples using the ordinary Trace format. GPL-3.0-or-later.
import {interval} from './motion.js'
export function travel(id){
 const track=[]
 for(let ms=6000;ms>=0;ms-=interval){
  // The player leaves the path at the final sample and retraces it.
  const t=(1-Math.cos(Math.PI*ms/6000))*.5
  if(id==='beads')track.push(0,Math.round(1000*.6*9**t)/1000)
  else track.push(Math.round(100*(-110+220*t))/100,1.4)
 }
 return {angle:track.at(-2),distance:track.at(-1),track}
}
