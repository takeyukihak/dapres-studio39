// SPDX-License-Identifier: AGPL-3.0-only
import {rows,makeNode,wire} from '../web/studio/rack-state.js'
import {writeFileSync} from 'node:fs'
const ids=[...rows.keys(),'inflection','plaits','rings']
for(const [count,connected] of [[29,false],[29,true],[32,true]]){
 const nodes=ids.slice(0,count).map((type,i)=>makeNode('n'+(i+1),type))
 const edges=!connected?[]:nodes.map((n,i)=>wire('w'+(i+1),n.key,0,nodes[(i+1)%count].key,'pitch',.08))
 writeFileSync('test-'+count+(count===29&&connected?'-linked':'')+'.json',JSON.stringify({version:1,nodes,edges,listen:nodes[count-1].key,view:count===29?'hardware':'imprint'}))
}
