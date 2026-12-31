// SPDX-License-Identifier: AGPL-3.0-only
import {rows,makeNode,wire,startRack} from '../web/studio/rack-state.js'
import {writeFileSync} from 'node:fs'
const ids=[...rows.keys(),'inflection','plaits','rings']
for(const [count,connected] of [[29,false],[29,true],[32,true]]){
 const nodes=ids.slice(0,count).map((type,i)=>makeNode('n'+(i+1),type))
 const edges=!connected?[]:nodes.map((n,i)=>wire('w'+(i+1),n.key,0,nodes[(i+1)%count].key,'pitch',.08))
 writeFileSync('test-'+count+(count===29&&connected?'-linked':'')+'.json',JSON.stringify({version:1,nodes,edges,listen:nodes[count-1].key,view:count===29?'hardware':'imprint'}))
}
// Independent fan-in: every module has a direct path to the output.
// This cannot be reduced to a single constant rail by dependency analysis.
const nodes=ids.slice(0,29).map((type,i)=>makeNode('n'+(i+1),type))
const edges=nodes.slice(0,-1).map((n,i)=>wire('w'+(i+1),n.key,0,'n29','pitch',.04))
writeFileSync('test-29-active.json',JSON.stringify({version:1,nodes,edges,listen:'n29',view:'hardware'}))
writeFileSync('test-midi.json',JSON.stringify({...startRack(),midi:'n2',view:'hardware'}))
// Change page, MIDI target, row order, monitor and feedback membership on
// the same instance, while preserving instrument histories.
const scene={version:1,nodes,edges,listen:'n29',view:'imprint'}
const edit=i=>writeFileSync('test-split-'+i+'.json',JSON.stringify(scene))
edit(1)
nodes.reverse();scene.listen='n5';edges[9].to='n5'
edit(2)
edges.push(wire('w51','n29',0,'n1','pitch',.08));scene.listen='n29'
edit(3)
edges.at(-1).to='n5'
edit(4)
// Reuse the same graph during a knob move, polarity change and reorder,
// then change the monitor. Compare every step with the serial renderer.
edges.pop();edges[9].to='n29';nodes.reverse()
edit(5)
nodes[0].p.v[0]=.73
edit(6)
edges[0].amount=-.17
edit(7)
nodes.reverse()
edit(8)
scene.listen='n4'
edit(9)

// Include the quiet decay after modulation in the host comparison.
const receiver=makeNode('n1','beads'),driver=makeNode('n2','plaits')
receiver.p.note=62
receiver.p.v[0]=.571
driver.p.note=48
writeFileSync('test-beads-tail.json',JSON.stringify({
 version:1,nodes:[receiver,driver],edges:[wire('w1','n2',0,'n1','pitch',.035)],
 listen:'n1',view:'hardware',active:'n1',volume:.47,zoom:1.25
}))
