import {positionDesk} from './position-desk.js'
import {modeChoices} from './catalog.js'
import {timingDesk} from './rack-timing.js'
import {portraitDesk} from './rack-portrait-view.js'
import {benchDesk} from './rings-bench-view.js'
import {scoreDesk} from './rack-score-view.js'
import {compareDesk} from './rack-compare-view.js'
import {strumDesk} from './rack-strum-view.js'
import {channelTrim,edgeWords} from './edges-trim.js'
import {tideDesk,tideReset,tidesRead,tideStopped,tideClockCable} from './tides-buttons.js'
import {branchDesk} from './branches-buttons.js'
import {rearDesk,HistoryBank} from './rack-contours.js'
import {detach} from './rack-rear.js'
import {appendStage,stageLine} from './rack-state.js'
import {bounceDesk} from './rack-bounce.js'
import {voiceDesk} from './rack-voices.js'
import {dinLabel} from './rack-midi-label.js'
import {clockText,ringText} from './probe-meter.js'
import {tapYarns,clearYarnsTap} from './yarns-tap.js'
import {gridPress,gridReadout} from './grid-button.js'
import {edgeMidiDesk} from './edges-midi.js'
import {edgesVisible,edgeInterval} from './edges-panel.js'
import {framesLabels,framesVisible} from './frames-panel.js'
import {streamsPair,streamsLabels} from './streams.js'
import {studioPorts} from './rack-studio.js'
import {compatible,DIN} from './rack-din.js'
import {patchPorts as rackPorts} from './rack-ports.js'
import {renderPanels} from './rack-panels.js'
import {lines} from './rack-lines.js'
import {rackAudio} from './rack-audio.js'
import {rows,pad,makePair,makeNode,startRack,wire,port,name,readRack,limits,validEdges} from './rack-state.js'
import {specs} from './panel.js'
import {curveRead,curveVisible} from './blades-curves.js'
import {linksReport} from './links-load.js'
import {warpsReadout,warpsProbing,warpsVisible} from './warps-panel.js'
import {beadsMediaDesk} from './beads-media.js'
import {warpsDesk} from './warps-button.js'
import {warpsWords} from './warps-trim.js'
import {layouts,makeMulti,parts,partSpecs} from './yarns-state.js'
import {matrix} from './rack-matrix.js'

