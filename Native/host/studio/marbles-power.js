// After Émilie Gillet's Marbles, Ui::Init, MakeColor and UpdateLEDs (MIT).
// The display integrates a full 16-tick PWM period. Numbered bits run
// from earliest to latest. The alternate bank is dark through tick 128.
const fields=[0,10,9,8],slots=[5,12,6,13]
// Only the musical fields of Settings::Init. The firmware persists these
// as bytes. The host's two control laws use different input units.
const compared=new WeakMap()
const startupFields=[3,0,10,5,6,12,9,13,8,4,16,17,18,19,23]
export function compareStartup(p){
 const e=p.extras,old=compared.get(p)
 if(old){
  // Preserve fields that now differ from the audition setting.
  for(const [k,before,current] of old)if(e[k]===current)e[k]=before
  compared.delete(p)
  return false
 }
 const half=e[24]?(128+.5)/255:.5
 const values=[1,0,1,half,0,1,0,0,2,0,half,half,0,2,0]
 const changes=startupFields.map((k,i)=>[k,e[k],values[i]])
 const key=e[24]?26:11
 changes.push([key,e[key],e[24]?half:8])
 compared.set(p,changes)
 for(const [k,,value] of changes)e[k]=value
 return true
}
const reports=new WeakMap()
export function powerLamps(p,xMode){
 if(xMode)p.extras[15]=p.extras[15]===1?0:1
 return p.extras[15]===1
}
export function scaleCode(slot,t,pulse){
 if(!pulse)return (slot<3?(t&255)>128:(t&63)>32)?1+slot%3:0
 const cell=(t>>>6)%12
 return (cell&1)&&(cell>>1)<=slot?2:0
}
function primary(model){return model>=3?model-3:model}
export function pulseWord(model,t){
 const j=primary(model)
 const x=(t>>5)&31,triangle=x<16?x:31-x
 const width=j===0?4+(triangle>>2):j===1?16:1
 const mask=(1<<width)-1
 // At the first alternate-bank period the slow blink removes bit zero.
 return model<3?mask:(t&255)<128?0:(t&255)<144?mask&0xfffe:mask
}
export function pulseCount(word){
 word-=word>>1&0x5555
 word=(word&0x3333)+(word>>2&0x3333)
 return ((word+(word>>4)&0x0f0f)*0x101>>8)&31
}
function lampWord(e,i,t){return i===3&&e[13]?0:pulseWord(e[fields[i]],t)}
export function displayPulses(l,p,stamp,glow,hues){
 const e=p.extras,ms=stamp??511
 for(let i=0;i<4;i++){
  const j=primary(e[fields[i]])
  glow(l[slots[i]],hues[Math.min(j,2)],pulseCount(lampWord(e,i,ms))/16)
 }
 glow(l[21],hues[0],e[13]?1:0)
 reports.get(p)?.(stamp)
}
export function powerDesk(parent,part){
 const key=part(parent,'button','mc-power'),box=part(parent,'section','mc-light')
 const compare=part(parent,'button','mc-startup')
 compare.type='button'
 compare.title='Try original startup values. Press again to restore. Your scale bank and clock source stay in place.'
 const note=part(parent,'div','mc-startup-text')
 note.setAttribute('aria-live','polite')
 note.textContent='Memory off · X and Y ±5 V · Y 1/8 · Slot 1. Restore before saving. Later edits stay in place.'
 key.type='button'
 key.title='Toggle the lamp setting normally changed by holding X distribution at power-up.'
 box.hidden=true
 box.setAttribute('aria-label','Marbles lamp timing')
 const title=part(box,'div','mb-line')
 part(title,'b','').textContent='Lamp code'
 const time=part(title,'span','')
 const rows=['T model','T range','X mode','X range'].map(name=>{
  const row=part(box,'div','mc-light-row')
  part(row,'span','').textContent=name
  const bar=part(row,'div','mc-code')
  bar.setAttribute('aria-hidden','true')
  const bits=Array.from({length:16},()=>part(bar,'i',''))
  const count=part(row,'span','')
  return {row,bits,count,word:-1}
 })
 const slot=part(box,'div','mc-light-scale'),bank=part(slot,'div','mc-pulses')
 const cells=Array.from({length:12},()=>part(bank,'i',''))
 bank.setAttribute('aria-hidden','true')
 const text=part(slot,'div','')
 const tip=part(box,'div','mc-light-tip')
 let owner=null,ms=511,state=null,previous='',enabled=false,lit=false
 const update=()=>{
  if(!owner||!enabled)return
  const display=state?.display||0,scale=display===1||display===2
  const e=owner.extras,slotId=state?.visibleScale??e[4]
  const clock=(state?state.now-state.epoch:0)>>>6
  const pos=scale?clock%12:-1
  const signature=[display,slotId,pos,ms>>4,e[0],e[10],e[9],e[8],e[13],lit].join(',')
  if(signature===previous)return
  previous=signature
  const full=display===1||display===7
  rows.forEach(({row,bits,count,word},i)=>{
   row.hidden=full||scale&&i===3
   if(row.hidden)return
   const w=lampWord(e,i,ms)
   if(w===word)return
   rows[i].word=w
   count.textContent=pulseCount(w)+' / 16'
   for(let j=0;j<16;j++)bits[j].dataset.high=String((w>>j)&1)
  })
  slot.hidden=!scale
  if(scale){
   for(let j=0;j<12;j++){
    cells[j].dataset.high=String(+!!scaleCode(slotId,j*64,true))
    cells[j].dataset.current=String(j===pos)
   }
   text.textContent='Scale '+(slotId+1)+' · '+(slotId+1)+(slotId===0?' pulse':' pulses')+' per 768 ms'
  }
  time.textContent=display===1?'64 ms per cell':display===7?'128 ms cycle':'1 ms per cell'
  tip.textContent=scale?'Scale marker · 64 ms per step.':display===7?'Jitter / Steps display takes priority.':
   (lit?'':'Preview · ')+'Lit ticks per 16 ms. Hold Voltage range with Switch scan on to count the scale.'
 }
 const feed=t=>{
  if(box.isConnected===false||!enabled)return
  lit=t!=null
  ms=lit?t:511
  update()
 }
 const detach=()=>{
  if(owner&&reports.get(owner)===feed)reports.delete(owner)
  owner=null;state=null;previous='';lit=false;ms=511
 }
 function draw(p,s){
  if(p!==owner){detach();owner=p}
  state=s
  const audition=compared.has(p)
  if(!compare.textContent||note.hidden!==!audition){
   compare.textContent=audition?'Restore prior controls':'Try startup controls'
   compare.setAttribute('aria-pressed',String(audition))
   note.hidden=!audition
  }
  compare.disabled=!!(s?.pending||s?.take?.stage)
  const active=p?.extras[15]===1
  if(active!==enabled||!key.textContent){
   enabled=active
   key.textContent=active?'Power-up lamps · Pulse':'Power-up lamps · Standard'
   key.setAttribute('aria-pressed',String(enabled))
   box.hidden=!enabled
   previous=''
  }
  if(enabled){
   if(reports.get(p)!==feed)reports.set(p,feed)
   update()
  }else if(p&&reports.get(p)===feed)reports.delete(p)
 }
 return {draw,open(fn,restore){key.onclick=fn;compare.onclick=restore},close(){compare.onclick=key.onclick=null;detach()}}
}
