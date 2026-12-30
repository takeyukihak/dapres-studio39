// SPDX-License-Identifier: AGPL-3.0-only
// Three copies per model. Use independent patch objects so changes to one
// editor, state or voltage reader cannot affect its neighbors.
import {rows,makeNode} from '../web/studio/rack-state.js'
for(const [id] of rows){
 const nodes=[1,2,3].map(i=>makeNode('n'+i,id))
 const rack={version:1,nodes,edges:[],listen:'n1',view:'imprint'}
 console.log(id+'\t'+JSON.stringify(rack))
}