const $=id=>document.getElementById(id),url=new URL(location.href)
const source=url.searchParams.get('from'),destination=url.searchParams.get('to')
const demo=/^[2-6]$/.test(url.searchParams.get('chain'))?Number(url.searchParams.get('chain')):0
const historyBank=new HistoryBank()
import {models as jackModels} from './circuits.js'
import {showReturn,showComplement} from './listening-controls.js'
import {example as pairedCV} from './complement-rack.js'
const paired=url.searchParams.get('patch')==='complement'
const initial=paired?pairedCV():demo?stageLine(demo):rows.has(source)&&rows.has(destination)?makePair(source,destination):startRack()
let state=initial,hardware=url.searchParams.get('view')==='hardware'
let active=paired?initial.listen:state.nodes[0].key,focus=null,plates=null,latest=null
let counter=20,touch='',saved='',timing=new Set(),mark='',stamp=0
const node=key=>state.nodes.find(n=>n.key===key)
const ordinal=k=>pad(state.nodes.findIndex(n=>n.key===k)+1)
const title=n=>ordinal(n.key)+'  '+name(n.p.id)
const past=[],future=[],storeKey='dapres.patch.1'
const report=s=>$('status').textContent=s
function el(parent,tag,text='',cls=''){
 const e=document.createElement(tag);if(cls)e.className=cls
 if(text!=='')e.textContent=text
 parent.append(e);return e
}
function button(parent,text,action,cls=''){
 const b=el(parent,'button',text,cls)
 b.type='button';b.onclick=action;return b
}
function select(parent,label,entries,value,action){
 const s=el(parent,'select');s.setAttribute('aria-label',label)
 for(const [id,name] of entries)s.add(new Option(name,id))
 s.value=value;s.onchange=()=>action?.(s.value);return s
}
function slider(parent,label,min,max,value,fn){
 const a=el(parent,'input');a.type='range';a.min=min;a.max=max;a.value=value;a.setAttribute('aria-label',label)
 a.oninput=()=>fn(+a.value)
 return a
}
function cableSense(){
 for(const n of state.nodes)if(n.p.id==='tides')
  tideClockCable(n.p,state.edges.some(e=>e.to===n.key&&e.input==='tides:0'))
}
const monitor=timingDesk($('timing-view'),$('timing-report'),{el,button})
const audio=rackAudio(()=>state,report,receiveMeter,()=>{
 $('level').value=0
 portrait.draw()
 historyBank.lastGate=null
 for(const n of state.nodes){tideStopped(n.p);edgeWords(n.p,null)}
},()=>portrait.refresh(),monitor)
const portrait=portraitDesk($('portrait-view'),$('portrait'),()=>state,audio,{el,button,select,title})
const strum=strumDesk($('strum-study'),()=>state,audio,{
 el,button,select,title,report,
 bench:async key=>{
  if($('play').disabled||$('dialog').open)return
  try{
   wiring.cancel()
   if(audio.playing())await audio.pause()
   const n=node(key)
   if(!n||n.p.id!=='rings'||$('dialog').open||audio.playing())return
   benchDesk({box:open('Rings bench'),dialog:$('dialog'),node:structuredClone(n),el,button,select,title})
  }catch(e){report(e.message||'Could not open the bench.')}
 },
 source:e=>title(node(e.from))+' '+port(node(e.from),'out',e.out).label,
 change:k=>{remember(k);audio.sync()}
})
let clockRate,jackReadout,voiceMonitor,rearMonitor,edgeMonitor
function gridMidiSource(key){
 const cable=state.edges.find(e=>e.to===key&&e.input===DIN)
 return cable&&node(cable.from)
}
function gridRate(key,lock=0,pin=0){
 const src=gridMidiSource(key)
 if(!src)return gridReadout(lock,pin)
 const clk=state.edges.some(e=>e.to===key&&e.input==='grids:0')
 return 'MIDI · 24 PPQN'+(clk?' + Clock jack':'')+(lock?' · '+lock+' BPM stored':'')
}
let yarnsRate
function pressYarns(key){
 const p=node(key)?.p
 if(!p?.yarns?.enabled)return
 const t=tapYarns(p)
 if(t.changed){
  remember('yTap'+key);audio.sync();plates?.sync(key)
  if(key===active){if(t.tookOver)settings();else yarnsRate?.()}
 }
 report(t.text)
}
async function pressGrid(key,action='button'){
 const p=node(key)?.p
 if(p?.id!=='grids')return
 const e=gridPress(p,action)
 await audio.grid(key,e)
 if(gridMidiSource(key)&&(e.action===2||e.action===3)){
  report(e.action===2?'MIDI clock active. Stored '+e.bpm+' BPM for local playback.':'MIDI clock active. Local tap lock cleared.')
 }else report(e.text)
}
function describe({key,dir,id}){
 const n=node(key)
 if(!n)return ''
 const end=port(n,dir,id)
 return title(n)+' · '+(end?.label||id)
}
const wiring=lines({rack:()=>state,link,select:pick,highlight:()=>focus,status:report,describe})
const snap=()=>JSON.stringify(state)
function historyButtons(){
 $('undo').disabled=!past.length;$('redo').disabled=!future.length
}
const stereoField=positionDesk($('binaural').closest('.master'),(next,done)=>{
 const dest=node(state.listen)
 if(!dest)return
 dest.p.position=next
 if(done)remember()
 audio.sync()
})
function outputState(){
 showReturn($('binaural'),node(state.listen)?.p,latest?.voiceKey===state.listen)
 const dest=node(state.listen)
 stereoField.sync(!$('binaural').hidden&&!!dest?.p.binaural,dest?.p.position,state.listen)
 showComplement($('handover'),node(active)?.p,state.edges,active)
}
$('binaural').onclick=()=>{
 const p=node(state.listen).p
 p.binaural=!p.binaural
 remember();audio.sync()
 if(p.binaural)stereoField.reveal()
 report(name(p.id)+(p.binaural?' · Binaural headphones · included in WAV':' · Stereo'))
 wiring.request()
}
function remember(key=''){
 outputState()
 const now=performance.now()
 if(saved&&saved!==snap()&&(!key||mark!==key||now-stamp>600)){
  past.push(saved);if(past.length>60)past.shift()
 }
 mark=key;stamp=now;saved=snap();future.length=0;historyButtons()
}
function restore(from,to){
 if(!from.length)return
 const next=readRack(JSON.parse(from.at(-1)))
 to.push(snap());from.pop()
 state=next;saved=snap();mark='';active=node(active)?.key||state.nodes[0].key;focus=null
 historyButtons();rebuild();report('Patch restored.')
}
$('undo').onclick=()=>restore(past,future)
$('redo').onclick=()=>restore(future,past)
function rebuild(){
 wiring.clear();latest=null;timing.clear();historyBank.clear()
 state.edges=validEdges(state)
 if(!node(active))active=state.nodes[0].key
 if(!node(state.listen))state.listen=state.nodes.at(-1).key
 if(!state.edges.some(e=>e.id===focus))focus=null
 $('listen').replaceChildren(...state.nodes.map(n=>new Option(title(n),n.key)))
 $('listen').value=state.listen
 $('count').textContent=pad(state.nodes.length)
 $('add').disabled=state.nodes.length>=limits.modules
 display();outputState();audio.sync()
}
function commit(note){
 rebuild();remember();report(note)
}
function id(prefix){
 let k
 do{k=prefix+(++counter)}while(node(k)||state.edges.some(e=>e.id===k))
 return k
}
function pair(a,b){
 state=makePair(a,b);active=state.nodes[0].key;focus=null
 commit(a==='yarns'&&b==='edges'?'Yarns sends notes to Edges. Select Edges to change voice assignment.':a==='yarns'&&b==='grids'?'Yarns clocks Grids at 24 PPQN. Change Tempo on Yarns.':'Pair loaded. Edit the first cable or add more.')
}
function add(type){
 const n=makeNode(id('n'),type)
 state.nodes.push(n);active=n.key
 commit(name(type)+' added. Choose a jack to connect it.')
 requestAnimationFrame(()=>$('nodes').querySelector('[data-rack-node="'+n.key+'"]')?.scrollIntoView({block:'nearest'}))
}
function link(from,out,to,input,amount=1){
 const match=state.edges.find(e=>e.from===from&&e.to===to&&e.out===out&&e.input===input)
 if(match){pick(match.id);report('Already connected · select the cable below to edit.');return}
 if(state.edges.length>=limits.cables){report('Rack limit reached. Remove a cable to add another.');return}
 const e=wire(id('w'),from,out,to,input,amount)
 if(!compatible(out,input)){report('A MIDI port accepts MIDI only. Use Studio gate or V/oct for voltages.');return}
 if(validEdges({...state,edges:[...state.edges,e]}).length!==state.edges.length+1){
  report(out===DIN?'Choose a free MIDI input. MIDI feedback loops are blocked.':'Unavailable port.');return
 }
 state.edges.push(e);focus=e.id;changedLinks()
 report(title(node(from))+' · '+port(node(from),'out',out).label+' to '+title(node(to))+' · '+port(node(to),'in',input).label)
}
function changedLinks(){
 historyBank.lastGate=null
 cableSense()
 if(!audio.playing())for(const c of $('nodes').querySelectorAll('[data-voice]'))paintWave(c)
 latest=null;timing.clear();remember();ledger()
 if(['yarns','grids','edges'].includes(node(active)?.p.id))settings()
 wiring.request();audio.sync()
}
function remove(key){
 state.edges=state.edges.filter(e=>e.id!==key)
 if(focus===key)focus=null
 changedLinks();report('Cable removed. Undo restores it.')
}
function pick(key){
 focus=key;wiring.request()
 for(const el of $('list').children)el.classList.toggle('current',el.dataset.cable===focus)
}
function setActive(key){
 if(!node(key))return
 active=key;plates?.select(key)
 for(const box of $('nodes').querySelectorAll('.r-module'))box.classList.toggle('active',box.dataset.rackNode===key)
 settings()
}
function listen(key){
 state.listen=key;$('listen').value=key
 remember();audio.sync()
 for(const b of $('nodes').querySelectorAll('[data-hear]'))b.setAttribute('aria-pressed',b.dataset.hear===key)
 report('Listening to '+title(node(key))+'.')
}
$('listen').onchange=()=>listen($('listen').value)
function studioNode(n){
 const {key,p}=n,row=rows.get(p.id),io=rackPorts(p)
 const box=el($('nodes'),'section','','r-module')
 box.dataset.rackNode=key
 const head=el(box,'header')
 el(head,'span',ordinal(key),'r-num')
 button(head,name(p.id),()=>setActive(key))
 el(box,'div',row[1]+'    /    '+row[2],'r-kind')
 const c=el(box,'canvas','','r-scope');c.dataset.voice=key
 c.setAttribute('aria-label',title(n)+' monitor waveform')
 const r=el(box,'div','','r-read')
 el(r,'span','Monitor  /  24 ms');el(r,'span','—').dataset.peak=key
 studioPorts(box,n,io,el,title)
 const more=el(box,'div','','r-more')
 button(more,'Edit',()=>{setActive(key);$('settings').scrollIntoView({block:'nearest'})})
 const hear=button(more,'Listen',()=>listen(key));hear.dataset.hear=key
 hear.setAttribute('aria-pressed',state.listen===key)
 button(more,'Strike',()=>audio.strike(key))
}
function paintWave(c,trace){
 const w=c.clientWidth,h=c.clientHeight,r=Math.min(2,devicePixelRatio)
 if(!w||!h)return
 if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
 const g=c.getContext('2d')
 g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h)
 g.fillStyle='#ffffff36'
 for(let j=0;j<=8;j++)g.fillRect(j*(w-1)/8,0,1,h)
 for(let i=0;i<=4;i++)g.fillRect(0,(h-1)*i/4,w,1)
 const mid=h/2
 let pk=0
 if(trace)for(const v of trace)pk=Math.max(pk,Math.abs(v))
 g.strokeStyle='#e1e1e1';g.lineWidth=1.7
 g.beginPath()
 for(let i=0;i<192;i++)g.lineTo(w*i/191,mid-(trace?.[i]||0)*.44*h/Math.max(pk,.0001))
 g.stroke()
 g.fillStyle='#f5ed59';g.fillRect(w-4,mid-(trace?.[191]||0)*.44*h/Math.max(pk,.0001)-2,4,4)
 c.nextElementSibling.lastChild.textContent=pk>1e-6?(20*Math.log10(pk)).toFixed(1)+' dBFS':trace?'Silence':'Ready'
}
function receiveMeter(d,more=false){
 if(d.delayed){
  timing=new Set(d.delayed)
  for(const e of state.edges)markDelayed(e)
  return
 }
 // Only incoming meter packets advance the 48 ms Stages history. A resize,
 // panel remount or static preview can repaint without consuming a packet.
 portrait.receive(d.portrait,more)
 strum.receive(d.study,more)
 historyBank.receive(state,d)
 if(audio.playing()&&d.lamps)for(let i=0;i<state.nodes.length;i++){
  const p=state.nodes[i].p
  if(p.id==='warps')warpsWords(p,d.lamps,16*i,audio.playing,d.lamps,16*i+8)
  if(p.id==='edges'&&d.edgeCodes)edgeWords(p,d.edgeCodes,24*i)
  if(p.id==='tides'&&d.lamps[16*i+5])tidesRead(p,d.lamps,16*i)
 }
 if(!more)paint(d)
}
function paint(d){
 const voiceChanged=latest?.voiceKey!==d.voiceKey
 latest=d
 if(voiceChanged)outputState()
 stereoField.meter(d.motion)
 rearMonitor?.(d)
 plates?.light?.(d.lamps)
 voiceMonitor?.(d.voices)
 edgeMonitor?.(d.lamps)
 if(jackReadout&&d.lamps){
  const i=state.nodes.findIndex(q=>q.key===active),k=i*16+11,a=d.lamps
  if(i>=0)jackReadout.textContent=state.nodes[i].p.id==='warps'?warpsReadout(a[k]):state.nodes[i].p.id==='marbles'?clockText([a[k],a[k+1],a[k+2],a[k+4]]):ringText(a,k)
 }
 if(clockRate&&d.lamps){
  const at=16*state.nodes.findIndex(q=>q.key===active)
  if(at>=0)clockRate.textContent=gridRate(active,d.lamps[at+4],d.lamps[at+5])
 }
 if(!hardware){
  const canvases=$('nodes').querySelectorAll('[data-voice]')
  canvases.forEach((c,i)=>paintWave(c,d.scope?.subarray(i*192,i*192+192)))
 }
 if(!d.values)return
 $('level').value=audio.playing()?Math.min(1,d.peak||0):0
 wiring.meter(d.values)
 for(let i=0;i<state.edges.length;i++){
  const f=$('list').children[i]?.querySelector('.volts'),v=d.values[i*2]
  if(f&&state.edges[i].out===DIN){
   const count=d.values[i*2+1],label=f.parentElement.querySelector('.midiEvent')
   label.textContent=dinLabel(v)
   label.title=v?'MIDI · '+v.toString(16).toUpperCase().padStart(6,'0'):'No message yet'
   f.textContent=count<0?(-count)+' lost':count+' msg'
   f.classList.toggle('loss',count<0)
  }else if(f&&Number.isFinite(v))f.textContent=v.toFixed(2)+' V'
 }
}
function display(keepJack=false){
 cableSense()
 const container=$('nodes')
 plates?.cancel?.();wiring.clear(keepJack);plates=null;container.replaceChildren()
 $('studio').setAttribute('aria-pressed',!hardware);$('hardware').setAttribute('aria-pressed',hardware)
 container.className=hardware?'hardware':'studio'
 if(hardware){
  plates=renderPanels(container,state.nodes,rackPorts,(key,p,action)=>{
   if(p.id==='elements'&&(action==='elementsDown'||action==='elementsUp')){
    if(audio.playing())audio.sync()
    else if(action==='elementsDown')$('play').click()
    return
   }
   if(action==='grid'){pressGrid(key);return}
   if(p.id==='grids'&&(action==='grid-resolution'||action==='grid-unlock')){pressGrid(key,action.slice(5));return}
   if(action==='yTap'){pressYarns(key);return}
   const edges=validEdges(state),lost=edges.length<state.edges.length
   if(lost){state.edges=edges;ledger();report('Unavailable cables removed. Undo restores the previous mode.')}
   remember('panel'+key);audio.sync();setActive(key);wiring.request()
  })
 }else state.nodes.forEach(studioNode)
 setActive(active);ledger()
 if(latest)paint(latest);else if(!hardware)for(const c of container.querySelectorAll('canvas'))paintWave(c)
 wiring.request()
}
$('nodes').addEventListener('pointerdown',e=>{
 const box=e.target.closest('[data-rack-node]')
 if(box&&!e.target.closest('button[data-node]')&&active!==box.dataset.rackNode)setActive(box.dataset.rackNode)
})
function changeView(v){
 if(v===hardware)return
 hardware=v
 if(v)url.searchParams.set('view','hardware');else url.searchParams.delete('view')
 history.replaceState(null,'',url)
 display(true);report(wiring.hint()||'Same patch · '+(hardware?'Hardware':'Studio')+' view.')
}
$('studio').onclick=()=>changeView(false);$('hardware').onclick=()=>changeView(true)
import {plaitsControl} from './plaits-front.js'
import {createBankDesk} from './plaits-bank-desk.js'
import {createRateDesk} from './clouds-rate-desk.js'
function settings(){
 const n=node(active),{key,p}=n,row=rows.get(p.id),area=$('settings')
 area.replaceChildren()
 const strip=el(area,'div','','r-setting')
 select(strip,'Edit instrument',state.nodes.map(q=>[q.key,title(q)]),key,setActive)
 if(p.id==='yarns'){
  const choices=layouts.map((s,i)=>[i,s])
  if(!p.yarns?.enabled)choices.unshift([-1,'Accord · Legacy'])
  select(strip,'Yarns layout',choices,p.yarns?.enabled?p.yarns.layout:-1,v=>{
   if(+v<0)return
   if(+v===8&&p.note===52)p.note=36
   const intervals=p.yarns?.intervals
   p.yarns=makeMulti(+v)
   if(intervals)p.yarns.intervals=intervals
   if(+v===4)p.yarns.parts[0].settings[16]=2
   commit('New layout · Part 1 receives the Studio gate.')
  })
 }
 const changeMode=()=>{if(p.id==='stages')delete p.stages;commit('Mode changed. Existing compatible connections retained.')}
 const modes=modeChoices(p.id,row[5]),split=p.id==='streams'&&p.extras[0]
 if(split)modes.unshift([-1,['','Split','Link I','Link II'][split]+' · Panel'])
 const modeSelect=select(strip,'Instrument mode',modes,split?-1:p.mode,v=>{if(+v<0)return;p.mode=+v;if(p.id==='streams')p.extras[0]=0;changeMode()})
 button(strip,'Strike',()=>audio.strike(key))
 jackReadout=null
 if(warpsProbing(p)||(p.id==='marbles'&&p.extras[27])||(p.id==='rings'&&p.extras[10]===2))
  jackReadout=el(strip,'output','Probing contacts','probeMeter')
 clockRate=yarnsRate=null
 if(p.id==='yarns'&&p.yarns?.enabled){
  const tap=button(strip,'Tap tempo',()=>pressYarns(key))
  tap.disabled=p.yarns.external&&!p.yarns.handoff
  tap.title=tap.disabled?'MIDI clock selected.':'Tap at least twice. The average resets after 1.5 seconds.'
 }
 if(p.id==='grids'){
  button(strip,'Tap tempo',()=>pressGrid(key,'tap'))
  button(strip,'Reset pattern',()=>pressGrid(key,'reset'))
  button(strip,'Unlock',()=>pressGrid(key,'unlock'))
  const source=gridMidiSource(key)
  clockRate=el(strip,'output',source?gridRate(key):'Local clock')
  if(source)clockRate.title=title(source)+' supplies the MIDI clock. Local tap tempo resumes when all clock cables are removed.'
 }
 button(strip,p.original?'Extension off':'Extension on',()=>{p.original=!p.original;remember();audio.sync();settings();plates?.sync(key)})
 if(['clouds','beads'].includes(p.id))button(strip,p.freeze?'Frozen':'Freeze',()=>{p.freeze=!p.freeze;remember();audio.sync();settings();plates?.sync(key)})
 if(p.id==='veils'){
  strip.insertAdjacentHTML('beforeend','<button id="handover" class="da-switch" type="button" aria-pressed="false" hidden><i aria-hidden="true"></i>Complement<span></span></button>')
  const control=$('handover')
  control.onclick=()=>{
   p.complement=!p.complement
   remember();audio.sync()
   report(p.complement?'One CV for a pair of summed inputs. Patch the second CV to separate them.':'Independent CV inputs.')
  }
  showComplement(control,p,state.edges,key)
 }
 button(strip,'Panel settings',()=>extra(n))
 const rm=button(strip,'Remove',()=>{
  detach(state.nodes,key)
  state.nodes=state.nodes.filter(x=>x.key!==key)
  commit(name(p.id)+' removed. Undo restores the previous patch.')
 })
 if(p.id==='tides'&&p.extras[10]){
  const root=el(area,'div','','branch-desk')
  if(!hardware)tideDesk(root,p,message=>{
   modeSelect.value=p.mode
   remember();audio.sync();report(message)
  })
  else if(p.tidesTrim)button(root,'Restore calibration',()=>{tideReset(p);commit('Factory coefficients restored.')})
  else root.hidden=true
 }
 if(p.id==='beads'&&!hardware&&p.extras[16]){
  beadsMediaDesk(el(area,'div','','branch-desk'),p,message=>{
   remember();audio.sync();report(message)
  })
 }
 if(p.id==='branches'&&!hardware){
  const root=el(area,'div','','branch-desk')
  branchDesk(root,p,message=>{
   modeSelect.value=p.mode
   remember();audio.sync();report(message)
  })
 }
 voiceMonitor=voiceDesk(area,n,state,{el,button,report,title,play:k=>audio.strike(k),commit:()=>{remember();audio.sync()}})
 voiceMonitor?.(latest?.voices)
 if(p.id==='edges'){
  channelTrim(area,()=>p,message=>{remember();audio.sync();plates?.sync(key);report(message)},audio.playing)
 }
 edgeMonitor=edgeMidiDesk(area,n,state,{el,button,select,commit,command:audio.edge,title,report})
 edgeMonitor?.(latest?.lamps)
 rearMonitor=rearDesk(area,n,state,historyBank,{el,button,select,title,setActive,commit,report,playing:audio.playing,
  change:(k,seq)=>{remember(seq);audio.sync();plates?.sync(k)},
  extend:(end,length)=>{
   const child=appendStage(id('n'),end.key,length)
   state.nodes.push(child)
   active=child.key
   commit('Six open segments added. A gate cable starts a new group.')
  }})
 rearMonitor?.(latest)
 rm.disabled=state.nodes.length<2
 if(hardware)return
 let bankDesk
 if(p.id==='plaits'){
  const root=el(area,'section')
  bankDesk=createBankDesk(root,()=>active===key&&node(key)?.p===p?p:null,()=>{
   remember();audio.sync();settings();plates?.sync(key)
  })
 }
 if(p.id==='clouds')createRateDesk(el(area,'section'),()=>active===key&&node(key)?.p===p?p:null,()=>{
  remember();audio.sync()
 })
 const warpsRefresh=p.id==='warps'?warpsDesk(area,()=>p,message=>{
  modeSelect.value=p.mode
  remember();audio.sync();report(message)
 }):null
 const ctrl=el(area,'div','','r-controls')
 const labels=['Note','Tempo',...row[3].split(',')]
 if(p.id==='grids'&&gridMidiSource(key))labels[1]='Local tempo'
 if(p.id==='plaits')for(let i=0;i<3;i++)labels[i+2]=plaitsControl(p.mode,i)
 if(p.id==='streams')labels.splice(2,4,...streamsLabels(p.mode,p.extras))
 if(p.id==='frames')labels.splice(2,4,...framesLabels(p))
 labels.forEach((s,i)=>{
  // Multi receives its chord from Voice allocation. Only the Accord
  // legacy engine reads the three chord spacings and Intonation.
  if(p.id==='yarns'&&p.yarns?.enabled&&[2,3,4,6].includes(i))return
  const label=el(ctrl,'label',s),read=el(label,'output')
  const initial=i<2?i===0?p.note:p.bpm:Math.round(p.v[i-2]*100)
  const update=v=>{read.textContent=v+(i===0?'':i===1?' bpm':'%')}
  update(initial)
  const multi=p.id==='yarns'&&p.yarns?.enabled
  const f=slider(label,s,i===0?12:i===1?(multi?40:42):0,i===0?105:i===1?(multi?240:198):100,initial,v=>{
   update(v)
   if(i===0)p.note=v;else if(i===1)p.bpm=v;else p.v[i-2]=v/100
   remember(key+'_'+i);audio.sync();bankDesk?.sync();warpsRefresh?.()
  })
  if(multi&&i===1)yarnsRate=()=>{f.value=p.bpm;update(p.bpm)}
  if(i===6&&p.original)f.disabled=true
 })
}
function markDelayed(e){
 const row=$('list').querySelector('[data-cable="'+e.id+'"]')
 if(row){
  const delayed=timing.has(e.id)
  row.querySelector('.pin').textContent=delayed?'1 ms':pad(state.edges.indexOf(e)+1)
  row.querySelector('.pin').title=delayed?'Feedback · one 48-sample delay':'Highlight cable'
 }
}
function ledger(){
 portrait.refresh()
 strum.refresh()
 const area=$('list');area.replaceChildren()
 const hasMidi=state.edges.some(e=>e.out===DIN)
 $('tip').textContent=hasMidi?'MIDI shows the last message sent and a 48 ms count.':'Adjust the amount or reverse its polarity.'
 $('cables').textContent=pad(state.edges.length)
 if(!state.edges.length)el(area,'p','Select a jack above or choose + Cable.')
 state.edges.forEach((e,i)=>{
  const row=el(area,'div','','r-edge')
  row.classList.toggle('current',e.id===focus);row.dataset.cable=e.id
  const pin=button(row,pad(i+1),()=>pick(focus===e.id?null:e.id),'pin')
  pin.style.borderColor=wiring.color(i);pin.setAttribute('aria-label','Highlight cable '+(i+1))
  markDelayed(e)
  for(const dir of ['out','in']){
   const n=node(dir==='out'?e.from:e.to),p=port(n,dir,dir==='out'?e.out:e.input)
   const b=button(row,title(n),()=>{setActive(n.key);pick(e.id)},'end')
   el(b,'span',p?.label||'Unavailable')
  }
  if(e.out===DIN){
   row.classList.add('midiRoute')
   el(row,'output','Listening','midiEvent')
   el(row,'output','DIN','amount')
  }else{
   const edit=slider(row,'Cable '+(i+1)+' amount',-100,100,Math.round(e.amount*100),x=>{
   e.amount=x/100;level.textContent=x+'%';remember(e.id);audio.sync();pick(e.id)
  })
  edit.ondblclick=()=>{edit.value=100;edit.oninput()}
  const level=el(row,'output',Math.round(e.amount*100)+'%','amount')
  }
  el(row,'output','—','volts')
  button(row,'×',()=>remove(e.id),'remove').setAttribute('aria-label','Remove cable '+(i+1))
 })
}
function open(title){
 const content=$('content');content.replaceChildren()
 if(title==='Matrix'||title==='Add cable')wiring.cancel()
 $('dialog').classList.toggle('matrix',title==='Matrix')
 $('heading').textContent=title
 if(!$('dialog').open)$('dialog').showModal()
 return content
}
const close=()=>$('dialog').close()
$('close').onclick=close
$('nodes').addEventListener('click',e=>{
 const k=e.target.closest('.rp-head')?.closest('[data-rack-node]')?.dataset.rackNode
 if(k)setActive(k)
})
$('add').onclick=()=>{
 const box=el(open('Add module'),'div','','chooser')
 for(const [key,row] of rows){
  const b=button(box,name(key),()=>{close();add(key)})
  el(b,'small',row[1])
 }
}
$('pair').onclick=()=>{
 const box=open('New pair')
 const choices=Array.from(rows,([id,row])=>[id,name(id)+'  /  '+row[1]])
 const a=select(el(box,'label','Source'),'Source instrument',choices,state.nodes[0].p.id)
 const b=select(el(box,'label','Destination'),'Destination instrument',choices,state.nodes.at(-1).p.id)
 const route=el(box,'div','','previewRoute')
 function preview(){
  const r=makePair(a.value,b.value),[x,y]=r.nodes
  const from=rackPorts(x.p).outputs,to=rackPorts(y.p).inputs
  route.replaceChildren()
  el(route,'span',from.length+' outputs × '+to.length+' inputs   /   '+from.reduce((v,z)=>v+to.filter(i=>compatible(z.id,i.id)).length,0)+' routes')
  if(x.p.id==='yarns'&&y.p.id==='edges')el(route,'span','MIDI notes · four voices on CH 1')
  if(x.p.id==='yarns'&&y.p.id==='grids')el(route,'span','24 PPQN · set Tempo on Yarns')
  for(const e of r.edges){
   const row=el(route,'div')
   el(row,'b',from.find(i=>i.id===e.out).label)
   el(row,'i');el(row,'b',to.find(i=>i.id===e.input).label)
  }
 }
 a.onchange=b.onchange=preview;preview()
 el(box,'p','Starts a new patch. Choose the same instrument twice for separate instances. Undo brings the current patch back.')
 button(box,'Load pair',()=>{close();pair(a.value,b.value)},'commit')
}
$('grid').onclick=()=>matrix({box:open('Matrix'),state,active,link,remove,el,button,select,title,node})
$('newCable').onclick=()=>{
 const box=open('Add cable'),nodes=state.nodes.map(n=>[n.key,title(n)])
 function end(label,key,dir){
  const source=select(el(box,'label',label),label,nodes,key,()=>refresh())
  const plug=select(el(box,'label',dir),dir,[],'')
  function refresh(){
   const ports=rackPorts(node(source.value).p)[dir==='Output'?'outputs':'inputs']
   plug.replaceChildren(...ports.map(t=>new Option(t.label+(t.slot===null?'   / Studio':''),t.id)))
  }
  refresh()
  return [source,plug]
 }
 const [a,out]=end('From',active,'Output')
 const [z,input]=end('To',state.nodes.find(n=>n.key!==active)?.key||active,'Input')
 const constrain=()=>{
  for(const item of input.options)item.disabled=!compatible(out.value,item.value)
  if(input.selectedOptions[0]?.disabled)input.value=Array.from(input.options).find(x=>!x.disabled)?.value||''
  const occupied=out.value===DIN&&state.edges.some(e=>e.to===z.value&&e.input===DIN)
  connect.disabled=!input.value||out.value===DIN&&(a.value===z.value||occupied)
  tip.textContent=out.value!==DIN?'':occupied?'This MIDI input already has a cable.':
   node(z.value)?.p.id==='grids'?'Yarns sends Clock at 24 PPQN. The Grids clock jack stays active.':
   node(z.value)?.p.id==='edges'?'Enable Thru on Yarns for notes. Edges ignores MIDI clock.':
   'Choose MIDI in on Yarns, MIDI clock on Grids or MIDI notes on Edges.'
 }
 const tip=el(box,'small','')
 const connect=button(box,'Connect',()=>{close();link(a.value,out.value,z.value,input.value)},'commit')
 for(const ctrl of [a,z,out])ctrl.addEventListener('change',constrain)
 constrain()
}
import {gridMemoryDesk} from './grid-memory.js'
import {ringDesk} from './ring-model.js'
import {gridSettings as currentGridPage} from './grid-settings.js'
function extra(n){
 const {key,p}=n,box=open(title(n))
 if(p.id==='rings')ringDesk(box,()=>p,()=>{remember();display();audio.sync()})
 if(p.id==='yarns'&&p.yarns?.enabled){
  const y=p.yarns
  el(box,'p','Studio gate and V/oct send notes to Part 1. Select a waveform to replace the pitch CV of its assigned voice with audio.')
  el(box,'p','MIDI in pauses automatic notes. Chain layouts route remote voices to a second Yarns. Choose Poly or Steal recent for chained allocation.')
  if(state.edges.some(e=>e.from===key&&e.out===DIN&&node(e.to)?.p.id==='edges'))
   el(box,'p','Set MIDI out to Thru to pass notes to Edges. Match the base channel on the receiving module.')
  if(state.edges.some(e=>e.from===key&&e.out===DIN&&node(e.to)?.p.id==='grids'))
   el(box,'p','Internal clock drives Grids at 24 PPQN. MIDI clock waits for incoming Start and Clock messages.')
  select(el(box,'label','Clock changes'),'Yarns clock changes',[[0,'Studio 21'],[1,'Firmware']],y.handoff||0,v=>{
   clearYarnsTap(p);if(+v)y.handoff=1;else delete y.handoff
   remember();audio.sync();settings();plates?.sync(key)
  })
  el(box,'p','Firmware keeps held notes when changing clocks. A valid tap interval selects Internal, even during MIDI clock. Studio 21 resets voices and locks Tap to Internal.')
  select(el(box,'label','Clock'),'Yarns clock',[[0,'Internal'],[1,'MIDI clock']],+y.external,v=>{if(!y.handoff)clearYarnsTap(p);y.external=!!+v;remember();audio.sync();settings();plates?.sync(key)})
  for(let j=0;j<parts[y.layout];j++){
   const values=y.parts[j].settings
   for(const address of [0,5,16]){
    if(address===16&&(j||![3,4,5,6,7,10].includes(y.layout)))continue
    const spec=partSpecs.find(t=>t.address===address),label='Part '+(j+1)+' · '+spec.label
    select(el(box,'label',label),label,spec.names.map((name,i)=>[i,name]),values[address],v=>{
     values[address]=+v;remember();audio.sync()
    })
   }
  }
  if(y.layout!==8&&y.layout!==9)for(let j=0;j<parts[y.layout];j++){
   const values=y.parts[j].settings
   const choices=partSpecs.find(t=>t.address===31).names
   select(el(box,'label','Part '+(j+1)+' output'),'Part '+(j+1)+' output',choices.map((s,i)=>[i,s]),values[31],v=>{
    values[31]=+v;remember();display();audio.sync()
   })
  }
 }
 if(p.id==='grids'){
  gridMemoryDesk(box,p,()=>{remember();display();audio.sync();extra(n)},()=>currentGridPage(p))
  const source=gridMidiSource(key)
  el(box,'p',source?title(source)+' supplies the MIDI clock. Start rewinds the pattern. Each Clock advances one pulse.':
   'Connect Yarns MIDI out to MIDI clock on Grids for a 24 PPQN clock.')
  if(source)el(box,'p','Clock resolution applies to the physical jack. The jack remains active alongside MIDI. Choose triggers for short pulses. MIDI alone sends no falling edge to close a gate.')
 }
 if(p.id==='tides'&&p.extras[10]===4)el(box,'p','Factory test drives all four jacks at full range with the stereo monitor muted. Other modules can still hear these cables. Set Trigger to Open and Clock to Free to isolate the switches.')
 else if(p.id==='tides'&&p.extras[10]&&p.extras[16])el(box,'p','Uni and Bi carry the X/Y plotter. Gates hold their previous states. Select Off for normal controls.')
 if(p.id==='links')el(box,'p',linksReport(p,key,state.edges))
 if(['blades','ripples','shelves','shades'].includes(p.id)){
  const options=jackModels[p.id].outputs.map((name,i)=>[i,name]).filter(([i])=>p.id!=='ripples'||p.mode===2||i!==3)
  el(box,'p','Choose different audio outputs for L and R to enable Binaural on the listening bus.')
  for(const [i,label] of ['Monitor L','Monitor R'].entries()){
   select(el(box,'label',label),label,options,p.wires.monitor[i],v=>{
    p.wires.monitor[i]=+v;remember();audio.sync();wiring.request()
   })
  }
 }
 const all=specs[p.id]||[]
 if(!all.length)el(box,'p','Use the panel controls for this instrument.')
 const curveStudy=p.id==='blades'||p.id==='ripples',curveFields=curveStudy?new Map():null
 for(const [i,label,,choices,min=0,max=1] of all){
  if(p.id==='rings'&&(i===14||i===15))continue
  if(curveStudy&&(i===12||!curveVisible(p,i)))continue
  if(p.id==='links'&&i>=3&&i<=8&&p.extras[11]!==2)continue
  if(p.id==='grids'&&i===13&&!p.extras[12])continue
  if(p.id==='tides'&&(p.extras[10]===4?![1,2,3,4,5,6,10,11,12,13,14,15].includes(i):i===17||i===16&&!p.extras[10]||p.extras[10]&&p.extras[16]&&i!==10&&i!==16))continue
  if(p.id==='edges'&&!edgesVisible(p,i))continue
  if(p.id==='frames'&&!framesVisible(p,i))continue
  if(p.id==='warps'&&!warpsVisible(p,i))continue
  if(p.id==='streams'&&i===10&&!p.extras[0])continue
  if(p.id==='streams'&&(i===1||i===2)&&(!p.extras[0]||p.extras[0]===2&&i===2||p.extras[0]===3&&i===1))continue
  const field=el(box,'label',label)
  if(choices)select(field,label,choices.split('|').map((x,i)=>[i,x]),p.extras[i],v=>{
   if(p.id==='streams'&&i<=2&&!p.extras[0]){
    const pair=streamsPair(p);p.extras[1]=pair[0];p.extras[2]=pair[1]
    if(i!==0)p.extras[0]=1
   }
   p.extras[i]=+v
   if(p.id==='stages'&&(i>=1&&i<=6||i===14))historyBank.lastGate=null
   if(p.id==='stages'&&i===0&&+v!==1){detach(state.nodes,key);historyBank.clear();latest=null}
   if(p.id==='stages'&&!p.extras[0]&&p.stages)p.stages.listen=Math.min(p.stages.n-1,p.stages.listen)
   if(p.id==='rings'&&i===1&&+v===2)p.extras[5]=2
   if(p.id==='rings'&&i===5&&+v!==2&&p.extras[1]===2)p.extras[1]=0
   const valid=validEdges(state)
   const count=state.edges.length-valid.length
   state.edges=valid
   remember();display();audio.sync()
   if(p.id==='warps'&&[2,3,4,5,6].includes(i)||p.id==='grids'&&i===12||p.id==='tides'&&(i===10||i===16)||p.id==='streams'&&i<=2||p.id==='edges'&&[3,7,11,13].includes(i))extra(n)
   if(p.id==='links'&&i===11)extra(n)
   if(curveStudy&&i===13)extra(n)
   if(count)report('Disconnected '+count+' unavailable cables. Undo to restore.')
  })
  else{
   const fractional=p.id==='edges'&&edgeInterval(i)
   const m=max===1?100:1,raw=fractional?p.extras[i]:Math.round(p.extras[i]*m),read=el(field,'output','   '+raw+(m===100?'%':''))
   if(curveStudy&&i>=14){curveFields.set(i,read);read.textContent='   '+curveRead(i,p.extras[i],p)}
   const handle=slider(field,label,min*m,max*m,raw,v=>{
    p.extras[i]=v/m;read.textContent='   '+v+(m===100?'%':'')
    if(curveStudy&&i>=14)for(const [index,out] of curveFields)out.textContent='   '+curveRead(index,p.extras[index],p)
    remember(key+'extra'+i);plates?.sync(key);audio.sync()
   })
   if(fractional){handle.step=1/128;handle.value=raw}
   if(p.id==='edges'&&[20,29,38,47].includes(i))handle.onchange=()=>extra(n)
  }
 }
 const inactive=rackPorts(p).unavailable
 if(inactive.length){
  el(box,'h3','Reference jacks')
  for(const t of inactive)el(box,'p',t.label+'   /   '+t.reason)
 }
}
$('guide').onclick=()=>{
 const box=open('Signal flow')
 for(const text of [
  'Open Strum study and choose Rings bench to replay a six-channel recording against the current Rings controls. The virtual check tests a software loop. A regular Strum study CSV is a different format.',
  'Score renders every stereo monitor from the same starting point. Listen to different modules without losing the beat. Tap the picture to seek. Tap an output to locate its strongest voltage. The raw stereo audition and the extrema table can be saved separately.',
  'Compare pauses playback. Run the patch twice from rest with one extension off and on. Choose a monitor, inspect the first changed sample at each output, or audition the difference. Press Play to resume the live patch.',
  'Every module has its own sound engine. Choose New pair to try any two studies. Add module extends the current patch.',
  'Tap an output and an input in either order, or drag between them. Use + Cable for a list of every available endpoint. A shared output can feed several destinations.',
  'You can start a cable in Studio and finish it in Hardware, or start at the receiving end. Change tabs while the first jack is selected. Escape or Cancel releases it.',
  'Yarns to Yarns starts with MIDI Thru. Dashed cables carry messages. Each MIDI input accepts one source. The event label shows the last message and the count covers 48 milliseconds. A MIDI cable is always at full strength.',
  'Choose Yarns then Edges for four-voice MIDI. On Edges select Multitimbral, Polyphonic, 3 + 1 or Chords. Learn CH follows the next Note On. Keep CH saves it in the patch. Release clears the receiver.',
  'MIDI notes is a Studio serial input at 31,250 bit/s. Edges ignores transport. Note 60 leaves local tuning intact. MIDI replaces unpatched Hold. Gate jacks can still open the voices. Mute silences a voice.',
  'Choose Yarns then Grids in New pair. Adjust Tempo on Yarns. MIDI Start rewinds Grids and Clock advances it at 24 pulses per quarter note. The local tempo resumes once both clock inputs are free.',
  'Grids reads a virtual serial line at 31,250 bit/s. The cable list counts messages sent by Yarns. Grids ignores Stop and Continue, so it advances whenever a Clock arrives.',
  'On Stages in Firmware choose + Six segments. Select any numbered segment to edit it. Hold view keeps the captured voltages visible while the music continues.',
  'For eight voices choose Yarns twice in New pair. Select the first unit and add intervals. Its DIN output sends additional notes to the second unit.',
  'WAV starts a new performance from your patch settings. Choose the listening point and level before rendering.',
  'Portrait measures any two outputs or wired input sums, before listening level. Open it in either panel. Adjust Y offset to inspect feedback. The time shift affects the plot only.',
  'Matrix connects the two selected modules. Outputs run across the top. Tap a crossing to patch it or tap a filled crossing to remove it. A dot after a name marks a Studio control.',
  'Silver panels show hardware positions. Studio adds host controls. Open Panel settings for modes and any sockets still shown for reference.',
  'The cable list shows the last transmitted voltage. Thicker lines indicate stronger signals. Select a row number to highlight a route. Click a wire in Studio to select it. A negative amount inverts polarity. A cable set to zero stays connected. Remove it to restore input normalization.',
  'A cable in a feedback loop takes one extra millisecond per hop. The cable list marks these delays during playback.',
  'Binaural moves the stereo output around you on headphones. Drag to place it or choose Trace to keep a path of up to 12 seconds. Hold fixes the current position. It follows Listen and the WAV render. Patch voltages stay unchanged. In Veils, Complement supplies the remaining part of 5 V to an open CV when exactly two channels share an output and only one CV is plugged in.',
  'Listen selects one stereo monitor. The rack is unchanged when you switch views. Save stores one patch in this browser. Recordings, sample banks and running DSP memory stay separate.',
  'Timing · Direct runs on the audio thread. Buffer renders 32, 64 or 160 ms ahead for large patches. The level and scopes follow playback. Control changes arrive later. A gap count means the buffer ran dry.',
  'Clock inspects when each 48 ms trace is released to the screen. Hold, move through the 128 readings and save the timestamps as CSV. This does not stop playback.',
  'Auto starts at 64 ms. At one quarter remaining, the reserve can grow to 128 ms, then 256 ms. More reserve can delay edits. Pause and return to Direct to remove the queue.',
  'Pause to change Timing. Editing a buffered patch while paused, or changing Timing, restarts the instruments on Play. Settings are retained.',
  'If a large rack breaks up in real time, choose WAV. It renders a fresh performance of the entire saved signal path at the selected listen level. Close the dialog to cancel or discard the file.'
 ])el(box,'p',text)
}
function offlineDesk(id,label,desk){
 $(id).onclick=async()=>{
  if($('play').disabled||$(id).disabled)return
  wiring.cancel()
  $(id).disabled=true
  try{
   if(audio.playing())await audio.pause()
   if($('dialog').open||audio.playing())return
   desk({box:open(label),dialog:$('dialog'),rack:structuredClone(state),active,
    volume:Number($('volume').value)/100,title,rows,el,button,select})
  }catch(e){report(e.message||'Pause playback, then try '+label+' again.')}
  finally{$(id).disabled=false}
 }
}
offlineDesk('score','Score',scoreDesk)
offlineDesk('compare','Compare',compareDesk)
$('bounce').onclick=()=>{
 wiring.cancel()
 bounceDesk({box:open('Render WAV'),dialog:$('dialog'),rack:structuredClone(state),volume:Number($('volume').value)/100,name:title,el,button})
}
$('save').onclick=()=>{
 const write=()=>{
  try{readRack(state);localStorage.setItem(storeKey,snap());report('Patch saved on this device.')}
  catch{report('Could not save this patch.')}
 }
 try{
  const old=localStorage.getItem(storeKey)
  if(old&&old!==snap()){
   const box=open('Replace saved patch?')
   el(box,'p','One rack is stored in this browser. The current rack will replace it.')
   button(box,'Replace patch',()=>{close();write()},'commit')
  }else write()
 }catch{report('Storage unavailable.')}
}
$('recall').onclick=()=>{
 try{
  const raw=localStorage.getItem(storeKey)
  if(!raw){report('No rack saved in this browser.');return}
  state=readRack(JSON.parse(raw));active=state.nodes[0].key
  commit('Saved patch recalled.')
 }catch{report('Could not read the saved patch. Current rack retained.')}
}
window.addEventListener('keydown',e=>{
 if($('dialog').open)return
 if(e.key==='Escape'){wiring.cancel();pick(null);report('Choose an input and an output.')}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
  e.preventDefault();$(e.shiftKey?'redo':'undo').click()
 }
})
window.addEventListener('resize',()=>{strum.draw();if(latest)paint(latest)})
rebuild();saved=snap()
if(paired)report('Tides controls both pairs. Patch CV II or IV to release a pair.')
if(!paired&&!demo&&(!rows.has(source)||!rows.has(destination))){
 const expected=saved
 fetch('prints/rack.bin').then(r=>r.arrayBuffer()).then(b=>{
  if(!latest&&!wiring.hint()&&snap()===expected&&b.byteLength===(576+8)*4){
   paint({scope:new Float32Array(b,0,576),values:new Float32Array(b,576)})
   report('Recorded preview · Play for live signals.')
  }
 }).catch(()=>{})
}
