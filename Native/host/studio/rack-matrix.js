import {compatible,DIN} from './rack-din.js'
import {patchPorts as rackPorts} from './rack-ports.js'
// The matrix uses the same stable socket IDs as direct cable gestures. Each
// crossing can be changed independently without replacing the running voices.
export function matrix({box,state,active,link,remove,el,button,select,title,node}){
 const top=el(box,'div','','mx-top'),options=state.nodes.map(n=>[n.key,title(n)])
 const from=select(el(top,'label','From · outputs'),'Matrix source',options,active,draw)
 button(top,'Swap',()=>{const k=from.value;from.value=to.value;to.value=k;draw()})
 const to=select(el(top,'label','To · inputs'),'Matrix destination',options,state.nodes.find(n=>n.key!==active)?.key||active,draw)
 const status=el(box,'output','','mx-info')
 status.setAttribute('aria-live','polite')
 const wrap=el(box,'div','','mx-wrap')
 const surface=el(wrap,'div','','mx-surface')
 const mark=t=>t.label+(t.slot===null?' ·':'')
 el(box,'small','Tap a crossing to connect or disconnect. A dot after a name marks a Studio control.')
 function draw(){
  const a=from.value,b=to.value,ins=rackPorts(node(b).p).inputs,outs=rackPorts(node(a).p).outputs
  surface.replaceChildren()
  surface.style.setProperty('--count',outs.length)
  const total=el(surface,'b','','mx-count')
  const columns=outs.map(t=>el(surface,'span',mark(t),'mx-top-label'))
  const rows=[]
  const possible=(x,y)=>compatible(x.id,y.id)&&(x.id!==DIN||a!==b)
  const countAll=outs.reduce((k,x)=>k+ins.filter(y=>possible(x,y)).length,0)
  function summary(){
   const count=state.edges.filter(e=>e.from===a&&e.to===b).length
   total.textContent=count+' / '+countAll
   status.textContent=outs.length+' outputs × '+ins.length+' inputs   /   '+count+' connected'
  }
  function clear(){
   for(const e of [...columns,...rows])e.classList.remove('lit')
   summary()
  }
  for(const [y,input] of ins.entries()){
   const label=el(surface,'span',mark(input),'mx-side')
   rows.push(label)
   for(const [x,out] of outs.entries()){
    const desc=mark(out)+' to '+mark(input)
    const find=()=>state.edges.find(e=>e.from===a&&e.to===b&&e.out===out.id&&e.input===input.id)
    const dot=button(surface,'',()=>{
     const e=find()
     if(e)remove(e.id)
     else link(a,out.id,b,input.id)
     refresh();highlight()
     if(!e&&!find())status.textContent=out.id===DIN?'Choose a free MIDI input without creating a loop.':'Cable limit reached.'
    },'mx-dot')
    dot.setAttribute('aria-label',desc)
    if(!possible(out,input)){
     dot.disabled=true;dot.title='Unavailable · MIDI needs a separate Yarns MIDI port'
     continue
    }
    dot.title=desc
    function refresh(){
     dot.setAttribute('aria-pressed',!!find())
     summary()
    }
    function highlight(){
     clear()
     const e=find()
     status.textContent=desc+(e?out.id===DIN?'   /   MIDI':'   /   '+Math.round(e.amount*100)+'%':'   /   Open')
     columns[x].classList.add('lit');label.classList.add('lit')
    }
    dot.onpointerenter=dot.onfocus=highlight
    dot.onblur=clear
    dot.onkeydown=e=>{
     const dx={ArrowRight:1,ArrowLeft:-1}[e.key]||0,dy={ArrowUp:-1,ArrowDown:1}[e.key]||0
     if(!dx&&!dy)return
     e.preventDefault()
     if(x+dx>=0&&x+dx<outs.length&&y+dy>=0&&y+dy<ins.length)
      surface.querySelectorAll('.mx-dot')[(y+dy)*outs.length+x+dx].focus()
    }
    dot.setAttribute('aria-pressed',!!find())
   }
  }
  surface.onpointerleave=clear
  summary();wrap.scrollTop=wrap.scrollLeft=0
 }
 draw()
}
