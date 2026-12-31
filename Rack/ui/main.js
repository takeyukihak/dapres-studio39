// SPDX-License-Identifier: AGPL-3.0-only
import {$,el,select,options,button,fader} from './parts.js'
import {makeTile,percent} from './tile.js'
import {connections,colour} from './wires.js'
import {layout} from './layout.js'
import {settings} from './settings.js'
import {modeChoices} from '../web/studio/catalog.js'
import {renderPanels} from '../web/studio/rack-panels.js'
import {patchPorts} from '../web/studio/rack-ports.js'
import {rows,pad,makeNode,startRack,wire,port,name,readRack,limits,validEdges} from '../web/studio/rack-state.js'
import {detach} from '../web/studio/rack-rear.js'
import {tapYarns} from '../web/studio/yarns-tap.js'
import {gridPress} from '../web/studio/grid-button.js'
import {setFrameDisplay} from '../web/studio/frames-animation.js'
import displayWasm from '../web/studio/frames.wasm'

setFrameDisplay(displayWasm)
if(!window.structuredClone)window.structuredClone=v=>v==null?v:JSON.parse(JSON.stringify(v))
if(!Object.hasOwn)Object.hasOwn=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key)
for(const type of [String,Array])if(!type.prototype.at)Object.defineProperty(type.prototype,'at',{
 value:function(index){const i=Math.trunc(index)||0;return this[i<0?this.length+i:i]}
})
let rack,plates,tiles=[],packet,picked,last='',past=[],future=[],group,stamp,modalFocus
const node=key=>rack.nodes.find(n=>n.key===key)
const title=n=>pad(rack.nodes.indexOf(n)+1)+' '+rows.get(n.p.id)[1]
const choices=()=>rack.nodes.map(n=>[n.key,title(n)])
const status=text=>{$('status').textContent=text;$('status').title=text}
const pressed=(id,v)=>$(id).setAttribute('aria-pressed',!!v)
const describe=({key,dir,id})=>{
 const n=node(key)
 return n?title(n)+' · '+(port(n,dir,id)?.label||id):''
}
const route=e=>describe({key:e.from,dir:'out',id:e.out})+'   →   '+describe({key:e.to,dir:'in',id:e.input})
const wires=connections({rack:()=>rack,values:()=>packet?.values,active:()=>picked,select:pick,link,status,describe})
const surface=layout({rack:()=>rack,commit,draw:wires.draw,focus,invalidate})
const viewport=$('viewport')
let visible=new Set(),dirty=true,requested=0
const sizes=new WeakMap()
// Only a change in geometry needs layout reads. Keep the nodes and jacks
// mounted so scrolling, keyboard focus and cross-screen patching still work.
function invalidate(){
 dirty=true
 if(!requested&&!document.hidden)requested=requestAnimationFrame(()=>{
  requested=0
  if(!dirty||!rack||document.hidden)return
  const previous=visible,entered=new Set()
  for(const box of inView())if(!previous.has(box))entered.add(box)
  if(entered.size)paintPanels(packet,entered)
  wires.meter(packet?.values)
 })
}
function inView(){
 if(!dirty)return visible
 const r=viewport.getBoundingClientRect()
 const right=r.left+viewport.clientWidth,bottom=r.top+viewport.clientHeight
 const intersects=element=>{
  const b=element.getBoundingClientRect()
  return b.width>0&&b.height>0&&b.left<right&&b.right>r.left&&b.top<bottom&&b.bottom>r.top
 }
 visible=new Set()
 for(const box of surface.boxes().values()){
  if(!intersects(box))continue
  if(rack.view==='imprint'){
   const canvas=box.querySelector('.ink canvas')
   if(!intersects(canvas))continue
   sizes.set(box,{w:canvas.clientWidth,h:canvas.clientHeight})
  }
  visible.add(box)
 }
 wires.clip()
 dirty=false
 return visible
}
function paintPanels(f,boxes){
 if(f?.lamps)plates.light(f.lamps,boxes)
 for(const t of tiles)if(boxes.has(t.box))t.paint(f,sizes.get(t.box))
}
viewport.addEventListener('scroll',invalidate,{passive:true})
new ResizeObserver(invalidate).observe(viewport)
document.addEventListener('visibilitychange',()=>{
 dirty=true
 if(!document.hidden)meters(packet)
})
const content=$('content')
function send(action){
 window.studioPost(JSON.stringify(action?{...rack,actions:[action]}:rack))
}
function navigation(){
 $('undo').disabled=!past.length;$('redo').disabled=!future.length
}
function commit(type,action){
 const next=JSON.stringify(rack),now=performance.now()
 if(next!==last){
  if(last&&(!type||type!==group||now-stamp>480))past.push(last)
  if(past.length>64)past.shift()
  group=type;stamp=now;last=next;future.length=0
  navigation();send(action)
 }else if(action)send(action)
}
function step(from,to){
 if(!from.length)return
 const next=readRack(JSON.parse(from[from.length-1]))
 to.push(last);from.pop();load(next);send()
}
$('undo').onclick=()=>step(past,future)
$('redo').onclick=()=>step(future,past)
function load(state){
 close();wires.cancel()
 picked=null;group=null;packet=null
 rack={view:'hardware',active:state.nodes[0].key,midi:'auto',volume:.5,running:false,muted:false,sync:true,...state}
 if(!state.nodes.some(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)))delete rack.zoom
 build()
 last=JSON.stringify(rack)
 navigation()
 status('Drag a title to move. Connect an output to an input.')
}
function build(){
 plates?.cancel()
 const root=$('nodes'),hardware=rack.view==='hardware'
 tiles=[]
 const create=(parent,n,i)=>{
  const tile=makeTile(parent,n,i,hardware,changed)
  tiles.push(tile);return tile
 }
 if(hardware)plates=renderPanels(root,rack.nodes,patchPorts,changed,create)
 else{
  root.replaceChildren()
  const area=el(root,'div','','rack-panels')
  rack.nodes.forEach((n,i)=>create(area,n,i))
  plates={
   sync:key=>tiles.find(t=>t.box.dataset.rackNode===key)?.sync(),
   cancel(){},light(){},
   select:key=>tiles.forEach(t=>t.box.classList.toggle('rp-active',t.box.dataset.rackNode===key))
  }
 }
 surface.attach();toolbar();edit();meters(packet)
}
function toolbar(){
 for(const v of ['hardware','imprint'])pressed(v,rack.view===v)
 pressed('run',rack.running);pressed('mute',rack.muted);pressed('sync',rack.sync)
 $('run').textContent=rack.running?'Stop':'Play'
 $('run').title=rack.running?'Stop manual playback. The host and MIDI can still play.':'Play while the host is stopped.'
 options($('listen'),choices(),rack.listen)
 options($('midi'),[['auto','Auto'],['off','Off'],...choices()],rack.midi)
 $('volume').value=rack.volume*100
 $('volume').title=percent(rack.volume)
 $('count').textContent=rack.nodes.length+' / '+limits.modules+' modules   ·   '+rack.edges.length+' cables'
 for(const [key,box] of surface.boxes())box.classList.toggle('listening',key===rack.listen)
}
function focus(key){
 if(!picked&&key===rack.active)return
 rack.active=key;picked=null;edit();wires.draw()
}
function pick(id){
 picked=id;edit();wires.draw()
 if(id)status('Adjust the amount or remove this connection.')
}
function edit(){
 const bar=$('edit'),key=rack.active,n=node(key),p=n.p
 bar.replaceChildren();plates.select(key)
 const chosen=rack.edges.find(e=>e.id===picked)
 if(chosen){
  const text=route(chosen)
  el(bar,'b',text,'routeLabel').title=text
  if(chosen.out!=='din')amount(bar,chosen)
  button(bar,'Remove cable',()=>removeWire(chosen),'rm')
  button(bar,'Done',()=>pick(null));return
 }
 const group=el(bar,'div','','focus')
 select(group,'Selected module',choices(),key,k=>{focus(k);surface.reveal(k);commit('focus')})
 const modes=modeChoices(p.id,rows.get(p.id)[5]),split=p.id==='streams'&&p.extras[0]
 if(split)modes.unshift([-1,['','Split','Link I','Link II'][split]+' · Panel'])
 const m=select(bar,'Instrument mode',modes,split?-1:p.mode,v=>{
  if(+v<0)return
  p.mode=+v
  if(p.id==='stages')delete p.stages
  if(p.id==='streams')p.extras[0]=0
  changed(key,p,'mode')
 })
 m.id='mode';m.disabled=modes.length===1
 button(bar,'Strike',()=>send({strike:key}))
 button(bar,'Settings',()=>settings(open(title(n)),rack,n,changed,send,title))
 el(bar,'span','','sp')
 button(bar,'Duplicate',()=>insert(p.id,n)).disabled=rack.nodes.length>=limits.modules
 button(bar,'Remove',()=>remove(n),'rm').disabled=rack.nodes.length<2
}
function changed(key,p,action='panel'){
 if(typeof action!=='string')action='panel'
 let event
 if(action==='grid'||action.startsWith('grid-')){
  const value=gridPress(p,action==='grid'?'button':action.slice(5))
  event={key,gridButton:value};status(value.text)
 }else if(action==='yTap'&&p.yarns?.enabled){
  const value=tapYarns(p);status(value.text)
 }else if(action==='elementsDown'&&!packet?.playing){event={strike:key}}
 if(p.id==='stages'&&p.extras[0]!==1)detach(rack.nodes,key)
 const valid=validEdges(rack)
 if(valid.length!==rack.edges.length){
  status('Unavailable connections removed. Use Undo to restore.')
  rack.edges=valid;toolbar()
 }
 const prior=rack.active
 rack.active=key;picked=null
 plates.sync(key)
 if(prior!==key||!$('mode')||+$('mode').value!==p.mode||action==='mode')edit()
 if(rack.view==='imprint'&&!document.hidden){
  const box=surface.boxes().get(key)
  if(inView().has(box))tiles.find(t=>t.box===box)?.paint(packet,sizes.get(box))
 }
 wires.draw()
 const coarse=action==='mode'||action==='setting'
 commit(coarse?null:key+'/'+action,event)
}
function id(prefix,used){
 let i=1;while(used.includes(prefix+i))i++
 return prefix+i
}
function insert(type,copy){
 if(rack.nodes.length===limits.modules)return
 const key=id('n',rack.nodes.map(n=>n.key))
 const n=copy?{key,p:structuredClone(copy.p)}:makeNode(key,type)
 rack.nodes.push(n);rack.active=key;picked=null;packet=null
 close();wires.cancel();build();surface.reveal(key);commit()
 status(title(n)+' added. Listen selects the module sent to the host.')
}
function remove(n){
 if(rack.nodes.length<2)return
 const index=rack.nodes.indexOf(n)
 detach(rack.nodes,n.key)
 rack.nodes.splice(index,1)
 rack.active=rack.nodes[Math.min(index,rack.nodes.length-1)].key
 if(rack.listen===n.key)rack.listen=rack.active
 if(rack.midi===n.key)rack.midi='auto'
 rack.edges=rack.edges.filter(e=>e.from!==n.key&&e.to!==n.key)
 picked=null;packet=null;wires.cancel();build();commit()
 status('Module and attached cables removed. Undo restores both.')
}
function link(from,out,to,input){
 const edge=wire(id('w',rack.edges.map(e=>e.id)),from,out,to,input)
 const other=rack.edges.find(e=>e.from===from&&e.out===out&&e.to===to&&e.input===input)
 let message=''
 if(other){pick(other.id);message='Already connected. The existing cable is selected.'}
 else if(rack.edges.length>=limits.cables)message='All '+limits.cables+' cables are in use.'
 else if(validEdges({...rack,edges:[...rack.edges,edge]}).length===rack.edges.length)message='Unavailable connection. Use MIDI sockets only with MIDI, one source per input and no MIDI loops.'
 else{
  rack.edges.push(edge);packet=null;pick(edge.id);toolbar();commit()
  status(route(edge));return true
 }
 status(message);return false
}
function amount(root,e){
 const control=fader(root,'Cable amount',e.amount,-1,1,.01,value=>{
  e.amount=value;commit('amount'+e.id)
  if(root!==$('edit')&&picked===e.id)edit()
 },percent)
 control.i.ondblclick=()=>{control.i.value=1;control.i.oninput()}
}
function removeWire(e){
 rack.edges=rack.edges.filter(c=>c.id!==e.id)
 packet=null;pick(null);toolbar();commit();status('Cable removed.')
}
function open(heading){
 if($('overlay').hidden)modalFocus=document.activeElement
 $('heading').textContent=heading
 $('overlay').hidden=false
 content.replaceChildren();content.scrollTop=0
 $('close').focus();return content
}
function close(){
 if($('overlay').hidden)return
 $('overlay').hidden=true;content.replaceChildren();modalFocus?.focus();modalFocus=null
}
$('close').onclick=close
$('overlay').onclick=e=>{if(e.target===$('overlay'))close()}
$('add').onclick=()=>{
 const full=rack.nodes.length>=limits.modules
 const root=open(full?'All '+limits.modules+' slots are in use':'Add a module')
 const filter=el(root,'div','','filter')
 const q=el(filter,'input')
 q.type='search';q.placeholder='Find by instrument, model or role';q.setAttribute('aria-label','Find a module')
 const grid=el(root,'div','','collection')
 let i=0
 for(const [type,[,title,role]] of rows){
  const item=button(grid,'',()=>insert(type))
  item.disabled=full;item.dataset.id=type
  const model=type==='inflection'?'Score':name(type)
  el(item,'span',pad(++i));el(item,'b',title);el(item,'span',model)
  item.title=role;item.dataset.query=[title,model,role,type,pad(i)].join(' ').toLowerCase()
 }
 q.oninput=()=>{for(const item of grid.children)item.hidden=!item.dataset.query.includes(q.value.toLowerCase().trim())}
 q.onkeydown=e=>{if(e.key==='Enter')grid.querySelector('button:not([hidden])')?.click()}
 q.focus()
}
function cables(){
 const root=open('Cables')
 const tools=el(root,'div','','routeAdd')
 const src=select(tools,'From',choices(),rack.active,updateOut)
 const out=select(tools,'Output',[],null,()=>{})
 const dst=select(tools,'To',choices(),rack.listen,updateIn)
 const input=select(tools,'Input',[],null,()=>{})
 function ports(el,key,dir){
  const bank=patchPorts(node(key).p)[dir]
  options(el,bank.map(p=>[p.id,p.label+' · '+p.type]),bank[0]?.id)
 }
 function updateOut(){ports(out,src.value,'outputs')}
 function updateIn(){ports(input,dst.value,'inputs')}
 updateOut();updateIn()
 button(tools,'Connect',()=>{
  if(link(src.value,out.value,dst.value,input.value))cables()
  else feedback.textContent=$('status').textContent
 })
 const feedback=el(root,'p','Select an output above and an input below. Select a route to edit it on the rack.')
 for(const [i,e] of rack.edges.entries()){
  const row=el(root,'div','','route'+(picked===e.id?' selected':''))
  const b=button(row,route(e),()=>{close();pick(e.id);surface.reveal(e.to)})
  b.title=b.textContent
  const sw=el(b,'i','','swatch');b.prepend(sw);sw.style.background=colour(i)
  if(e.out!=='din')amount(row,e)
  el(row,'span',e.out==='din'?'MIDI':'—','v').dataset.wire=e.id
  button(row,'Remove',()=>{removeWire(e);cables()})
 }
}
$('cables').onclick=cables
for(const view of ['hardware','imprint'])$(view).onclick=()=>{
 if(view===rack.view)return
 if(surface.fitted())delete rack.zoom
 rack.view=view;wires.cancel(true);build();commit()
 if(!wires.held)status('Same patch  /  '+(view==='hardware'?'Panel controls and sockets.':'Live scores, controls and sockets.'))
}
for(const [id,key] of [['run','running'],['mute','muted'],['sync','sync']])$(id).onclick=()=>{
 rack[key]=!rack[key];toolbar();commit()
 if(id==='run'&&!rack.running&&packet?.transport)status('The host transport is running. Use Mute to silence this rack.')
}
for(const key of ['listen','midi'])$(key).onchange=()=>{
 rack[key]=$(key).value;toolbar();commit()
 status(key==='listen'?'Host output   /   '+title(node(rack.listen)):'MIDI   /   '+$('midi').selectedOptions[0].text)
}
$('volume').oninput=()=>{rack.volume=+$('volume').value/100;$('volume').title=percent(rack.volume);commit('level')}
$('help').onclick=()=>{
 const root=open('Studio')
 for(const [head,body] of [
  ['Listen','Listen sends one module to the host. Its name carries a red dot. Play auditions the rack while the transport is stopped. Sync follows host tempo. MIDI sets the note destination.'],
  ['Place','Add a module or duplicate the selected one. Drag its title to move it. Double-click the title to zoom in. Arrange lays out the rack in rows. Click the zoom percentage to fit everything. The module menu below the rack jumps to a panel.'],
  ['Patch','Drag between sockets or select two ends in either order. Hold Option to reach controls under a cable. Cables lists every socket. Select a cable to scale or invert its signal, or remove it. Double-click the amount slider for unity.'],
  ['Play','Hardware and Imprint share one patch. Settings exposes additional parameters. An Imprint marked Preview shows a still until its first reading. All changes are stored with the plug-in instance.']
 ]){el(root,'h2',head);el(root,'p',body)}
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(!$('overlay').hidden)close()
  else if(wires.held)wires.cancel()
  else if(picked)pick(null)
  return
 }
 if(!$('overlay').hidden){
  if(e.key==='Tab'){
   const reachable=[...$('dialog').querySelectorAll('button:enabled,input:enabled,select:enabled,[tabindex="0"]')].filter(e=>e.getClientRects().length)
   if(e.shiftKey&&document.activeElement===reachable[0]){e.preventDefault();reachable[reachable.length-1]?.focus()}
   else if(!e.shiftKey&&document.activeElement===reachable[reachable.length-1]){e.preventDefault();reachable[0]?.focus()}
  }
  return
 }
 if(e.key==='Alt')$('desk').classList.add('tuning')
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}
 if(picked&&(e.key==='Backspace'||e.key==='Delete')){e.preventDefault();removeWire(rack.edges.find(e=>e.id===picked))}
})
document.addEventListener('keyup',e=>{if(e.key==='Alt')$('desk').classList.remove('tuning')})
window.addEventListener('blur',()=>$('desk').classList.remove('tuning'))
const idleHint='Paused to reduce CPU load. Route this module to the output or select it in Listen to resume.'
function idleIndicators(frame){
 const paused=new Set()
 for(const m of frame?.meters||[])if(m.sleeping===true)paused.add(m.key)
 const count=$('idle')
 if(!paused.size&&count.hidden)return
 for(const [key,box] of surface.boxes()){
  const badge=box.querySelector('.idle')
  if(!paused.has(key)){badge?.remove();continue}
  if(!badge){
   const head=box.querySelector('.rp-head')
   const label=el(head,'span','Idle','idle')
   label.title=idleHint
   head.insertBefore(label,head.querySelector('.rp-model'))
  }
 }
 const text=paused.size?paused.size+' idle · no path to Listen':''
 if(count.textContent!==text){count.textContent=text;count.hidden=!text;count.title=idleHint}
}
function meters(f){
 if(!rack||document.hidden)return
 try{update(f)}catch(err){window.studioStatus('Display · '+err.message)}
}
function update(f){
 const boxes=inView()
 idleIndicators(f)
 $('peak').value=f?.peak||0
 $('midiLED').classList.toggle('hot',f?.midiNote>=0)
 const auto=$('midi').options[0]
 const destination=f?.target&&node(f.target)
 const label=destination&&rack.midi==='auto'?'Auto · '+pad(rack.nodes.indexOf(destination)+1):'Auto'
 if(auto.textContent!==label)auto.textContent=label
 $('midi').title=f?.target&&node(f.target)?title(node(f.target))+(f.midiNote>=0?' · Note '+f.midiNote:''):'MIDI destination'
 $('sync').title=f?.bpm?'Host · '+Math.round(f.bpm)+' BPM':'Follow host tempo'
 paintPanels(f,boxes)
 wires.meter(f?.values)
 if(!$('overlay').hidden&&f?.values){
  for(const e of content.querySelectorAll('[data-wire]')){
   const i=rack.edges.findIndex(c=>c.id===e.dataset.wire)
   if(i>=0&&rack.edges[i].out!=='din')e.textContent=(f.delayed?.includes(rack.edges[i].id)?'↺ ':'')+Number(f.values[2*i]||0).toFixed(2)+' V'
  }
 }
}
window.studioStatus=text=>{$('warning').textContent=text||'';$('warning').hidden=!text}
window.studioFrame=raw=>{
 try{
  const next=typeof raw==='string'?JSON.parse(raw):raw
  // Retain the latest matching frame even when painting is suspended.
  if(next?.keys&&rack&&next.keys.join()!==rack.nodes.map(n=>n.key).join())return
  packet=next
  meters(packet)
 }catch(err){window.studioStatus('Display · '+err.message)}
}
window.studioRestore=raw=>{
 try{
  const state=raw?readRack(typeof raw==='string'?JSON.parse(raw):raw):startRack()
  past=[];future=[];load(state)
 }catch(err){window.studioStatus('Patch · '+err.message);if(!rack)load(startRack())}
}
if(typeof window.studioPost==='function')window.studioPost('ready')
else{window.studioPost=()=>{};window.studioRestore();window.studioStatus('The audio engine is unavailable.')}
