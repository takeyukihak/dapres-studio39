// One set of source switches controls the existing panel. This view is
// owned by the Studio bench and never overlaid on the hardware panel.
export function createTapDesk(root,change){
 const group=(name,label,choices,fn)=>{
  const el=document.createElement('div')
  el.setAttribute('role','group');el.setAttribute('aria-label',name)
  if(label){
   const title=document.createElement('b');title.textContent=label;el.append(title)
  }
  const buttons=choices.map((s,i)=>{
   const b=document.createElement('button')
   b.type='button';b.textContent=s
   if(label)b.setAttribute('aria-label',i?'Solo tap '+i:'All taps')
   b.onclick=()=>fn(i)
   el.append(b)
   return b
  })
  root.append(el)
  return {el,buttons}
 }
 let state
 const source=group('Sound source','','Input|Delay|Wavetable'.split('|'),i=>{
  if(!state)return
  state.extras[9]=i
  if(i!==1)state.tapSolo=0
  change()
 })
 const solo=group('Delay tap audition','Solo',['All','01','02','03','04','05','06','07','08'],i=>{
  if(!state||state.original)return
  state.tapSolo=state.tapSolo===i?0:i
  change()
 })
 const set=(g,index,disabled=false)=>g.buttons.forEach((b,i)=>{
  b.setAttribute('aria-pressed',i===index)
  b.disabled=disabled
 })
 return (p,measured)=>{
  state=p.id==='beads'&&p.extras[16]?p:null
  root.hidden=!state
  if(!state)return
  set(source,p.extras[9])
  // Automatic delay is reached via Size. Keep an existing selection
  // accessible for the return to grains, even during a frozen view.
  solo.el.hidden=p.extras[9]===2||!(p.extras[9]===1||measured||p.tapSolo||p.v[1]>=.99)
  set(solo,p.original?0:p.tapSolo||0,p.original)
 }
}
