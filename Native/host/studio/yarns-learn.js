// Layout discovery uses its own Multi so a preview cannot reset the live
// sequence, change a controller, steal a note or emit MIDI.
import {layouts,parts,noteName,validMulti} from './yarns-state.js'

async function loadLearning(){
 const response=await fetch(new URL('./yarns.wasm',import.meta.url))
 if(!response.ok)throw Error('Could not load Yarns.')
 return WebAssembly.compile(await response.arrayBuffer())
}
export function createLayoutPreview(module){
 const d=new WebAssembly.Instance(module).exports
 d._initialize();d.init(33)
 if(!d.yarnsLearn)throw Error('Missing Yarns layout support.')
 const page=new Uint8Array(d.memory.buffer,d.yarnsSequence(),16)
 return (current,notes)=>{
  if(!validMulti(current)||!Array.isArray(notes)||!notes.length||notes.length>8||
   notes.some(x=>!Array.isArray(x)||x.length!==2||
    !Number.isInteger(x[0])||x[0]<0||x[0]>15||
    !Number.isInteger(x[1])||x[1]<0||x[1]>127))return {error:'Use one to eight MIDI notes.'}
  const n=d.yarnsInit(current.layout)
  for(let j=0;j<n;j++)for(let i=0;i<3;i++)d.yarnsSet(j,i,current.parts[j].settings[i])
  page.set(notes.flat())
  const layout=d.yarnsLearn(notes.length)
  if(layout===-2)return {error:'This split needs more than four parts. Undo a note.'}
  if(layout===-3)return {error:'Two pairs share a split point. Undo a repeated note.'}
  if(layout<0||layout>=layouts.length)return {error:'Could not read this layout.'}
  const next=structuredClone(current)
  next.layout=layout
  for(let j=0;j<parts[layout];j++)for(let i=0;i<3;i++)next.parts[j].settings[i]=d.yarnsGet(j,i)
  return validMulti(next)?{next}:{error:'Overlapping split points. Try a different note.'}
 }
}

export function createLearner({area,tools,patch,commit,sync,make,field,button,load=loadLearning}){
 const open=button(tools,'Learn layout',()=>start())
 const panel=make(area,'section','yLearn')
 panel.hidden=true
 panel.setAttribute('aria-label','Learn a Yarns layout')
 const commands=make(panel,'div','yBar')
 const progress=make(commands,'strong')
 const channel=field(commands,'Keys channel',Array.from({length:16},(_,i)=>i+1),()=>{})
 const note=field(commands,'Note to add',Array.from({length:128},(_,i)=>noteName(i)),()=>{})
 note.value=60
 const add=button(commands,'Add note',()=>record(+note.value,+channel.value))
 const undo=button(commands,'Undo',()=>{keys.pop();draw()})
 const clear=button(commands,'Clear',()=>{keys.length=0;draw()})
 const cancel=button(commands,'Cancel',()=>{close();sync()})
 const accept=button(commands,'Apply layout',()=>{
  if(!active||!preview||!keys.length)return
  // Re-read the current patch, preserving any edits made outside this panel.
  const {next}=preview(patch(),keys)
  if(!next){draw();return}
  close()
  commit(next)
 })
 const strip=make(panel,'div','yPlayed')
 const result=make(panel,'div','yPrediction')
 result.setAttribute('role','status')
 result.setAttribute('aria-live','polite')
 make(panel,'p','yLearnHint','Play keys, add notes or use MIDI. Adjacent notes split a channel. Separated notes on one channel select polyphony. Channel 10 alone maps the first four drum keys.')
 let active=false,preview=null,loading=null
 const keys=[]
 function draw(){
  if(!active)return
  progress.textContent=keys.length+' / 8'
  undo.disabled=clear.disabled=!keys.length
  add.disabled=keys.length>=8
  accept.disabled=true
  strip.replaceChildren()
  for(let i=0;i<8;i++){
   const tile=make(strip,'span')
   const pair=keys[i]
   if(pair){
    make(tile,'small','','Ch '+(pair[0]+1))
    make(tile,'b','',noteName(pair[1]))
   }else make(tile,'small','',String(i+1).padStart(2,'0'))
  }
  result.replaceChildren()
  if(!preview){
   result.textContent=loading?'Loading Yarns…':'Yarns is unavailable. Cancel and try again.'
   return
  }
  if(!keys.length){result.textContent='Play a note to preview the layout.';return}
  const {next,error}=preview(patch(),keys)
  if(error){result.textContent=error;return}
  make(result,'strong','',layouts[next.layout])
  for(let j=0;j<parts[next.layout];j++){
   const s=next.parts[j].settings
   const ch=s[0]===16?'Omni':'Ch '+(s[0]+1)
   const range=s[1]===s[2]?noteName(s[1]):noteName(s[1])+' – '+noteName(s[2])
   make(result,'span','','P'+(j+1)+'  /  '+ch+'  /  '+range)
  }
  make(result,'small','','Only the layout, channels and note ranges change. Part settings and sequences stay in their slots.')
  accept.disabled=false
 }
 function start(){
  if(active||open.disabled)return
  active=true;keys.length=0;panel.hidden=false
  channel.value=patch().parts[0].settings[0]%16
  if(!preview&&!loading){
   loading=Promise.resolve().then(load).then(createLayoutPreview)
    .then(fn=>{preview=fn}).catch(()=>{preview=null})
    .finally(()=>{loading=null;draw()})
  }
  draw();sync();cancel.focus()
 }
 function close(){
  if(!active)return
  active=false;panel.hidden=true;keys.length=0
  strip.replaceChildren();result.replaceChildren()
 }
 function record(n,ch){
  if(!active)return false
  if(keys.length<8){
   keys.push([ch,n]);draw()
  }
  return true
 }
 function update(locked){
  open.disabled=locked||active
  open.setAttribute('aria-expanded',String(active))
 }
 return {record,close,update,active:()=>active,channel:()=>+channel.value}
}
