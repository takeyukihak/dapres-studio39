// Browser-local sample banks. No microphone, network call or automatic writes.
const key=i=>'dapres.clouds.memory.1.'+i
const allowed=n=>n===118812||n===130852
function check(bytes){
 let i=0,n=1
 for(const v of bytes){n=(n+v)%65521;i=(i+n)%65521}
 return (i*65536+n)>>>0
}
export function encodeBank(data,quality,mode){
 if(!(data instanceof Uint8Array)||!allowed(data.length))throw Error('No buffer to save')
 let raw=''
 for(let i=0;i<data.length;i+=4096)raw+=String.fromCharCode(...data.subarray(i,i+4096))
 return JSON.stringify({format:1,stamp:Date.now(),mode,quality,size:data.length,check:check(data),bytes:btoa(raw)})
}
export function decodeBank(src){
 const row=JSON.parse(src)
 if(row?.format!==1||!allowed(row.size)||typeof row.bytes!=='string'||row.bytes.length>180000||
  ![0,1,2,3].includes(row.quality)||![0,1,2,3].includes(row.mode))throw Error('Unknown buffer format')
 const bytes=Uint8Array.from(atob(row.bytes),s=>s.charCodeAt(0))
 if(bytes.length!==row.size||check(bytes)!==row.check)throw Error('Damaged buffer')
 return {...row,bytes}
}
export function cloudMemory({get,post,ready,running,apply}){
 const $=id=>document.getElementById(id)
 const dialog=$('sampleBank'),slots=$('bankSlots'),note=$('bankNote')
 let serial=0,pending=null,armed=-1,pick=null
 const modes=['Grains','Stretch','Loop delay','Spectral']
 const formats=['16-bit stereo','16-bit mono','8-bit stereo','8-bit mono']
 function render(){
  const p=get()
  if(p?.id!=='clouds')return
  slots.replaceChildren()
  for(let i=0;i<4;i++){
   const item=document.createElement('div')
   item.innerHTML='<b>0'+(i+1)+'</b><span></span><button></button><button>Load</button>'
   const [,label,write,load]=item.children
   let bank=null,occupied=false,value
   label.textContent='Empty'
   try{
    value=localStorage.getItem(key(i))
    occupied=value!=null
    if(occupied){
     bank=decodeBank(value)
     label.textContent=modes[bank.mode]+'   /   '+formats[bank.quality]
     const date=document.createElement('small')
     date.textContent=new Date(bank.stamp).toLocaleString('en-GB')
     label.append(date)
    }
   }catch{label.textContent='Unavailable'}
   write.textContent=armed===i?'Replace':'Write'
   write.disabled=value===undefined||!!pending||!ready()||p.extras[5]===1
   load.disabled=!!pending||!bank
   for(const [b,title] of [[write,write.textContent],[load,'Load']])b.setAttribute('aria-label',title+' memory '+(i+1))
   write.onclick=()=>{
    if(occupied&&armed!==i){
     armed=i;render();note.textContent='Select Replace to overwrite memory 0'+(i+1)+'.';return
    }
    send('save',i,null,null,value)
   }
   load.onclick=()=>send('load',i,bank.bytes,bank.mode)
   if(pick?.target===p&&pick.index===i){
    item.style.outline='2px solid currentColor'
    const button=pick.action==='save'?write:load
    button.setAttribute('aria-current','true')
   }
   slots.append(item)
  }
 }
 async function send(action,index,bytes,player,expected){
  if(pending)return
  const id=++serial
  armed=-1;pending={id,index,action,target:get(),expected}
  note.textContent=action==='save'?'Writing…':'Restoring…';render()
  if(!ready()&&action==='load')await running()
  if(id!==pending?.id)return
  if(get()!==pending.target){pending=null;return}
  if(!ready()){pending=null;render();note.textContent='Play the instrument first.';return}
  post({bank:{id,action,bytes,player}})
 }
 function handle(reply){
  if(reply.id!==pending?.id)return
  const {index,action,target,expected}=pending
  pending=null
  const p=get()
  if(p?.id!=='clouds'||target!==p)return
  const number='0'+(index+1)
  try{
   if(!reply.ok)throw Error(action==='save'?'Play a live buffer before writing.':'The processor rejected this memory.')
   if(action==='save'){
    if(localStorage.getItem(key(index))!==expected)throw Error('Memory changed. Review the current slot before writing.')
    localStorage.setItem(key(index),encodeBank(reply.bytes,reply.quality,reply.mode))
    note.textContent='Memory '+number+' saved on this device.'
   }else{
    p.mode=reply.mode;p.extras[0]=reply.quality;p.extras[5]=reply.model;p.freeze=true
    apply();note.textContent='Memory '+number+' loaded · '+modes[p.mode]+'. Freeze is on.'
   }
   if(pick?.target===p&&pick.index===index&&pick.action===action){
    pick.done?.();pick=null
   }
  }catch(e){note.textContent=e.name==='Error'?e.message:'Browser storage unavailable. Nothing saved.'}
  render()
 }
 function panel(target,index,action,done){
  if(target!==get()||target?.id!=='clouds'||pending||dialog.open||
   !Number.isInteger(index)||index<0||index>3||!['save','load'].includes(action))return false
  pick={target,index,action,done}
  open()
  const item=slots.children[index]
  const button=item.children[action==='save'?2:3]
  const title=action==='save'?'Write':'Load'
  note.textContent=title+' memory 0'+(index+1)+' · '+(button.disabled?
   (action==='save'?'Play a firmware response before writing.':'No readable buffer in this slot.'):
   action==='save'?'Confirm Write below to store audio in this browser.':'Confirm Load below to replace the live buffer.')
  if(!button.disabled)button.focus?.()
  return true
 }
 function open(){
  armed=-1;render();dialog.showModal()
  note.textContent=get().extras[5]===1?'Select a firmware path to write. Loading selects firmware.':ready()?'Write stores audio in this browser. Load replaces the active buffer.':'Play once before writing. Load restores a frozen buffer.'
 }
 $('memoryOpen').onclick=()=>{pick=null;open()}
 $('bankClose').onclick=()=>dialog.close()
 dialog.onclose=()=>{armed=-1;pick=null}
 return {handle,panel,reset(){pick=null;pending=null;armed=-1;if(dialog.open)dialog.close()}}
}
