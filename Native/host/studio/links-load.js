// Links v4.0, R2/R4/R5/R12/R13/R21 are independent 51 ohm branches.
// A receiver here means a nominal resistive termination, not a monitor.
import {loaded} from './mix-load.js'
const outputs=['Mult 1','Mult 2','Mult 3','Sum 1','Sum 2','Mix']
export const linksSpec=[
 [11,'Receivers',0,'One per plug|Follow Rack cables|Manual counts'],
 ...outputs.map((s,j)=>[3+j,s+' receivers',0,'Open|1|2|3|4|5|6|7|8'])
]
export function linksFan(edges,key,counts){
 counts.fill(0)
 for(const e of edges)if(e.from===key)counts[+e.out]++
 return counts
}
function count(p,j,patched,counts){
 const mode=p.extras[11]
 if(mode===2)return p.extras[3+j]
 if(mode===1&&counts?.[j])return counts[j]
 return +!!patched
}
export function linksGain(p,j,patched,counts){
 const n=count(p,j,patched,counts)
 // n identical receivers of R ohms give R/n at the output tip.
 return n?loaded(p,51*n):1
}
export function linksReport(p,key,edges){
 if(p.extras[11]===2)return 'Each count sets a parallel load at that jack, independent of cables. Open removes its load. Choose a resistance under Patched load.'
 if(!p.extras[11])return 'Choose a resistance under Patched load. Follow Rack cables counts every destination at each jack.'
 const fan=linksFan(edges,key,new Uint16Array(6))
 const counts=outputs.map((name,j)=>name+' · '+count(p,j,p.wires?.patched[j],fan))
 return 'Receiver counts per jack. '+counts.join('   /   ')+'. High impedance leaves all jacks unloaded.'
}
