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
