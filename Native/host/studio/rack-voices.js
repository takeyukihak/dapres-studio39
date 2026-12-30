// A zero interval is implicit. Preserve the order of played notes so changing
// that order also changes how voices reach chained receivers.
import {active,voices} from './yarns-state.js'
export function setIntervalKey(y,step){
 const list=y.intervals||[],i=list.indexOf(step)
 if(i<0&&list.length===7)return false
 if(i<0)y.intervals=[...list,step]
 else if(list.length===1)delete y.intervals
 else y.intervals=list.filter(n=>n!==step)
 return true
}
// The physical Gate III and IV jacks can instead carry clock and reset.
// In 4T even I and II are combined trigger signals. Read the individual
// Voice::gate() values at the same instant as their pitches in the DSP.
// Keep 0/5 display units for existing consumers of the worklet packet.
export function captureVoices(s,data,n,i=47){
 if(!active(s.p)||!s.midi?.state||i<0||i>=48){data.fill(0,n,n+8);return}
 const state=s.midi.state,y=s.p.yarns,mask=s.dsp?.yarnsVoiceGates?.(i)
 for(let k=0;k<4;k++){
  data[n+k]=state[(8+k)*48+i]
  // An older module can report just those jacks known to be voice gates.
  const match=y.layout!==8&&k<voices[y.layout]&&(k<2||!y.global[6])
  data[n+k+4]=mask===undefined?(match?state[(4+k)*48+i]:0):((mask>>k)&1)*5
 }
}
// MIDI note numbers 128 and 129 have a special meaning only inside a
// sequence. Real transposition and pitch bend can cross either boundary.
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B']
function voiceName(x){
 const note=Math.round(x)
 return names[(note%12+12)%12]+(Math.floor(note/12)-1)
}
export function voiceDesk(area,n,state,ui){
 const {el,button,commit,report,title,play}=ui
 if(!active(n.p))return null
 const y=n.p.yarns,sec=el(area,'section','','voiceDesk')
 const info=el(sec,'div','','vcHeader')
 el(info,'b','Voice allocation')
 const text=el(info,'output','')
 const groups=el(sec,'div','','vcVoices')
 const units=[],seen=new Set([n.key])
 for(let j=0;j<state.nodes.length;j++){
  for(const e of state.edges)if(e.input==='din'&&seen.has(e.from))seen.add(e.to)
 }
 for(const key of seen){
  const idx=state.nodes.findIndex(s=>s.key===key),node=state.nodes[idx]
  if(!active(node?.p))continue
  const row=el(groups,'div','','vcRow')
  el(row,'strong',title(node))
  const layout=node.p.yarns.layout
  for(let k=0;k<4;k++){
   const cell=el(row,'output','—')
   if(k>=voices[layout]){cell.textContent='·';continue}
   units.push({cell,at:idx*8+k,label:layout===8?'Hit':layout===9?'Gate':''})
  }
 }
 const keys=el(sec,'div','','vcKeys'),buttons=[]
 function refresh(){
  const list=y.intervals||[]
  const chosen=!n.p.original&&list.length
  text.textContent=n.p.original?'Single note · Bypassed':chosen?'Root, '+list.map(i=>'+'+i).join(', '):'Single note · Add up to 7 intervals'
  for(const [i,b] of buttons.entries()){
   const at=list.indexOf(i+1)
   b.disabled=n.p.original
   b.setAttribute('aria-pressed',String(at!==-1))
   b.lastChild.textContent=at<0?'':String(at+2)
  }
 }
 button(keys,'Root',()=>play(n.key),'vcRoot').title='Strike the current voicing'
 for(let i=1;i<=12;i++){
  const b=button(keys,'+'+i,()=>{
   if(!setIntervalKey(y,i)){report('Eight notes selected. Remove an interval first.');return}
   refresh();commit()
  })
  b.setAttribute('aria-label','Add or remove '+i+(i===1?' semitone':' semitones'))
  el(b,'small','')
  buttons.push(b)
 }
 button(keys,'Clear',()=>{delete y.intervals;refresh();commit()},'vcClear')
 refresh()
 return data=>{
  for(const {cell,at,label} of units){
   const on=!!data?.[at+4],x=data?.[at]
   cell.textContent=on?label||voiceName(x):'—'
   cell.classList.toggle('sounding',on)
   cell.title=on?x.toFixed(3)+' st · Voice gate high':'Voice gate low'
  }
 }
}
