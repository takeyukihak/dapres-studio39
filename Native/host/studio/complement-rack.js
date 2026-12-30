// GPL-3.0-or-later. The example is an ordinary saved rack. Every wire is editable.
import {makeNode,wire,readRack} from './rack-state.js'
export function example(){
 const a=makeNode('n1','rings'),b=makeNode('n2','plaits')
 const c=makeNode('n3','tides'),d=makeNode('n4','veils')
 a.p.note=b.p.note=50
 a.p.mode=12
 b.p.mode=12
 c.p.note=69;c.p.extras[0]=2;c.p.extras[2]=3;c.p.extras[4]=2
 d.p.complement=true
 d.p.v=[.98,.86,.98,.86,0]
 // Odd/Even occupy the first position in each pair, Out/Aux the second.
 // Nothing is connected to CV II or CV IV.
 return readRack({version:1,nodes:[a,b,c,d],listen:d.key,edges:[
  wire('w1',a.key,1,d.key,'jack:0'),wire('w2',a.key,2,d.key,'jack:2'),
  wire('w3',b.key,1,d.key,'jack:1'),wire('w4',b.key,2,d.key,'jack:3'),
  wire('w5',c.key,2,d.key,'jack:4',.625),wire('w6',c.key,2,d.key,'jack:6',.625)
 ]})
}
