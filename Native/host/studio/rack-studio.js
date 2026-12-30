// The same endpoint IDs are used on a CAD face and in the routing matrix.
export function studioPorts(box,n,io,el,title){
 const key=n.key
 const matrix=el(box,'div','','r-io')
 for(const side of ['in','out']){
  const col=el(matrix,'div')
  el(col,'b',side==='in'?'IN':'OUT')
  const list=side==='in'?io.inputs:io.outputs
  let host=false
  for(const item of list){
   if(side==='in'&&item.slot===null&&!host){el(col,'b','STUDIO');host=true}
   const b=el(col,'button','','r-jack')
   b.classList.add(item.type)
   b.dataset.node=key;b.dataset[side]=item.id
   b.setAttribute('aria-label',title(n)+' · '+(item.slot===null?'Studio · ':'')+(side==='in'?'Input':'Output')+' · '+item.label)
   el(b,'i');el(b,'span',item.label)
  }
 }
}
