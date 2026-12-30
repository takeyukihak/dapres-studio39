// Multi programs in Yarns MIDI / CV. See yarns-program-notes.txt.
// The browser format stores the Studio settings at their firmware addresses.
// It is independent of the module's calibration, flash pages and SysEx.
import {active,layouts,globalSpecs,partSpecs,validMulti} from './yarns-state.js'

export const programCount=8
const format='Dapres.Yarns.Multi',version=1
const label=i=>'P'+(i+1)
const path=i=>'dapres.yarns.program.'+label(i)
const describe=({yarns:y,bpm})=>layouts[y.layout]+' · '+(y.external?'MIDI clock':bpm+' BPM')
const addresses=specs=>specs.map(s=>String(s.address))
const globalKeys=addresses(globalSpecs),partKeys=addresses(partSpecs)
const fields=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&
 Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))
const dense=(a,n)=>Array.isArray(a)&&a.length===n&&Object.keys(a).length===n
const valid=data=>{
 if(!fields(data,['format','version','bpm','tuning','yarns'])||data.format!==format||data.version!==version)return false
 if(!Number.isInteger(data.bpm)||data.bpm<40||data.bpm>240)return false
 if(!dense(data.tuning,12)||!data.tuning.every(n=>Number.isInteger(n)&&n>=-128&&n<=127))return false
 const y=data.yarns
 return fields(y,['enabled','layout','external','global','parts',...(y?.mpe?['mpe']:[])])&&y.enabled===true&&
  fields(y.global,globalKeys)&&dense(y.parts,4)&&y.parts.every(part=>
   fields(part,['mode','length','settings','steps'])&&fields(part.settings,partKeys)&&dense(part.steps,128))&&validMulti(y)
}

export function encodeProgram(p){
 if(!active(p)||!Array.isArray(p.extras))throw Error('Select MIDI / CV first.')
 // Do not serialize the host patch, performance history, Rack extensions,
 // hardware descriptors or dynamically learned MIDI port identifiers.
 const {layout,external,global,parts}=p.yarns
 const data={format,version,bpm:p.bpm,tuning:p.extras.slice(16,28),
  yarns:{enabled:true,layout,external,global,parts,...(p.yarns.mpe?{mpe:p.yarns.mpe}:{})}}
 if(!valid(data))throw Error('Check all four parts, clock and tuning before saving.')
 return JSON.stringify(data)
}
export function decodeProgram(raw){
 if(raw===null)throw Error('This slot is empty.')
 let data
 if(typeof raw==='string'&&raw.length<32768){
  try{data=JSON.parse(raw)}catch{}
 }
 if(!valid(data))throw Error('Incompatible or damaged program.')
 return {yarns:data.yarns,bpm:data.bpm,tuning:data.tuning}
}

