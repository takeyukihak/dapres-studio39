// Marbles scale banks. Notes use volts relative to MIDI 60, one volt per
// octave. Keep the full note order and repetitions for MI's ScaleRecorder.
const names=['Major','Minor','Pentatonic','Pelog','Bhairav','Shri']
const pitches=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B']
const SIZE=6,LIMIT=128,f=Math.fround,tolerance=f(1/36)
const slotOK=i=>Number.isInteger(i)&&i>=0&&i<SIZE
const empty=()=>Array(SIZE).fill(null)
const at=(bank,i)=>bank?.slots?.[i]??(bank?.slot===i?bank.notes:null)

// Check that the recorder can extract a scale. Until the first new degree
// there is just one running average. Preserve the firmware's one-sided wrap,
// single-precision arithmetic and strict tolerance for older voltage takes.
function validTake(a){
 if(!Array.isArray(a)||a.length<2||a.length>LIMIT)return false
 let total=0,mean=0,second=false
 for(let n=0;n<a.length;n++){
  if(!Number.isFinite(a[n])||a[n]<-10||a[n]>10)return false
  if(second)continue
  let v=f(a[n])
  while(v<0)v=f(v+1)
  v=f(v-Math.trunc(v))
  if(n&&Math.abs(f(v-mean))>=tolerance){
   v=f(v-1)
   if(Math.abs(f(v-mean))>=tolerance){second=true;continue}
  }
  total=f(total+v);mean=f(total/(n+1))
 }
 return second
}
export function validLearned(bank){
 if(bank===undefined)return true
 if(!bank||typeof bank!=='object'||Array.isArray(bank))return false
 if(!('slots' in bank))return slotOK(bank.slot)&&validTake(bank.notes)
 if('notes' in bank||'slot' in bank||!Array.isArray(bank.slots)||bank.slots.length!==SIZE)return false
 for(let i=0;i<SIZE;i++)if(bank.slots[i]!==null&&!validTake(bank.slots[i]))return false
 return true
}
export function learnedNotes(p,slot=p.extras[4]){
 return slotOK(slot)&&validLearned(p.learned)?at(p.learned,slot):null
}
// Empty, one-slot and multi-slot patches have one canonical form each.
// The one-slot case stays readable by earlier Studio versions.
export function storeScale(p,slot,notes){
 if(!slotOK(slot)||!validLearned(p.learned)||(notes!==null&&!validTake(notes)))return false
 const slots=empty()
 for(let j=0;j<SIZE;j++)slots[j]=(j===slot?notes:at(p.learned,j))?.slice()??null
 const used=slots.filter(Boolean)
 if(!used.length)delete p.learned
 else if(used.length===1)p.learned={slot:slots.indexOf(used[0]),notes:used[0]}
 else p.learned={slots}
 return true
}
function same(a,b){
 if(a===b)return true
 if(!a||!Array.isArray(b)||a.length!==b.length)return false
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false
 return true
}
// Each WASM instance owns six quantizers per X output. setScale(count, slot) copies
// the Scale into those quantizers. Reloading an unchanged slot resets its
// hysteresis, including on unrelated slider moves posted as structured clones.
export function applyScales(s,p=s.p){
 const bank=p.learned
 if(bank===undefined&&!s.learnSlots){s.degrees=0;return}
 const cache=s.learnSlots??={rows:empty(),degrees:new Uint8Array(SIZE)}
 let changed=false
 for(let i=0;i<SIZE;i++)if(!same(cache.rows[i],at(bank,i))){changed=true;break}
 if(changed){
  const valid=validLearned(bank)
  for(let i=0;i<SIZE;i++){
   const a=valid?at(bank,i):null
   if(same(cache.rows[i],a))continue
   if(a)s.mem.set(a,s.dsp.noteInput()/4)
   cache.degrees[i]=s.dsp.setScale(a?.length??0,i)
   cache.rows[i]=a?.slice()??null
  }
 }
 s.degrees=cache.degrees[p.extras[4]]||0
}

