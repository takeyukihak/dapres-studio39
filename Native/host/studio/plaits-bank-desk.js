// A Plaits device owns a single flash page. The inspector follows the
// measured engine, while edits always target the selected panel slot.
import {readBank,demoBank,bankBytes} from './plaits-bank.js'

const titles={2:'FM bank 1',3:'FM bank 2',4:'FM bank 3',5:'Terrain',13:'Wavetable'}
const valid=p=>p?.id==='plaits'&&Object.hasOwn(titles,p.mode)
const blue='#0048bd',paper='#e1e1e1',red='#fe021e',yellow='#f5ed59',black='#111'
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
const two=n=>String(n).padStart(2,'0')
const percent=n=>Math.round(clamp(n)*100)+'%'
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const waveMix=z=>clamp(Math.min(z-2,5-z))
const nameAt=(a,k)=>{
 let s=''
 for(let i=0;i<10;i++){
  const c=a[k+i]&127
  s+=c>=32&&c<127?String.fromCharCode(c):' '
 }
 return s.trim()
}
function box(g,x,y,w,h,col){
 g.fillStyle=col;g.fillRect(x,y,w,h)
}
function circle(g,x,y,r,col){
 g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
}
function fmMap(g,patch,voice,levels){
 const step=levels?26:39
 g.textAlign='center';g.textBaseline='middle';g.font='bold 11px Grotesk, sans-serif'
 for(let i=0;i<32;i++){
  const x=i%8*20,y=(i>>3)*step+2,on=i===patch,held=i===voice&&!on
  if(on||held)box(g,x,y,19,step-1,on?yellow:red)
  else box(g,x,y,19,1,paper)
  g.fillStyle=on?black:paper
  g.fillText(two(i+1),x+9.5,y+step*.5)
 }
 if(!levels)return
 // Programmed output level, in packed operator order 6 through 1.
 for(let i=0;i<6;i++){
  const h=clamp(levels[i],0,99)*.32,x=3+26.6*i
  box(g,x,143-h,21,h,paper)
  box(g,x,144,21,1,paper)
  g.fillStyle=paper;g.fillText(String(6-i),x+10.5,153)
 }
}
function tableMap(g,page,x,y){
 // The factory fourth bank is a permutation of three 64-wave ROM banks.
 // The three other banks keep their regular order in either configuration.
 const xi=Math.round(x),yi=Math.round(y)
 const wave=k=>page?page[k]:(192+k)*101%192
 for(let i=0;i<64;i++){
  const x0=i%8*20+10,y0=(i>>3)*20+10,n=wave(i)
  const size=2+13*((n%64)+1)/64
  box(g,x0-size/2,y0-size/2,size,size,n>=192?red:paper)
 }
 const a=x*20+10,b=y*20+10
 box(g,xi*20,yi*20,20,20,yellow)
 circle(g,a,b,4,black);circle(g,a,b,2,paper)
 return wave(xi+yi*8)
}
function terrainBackdrop(page){
 const tile=document.createElement('canvas')
 tile.width=tile.height=320
 const g=tile.getContext('2d')
 if(!g)return null
 // A signed 64 by 64 halftone. Dot area tracks absolute displacement.
 if(page)for(let i=0;i<4096;i++){
  const n=(page[i]<<24)>>24
  const d=Math.round(5*Math.sqrt(Math.abs(n)/128)),gap=(5-d)>>1
  if(d)box(g,(i%64)*5+gap,(i>>6)*5+gap,d,d,n<0?black:paper)
 }
 return tile
}
function terrainMap(g,backdrop,row,offset){
 if(backdrop)g.drawImage(backdrop,0,0,160,160)
 if(!backdrop){
  for(let i=0;i<=8;i++){
   box(g,0,i*19.375+1,158,1,paper);box(g,i*19.375+1,0,1,158,paper)
  }
 }
 // The MI lookup reserves one neighbour at the top of each axis.
 const at=n=>(1+clamp(n,-1,1))*77.5+1.25
 if(!row){
  box(g,at(offset)-1,0,2,160,yellow)
  return
 }
 let x,y
 g.beginPath()
 for(let k=8;k<56;k+=2){
  x=at(row[k]);y=at(row[k+1])
  if(k===8)g.moveTo(x,y)
  else g.lineTo(x,y)
 }
 g.lineWidth=3;g.strokeStyle=yellow;g.stroke()
 circle(g,x,y,5,black);circle(g,x,y,3.5,yellow)
}

