// Rings. UI_MODE_NORMAL, accessible PWM table in Ui::Poll. Each group
// of 16 one-millisecond states is integrated before display.
import {ringNext,ringModelNames,ringCapture,ringAtRest,ringEgg,ringWatch} from './ring-voices.js'
const counts=[1,2,4,3]
export function ringDuties(p,ms,dip){
 const n=counts[p.extras[0]],j=p.mode%6
 const pos=(ms>>5)&31,t=pos<16?pos:31-pos
 const counter=(ms>>7)%12
 const peak=(counter>>1)<n&&(counter&1)
 const level=dip?0:peak?16:8
 return [n<2?0:n===4?level>>3:level,n>3?0:n===1?level>>2:level,
  [0,15,1,0,t,t>>3][j],[4,15,0,t>>1,t,0][j]]
}
const names=['Frequency','Structure','Brightness','Damping','Position',
 'Brightness CV','Frequency CV','Damping CV','Structure CV','Position CV']
const targets=['Low','High','Low','Centre','High','Left','Right','Left','Right','Left']
// First eligible ADC code and first code beyond each accepted band.
// Frequency depth runs through the fourth power, other depths the square.
export const ringBands=[[0,410],[3687,4096],[0,410],[1639,2458],[3687,4096],
 [0,921],[3568,4096],[0,921],[3176,4096],[0,921]]
const channels=[6,7,8,9,10,13,11,14,12,15]
export function ringPositions(p){
 const {adc,lp}=ringAtRest(p)
 const levels=channels.map(i=>adc[i])
 const checks=ringBands.map(([lo,hi],i)=>levels[i]>=lo&&levels[i]<hi)
 return {checks,levels,settled:ringEgg(lp),capture:ringCapture(p)}
}
export function ringDesk(root,get,notify){
 const doc=root.ownerDocument||document
 function make(el,t,msg){
  const x=doc.createElement(t)
  if(msg)x.textContent=msg
  el.append(x);return x
 }
 const box=make(root,'section')
 box.className='frame-desk'
 box.setAttribute('aria-label','Rings model and lamp options')
 Object.assign(box.style,{width:'100%',gridColumn:'1 / -1',boxSizing:'border-box'})
 const mode=make(box,'button','Firmware switch'),light=make(box,'button','Pulse lamps')
 for(const [b,i] of [[mode,14],[light,15]]){
  b.type='button'
  b.onclick=()=>{
   const p=get()
   if(p.id!=='rings')return
   p.extras[i]=p.extras[i]===1?0:1
   refresh()
   notify(i===14?p.extras[i]?'Model · Tap or hold 3 seconds':'Model · Four resonators':
    p.extras[i]?'Polyphony is counted in pulses.':'Standard lamps')
  }
 }
 light.title='Count voices in pulses. Equivalent to holding Model at power-up.'
 mode.title='Use the original Model button. Turn off for the four-model cycle including Slack.'
 const guide=make(box,'div')
 guide.className='frame-words'
 const next=make(guide,'strong')
 const readout=make(guide,'span')
 readout.className='frame-target'
 const list=make(guide,'div')
 Object.assign(list.style,{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',columnGap:'1em',fontSize:'12px',lineHeight:'1.5',marginTop:'4px'})
 const pct=n=>(100*n/4096).toFixed(3)+'%'
 const cells=names.map((name,i)=>{
  const cell=make(list,'div')
  cell.style.gridColumn=i<5?'1':'2'
  cell.style.gridRow=String(i%5+1)
  const label=make(cell,'span')
  label.style.whiteSpace='normal'
  const rail=make(cell,'div')
  rail.setAttribute('aria-hidden','true')
  Object.assign(rail.style,{position:'relative',height:'8px',margin:'1px 2px 3px'})
  const [lo,hi]=ringBands[i]
  const bar=(x,w,h,y,color)=>{
   const line=make(rail,'div')
   Object.assign(line.style,{position:'absolute',background:color,top:y+'px',height:h+'px',left:x,width:w})
   return line
  }
  bar('0','100%',1,3,'#e1e1e1').style.opacity='.4'
  bar(pct(lo),pct(hi-lo),3,2,'#f5ed59')
  const mark=bar('0','2px',7,0,'#e1e1e1')
  mark.style.marginLeft='-1px'
  return {label,mark}
 })
 const foot=make(guide,'span','Set the ten knobs inside the yellow bands. CV labels refer to depth. Hold either button for 3 seconds to change banks.')
 foot.className='frame-target'
 let owner,key=''
 function update(){
  const p=get()
  if(owner!==p||guide.hidden)return
  if(box.isConnected===false){ringWatch(p,null);return}
  const capture=ringCapture(p)
  const sig=[p.mode,p.extras[10],p.extras[10]?p.extras[8]:p.note,...p.v,...p.ring.amount,capture].join('|')
  if(key===sig)return
  key=sig
  const {checks,levels,settled}=ringPositions(p)
  const count=checks.filter(Boolean).length
  const ready=p.mode!==12&&(capture??settled)
  next.textContent='Tap · '+ringModelNames[ringNext(p.mode,false)]+'   /   Hold · '+ringModelNames[ringNext(p.mode,true,ready)]
  readout.textContent=p.mode===12?'Return to Modal to use the original model pairs.':count+' / 10 positions · '+(capture===null?'Settled estimate': 'Filtered controls')+' · '+(ready?'Bank switch ready':'Model pair')
  checks.forEach((ok,i)=>{
   const {label,mark}=cells[i]
   mark.style.left=pct(levels[i])
   label.textContent=names[i]+' · '+(ok?'Set':targets[i])
   label.style.fontWeight=ok?'400':'750'
   label.style.opacity=ok?'.8':'1'
  })
 }
 function refresh(){
  const p=get()
  if(owner!==p){
   if(owner)ringWatch(owner,null)
   owner=p;key=''
  }
  box.hidden=p.id!=='rings'
  if(box.hidden)return
  const enabled=p.extras[14]===1
  mode.setAttribute('aria-pressed',String(enabled))
  light.setAttribute('aria-pressed',String(p.extras[15]===1))
  guide.hidden=!enabled
  ringWatch(p,enabled?update:null)
  update()
 }
 refresh()
 return refresh
}
