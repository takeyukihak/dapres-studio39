// This is a read-only board viewer. It never writes to module parameters or ports.
import {voltsSVG,voltsBoard as pcb} from './volts-board.js'
const sets=[
 ['in','IN','Regulator input','IC1.1'],
 ['out','OUT','Nominal +5 V','IC1.3'],
 ['ground','GND','Ground','IC1.2'],
 ['open','NC','No connection','JP1.1']
]
export function railBoard(parent,small=false){
 function tag(el,kind,cls,text){
  const child=parent.ownerDocument.createElement(kind)
  child.className=cls
  if(text)child.textContent=text
  el.append(child)
  return child
 }
 const root=tag(parent,'section','volts-board'+(small?' rail-mini':''))
 root.setAttribute('aria-label','Volts · PCB v01')
 const head=tag(root,'div','rail-top')
 tag(head,'b','',small?'PCB v01':'Volts   /   PCB v01')
 tag(head,'span','',small?'+5 V':'21.57 × 25.40 mm')
 const art=tag(root,'div','rail-copper')
 const nav=tag(root,'div','rail-choice')
 nav.setAttribute('role','group')
 nav.setAttribute('aria-label','Inspect a circuit')
 const switches=sets.map(([net,name,full,start])=>{
  const b=tag(nav,'button','',name)
  b.type='button';b.dataset.net=net;b.title=full
  b.addEventListener('click',()=>choose(start))
  return b
 })
 const row=tag(root,'div','rail-value')
 const pick=tag(row,'select','')
 pick.setAttribute('aria-label','Inspect a pad')
 for(const p of pcb.pads)tag(pick,'option','',p.id).value=p.id
 const caption=tag(row,'strong','')
 const detail=tag(root,'div','rail-detail')
 detail.setAttribute('aria-live','polite')
 const link=tag(detail,'div','rail-link')
 const dims=tag(detail,'div','rail-dims')
 if(!small)tag(root,'p','rail-about','Select a pad to trace its connections. Coordinates start at the lower left. The rack supplies a fixed +5 V reference. The sound you hear is the Studio monitor.')
 let last
 function choose(id){
  const p=pcb.pads.find(p=>p.id===id)
  if(!p)return
  const i=sets.findIndex(([net])=>net===p.net)
  root.dataset.pick=id;root.dataset.net=p.net
  switches.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)))
  pick.value=id
  caption.textContent=sets[i][2]
  link.textContent=p.net==='open'?id+' is isolated.':'Also on this net   /   '+pcb.pads.filter(q=>q!==p&&q.net===p.net).map(q=>q.id).join('   ')
  dims.textContent=(small?'mm   /   ':'')+'X  '+p.x.toFixed(2)+'   Y  '+p.y.toFixed(2)+(small?'':'   mm')
  if(p.net!==last){art.innerHTML=voltsSVG(p.net);last=p.net}
  const g=art.querySelector?.('[data-pad="'+id+'"]')
  if(g){
   art.querySelector('[data-hit]')?.removeAttribute('data-hit')
   g.setAttribute('data-hit','')
  }
 }
 art.addEventListener('click',e=>choose(e.target.closest('[data-pad]')?.dataset.pad))
 pick.addEventListener('change',()=>choose(pick.value))
 choose('IC1.3')
 return root
}