export function createBankDesk(root,get,change){
 root.classList.add('bank-desk')
 root.setAttribute('aria-label','Plaits user bank')
 root.innerHTML=`
 <div class="pb-shell">
  <div class="pb-face">
   <canvas class="pb-field" width="320" height="320" aria-hidden="true"></canvas>
   <div class="pb-type">
    <span class="pb-source"></span>
    <strong class="pb-value"></strong>
    <b class="pb-label"></b>
    <span class="pb-detail"></span>
   </div>
  </div>
  <div class="pb-options">
   <div class="pb-top"><b class="pb-slot"></b>
    <div class="pb-pair" role="group" aria-label="Bank source">
     <button type="button" data-bank="factory">Factory</button>
     <button type="button" data-bank="user">User</button>
    </div>
   </div>
   <div class="pb-line"><span class="pb-hint"></span>
    <button type="button" data-bank="focus">Use layer</button>
   </div>
   <div class="pb-line pb-turn">
    <span class="pb-turn-label"></span>
    <div class="pb-pair" role="group" aria-label="Bank transformation">
     <button type="button" data-bank="turn0"></button><button type="button" data-bank="turn1"></button>
     <button type="button" data-bank="turn2"></button><button type="button" data-bank="turn3"></button>
    </div>
   </div>
   <div class="pb-actions">
    <input type="file" hidden aria-label="Local bank file">
    <button type="button" data-bank="import">Open file</button>
    <button type="button" data-bank="example">Create example</button>
    <button type="button" data-bank="clear">Clear</button>
   </div>
   <div class="pb-status">
    <span role="status" aria-live="polite" class="pb-message"></span>
    <button type="button" data-bank="confirm" hidden></button>
    <button type="button" data-bank="cancel" hidden>Cancel</button>
   </div>
  </div>
 </div>`
 const find=s=>root.querySelector(s),field=find('.pb-field'),g=field.getContext('2d')
 const label=find('.pb-label'),detail=find('.pb-detail'),value=find('.pb-value'),source=find('.pb-source')
 const file=find('input[type=file]'),message=find('.pb-message'),status=find('.pb-status')
 const buttons=Object.fromEntries(Array.from(root.querySelectorAll('button[data-bank]'),b=>[b.dataset.bank,b]))
 const {user,factory,focus,example,clear,confirm,cancel}=buttons
 const turns=[0,1,2,3].map(i=>buttons['turn'+i])
 const row=new Float32Array(56)
 let owner=null,slot=-1,lastPage=null,measured=false,notice='',task=null,chooser=null
 let cache=null,bitmap=null
 function bytes(page,turn){
  if(cache?.hex!==page.hex||cache.turn!==turn||cache.slot!==page.slot){
   const data=bankBytes({...page,turn},false)
   // bankBytes ends in a transport range. UserData::Save replaces that
   // range on the playback copy, including FM name 32 and the final pixels.
   data[4094]=0x55
   data[4095]=0x20+page.slot
   cache={hex:page.hex,turn,slot:page.slot,bytes:data}
   bitmap=null
  }
  return cache.bytes
 }
 function paint(p){
  const active=measured&&Object.hasOwn(titles,row[0])?row[0]:p.mode
  const live=measured&&row[0]===active,page=p.userBank
  const installed=live?row[1]===active:page?.enabled&&page.slot===active
  const turn=live?clamp(row[7]|0,0,3):p.original?0:page?.turn
  const data=installed&&page?.slot===active?bytes(page,turn):null
  const model=live&&active!==p.mode?'CV · '+titles[active]:live?'Live':measured?'CV · Model '+two(row[0]+1):'Panel'
  text(source,model+' / '+(installed?'User':'Factory'))
  const [a,b,c]=p.v
  if(g){g.setTransform(2,0,0,2,0,0);box(g,0,0,160,160,blue)}
  if(active<=4){
   // In Trigger mode the selected program can lead the voice by one strike.
   const patch=live?clamp(row[2]|0,0,31):clamp(Math.floor(a*1.02*32),0,31)
   const voice=live?row[6]|0:-1
   const offset=patch*128,meta=live&&row[5]>=1&&row[5]<=32
   const alg=meta?row[5]|0:data?(data[offset+110]&31)+1:0
   const name=meta?nameAt(row,14):data?nameAt(data,offset+118):''
   const levels=meta?row.subarray(8,14):data?Array.from({length:6},(_,i)=>Math.min(99,data[offset+i*17+14]&127)):null
   if(g)fmMap(g,patch,voice,levels)
   const next=live&&voice!==patch
   text(value,two(patch+1))
   text(label,(next?'Next · ':'')+(name||'Patch '+two(patch+1)))
   text(detail,[next?(voice<0?'Awaiting trigger':'Voice '+two(voice+1)):null,alg?'Alg. '+two(alg)+' · Op. levels':'32 patches'].filter(Boolean).join(' / '))
  }else if(active===5){
   const z=live?row[2]:Math.min(1,a*1.05)*(installed?7.9999:6.9999)
   const offset=live?row[3]:1.9*c-1
   if(g){
    if(data&&!bitmap)bitmap=terrainBackdrop(data)
    terrainMap(g,data?bitmap:null,live?row:null,offset)
   }
   text(value,installed?percent(z-7):z.toFixed(2))
   text(label,installed?'User mix':'Terrain Z')
   text(detail,'Offset '+offset.toFixed(2)+(live?' / 24 points':' / Centre line'))
  }else{
   const x=clamp(live?row[2]:6.9999*b,0,7),y=clamp(live?row[3]:6.9999*c,0,7)
   const z=live?row[4]:6.9999*a
   const wave=g?tableMap(g,data,x,y):null
   text(value,percent(waveMix(z)))
   text(label,(installed?'User':'Fourth')+' layer')
   text(detail,'X '+x.toFixed(2)+'   Y '+y.toFixed(2)+(wave===null?'':' / Nearest '+wave))
  }
 }
 function snapshot(p){
  return {p,mode:p.mode,page:p.userBank,hex:p.userBank?.hex,connected:root.isConnected}
 }
 function same(s,p){
  return s&&valid(p)&&p===s.p&&s.mode===p.mode&&s.page===p.userBank&&s.hex===p.userBank?.hex&&(!s.connected||root.isConnected)
 }
 function stop(){
  chooser=task=null;notice=''
 }
 function commit(p,edit){
  stop();measured=false
  edit(p);change();sync()
 }
 function replace(p,next){
  if(!p.userBank){commit(p,q=>q.userBank=next);return}
  task={...snapshot(p),next}
  sync();confirm.focus()
 }
 function sync(){
  const p=get()
  root.hidden=!valid(p)
  if(root.hidden){owner=lastPage=cache=bitmap=null;slot=-1;measured=false;stop();return}
  const page=p.userBank,m=p.mode,inSlot=page?.slot===m,isFM=m<=4
  if(p!==owner||m!==slot||page!==lastPage){
   measured=false;stop();cache=bitmap=null
   owner=p;slot=m;lastPage=page
  }
  if(task&&!same(task,p))stop()
  const current=!!(inSlot&&page.enabled),busy=!!task,question=busy&&!task.reading
  text(find('.pb-slot'),titles[m])
  text(find('.pb-hint'),isFM?'Patch selects one of 32 voices.':m===5?'Raise Terrain to reach the user surface.':'Centre Table bank to hear the user map.')
  factory.setAttribute('aria-pressed',String(!current));user.setAttribute('aria-pressed',String(current))
  factory.disabled=busy||!current;user.disabled=busy||current||!inSlot
  focus.hidden=isFM||!current;focus.disabled=busy
  focus.title=m===5?'Set Terrain to 100%':'Set Table bank to 50%'
  file.accept=isFM?'.bin,.raw,.syx':'.bin,.raw'
  buttons.import.disabled=example.disabled=busy
  clear.disabled=!page||busy
  clear.title=page?'Clear the page stored for '+titles[page.slot]:'No stored page'
  find('.pb-turn').hidden=!inSlot
  text(find('.pb-turn-label'),(isFM?'Shift':'Rotate')+(p.original?' · Off':''))
  turns.forEach((b,i)=>{
   text(b,isFM?(i?'+'+8*i:'0'):90*i+'°')
   b.disabled=busy||!current||!!p.original
   b.setAttribute('aria-pressed',String((p.original?0:page?.turn)===i))
  })
  confirm.hidden=!question;cancel.hidden=!busy
  const format=isFM?'4 KiB .bin / .raw · 4104 B .syx':'4 KiB .bin / .raw'
  const stored=page?'Stored · '+titles[page.slot]:'One page'
  text(confirm,task?.next?'Replace':'Clear')
  text(message,question?(task.next?'Replace '+titles[page.slot]+' with '+titles[m]+'?':'Clear the stored '+titles[page.slot]+' page?'):busy?'Reading file…':notice||stored+' / '+format)
  status.classList.toggle('pb-asking',question)
  paint(p)
 }
 function choose(){
  const p=get()
  if(task||!valid(p))return
  chooser=snapshot(p);file.value='';file.click()
 }
 file.oncancel=()=>{chooser=null}
 file.onchange=async()=>{
  const pick=chooser,f=file.files?.[0],p=get()
  chooser=null
  if(!f||task||!same(pick,p))return
  const read=task={...pick,reading:true}
  notice='';sync()
  let next
  try{
   const ext=/\.(bin|raw|syx)$/i.exec(f.name)?.[1]?.toLowerCase()
   if(!ext||ext==='syx'&&p.mode>4)throw Error('Choose '+(p.mode<=4?'.bin, .raw or .syx.':'.bin or .raw.'))
   const size=ext==='syx'?4104:4096
   if(f.size!==size)throw Error('Expected '+size+' bytes for .'+ext+'.')
   const bytes=new Uint8Array(await f.arrayBuffer())
   if(task!==read||!same(read,get()))return
   next=readBank(bytes,p.mode,ext)
  }catch(e){
   if(task!==read||!same(read,get()))return
   task=null;notice=e.name==='Error'?e.message:'Cannot read this file.';sync();return
  }
  task=null;replace(p,next)
 }
 buttons.import.onclick=choose
 example.onclick=()=>{const p=get();if(valid(p)&&!task)replace(p,demoBank(p.mode))}
 clear.onclick=()=>{const p=get();if(valid(p)&&p.userBank&&!task)replace(p,null)}
 cancel.onclick=()=>{stop();sync();buttons.import.focus()}
 confirm.onclick=()=>{
  const p=get(),t=task
  if(!same(t,p)||t.reading){stop();sync();return}
  commit(p,q=>{if(t.next)q.userBank=t.next;else delete q.userBank})
  buttons.import.focus()
 }
 function currentEdit(edit){
  const p=get()
  if(!task&&valid(p)&&p.userBank?.slot===p.mode)commit(p,edit)
 }
 factory.onclick=()=>currentEdit(p=>{p.userBank={...p.userBank,enabled:false}})
 user.onclick=()=>currentEdit(p=>{p.userBank={...p.userBank,enabled:true}})
 turns.forEach((b,i)=>b.onclick=()=>currentEdit(p=>{
  if(p.userBank.enabled&&!p.original)p.userBank={...p.userBank,turn:i}
 }))
 focus.onclick=()=>currentEdit(p=>{if(p.userBank.enabled&&p.mode>=5)p.v[0]=p.mode===5?1:.5})
 function live(data){
  const p=get()
  if(!valid(p))return
  if(owner!==p||slot!==p.mode||lastPage!==p.userBank)sync()
  measured=data?.length===56&&Number.isInteger(data[0])&&data[0]>=0&&data[0]<24&&data.every(Number.isFinite)
  if(measured)row.set(data)
  paint(p)
 }
 sync()
 return {sync,live}
}
