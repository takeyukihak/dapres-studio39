// D’APRÈS / Grids. Options::pack, unpack and the factory counter after
// Émilie Gillet's pattern_generator.{h,cc}. GPL-3.0-or-later.
const hex=v=>v.toString(16).toUpperCase().padStart(2,'0')
const previous=new WeakMap()
const expanded=new WeakSet()
function canUndo(p){
 const rec=previous.get(p)
 return !!rec&&rec[2]===gridOptionByte(p)&&rec[3]===p.extras[15]
}
export function gridOptionByte(p){
 const e=p.extras
 return e[11]|(!e[10]<<3)|(!e[14]<<4)|(e[9]<<5)|(!p.mode<<6)|(!e[8]<<7)
}
export function gridCounter(p){
 // Zero in the reserved Studio 25 slot keeps the old host policy.
 // Values 1..256 encode the runtime uint8_t as 1+counter.
 return p.extras[15]?p.extras[15]-1:5
}
export function gridCode(p){
 return hex(gridOptionByte(p))+' '+hex((gridCounter(p)-1)&255)
}
export function gridSaveCounter(p){
 if(p.extras[15])p.extras[15]=1+Math.min(5,(gridCounter(p)+1)&255)
}
function unpack(p,word,counter){
 const e=p.extras
 e[11]=Math.min(2,word&7)
 e[10]=+!(word&8);e[14]=+!(word&16);e[9]=(word>>5)&1
 p.mode=+!(word&64);e[8]=+!(word&128);e[15]=counter
}
export function gridReadCode(p,value){
 if(typeof value!=='string'||!/^\s*[\da-f]{2}\s*[\da-f]{2}\s*$/i.test(value))return false
 const word=Number.parseInt(value.replace(/\s/g,''),16)
 const old=[gridOptionByte(p),p.extras[15]]
 unpack(p,word>>8,1+((word+1)&255))
 previous.set(p,[...old,gridOptionByte(p),p.extras[15]])
 return true
}
export function gridMemoryDesk(root,p,commit,editing=()=>false){
 const doc=root.ownerDocument||document
 function make(el,t,msg){
  const x=doc.createElement(t)
  if(msg)x.textContent=msg
  el.append(x);return x
 }
 const box=make(root,'section')
 box.className='frame-desk grid-memory'
 box.setAttribute('aria-label','Grids reset and virtual settings bytes')
 Object.assign(box.style,{width:'100%',gridColumn:'1 / -1',boxSizing:'border-box'})
 const title=make(box,'strong','External RESET')
 const status=make(box,'output')
 status.setAttribute('aria-live','polite')
 status.style.flex='1 0 100%'
 const add=(root,name,fn)=>{
  const btn=make(root,'button',name)
  btn.type='button';btn.onclick=()=>{
   if(editing()){sync();return}
   if(fn()===false)return
   dirty=false;error.textContent='';sync();commit()
  }
  return btn
 }
 const profile=add(box,'Early · retrigger',()=>{previous.delete(p);p.extras[15]=1})
 const standard=add(box,'Standard · rewind',()=>{previous.delete(p);p.extras[15]=0})
 const details=make(box,'details')
 details.style.flex='1 0 100%'
 details.open=expanded.has(p)
 details.ontoggle=()=>{if(details.open)expanded.add(p);else expanded.delete(p)}
 make(details,'summary','Virtual settings bytes')
 make(details,'p','The first byte sets six options. The second gains one on load, so FF starts at zero. Exit Tap settings to advance the counter. Cables stay connected.')
 const editor=make(details,'div');editor.className='frame-desk'
 const code=make(editor,'input')
 code.type='text';code.maxLength=5;code.spellcheck=false;code.autocomplete='off'
 code.setAttribute('aria-label','Options and counter, two hexadecimal bytes')
 Object.assign(code.style,{width:'7em',fontVariantNumeric:'tabular-nums',fontSize:'inherit'})
 let dirty=false
 code.oninput=()=>{dirty=true;error.textContent=''}
 code.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();apply.onclick()}}
 const apply=add(editor,'Apply bytes',()=>{
  if(!gridReadCode(p,code.value)){
   error.textContent='Enter two hex bytes, for example D9 FF.'
   return false
  }
 })
 const undo=add(editor,'Undo bytes',()=>{
  if(!canUndo(p))return false
  unpack(p,...previous.get(p));previous.delete(p)
 })
 const error=make(editor,'span');error.setAttribute('role','status')
 function sync(){
  const count=gridCounter(p),active=!!p.extras[15],locked=!!editing()
  const word=gridCode(p)
  profile.disabled=standard.disabled=apply.disabled=code.disabled=locked
  undo.disabled=locked||!canUndo(p)
  profile.setAttribute('aria-pressed',String(active&&count<5))
  standard.setAttribute('aria-pressed',String(!active||count>=5))
  if(!dirty)code.value=word
  status.textContent=locked?'Exit Tap settings to edit the counter.':
   !active?'Rewind only. Early mode also evaluates step 1. MIDI Start only rewinds.':
   'Counter '+count+' · '+(count<5?'Rewind and evaluate. ':'Rewind only. ')+'Code '+word
  title.textContent=active?'External RESET · firmware':'External RESET'
  code.title='Recreates the current options and counter. This is a virtual EEPROM.'
 }
 sync()
 return sync
}
