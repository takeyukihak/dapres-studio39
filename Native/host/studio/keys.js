// Piano input shared by the Studio instruments. Keyboard and MIDI origins
// remain independent so releasing one source cannot mute a held unison.
const layout='Z S X D C V G B H N J M Q 2 W 3 E R 5 T 6 Y 7 U I'.split(' ')
const codes=layout.map(k=>(/\d/.test(k)?'Digit':'Key')+k)
const pitches='C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ')
const name=n=>pitches[n%12]+(Math.floor(n/12)-1)
export function createKeys(parent,{noteOn,noteOff,midiData,midiLost,midiBlur}){
 const ctl=new AbortController()
 const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:ctl.signal})
 const make=(el,tag,cls,label)=>{
  const node=document.createElement(tag)
  node.className=cls
  if(label)node.textContent=label
  if(tag==='button')node.type='button'
  el.append(node)
  return node
 }
 const box=make(parent,'section','dk')
 box.setAttribute('aria-label','Performance keyboard')
 const bar=make(box,'div','dk-bar')
 const toggle=make(bar,'button','dk-toggle','Keyboard')
 const hint=make(bar,'span','dk-hint','Z–M  /  Q–I')
 const status=make(bar,'span','dk-status')
 const oct=make(bar,'div','dk-oct')
 const minus=make(oct,'button','','−'),range=make(oct,'span',''),plus=make(oct,'button','','+')
 minus.setAttribute('aria-label','One octave down')
 plus.setAttribute('aria-label','One octave up')
 const midi=make(bar,'button','dk-midi','MIDI in')
 midi.hidden=typeof navigator.requestMIDIAccess!=='function'
 const info=make(box,'div','dk-info')
 info.hidden=true
 info.setAttribute('role','status')
 const keys=make(box,'div','dk-keys')
 keys.hidden=true
 toggle.setAttribute('aria-expanded','false')
 const held=new Map(),pointers=new Set(),buttons=[]
 const narrow=matchMedia('(max-width: 640px)')
 let base=48,closed=false,access=null
 function paint(){
  let last=null
  const active=new Set()
  for(const v of held.values()){active.add(v.n);last=v}
  for(const [i,button] of buttons.entries()){
   const pressed=active.has(i+base)
   if(pressed!==button.classList.contains('dk-hit')){
    button.classList.toggle('dk-hit',pressed)
    button.setAttribute('aria-pressed',String(pressed))
   }
  }
  status.textContent=last?name(last.n):''
  status.title=last?'Velocity '+Math.round(last.v*127):''
 }
 function stop(id){
  const old=held.get(id)
  if(!old)return
  held.delete(id)
  if(!Array.from(held.values()).some(x=>x.n===old.n))noteOff(old.n)
  paint()
 }
 function play(id,n,v){
  const old=held.get(id)
  if(old?.n===n)return
  held.delete(id)
  held.set(id,{n,v})
  noteOn(n,v)
  if(old&&!Array.from(held.values()).some(x=>x.n===old.n))noteOff(old.n)
  paint()
 }
 function release(prefix){
  for(const id of Array.from(held.keys()))if(id.startsWith(prefix))stop(id)
 }
 function reset(){
  midiBlur?.()
  pointers.clear()
  release('')
 }
 function draw(){
  release('key:');release('pad:');release('at:')
  pointers.clear()
  const count=narrow.matches?13:25
  keys.replaceChildren()
  buttons.length=0
  minus.disabled=base<=36
  plus.disabled=base>=60
  range.textContent=name(base)+'–'+name(base+count-1)
  let white=0
  for(let i=0;i<count;i++){
   const pitch=base+i,sharp=pitches[pitch%12].length>1
   const b=make(keys,'button','dk-key'+(sharp?' dk-sharp':''))
   b.dataset.pitch=pitch
   b.style.setProperty('--x',white)
   if(!sharp)white++
   b.setAttribute('aria-label',name(pitch)+' · '+layout[i])
   b.setAttribute('aria-pressed','false')
   b.setAttribute('aria-keyshortcuts',layout[i])
   if(!(pitch%12))make(b,'b','dk-c',name(pitch))
   make(b,'span','dk-code',layout[i])
   buttons.push(b)
  }
  keys.style.setProperty('--count',white)
  paint()
 }
 listen(minus,'click',()=>{if(base>36){base-=12;draw()}})
 listen(plus,'click',()=>{if(base<60){base+=12;draw()}})
 listen(narrow,'change',draw)
 listen(toggle,'click',()=>{
  keys.hidden=!keys.hidden
  toggle.setAttribute('aria-expanded',String(!keys.hidden))
  if(keys.hidden){pointers.clear();release('pad:');release('at:')}
 })
 function tap(e){
  const id='pad:'+e.pointerId
  const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('.dk-key')
  if(!b||!keys.contains(b)){stop(id);return}
  const rect=b.getBoundingClientRect()
  play(id,+b.dataset.pitch,.48+.52*Math.min(1,Math.max(0,(e.clientY-rect.top)/rect.height)))
 }
 listen(keys,'pointerdown',e=>{
  if(e.button!==0)return
  e.preventDefault()
  keys.setPointerCapture(e.pointerId)
  pointers.add(e.pointerId)
  tap(e)
 })
 listen(keys,'pointermove',e=>{if(pointers.has(e.pointerId))tap(e)})
 for(const event of ['pointerup','pointercancel','lostpointercapture']){
  listen(keys,event,e=>{pointers.delete(e.pointerId);stop('pad:'+e.pointerId)})
 }
 listen(keys,'contextmenu',e=>e.preventDefault())
 // Keyboard activation by an assistive technology may have no pointer events.
 listen(keys,'click',e=>{
  const b=e.target.closest('.dk-key')
  if(!b||e.detail!==0)return
  const id='at:'+b.dataset.pitch
  play(id,+b.dataset.pitch,.8)
  setTimeout(()=>stop(id),220)
 })
 function unavailable(){return closed||document.hidden||!!document.querySelector('dialog[open]')}
 listen(window,'keydown',e=>{
  if(e.defaultPrevented||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.isComposing||unavailable())return
  const el=e.composedPath()[0]
  if(el.isContentEditable||el.closest?.('select,input,textarea,[role="textbox"],[role="slider"],[role="dialog"]'))return
  const i=codes.indexOf(e.code)
  if(i<0)return
  e.preventDefault()
  play('key:'+e.code,base+i,.8)
 })
 listen(window,'keyup',e=>stop('key:'+e.code))
 listen(window,'blur',reset)
 listen(window,'pagehide',reset)
 listen(document,'visibilitychange',()=>{if(document.hidden)reset()})
 listen(document,'focusin',e=>{if(e.target.closest?.('dialog,[role="dialog"]'))reset()})
 const ports=new Map()
 function disconnect(input){
  const handler=ports.get(input)
  if(!handler)return
  input.removeEventListener('midimessage',handler)
  ports.delete(input);midiLost?.(input.id)
  release('midi:'+input.id+'|')
 }
 function refreshMidi(){
  if(!access)return
  const current=new Set(Array.from(access.inputs.values()).filter(p=>p.state!=='disconnected'))
  for(const input of ports.keys())if(!current.has(input))disconnect(input)
  for(const input of current){
   if(ports.has(input))continue
   const handler=({data,timeStamp})=>{
    if(midiData&&data?.length&&midiData(input.id,data,timeStamp,!unavailable()&&document.hasFocus()))return
    if(!data||data.length!==3)return
    const [status,n,v]=data,type=status&240,prefix='midi:'+input.id+'|'+(status&15)+':'
    if(type===176&&(n===120||n===123))release(prefix)
    if(type===128||type===144&&!v)stop(prefix+n)
    if(type===144&&v&&!unavailable()&&document.hasFocus())play(prefix+n,n,v/127)
   }
   ports.set(input,handler)
   input.addEventListener('midimessage',handler)
  }
  info.textContent=current.size?'MIDI input · '+Array.from(current,p=>p.name||'Device').join(' / '):'MIDI enabled · Connect a keyboard.'
  info.hidden=false
 }
 function disconnectMidi(){
  access?.removeEventListener('statechange',refreshMidi)
  for(const input of ports.keys())disconnect(input)
  access=null
  info.hidden=true
  midi.textContent='MIDI in'
  midi.setAttribute('aria-pressed','false')
 }
 midi.setAttribute('aria-pressed','false')
 listen(midi,'click',async()=>{
  if(access){disconnectMidi();return}
  midi.disabled=true
  try{
   const input=await navigator.requestMIDIAccess({sysex:false})
   if(closed)return
   access=input
   midi.textContent='MIDI on'
   midi.setAttribute('aria-pressed','true')
   access.addEventListener('statechange',refreshMidi)
   refreshMidi()
  }catch{
   disconnectMidi()
   info.textContent='MIDI unavailable. Check browser permissions and try again.'
   info.hidden=false
  }finally{midi.disabled=false}
 })
 draw()
 return {reset,destroy(){closed=true;reset();disconnectMidi();ctl.abort();box.remove()}}
}
