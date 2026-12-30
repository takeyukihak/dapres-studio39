// Connection state belongs to a live faceplate. Only completed scales enter
// a patch. A take can never follow the next instrument through a recall.
import {learnedNotes,storeScale} from './marbles.js'
const sessions=new WeakMap()
let serial=0
export function liveMarbles(p){
 const t=sessions.get(p)
 if(!t)return p
 return {...p,marblesTake:{id:t.id,turn:t.turn,stage:t.stage}}
}
export function readMarbles(p,m){
 if(!m)return
 const t=sessions.get(p)
 if(t&&m.id===t.id&&m.turn===t.turn&&t.stage===m.stage)t.receive(m)
}
export class ScaleTake{
 constructor(p,update,paint,host){
  this.p=p;this.update=update;this.paint=paint;this.host=host
  this.id=++serial;this.turn=this.stage=0;this.text=''
  sessions.set(p,this)
 }
 live(){return sessions.get(this.p)===this}
 close(){if(this.live())sessions.delete(this.p)}
 begin(){
  if(this.stage)return false
  this.turn++;this.stage=1;this.last=null
  this.startBank=JSON.stringify(this.p.learned)
  this.text='Press Play to read the jacks'
  return true
 }
 stop(reset){
  if(this.stage!==1)return false
  this.slot=this.p.extras[4]
  if(reset)this.commit(null)
  else{this.stage=2;this.text='Finishing · Resume playback if paused'}
  return true
 }
 cancel(){
  if(!this.stage)return false
  this.stage=0;this.turn++;this.last=null;this.text='Cancelled · Bank unchanged'
  return true
 }
 receive(m){
  this.last=m
  if(this.stage===2){
   if(m.overflow){this.stage=0;this.text='Over 128 notes · Bank unchanged'}
   else this.commit(Array.from(m.notes))
   this.update()
  }
  this.paint()
 }
 commit(notes){
  const p=this.p,k=this.slot,prev=learnedNotes(p,k)?.slice()??null
  this.stage=0
  if(k!==p.extras[4]||this.startBank!==JSON.stringify(p.learned)){
   this.text='Scale edit detected · Bank unchanged';return
  }
  if(!storeScale(p,k,notes)){
   this.text='Need two degrees · Bank unchanged';return
  }
  this.back={k,prev,check:JSON.stringify(learnedNotes(p,k))}
  this.text=(notes?'Learned':'Factory')+' · Slot '+(k+1)
 }
 undo(){
  const b=this.back
  if(!b||this.stage)return false
  this.back=null
  if(b.check!==JSON.stringify(learnedNotes(this.p,b.k))){
   this.text='Slot changed · Undo expired';return false
  }
  this.text='Restored · Slot '+(b.k+1)
  return storeScale(this.p,b.k,b.prev)
 }
}
export function takeDisplay(root,part){
 const section=part(root,'section','mc-rec'),guide=part(section,'div','mc-guide')
 const status=part(section,'div','mc-status'),readout=part(section,'div','mb-line')
 const volts=part(readout,'span',''),count=part(readout,'span','')
 const chart=part(section,'div','mc-fold')
 chart.setAttribute('aria-label','Voltage within one octave. Bar height shows accepted note count.')
 const bins=Array.from({length:36},()=>part(chart,'i',''))
 const histogram=new Uint8Array(36)
 const cancel=part(section,'button','mc-toggle'),undo=part(section,'button','mc-toggle')
 undo.type=cancel.type='button'
 cancel.textContent='Cancel take'
 status.setAttribute('aria-live','polite')
 const text=(el,v)=>{if(el.textContent!==v)el.textContent=v}
 return t=>{
  section.hidden=!t
  if(!t){cancel.onclick=undo.onclick=null;return}
  const m=t.last
  text(guide,t.stage===1?'Tap EXT to save · Hold EXT for factory':t.stage===2?'Waiting for the final gate data':t.host?'Hold EXT · Spread CV and X clock':t.host===false?'Hold EXT · Stereo L pitch, R gate':'Record from the input panel')
  const detail=m&&t.stage===1?(m.mask!==3?m.mask===1?'Connect X clock':m.mask===2?'Connect Spread CV':'Connect pitch and gate':!m.patched?'X clock not detected':m.overflow?'Over 128 notes · Cancel take':m.high?'Gate high':'Listening'):t.text
  text(status,detail)
  readout.hidden=chart.hidden=!m
  if(m){
   text(volts,m.volts.toFixed(4)+' V')
   text(count,m.notes.length+' / 128')
   histogram.fill(0)
   let max=1
   for(const v of m.notes){
    const j=Math.round((v-Math.floor(v))*36)%36
    max=Math.max(max,++histogram[j])
   }
   const note=Math.round((m.volts-Math.floor(m.volts))*36)%36
   for(let j=0;j<36;j++){
    bins[j].style.height=(histogram[j]?Math.max(7,histogram[j]*100/max):4)+'%'
    bins[j].dataset.current=String(j===note)
   }
  }
  cancel.hidden=!t.stage;undo.hidden=!!t.stage||!t.back
  if(t.back)text(undo,'Undo slot '+(t.back.k+1))
  cancel.onclick=()=>{
   if(!t.live()||!t.cancel())return
   t.resetMode?.();t.update();t.paint()
  }
  undo.onclick=()=>{if(t.live()){if(t.undo())t.update();t.paint()}}
 }
}
