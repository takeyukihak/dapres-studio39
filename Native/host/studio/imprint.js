import {positionDesk} from './position-desk.js'
// D’APRÈS / Imprint. GPL-3.0-or-later
import {inImprint} from './endpoints.js'
import {catalog,modulePath} from './catalog.js'
import {defs,originals,opening,startPatch} from './imprint-engine.js'
import {waveFile} from './imprint-wav.js'
import {mount} from './inflection.js?hardware=1'
import {plot} from './imprint-view.js'
import {stepResonator} from './ring-voices.js'
import {resonatorHue} from './panel-lamps.js'
const $=id=>document.getElementById(id),text=(id,t)=>$(id).textContent=t
const key='dapres.imprint.1',ids=[...catalog.map(a=>a[0]),'inflection'],num=n=>String(n).padStart(2,'0')
const clamp=v=>Math.min(1,Math.max(0,v))
let node,ctx,worklet,gen=0,loading=false,rec=false,draw=false,pending=false,focus=null,anim
let monitor=1,volume=.56,auto=true,objectURL,msgTimer
const modules=new Map(),s={x:.68,y:.58,press:false,held:null,resonator:0}
import {travel} from './travel.js'
const exampleId=new URLSearchParams(location.search).get('travel')
const trial=['clouds','beads'].includes(exampleId)
let binaural=trial,position=trial?travel(exampleId):undefined
const stereoField=positionDesk($('phones'),next=>{position=next;send({position})})
let complement=new URLSearchParams(location.search).get('patch')==='complement'
const modelParam=new URLSearchParams(location.search).get('model')
const modelNames=catalog.find(row=>row[0]==='rings')[5].split('|')
let resonator=({slack:12,string:2,sympathetic:1})[modelParam]||0
if(![0,1,2,12].includes(resonator))resonator=0
let lampTimer
function extinguish(){
 clearTimeout(lampTimer)
 $('rs-lamp').classList.remove('contact')
 $('imprint-light').style.setProperty('--response','0')
}
function indicate(m){
 if(m.model!==s.resonator||m.monitor!==monitor)return
 if(s.id==='veils'&&complement&&m.complement){
  s.history=monitor===0?null:m.history;s.cursor=m.cursor
  const overlap=monitor===0?0:m.overlap||0
  $('handover').style.setProperty('--lit',String(overlap))
  text('volts',monitor===0?'Source':m.value.toFixed(2)+' + '+(5-m.value).toFixed(2)+' V')
 }
 const slack=m.model===12
 const response=slack?Number(m.contact>0):Math.min(1,Math.sqrt(m.delta*7))
 if(slack&&response){
  $('rs-lamp').classList.add('contact')
  clearTimeout(lampTimer)
  lampTimer=setTimeout(extinguish,74)
 }
 if(!slack||response)$('imprint-light').style.setProperty('--response',monitor===1?String(response):'0')
 if(slack){
  s.history=m.history;s.cursor=m.cursor;s.contacts=m.contacts
 }
}
function setResonator(id){
 const rings=id==='rings'
 s.resonator=rings?resonator:0;s.history=null;s.contacts=0
 extinguish()
 for(const el of ['resonators','rs-guide-title','rs-guide'])$(el).hidden=!rings
 if(!rings)return
 const m=resonator,name=modelNames[m],slack=m===12,d=defs.rings
 const next=modelNames[stepResonator(m)]
 text('rs-name',name)
 $('rs-lamp').style.setProperty('--ink',resonatorHue(m))
 $('resonator').setAttribute('aria-label',name+' resonator. Switch to '+next)
 $('resonator').title='Next resonator · '+next
 $('rs-hardware').href='./index.html?view=hardware&model='+name.toLowerCase()+'#rings'
 const here=new URL(location.href)
 if(m===0)here.searchParams.delete('model')
 else here.searchParams.set('model',name.toLowerCase())
 history.replaceState(null,'',here.pathname+here.search+'#rings')
 text('study',slack?'Slack':d.name)
 text('after',slack?'D’APRÈS original':'After Rings')
 text('axisY',slack?'Strike force':d.y)
 text('axisX',slack?'Position':d.x)
 text('how',slack?'Resonance / Slack':'Resonance / Unstruck')
 text('lead',slack?'Tap low to hear the plate alone. Tap higher to set the loose fitting rattling. Turn up Structure until the two no longer touch.':d.lead)
 text('design',slack?'A loose metal fitting sits between two stops on a vibrating plate. Each collision transfers some of the plate’s motion to the fitting. As the plate settles, the rattle gives way to a clear note. Silver follows the plate, red follows the fitting and yellow marks contact over the last half second. Source strikes the plate directly. Imprint uses Unstruck to excite it.':d.design)
 document.title='D’APRÈS / Resonance / '+(slack?'Slack':name)
 $('field').setAttribute('aria-label',slack?'Slack. Tap higher for a harder strike. Use the arrow keys and Space to strike.':'Two-axis instrument. Drag or use arrow keys.')
}
$('resonator').onclick=()=>{
 if(s.id!=='rings')return
 resonator=stepResonator(resonator)
 setResonator(s.id);send({resonator});refresh()
}
const report=(msg,delay=0)=>{clearTimeout(msgTimer);text('status',msg);if(delay)msgTimer=setTimeout(()=>text('status',''),delay)}
function send(m){node?.port.postMessage(m)}
function state(){return {position:inImprint(s.id)?position:undefined,binaural:binaural&&inImprint(s.id),complement:s.id==='veils'&&complement,mode:monitor,resonator:s.resonator,x:s.x,y:s.y,volume,auto,params:s.params,note:s.note,score:s.held?.cells,press:s.press}}
function refresh(){
 if(anim||s.id==='inflection')return
 anim=requestAnimationFrame(()=>{
  anim=0;if(s.id==='inflection')return;plot($('field'),$('score'),s,focus)
  text('xy',Math.round(s.x*100)+' / '+Math.round(s.y*100))
  const val=Number(s.value)
  text('metric',s.resonator===12?(s.history?s.contacts+(s.contacts===1?' contact':' contacts'):'Tap to strike'):s.wave?(s.complement?(monitor===0?'Source':'Gain  /  500 ms'):(Math.round(100*val)/100)+' '+defs[s.id].unit):'Drag to play')
  text('origin',s.held?'Kept / '+s.held.title:s.time>=2000?'Following / '+s.title:'Opening score')
  text('pos',focus!==null?'Step '+num(focus+1)+' / '+Math.round(s.trace[focus]*100)+'%':s.wave?'Step '+num(s.index+1):'Draw to edit')
  $('follow').style.visibility=s.held?'visible':'hidden'
  $('keep').classList.toggle('held',!!s.held)
  text('keep',s.held?'Keep again':'Keep 2s')
  $('keep').disabled=pending
  $('rec').classList.toggle('recording',rec)
  text('rec',rec?'Stop recording':'Record WAV')
 })
}
function restore(doc){
 if(doc?.schema!==1||!Array.isArray(doc.cells)||doc.cells.length!==32||!doc.cells.every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error('Choose a 32-step Imprint score.')
 const title=doc.title==='Inflection'?'Inflection':catalog.find(r=>r[1]===doc.title)?.[1]||'Drawn'
 s.held={schema:1,title,cells:[...doc.cells]}
}
try{restore(JSON.parse(localStorage.getItem(key)))}catch{}
function save(){
 try{if(s.held)localStorage.setItem(key,JSON.stringify(s.held));else localStorage.removeItem(key)}catch{report('This score will last until you leave the page.',3500)}
}
function hold(a,title){
 s.held={schema:1,title,cells:Array.from(a)};s.trace=new Float32Array(a);save();refresh()
}
async function compile(id){
 const file=modulePath(id)
 if(!file)return null
 if(!modules.has(file))modules.set(file,(async()=>{
  const res=await fetch(new URL(file,import.meta.url))
  if(!res.ok)throw Error('Could not load the instrument. Try Play again.')
  return WebAssembly.compile(await res.arrayBuffer())
 })())
 try{return await modules.get(file)}catch(e){modules.delete(file);throw e}
}
function showPlay(){
 text('play',loading?'Loading…':node?'Stop':'Play')
 $('play').classList.toggle('running',!!node);$('play').disabled=loading
}
function endTake(){
 rec=false;send({rec:false});refresh()
}
function finish(a){
 const file=waveFile(a.parts)
 if(objectURL)URL.revokeObjectURL(objectURL)
 objectURL=URL.createObjectURL(file)
 const link=$('download');link.href=objectURL;link.download=a.title+'.wav';link.hidden=false
 if(a.node===node){rec=false;refresh();report('Recording ready. Use Save WAV.',2500)}
}
function stop(){
 ++gen;loading=false
 if(node){
  if(rec)endTake()
  const n=node;node=null
  n.port.postMessage({volume:0})
  setTimeout(()=>{n.port.postMessage({exit:true});n.disconnect()},75)
 }
 $('handover').style.setProperty('--lit','0')
 if(s.complement)text('volts','CV I + III')
 s.press=false;s.wave=null;s.history=null;extinguish();pending=false
 showPlay();refresh()
}
function context(){return ctx??=new AudioContext({sampleRate:48000,latencyHint:'interactive'})}
async function start(){
 if(node||loading)return
 const id=s.id,ticket=++gen;loading=true;showPlay();report('')
 try{
  context()
  if(!ctx.audioWorklet||ctx.sampleRate!==48000)throw Error('Open this page in Safari or Chrome with 48 kHz Web Audio support.')
  const ready=ctx.resume()
  worklet??=ctx.audioWorklet.addModule(new URL('./imprint-worklet.js?slack=1',import.meta.url)).catch(e=>{worklet=null;throw e})
  const [mod]=await Promise.all([compile(id),worklet,ready])
  if(ticket!==gen)return
  const n=new AudioWorkletNode(ctx,'imprint-player',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{id,mod,state:state()}})
  const take=n.take={node:n,parts:[],title:s.title}
  n.port.onmessage=({data:m})=>{
   if(m.pcm){take.parts.push(m.pcm.subarray(0,m.count));return}
   if(m.done){finish(take);take.parts=[];return}
   if(m.captured&&pending&&pending.node===n){
    pending=null;hold(m.captured,take.title);report('Kept. Choose another instrument to pass it on.',3000);return
   }
   if(n!==node||!m.ink)return
   stereoField.meter(m.motion)
   indicate(m)
   s.time=m.time;s.wave=m.wave;s.index=m.index;s.ink=m.ink;s.peak=m.peak;s.value=m.value
   if(!draw&&!s.held)s.trace=m.trace
   refresh()
  }
  n.onprocessorerror=()=>{if(n===node){stop();report('Audio stopped. Press Play to restart the patch.')}}
  node=n;n.connect(ctx.destination);s.time=0
  if(!s.held)s.trace=opening()
 }catch(e){
  if(ticket===gen){stop();report(e.message||'Cannot start audio. Try Safari or Chrome.')}
 }finally{if(ticket===gen){loading=false;showPlay();refresh()}}
}
function strike(){if(node){ctx.resume();send({strike:true})}else start()}
$('play').onclick=()=>node?stop():start()
$('strike').onclick=strike
$('pulse').onclick=()=>{
 auto=!auto;$('pulse').setAttribute('aria-pressed',auto);text('pulse','Pulse '+(auto?'on':'off'));send({auto})
}
$('volume').oninput=e=>{volume=+e.target.value/100;send({volume})}
$('rec').onclick=async()=>{
 if(rec)return endTake()
 if(!node)await start()
 if(!node||rec)return
 rec=true;send({rec:true});report('Recording up to 60 seconds.',2500);refresh()
}
$('keep').onclick=()=>{
 if(!node){report('Press Play first, then Keep to capture the last two seconds.',3200);return}
 pending={node,at:performance.now()};send({keep:true});refresh()
 const attempt=pending
 setTimeout(()=>{if(pending===attempt){pending=false;report('Keep timed out. Try Play again.',2500);refresh()}},850)
}
$('follow').onclick=()=>{pending=false;s.held=null;save();send({follow:true});if(!node){s.time=0;s.trace=opening()}refresh();report('')}
const modes=[...document.querySelectorAll('[data-mode]')]
for(const el of modes)el.onclick=()=>{
 monitor=+el.dataset.mode;extinguish();s.history=null;send({mode:monitor});refresh()
 for(const b of modes)b.setAttribute('aria-pressed',b===el)
}
function syncReturn(){
 $('phones').hidden=!inImprint(s.id)
 stereoField.sync(!$('phones').hidden&&binaural,position,s.id)
 $('binaural').setAttribute('aria-pressed',String(!$('phones').hidden&&binaural))
 $('aperture').hidden=s.id!=='veils'
 s.complement=s.id==='veils'&&complement;s.history=null
 if(s.id!=='veils')return
 const active=s.complement, d=defs.veils
 $('handover').setAttribute('aria-pressed',String(active))
 $('handover').style.setProperty('--lit','0')
 text('volts',active?'CV I, III  /  II, IV':'One Breath')
 text('study',active?'Complement':d.name)
 text('axisY',active?'Score depth':d.y)
 text('axisX',active?'I · III     /     II · IV':d.x)
 text('lead',active?'Drag along the lower edge to pass the sound between two inputs. Move up to let the score move the same voltage.':d.lead)
 text('how',active?'Aperture / Complement':'Aperture / '+d.name)
 text('design',active?'One voltage feeds I and III. Each open neighbour receives what remains of 5 V. The four gain sliders set the level of each path. Silver traces I and III, red traces II and IV. The half-second history runs from left to right. The two pairs mix at outputs II and IV. In the rack, patch a second CV or take the first output to break the link.':d.design)
 $('field').setAttribute('aria-label',active?'Complement. Move across to trade inputs. Move up for score depth.':'Two-axis instrument. Drag or use arrow keys.')
 document.title='D’APRÈS / Aperture / '+(active?'Complement':d.name)
 const url=new URL(location.href)
 if(active)url.searchParams.set('patch','complement')
 else url.searchParams.delete('patch')
 history.replaceState(null,'',url)
}
$('binaural').onclick=()=>{
 if(!inImprint(s.id))return
 binaural=!binaural
 $('binaural').setAttribute('aria-pressed',String(binaural))
 send({binaural})
 stereoField.sync(binaural,position,s.id)
 if(binaural)stereoField.reveal()
 report(binaural?'Binaural · Headphones · Included in WAV':'Stereo · Direct',2100)
}
$('handover').onclick=()=>{
 if(s.id!=='veils')return
 complement=!complement
 syncReturn();send({complement});refresh()
}
function configure(id){
 const p=startPatch(id)
 s.params=p.v.slice(0,4);s.note=p.note
 $('params').replaceChildren()
 const names=catalog[s.serial][3].split(',').slice(0,4).concat('Pitch / MIDI')
 names.forEach((name,j)=>{
  const label=document.createElement('label'),out=document.createElement('output'),inp=document.createElement('input')
  inp.type='range';inp.min=j===4?30:0;inp.max=j===4?78:100;inp.value=j===4?p.note:Math.round(100*p.v[j]);inp.setAttribute('aria-label',name)
  out.textContent=inp.value;label.append(name,out,inp)
  inp.oninput=()=>{
   out.textContent=inp.value
   if(j===4){s.note=+inp.value;send({note:s.note})}else{s.params[j]=+inp.value/100;send({params:s.params})}
  }
  $('params').append(label)
 })
}
const original=mount({context,compile,hold,kept:()=>s.held})
function select(id,reset=false){
 const idx=ids.indexOf(id);if(idx<0)return select('rings')
 if(pending&&performance.now()-pending.at<650){setTimeout(()=>select(id,reset),30);return}
 if(pending){pending=false;report('Keep timed out. Try Play again.',2500)}
 if(id===s.id&&!reset)return
 const playing=s.id==='inflection'?original.close():!!node||loading
 stop();report('')
 const is29=id==='inflection'
 const clean=new URL(location.href)
 if(id!==exampleId)clean.searchParams.delete('travel')
 if(id!=='veils'&&clean.searchParams.get('patch')==='complement')clean.searchParams.delete('patch')
 if(clean.href!==location.href)history.replaceState(null,'',clean)
 if(id!=='rings'){
  $('field').setAttribute('aria-label','Two-axis instrument. Drag or use arrow keys.')
  const here=new URL(location.href)
  if(here.searchParams.has('model')){
   here.searchParams.delete('model')
   history.replaceState(null,'',here.pathname+here.search+'#'+id)
  }
 }
 $('studies28').hidden=is29
 $('original29').hidden=!is29
 $('i-guide').hidden=!is29
 $('i-prevguide').hidden=is29
 if(is29){
  Object.assign(s,{id,serial:idx,title:'Inflection'})
  history.replaceState(null,'',location.pathname+location.search+'#inflection')
  document.title='D’APRÈS / Inflection'
  text('serial','29 / 29');text('name','Inflection');text('study','Envelope / Sequence');text('after','')
  $('studio').href='./index.html'
  for(const b of $('menu').children)b.setAttribute('aria-current',b.dataset.id===id)
  original.open(playing)
  return
 }
 const a=catalog[idx],d=defs[id],o=originals[idx]
 Object.assign(s,{id,title:a[1],serial:idx,trace:s.held?new Float32Array(s.held.cells):opening(),ink:new Float32Array(32),wave:null,index:0,time:0,x:.68,y:.58,value:0})
 history.replaceState(null,'',location.pathname+location.search+'#'+id)
 document.title='D’APRÈS / '+s.title+' / '+d.name
 text('serial',num(idx+1)+' / 29');text('name',s.title);text('study',d.name);text('after','After '+o)
 text('axisX',d.x);text('axisY',d.y)
 text('lead',d.lead);text('how',s.title+' / '+d.name);text('design',d.design)
 $('studio').href='./index.html#'+id
 for(const b of $('menu').children)b.setAttribute('aria-current',b.dataset.id===id)
 configure(id);setResonator(id);syncReturn();refresh()
 if(playing)start()
}
$('prev').onclick=()=>select(ids[(s.serial+ids.length-1)%ids.length])
$('next').onclick=()=>select(ids[(s.serial+1)%ids.length])
$('reset').onclick=()=>select(s.id,true)
for(const [i,[id,title]] of [...catalog,['inflection','Inflection']].entries()){
 const b=document.createElement('button')
 b.dataset.id=id;b.innerHTML='<small>'+num(i+1)+'</small><strong>'+title+'</strong><span>'+(originals[i]||'D’APRÈS original')+'</span>'
 b.onclick=()=>{$('bank').close();select(id)}
 $('menu').append(b)
}
$('list').onclick=()=>$('bank').showModal()
$('help').onclick=()=>$('guide').showModal()
for(const d of document.querySelectorAll('dialog')){
 d.querySelector('.close').onclick=()=>d.close()
 d.addEventListener('click',e=>{if(e.target!==d)return
  const r=d.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()})
}
function gesture(el,move,release){
 let id=null
 const act=(e,first)=>{
  const r=el.getBoundingClientRect()
  move(clamp((e.clientX-r.left)/r.width),clamp(1-(e.clientY-r.top)/r.height),first)
 }
 el.onpointerdown=e=>{
  if(id!==null||e.button!==0)return
  el.setPointerCapture(e.pointerId);id=e.pointerId;act(e,true)
 }
 el.onpointermove=e=>{if(e.pointerId===id)act(e,false)}
 el.onlostpointercapture=el.onpointerup=el.onpointercancel=e=>{if(id===e.pointerId){id=null;release()}}
}
gesture($('field'),(x,y,first)=>{
 s.x=x;s.y=y;s.press=true;send({x,y,press:true})
 if(first){if(node){ctx.resume();send({strike:true,snap:true})}else start()}
 refresh()
},()=>{s.press=false;send({press:false});refresh()})
let last=null
function edit(i,v,first){
 if(!first&&last!==null&&last!==i){
  const prev=s.trace[last]
  for(let j=last;j!==i;j+=Math.sign(i-last))s.trace[j]=prev+(v-prev)*(j-last)/(i-last)
 }
 s.trace[i]=v;last=i;focus=i
 s.held={schema:1,title:'Drawn',cells:Array.from(s.trace)};send({score:s.trace,edit:!first});refresh()
}
gesture($('score'),(x,y,first)=>{draw=true;edit(Math.min(31,Math.floor(x*32)),y,first)},()=>{draw=false;last=null;focus=null;save();refresh()})
$('score').onkeydown=e=>{
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault();focus??=0
 if(e.key==='ArrowRight'||e.key==='ArrowLeft')focus=(focus+(e.key==='ArrowRight'?1:31))%32
 else{edit(focus,clamp(s.trace[focus]+(e.key==='ArrowUp'?.05:-.05)),true);save()}
 refresh()
}
$('score').onblur=()=>{focus=null;refresh()}
$('field').onkeydown=e=>{
 if(e.code==='Space'){e.preventDefault();strike();return}
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault();const step=e.shiftKey?.1:.02
 s.x=clamp(s.x+step*((e.key==='ArrowRight')-(e.key==='ArrowLeft')))
 s.y=clamp(s.y+step*((e.key==='ArrowUp')-(e.key==='ArrowDown')))
 send({x:s.x,y:s.y});refresh()
}
$('export').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(s.held||{schema:1,title:s.title,cells:Array.from(s.trace)})],{type:'application/json'}))
 a.download='Imprint-'+(s.held?.title||s.title)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('import').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{
  if(f.size>10000)throw Error()
  restore(JSON.parse(await f.text()));s.trace=new Float32Array(s.held.cells);send({score:s.trace});save();refresh();report('Score loaded.',2200)
 }catch{report('Choose a valid 32-step Imprint score.',3500)}
 e.target.value=''
}
window.addEventListener('hashchange',()=>select(location.hash.slice(1)))
window.addEventListener('pagehide',stop)
new ResizeObserver(refresh).observe($('field'))
select(trial?exampleId:location.hash.slice(1)||'rings')
