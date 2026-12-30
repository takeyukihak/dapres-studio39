// Linked Stages / jack monitor. The last board's actual PollSwitches map
// is the source of truth. Never fabricate a release from the UI clock.
import {ribbonWidth} from './rack-rear.js'
const word=i=>String(i+1).padStart(2,'0')
const absent='Waiting for a 48 ms gate reading.'
export function jackReport(group,state,d){
 const packet=d?.ribbonGates,lamps=d?.lamps
 if(packet?.length!==state.nodes.length*ribbonWidth||lamps?.length!==state.nodes.length*16)return null
 const at=group.map(n=>state.nodes.indexOf(n))
 const last=at.at(-1)*ribbonWidth
 const masks=[],lanes=[],route=[],probe=[]
 let wait='',head=-1
 for(let i=0;i<group.length;i++){
  const unit=at[i],p=unit*ribbonWidth,l=unit*16,flags=packet[p+3]
  if(unit<0||lamps[l+13]!==i||lamps[l+14]!==group.length||
    (flags&~1)!==(i===group.length-1?258:256))return null
  const requested=packet[p],detected=packet[p+1],local=packet[p+2],poll=packet[last+10+i]
  if((requested|detected|local|poll)>63)return null
  masks.push(poll);route.push(requested);probe.push(flags&1)
  for(let j=0;j<6;j++){
   const bit=1<<j,k=6*i+j,count=packet[p+4+j]
   if(count>2000||(count<2000)!==!!(local&bit))return null
   const lane={input:!!(requested&bit),sensed:!!(detected&bit),local:!!(local&bit),poll:!!(poll&bit),
    remaining:!(detected&bit)?2000-count:0,probe:!!(flags&1),span:packet[p+16+j],
    source:lamps[l+j],output:packet[p+22+j]}
   lanes.push(lane)
   if(!wait&&lane.input!==lane.sensed)wait='Waiting for gate detection at '+word(k)+'.'
   if(!wait&&(lane.sensed&&!lane.local||lane.local!==lane.poll))wait='Sending gate '+word(k)+' to the last board.'
   if(lane.poll)head=k
   const intended=head<0?k:head
   if(!wait&&(lane.source!==intended||lane.output!==intended))wait='Routing segment '+word(k)+'.'
  }
 }
 // A remote boundary can reach the last switch scanner while the
 // generator on its left still sees a longer or shorter segment list.
 for(let i=lanes.length-1,end=lanes.length;i>=0;i--){
  const lane=lanes[i],expected=lane.poll?end-i:lane.source===i?1:0
  if(!wait&&lane.span!==expected)wait='Updating group length at '+word(i)+'.'
  if(lane.poll)end=i
 }
 return {masks,route,probe,lanes,wait}
}
export function liveGates(bank,group,state,playing){
 const current=bank.lastGate
 if(playing&&!playing())return {wait:'Press Play or turn off Live gates.'}
 if(!current||performance.now()-current.at>144)return {wait:absent}
 return jackReport(group,state,current.packet)||{wait:absent}
}
export function jackInspector(box,ui){
 const row=ui.el(box,'div','','rearEdit')
 const label=ui.el(row,'b','Audio gates · 48 ms')
 label.title='Latest audio gate map. Hold view freezes this readout, not the switch controls.'
 const info=ui.el(row,'span','Choose a segment to read its gate state.')
 info.style.fontVariantNumeric='tabular-nums'
 const bar=ui.el(row,'progress')
 bar.max=2000;bar.hidden=true;bar.style.accentColor='#0048bd'
 bar.style.width='min(12em,100%)'
 return (report,i,held)=>{
  const x=report?.lanes?.[i]
  bar.hidden=!x?.remaining
  label.textContent=held?'Gate snapshot · 48 ms':'Audio gates · 48 ms'
  if(!x){info.textContent=report?.wait||absent;return}
  const time=(x.remaining*1.024/1000).toFixed(3)
  const text=['Gate '+word(i),x.input?'Connected':'Open',
   (x.probe?'Probe ':'ADC ')+(x.sensed?'connected':'open'),
   x.remaining?'Held '+time+' / 2.048 s':x.local?'Local boundary':'Local clear',
   x.poll?'Last board sees boundary':'Last board sees open']
  if(report.wait)text.push(report.wait)
  info.textContent=text.join('   /   ')
  if(x.remaining){
   bar.value=x.remaining
   bar.setAttribute('aria-label','Gate '+word(i)+' release time remaining')
   bar.setAttribute('aria-valuetext',time+' seconds, '+x.remaining+' updates remaining')
  }
 }
}