const $=id=>document.getElementById(id)
function summary(a){
 const pcs=new Uint8Array(12)
 for(const v of a)pcs[(Math.round(v*12)+120)%12]++
 return pitches.map((s,i)=>pcs[i]?s+(pcs[i]>1?'×'+pcs[i]:''):'').filter(Boolean).join('   ')
}
export function createLearn(get,send,release){
 let drafts=empty(),owner=null,active=-1
 const learn=$('learn'),restore=$('unlearn'),label=$('learnText')
 // Keep the scale control available when a pinned Map has no visible Panel.
 const selector=document.createElement?.('select')
 const steps=document.createElement?.('button')
 if(selector){
  selector.id='learnSlot';selector.setAttribute('aria-label','X scale slot')
  for(let i=0;i<SIZE;i++){
   const option=document.createElement('option')
   option.value=String(i);selector.append(option)
  }
  learn.before(selector)
  steps.type='button';steps.textContent='X steps 100%'
  steps.title='Quantize to the most frequently played notes'
  restore.after(steps)
  selector.onchange=()=>{
   const p=get(),slot=Number(selector.value)
   if(!p||!slotOK(slot))return
   p.extras[4]=slot;sync();send()
  }
  steps.onclick=()=>{
   const p=get()
   if(!p||!learnedNotes(p))return
   p.extras[2]=1;sync();send()
  }
 }
 function current(){
  const p=get()
  if(p!==owner){owner=p;drafts=empty();active=-1}
  if(!p||p.extras[4]!==active)active=-1
  return p
 }
 function sync(){
  const p=current()
  $('clockTools').hidden=!p
  if(!p)return
  const slot=p.extras[4],saved=learnedNotes(p,slot),draft=drafts[slot]
  const recording=active===slot,ready=recording&&validTake(draft)
  if(selector){
   selector.value=String(slot)
   for(let i=0;i<SIZE;i++){
    const text=(i+1)+' · '+names[i]+(drafts[i]?' · Take':at(p.learned,i)?' · Learned':'')
    if(selector.options[i].textContent!==text)selector.options[i].textContent=text
   }
   steps.hidden=!!draft||!saved||p.extras[2]===1
  }
  learn.setAttribute('aria-pressed',recording)
  learn.textContent=recording?'Apply scale':draft?'Resume take':saved?'Relearn':'Learn scale'
  learn.disabled=recording&&!ready
  restore.textContent=draft?'Cancel':'Restore scale'
  restore.hidden=!draft&&!saved
  label.textContent=draft?
   (recording?draft.length+' / '+LIMIT:'Paused')+'   '+(draft.length===LIMIT&&!ready?'Cancel and record two pitch classes':!validTake(draft)?'Play two pitch classes':summary(draft)):
   saved?summary(saved)+(p.extras[2]<=.5?'   ·   Raise X steps to quantize':''):''
 }
 learn.onclick=()=>{
  const p=current()
  if(!p)return
  const slot=p.extras[4]
  if(!slotOK(slot))return
  if(active===slot){
   if(!storeScale(p,slot,drafts[slot]))return
   drafts[slot]=null;active=-1;send()
  }else{
   release();active=slot;drafts[slot]??=[]
   const b=document.querySelector('.dk-toggle')
   if(b?.getAttribute('aria-expanded')==='false')b.click()
  }
  sync()
 }
 restore.onclick=()=>{
  const p=current()
  if(!p)return
  const slot=p.extras[4]
  if(drafts[slot]){drafts[slot]=null;active=-1}
  else if(learnedNotes(p,slot)&&storeScale(p,slot,null))send()
  sync()
 }
 return {reset(){owner=null;active=-1;drafts=empty();sync()},sync,recording(){return !!current()&&active>=0},key(n){
  if(!current()||active<0)return false
  if(!Number.isInteger(n)||n<0||n>127)return false
  const take=drafts[active]
  if(take.length<LIMIT)take.push((n-60)/12)
  sync();return true
 }}
}