export function createPrograms({area,make,button,get,blocked,commit,storage=()=>globalThis.localStorage}){
 const memory=Array(programCount).fill(null)
 const panel=make(area,'details','yMore yPrograms')
 make(panel,'summary','','Programs · P1–P8')
 const options=make(panel,'div','yBar')
 const bank=make(options,'div','yBank')
 bank.setAttribute('role','group');bank.setAttribute('aria-label','Yarns program storage')
 const scope=['Session','Browser'].map((name,i)=>button(bank,name,()=>selectStore(i)))
 scope[0].title='This page only. Session slots disappear on reload.'
 scope[1].title='Local browser storage on this site. Save explicitly to keep a program.'
 const slots=[],last=[0,0]
 for(let g=0;g<2;g++){
  const row=make(options,'div','yBank')
  row.setAttribute('role','group')
  row.setAttribute('aria-label','Program slots '+(4*g+1)+' to '+(4*g+4))
  for(let j=0;j<4;j++){
   const i=4*g+j,b=button(row,label(i),()=>selectSlot(i))
   b.setAttribute('aria-label','Select Yarns program '+label(i))
   slots.push(b)
  }
 }
 const actions=make(panel,'div','yBar')
 const load=button(actions,'Load',()=>request('load'))
 const save=button(actions,'Save',()=>request('save'))
 const confirm=button(actions,'Confirm',accept)
 const cancel=button(actions,'Cancel',cancelSelection)
 const status=make(actions,'output','yProgramStatus')
 status.setAttribute('role','status');status.setAttribute('aria-live','polite')
 const hint=make(panel,'div','yTip')
 let store=0,slot=0,pending=null,notice='',owner=null,busy=false
 const can=()=>active(get())&&!blocked()
 const location=()=>scope[store].textContent+' '+label(slot)
 const pressed=(b,v)=>b.setAttribute('aria-pressed',String(v))
 function read(){
  if(!store)return memory[slot]
  try{
   const raw=storage().getItem(path(slot))
   if(raw===null||typeof raw==='string')return raw
  }catch{}
  throw Error('Browser storage unavailable. Choose Session.')
 }
 function write(raw){
  if(!store){memory[slot]=raw;return}
  try{
   const target=storage()
   target.setItem(path(slot),raw)
   if(target.getItem(path(slot))!==raw)throw Error()
  }
  catch{throw Error('Browser save failed. Check available storage or choose Session.')}
 }
 function report(text){
  notice=text;paint()
 }
 function inspect(){
  pending=null
  try{
   const raw=read()
   report(location()+' · '+(raw===null?'Empty':describe(decodeProgram(raw))))
  }catch(e){report(location()+' · '+e.message)}
 }
 function selectStore(i){
  if(!can())return sync()
  store=i;slot=last[i];inspect()
 }
 function selectSlot(i){
  if(!can())return sync()
  slot=i;inspect()
 }
 function paint(){
  const selected=location()
  for(const [i,b] of scope.entries()){pressed(b,i===store);b.disabled=busy}
  for(const [i,b] of slots.entries()){pressed(b,i===slot);b.disabled=busy}
  load.disabled=save.disabled=busy||!!pending
  load.setAttribute('aria-label','Load '+selected+' into Yarns')
  save.setAttribute('aria-label','Save Yarns to '+selected)
  confirm.hidden=!pending
  confirm.disabled=!pending||busy
  cancel.setAttribute('aria-label','Cancel program selection')
  if(pending){
   confirm.textContent=(pending.action==='load'?'Load ':'Replace ')+label(slot)
   confirm.setAttribute('aria-label','Confirm '+(pending.action==='load'?'loading ':'replacing ')+selected)
  }
  const next=busy?'Finish recording, part selection or layout learning first.':notice||selected+' · Select a slot to inspect it.'
  if(status.textContent!==next)status.textContent=next
  hint.textContent=store?'Browser slots stay on this site until browser data is cleared. Loading stops the current performance.':
    'Session slots last until this page closes or reloads. All four parts, clock and tuning are included.'
 }
 function request(action){
  if(!can()||pending)return sync()
  try{
   const raw=read(),snapshot=encodeProgram(get())
   if(action==='load'){
    const program=decodeProgram(raw)
    pending={action,raw,snapshot,patch:get()}
    report('Load '+location()+' · '+describe(program)+'? Current program edits will be replaced.')
   }else if(raw!==null){
    pending={action,raw,snapshot,patch:get()}
    let previous
    try{previous=describe(decodeProgram(raw))}catch{previous='Unreadable program'}
    report('Replace '+location()+' · '+previous+'?')
   }else{
    write(snapshot)
    last[store]=slot
    report('Saved '+location()+' · '+describe(decodeProgram(snapshot)))
   }
   if(pending)cancel.focus?.()
  }catch(e){pending=null;report(e.message)}
 }
 function accept(){
  if(!pending||!can())return sync()
  const entry=pending
  pending=null
  try{
   // The active editor can change while a confirmation is displayed.
   // A second tab can also update the same browser slot.
   if(entry.patch!==get()||entry.snapshot!==encodeProgram(get())||entry.raw!==read())
    throw Error('The program changed. Select the slot again.')
   if(entry.action==='load'){
    const data=decodeProgram(entry.raw)
    commit(data)
    last[store]=slot
    report('Loaded '+location()+' · '+describe(data))
   }else{
    write(entry.snapshot)
    last[store]=slot
    report('Saved '+location()+' · '+describe(decodeProgram(entry.snapshot)))
   }
  }catch(e){report(e.message)}
  slots[slot].focus?.()
 }
 function cancelSelection(){
  pending=null;slot=last[store]
  report('Cancelled. '+location()+' selected.')
  slots[slot].focus?.()
 }
 function close(){
  panel.open=false;pending=null;notice='';store=0;slot=last[0];owner=null
 }
 function sync(){
  const p=get()
  if(!active(p)){close();return}
  if(owner&&owner!==p)close()
  owner=p
  const locked=!!blocked()
  if(locked){pending=null;notice=''}
  busy=locked;paint()
 }
 panel.ontoggle=()=>{
  if(!panel.open){pending=null;slot=last[store];notice=''}
  sync()
 }
 sync()
 return {sync,close}
}
