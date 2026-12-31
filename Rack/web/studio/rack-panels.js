import {railBoard} from './rail-view.js'
import {gridSettings,attachGridSettings} from './grid-settings.js'
import {attachMarbles,byteGauge} from './marbles-touch.js'
import {travelGauge,attachTravel} from './plaits-touch.js'
import {attachTideButton,tideLamp} from './tides-buttons.js'
import {attachStageButton} from './stages-switches.js'
import {attachBranchButton} from './branches-buttons.js'
import {attachTides2Display} from './tides2-display.js'
import {attachElementsPlay} from './elements-play.js'
import {attachCloudsMode} from './clouds-mode.js'
import {braidsDesk,attachBraids,menuFor,menuScreen,feedMenu} from './braids-menu.js'
// Rack editor. The jack centres and controls use the same coordinates,
import {peakDesk,attachPeakButton,peakIndicators,peakLight,peakInk} from './peaks-gestures.js'
import {attachRingVoice,attachRingModel,ringModelHint} from './ring-voices.js'
import {frameDesk,attachFrameButton,frameEditLight} from './frames-gestures.js'
import {warpsDesk,attachWarpsButton,warpsLamp} from './warps-button.js'
import {YarnsLamps} from './yarns-lamps.js'
// bindings and panel revisions as the single-instrument Hardware view.
import {hasAvrLamps} from './avr-lamps.js'
import {PanelLamps,clockLamps} from './panel-lamps.js'
import {attachStreamsButton,streamsLamp,streamsDisplay,streamsInk} from './streams-buttons.js'
import {attachBeadsMedia,attachBeadsAssign} from './beads-media.js'
import {BeadsLamps} from './beads-lamps.js'
import {mixLights,MixLamps} from './mix-lamps.js'
import {catalog} from './catalog.js'
import {controlDefault} from './hardware.js'
import {geometry} from './hw-geometry.js'
import {layout,face,binding,setValue,clamp} from './hw-map.js'
import {knobPosition,knobLength} from './marbles-length.js'
import {active as multiActive} from './yarns-state.js'

const rows=new Map(catalog.map(r=>[r[0],r]))
const sizes={screw:9,button:15,knob:38,big:51,trim:22,mini:18,led:8,switch:14,in:22,out:22}
const rotary=new Set(['big','knob','trim','mini'])
const lcd=['1M','2M','4M','2P','4P','2>','4>','8>','4T','4V','3+']
const pc=x=>x*100+'%'
const words=(id)=>id==='tides2'?'Tides II':id[0].toUpperCase()+id.slice(1)
function append(parent,tag,cls,label){
 const el=parent.ownerDocument.createElement(tag)
 if(cls)el.className=cls
 if(label!=null)el.textContent=label
 if(tag==='button')el.type='button'
 parent.append(el)
 return el
}
function put(el,g,x,y,w,h){
 Object.assign(el.style,{left:pc(x/g.w),top:pc(y/g.h),width:pc(w/g.w),height:pc(h/g.h)})
}
function describe(node){
 return {id:face(node.p),multi:!!multiActive(node.p)}
}
function dialPosition(c,b,value){
 if(c.key==='length')return knobPosition(value)
 const t=clamp((value-b.min)/(b.max-b.min||1),0,1)
 return c.opts.reverse?1-t:t
}
function indicator(p,c){
 const key=c.key||'',index=+key.slice(1)
 if(p.id==='plaits'){
  const k=[4,7,8,9,10,11,14,15].indexOf(c.slot)
  return k===p.mode%8?1+Math.floor(p.mode/8):0
 }
 if(p.id==='stages'&&p.stages){
  const j=[8,9,11,12,14,15].indexOf(c.slot)
  if(j>=0&&(p.extras[0]||j<p.stages.n))return 1+(p.stages.rows[j][0]&3)%3
 }
 if(key==='mode')return p.mode%3+1
 if(/^e\d+$/.test(key))return key==='e13'&&!p.extras[index]?0:p.extras[index]%3+1
 return 0
}
function readout(p){
 if(multiActive(p))return lcd[p.yarns.layout]
 if(p.id==='braids')return rows.get(p.id)[5].split('|')[p.mode].slice(0,6).toUpperCase()
 if(p.id==='volts')return '+5 V REF'
 return String(p.extras[0]+1).padStart(2,'0')
}
function controlShape(p,c){
 return multiActive(p)&&c.slot===4?{...c,key:'yTempo',name:'Tempo'}:c
}
// The flat lamp packet follows rack order, independent of graph traversal
// and monitor selection. Keep the actual DOM references across knob edits.
function lampStyle(part,v,color='#d6f748'){
 const power=Math.min(1,Math.abs(v)*.7)
 const ink=power?color:'#363839'
 if(ink!==part.color){part.cap.backgroundColor=ink;part.color=ink}
 if(power!==part.power){part.el.opacity=.62+.38*power;part.power=power}
}
function paintLamps(p,lights,a,n,settingsOnly=false){
 if(a&&a.length<n+16)a=null
 if(p.id==='tides'){
  for(const slot of [3,4,8])lampStyle(lights[slot],...tideLamp(p,slot,a?.[n+4]||0))
 }else if(hasAvrLamps(p.id)){
  const choice=p.id==='branches',seq=p.id==='grids'
  for(let j=0;j<(choice?2:seq?3:4);j++){
   if(seq&&!settingsOnly)lights[11+j].meter=a?a[n+j]:0
   const v=seq?(gridSettings(p)?+(!!(gridSettings(p).mask&(8>>j))):lights[11+j].meter??0):a?a[n+j]:0
   lampStyle(lights[choice?6+j*7:seq?11+j:29+j],v*5,choice?v<0?'#fe021e':'#75d689':'#d6f748')
  }
 }else if(p.id==='shelves'){
  lampStyle(lights[31],a?a[n]/.7:0,'#fe021e')
 }else if(p.id==='streams'){
  const panel=streamsDisplay(p,a,n+8,settingsOnly)
  for(let j=0;j<8;j++){
   const lamp=lights[6+j]
   if(!settingsOnly)lamp.meter=a?a[n+(j%2)*4+(j>>1)]:0
   const rgb=streamsInk(p,j,panel)
   if(rgb){lampStyle(lamp,rgb.v,rgb.color);continue}
   const x=streamsLamp(p,j)??lamp.meter??0
   lampStyle(lights[6+j],x*5,x<0?'#fe021e':'#75d689')
  }
 }else if(p.id==='frames'){
  for(let j=0;j<4;j++)lampStyle(lights[6+j],a?a[n+4+j]/51:0)
  const rgb=lights[10],r=a?a[n+8]:0,g=a?a[n+9]:0,b=a?a[n+10]:0
  const code=(r<<16)|(g<<8)|b
  if(rgb.code!==code){
   lampStyle(rgb,Math.max(r,g,b)/51,'rgb('+r+','+g+','+b+')')
   rgb.code=code
  }
  const edit=frameEditLight(p)
  lampStyle(lights[12],edit==null?(a&&a[n+11]?5:0):edit/.7)
 }else if(p.id==='peaks'){
  const panel=peakIndicators(p,performance.now(),a,n,true)
  if(panel){
   for(const slot of [3,5,6,8,9])lampStyle(lights[slot],5*peakLight(panel,slot))
   if(!settingsOnly)for(let j=0;j<2;j++){
    const lamp=lights[10+j*4]
    lamp.on=null;lamp.cap.backgroundColor=peakInk(panel,j)
   }
   return
  }
  const split=p.peaks?.enabled
  const fn=a?a[n+2]:split?p.peaks.channels[0].fn:3
  lampStyle(lights[3],split?5:0)
  lampStyle(lights[5],fn===0?5:0)
  lampStyle(lights[6],fn===1?5:0)
  lampStyle(lights[8],fn===2?5:0)
  lampStyle(lights[9],fn>=3?5:0)
  if(settingsOnly)return
  for(let j=0;j<2;j++){
   const button=lights[10+j*4],on=!!a&&!!a[n+j]
   if(button.on!==on){button.cap.backgroundColor=on?'#fe021e':'';button.on=on}
  }
 }
}
function control(node,c,plate,g,canEdit,changed,caption,lights){
 const {kind,opts,x,y}=c
 if(kind==='slot')return
 const fixed=['screw','pad','screen','led'].includes(kind)
 const wheel=rotary.has(kind)||kind==='slider'
 const el=append(plate,!fixed&&canEdit?'button':'span','rp-piece rp-'+kind)
 const d=opts.size??sizes[kind]??c.w
 put(el,g,x,y,kind==='slider'?22:kind==='pad'?54:d,
  kind==='switch'?26:kind==='slider'||kind==='screen'?c.h:kind==='pad'?117:d)
 const cap=append(el,'i','')
 if(typeof c.slot==='number')el.dataset.slot=c.slot
 if(c.key)el.dataset.key=c.key
 if(fixed)el.setAttribute('aria-hidden','true')
 if(kind==='screen')return ()=>{if(!menuScreen(cap,node.p))cap.textContent=readout(node.p)}
 if(lights instanceof PanelLamps){
  lights.attach(c,el,cap)
  if(kind==='led')return
 }else if(lights&&(kind==='led'||c.key?.startsWith('peakGate'))){
  lights[c.slot]={el:el.style,cap:cap.style}
  if(kind==='led')return
 }
 if(kind==='led')return ()=>{el.dataset.lamp=indicator(node.p,c)}
 if(fixed)return
 if(multiActive(node.p)&&c.key==='tap'&&canEdit){
  el.onclick=()=>changed('yTap')
  return ()=>{
   el.disabled=node.p.yarns.external&&!node.p.yarns.handoff
   el.title=el.disabled?'MIDI clock selected.':'Tap tempo · '+node.p.bpm+' BPM'
   el.setAttribute('aria-label','Tap tempo')
  }
 }
 if(node.p.id==='clouds'&&c.slot===8&&canEdit){
  el.setAttribute('aria-label','Write')
  return
 }
 if(node.p.id==='elements'&&c.slot===9&&canEdit){
  el.setAttribute('aria-label','Play')
  return
 }
 if(node.p.id==='grids'&&c.key==='tap'&&canEdit){
  const tap=attachGridSettings(el,()=>node.p,action=>changed(action==='button'?'grid':'grid-'+action),()=>changed(),null,true)
  let last=''
  return ()=>{
   tap.sync()
   const s=gridSettings(node.p)
   if(s)caption.textContent=last='Settings · '+s.caption()
   else if(last&&caption.textContent===last)caption.textContent=last=''
  }
 }
 const bind=()=>binding(node.p,c)
 let drag=null
 const paint=()=>{
  const b=bind(),v=b?.read()
  const valid=!!b&&Number.isFinite(v)
  if(canEdit)el.disabled=!valid
  el.classList.toggle('rp-inert',!valid)
  el.title=c.name
  if(!valid){
   if(canEdit){
    for(const name of ['role','aria-valuemin','aria-valuemax','aria-valuenow','aria-valuetext','aria-orientation','aria-pressed'])el.removeAttribute(name)
    el.setAttribute('aria-label',c.name+' · Unavailable')
   }
   return
  }
  const txt=String(b.format(v)??v)
  const t=dialPosition(c,b,v)
  el.title=c.name+' · '+txt
  if(node.p.id==='rings'&&c.key==='mode'&&node.p.extras[14])el.title+=' · '+ringModelHint
  if(node.p.id==='streams'&&/^streamFn[01]$/.test(c.key))el.title+=' · Press both to link or split, or use Shift + Space'
  const branch=node.p.id==='branches'&&/^toggle[01]$/.test(c.key)
  if(branch)el.title+=node.p.extras[+c.key.at(-1)]?' · Latched':' · Gate'
  el.setAttribute('aria-label',branch?el.title:c.name)
  if(wheel){
   el.style.setProperty('--rp-turn',(t-.5)*288+'deg')
   el.style.setProperty('--rp-level',pc(1-t))
   if(canEdit){
    el.setAttribute('role','slider')
    el.setAttribute('aria-orientation','vertical')
    el.setAttribute('aria-valuemin',b.min)
    el.setAttribute('aria-valuemax',b.max)
    el.setAttribute('aria-valuenow',v)
    el.setAttribute('aria-valuetext',txt)
   }
  }else{
   el.style.setProperty('--rp-level',pc(.24+.52*t))
   const on=c.key!=='mode'&&!clockLamps(node.p.id)&&!!v
   el.classList.toggle('rp-on',on&&node.p.id!=='beads')
   if(b.max-b.min===b.step)el.setAttribute('aria-pressed',String(on))
   else el.setAttribute('aria-label',el.title)
  }
  if(drag||el.matches(':focus-visible'))caption.textContent=el.title
 }
 if(!canEdit)return paint
 const write=(b,v)=>{
  const before=b.read()
  if(v===before&&!b.momentary)return
  setValue(b,v)
  const p=node.p
  if(p.id==='ripples'&&p.mode!==2)p.wires.monitor=p.wires.monitor.map(j=>j===3?0:j)
  changed()
 }
 const end=e=>{
  if(!drag||e?.pointerId!=null&&drag.pointer!==e.pointerId)return
  const {momentary}=drag
  drag=null
  el.classList.remove('rp-drag')
  if(momentary){const b=bind();if(b)write(b,b.min)}
  if(!el.matches(':focus-visible'))caption.textContent=''
 }
 const direction=opts.reverse?-1:1
 el.onfocus=()=>{if(el.matches(':focus-visible'))caption.textContent=el.title}
 el.onblur=()=>{end();caption.textContent=''}
 el.onpointerdown=e=>{
  const b=bind()
  if(e.button!==0||!b||drag||!wheel&&!b.momentary)return
  el.setPointerCapture(e.pointerId)
  drag={pointer:e.pointerId,x:e.clientX,y:e.clientY,value:dialPosition(c,b,b.read()),momentary:b.momentary,
   span:kind==='slider'?Math.max(80,el.getBoundingClientRect().height):150}
  el.classList.add('rp-drag')
  caption.textContent=el.title
  if(b.momentary)write(b,b.max)
 }
 el.onpointermove=e=>{
  if(!drag||drag.pointer!==e.pointerId||drag.momentary)return
  const b=bind();if(!b)return
  const delta=drag.y-e.clientY+.35*(e.clientX-drag.x)
  drag.x=e.clientX;drag.y=e.clientY
  drag.value=clamp(drag.value+delta/(drag.span*(e.shiftKey?8:1)),0,1)
  const t=opts.reverse?1-drag.value:drag.value
  const v=c.key==='length'?knobLength(t,b.read()):b.min+t*(b.max-b.min)
  if(Math.abs(v-b.read())>=b.step*.4999)write(b,v)
 }
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=end
 el.ondblclick=e=>{
  if(!wheel)return
  e.preventDefault()
  const b=bind(),d=controlDefault(node.p,c)
  if(b)write(b,d?d.read():(b.min+b.max)/2)
 }
 el.onclick=()=>{
  if(wheel)return
  const b=bind();if(!b||b.momentary)return
  if(b.advance)return write(b,b.advance())
  const v=b.read()+b.step*direction
  write(b,v>b.max?b.min:v<b.min?b.max:v)
 }
 el.onkeydown=e=>{
  const b=bind();if(!b)return
  if(b.momentary&&(e.key===' '||e.key==='Enter')){
   e.preventDefault();e.stopPropagation()
   if(!drag){drag={momentary:true};write(b,b.max)}
   return
  }
  const dir=({ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:10,PageDown:-10})[e.key]
  if(node.p.id==='rings'&&c.key==='mode'&&b.advance&&Math.abs(dir)===1){
   e.preventDefault();e.stopPropagation();return write(b,b.advance(dir))
  }
  if(!wheel||!dir&&e.key!=='Home'&&e.key!=='End')return
  e.preventDefault();e.stopPropagation()
  write(b,dir?b.read()+direction*dir*(e.shiftKey?b.step:Math.max((b.max-b.min)/100,b.step)):e.key==='Home'?b.min:b.max)
 }
 el.onkeyup=e=>{if(drag?.momentary&&drag.pointer==null&&(e.key===' '||e.key==='Enter'))end()}
 if(node.p.id==='braids'&&c.key==='mode')attachBraids(el,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='peaks')attachPeakButton(el,c.key,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='rings'&&c.key==='e0')attachRingVoice(el,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='rings'&&c.key==='mode')attachRingModel(el,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='tides')attachTideButton(el,c.key,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='stages')attachStageButton(el,c.key,()=>node.p)
 if(node.p.id==='branches')attachBranchButton(el,c.key,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='streams')attachStreamsButton(el,c.key,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='beads'&&c.key==='e0')attachBeadsMedia(el,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='beads'&&(c.key==='e18'||c.key==='e10'))attachBeadsAssign(el,c.key,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='warps'&&c.key==='mode')attachWarpsButton(el,()=>node.p,message=>{changed();caption.textContent=message})
 if(node.p.id==='frames')attachFrameButton(el,c.key,()=>node.p,message=>{changed();caption.textContent=message})
 return paint
}

function portButton(parent,node,port,ordinal,title){
 const el=append(parent,'button','rp-port')
 el.dataset.node=node.key
 el.dataset[port.dir]=port.id
 append(el,'i','rp-nut').setAttribute('aria-hidden','true')
 port.refresh=p=>{
  if(port.name===p.label&&port.signal===p.type)return
  port.name=p.label;port.signal=p.type
  if(p.type)el.dataset.signal=p.type
  else delete el.dataset.signal
  const desc=(port.slot===null?'Studio · ':'')+(port.dir==='out'?'Output':'Input')+' · '+p.label
  el.title=desc
  el.setAttribute('aria-label',ordinal+' '+title+' · '+desc)
  if(port.legend)port.legend.textContent=p.label
 }
 port.refresh(port)
 return el
}
function jacks(node,io,art,g,plate,box,ordinal,title){
 const all=[...io.inputs.map(p=>({...p,dir:'in'})),...io.outputs.map(p=>({...p,dir:'out'}))]
 const holes=art.filter(c=>c.kind==='in'||c.kind==='out')
 // A single drilled socket can serve multiple virtual signals. Keep one
 // button at the centre (prefer the engraved direction), expose every other
 // endpoint on the separate host strip with its own cable anchor.
 for(const c of holes){
  const candidates=all.filter(p=>!p.used&&p.slot!=null&&p.slot===c.slot)
  const p=candidates.find(o=>o.dir===c.kind)||candidates[0]
  const d=c.opts.size||22
  if(!p){
   const plug=append(plate,'span','rp-blank')
   put(plug,g,c.x,c.y,d,d)
   const reason=io.unavailable?.find(u=>u.slot===c.slot)?.reason
   plug.title=c.name+(reason?' · '+reason:' · Unavailable')
   plug.setAttribute('role','img');plug.setAttribute('aria-label',plug.title)
   continue
  }
  p.used=true
  const el=portButton(plate,node,p,ordinal,title)
  el.dataset.slot=c.slot
  const pitch=Math.min(...holes.filter(o=>o!==c).map(o=>Math.hypot(c.x-o.x,c.y-o.y)),2*c.x,2*(g.w-c.x),2*c.y,2*(g.h-c.y))
  el.style.setProperty('--rp-outer',d+'em')
  el.style.setProperty('--rp-hit',Math.max(d,pitch*.96)+'em')
  el.style.left=pc(c.x/g.w);el.style.top=pc(c.y/g.h)
 }
 const extra=all.filter(p=>!p.used)
 if(extra.length){
  const strip=append(box,'div','rp-host')
  append(strip,'b','rp-host-label','Studio')
  const bank=append(strip,'div','rp-ports')
  for(const p of extra){
   const row=append(bank,'div','rp-port-row')
   portButton(row,node,p,ordinal,title)
   p.legend=append(row,'span','',p.label)
  }
 }
 // A mode change can reassign a jack without moving it. Retain the actual
 // button and any pending connection unless its slot or address changes.
 return next=>{
  if(next.inputs.length!==io.inputs.length||next.outputs.length!==io.outputs.length)return false
  const bank=next.inputs.concat(next.outputs)
  for(const [i,p] of bank.entries()){
   const old=all[i]
   if(old.slot!==p.slot||old.id!==p.id)return false
   old.refresh(p)
  }
  return true
 }
}
const refSize={w:144,h:364.25}
function reference(plate){
 const names=rows.get('volts')[3].split(',')
 const parts=[[0,72,110,'big'],[1,36,191],[2,108,191],[3,36,267],[4,108,267]].map(([i,x,y,kind='knob'])=>{
  const name=names[i]
  const label=append(plate,'span','rp-legend',name)
  put(label,refSize,x,y+32,68,14)
  return {slot:null,kind,x,y,key:'v'+i,name,opts:{}}
 })
 parts.push({kind:'screen',x:72,y:48,w:108,h:32,opts:{}})
 for(const x of [17,127])for(const y of [9,355])parts.push({kind:'screw',x,y,opts:{}})
 const id=append(plate,'b','rp-legend','D’APRÈS')
 put(id,refSize,72,332,108,16)
 return parts
}
function build(root,node,ports,onEdit,index){
 const box=append(root,'section','rack-instrument')
 box.dataset.rackNode=node.key
 const ordinal=String(index+1).padStart(2,'0')
 let redraw=[],model,refreshJacks,lights,marblesTouch,plaitsTouch,elementsPlay
 let cloudsKeys
 const light=a=>{
  if(node.p.id==='plaits'&&a)plaitsTouch?.feed?.(a,index*16)
  if(node.p.id==='clouds'&&a)cloudsKeys?.feed?.(a,index*16)
  if(node.p.id==='elements'&&a)elementsPlay?.feed(a,index*16)
  if(node.p.id==='braids'&&a?.[index*16+6])feedMenu(node.p,a,index*16)
  if(lights instanceof PanelLamps)lights.paint(node.p,a??null,index*16)
  else if(lights)paintLamps(node.p,lights,a,index*16)
 }
 const sync=()=>{
  const next=describe(node),io=ports(node.p)
  if(next.id!==model?.id||next.multi!==model?.multi||!refreshJacks(io))return render(next,io)
  for(const fn of redraw)fn()
  if(node.p.id==='frames'&&lights){
   const edit=frameEditLight(node.p)
   if(edit!=null||lights[12].scanning)lampStyle(lights[12],edit==null?0:edit/.7)
   lights[12].scanning=edit!=null
  }
  if(lights instanceof PanelLamps)lights.paint(node.p)
  else if(lights&&['peaks','tides','streams','grids'].includes(node.p.id))paintLamps(node.p,lights,null,0,true)
 }
 const change=action=>{sync();onEdit?.(node.key,node.p,action)}
 function render(next,io){
  marblesTouch?.destroy();marblesTouch=null
  plaitsTouch?.destroy();plaitsTouch=null
  model=next
  const {p}=node,{id}=next,g=geometry[id]||refSize
  const row=rows.get(p.id),title=row[1]
  redraw=[]
  lights=mixLights(p.id)?new MixLamps():clockLamps(id)?new PanelLamps():id==='beads'?new BeadsLamps():id==='yarns'?new YarnsLamps():id==='peaks'||id==='frames'||id==='streams'||id==='shelves'||id==='tides'||hasAvrLamps(id)?[]:null
  box.replaceChildren()
  box.dataset.face=id
  box.style.setProperty('--rp-w',g.w)
  box.style.setProperty('--rp-h',g.h)
  box.setAttribute('aria-label',ordinal+' · '+title)
  const head=append(box,'button','rp-head')
  head.setAttribute('aria-label','Select '+ordinal+' · '+title+' · '+words(p.id))
  append(head,'span','rp-no',ordinal)
  append(head,'b','rp-title',title)
  append(head,'span','rp-model',words(p.id))
  const caption=append(box,'div','rp-readout')
  caption.setAttribute('aria-live','polite')
  let host=box
  if(p.id==='volts'){
   railBoard(box,true)
   host=append(box,'details','rail-host')
   append(host,'summary','','Studio monitor')
  }
  const plate=append(host,'div','rp-plate')
  if(geometry[id])plate.style.backgroundImage='url("'+new URL('./faces/'+id+'.svg',document.baseURI).href+'")'
  const art=geometry[id]?layout(id):reference(plate)
  for(const raw of art){
   if(raw.kind==='in'||raw.kind==='out')continue
   const f=control(node,controlShape(p,raw),plate,g,!!onEdit,change,caption,lights)
   if(f)redraw.push(f)
  }
  if(id==='elements'&&onEdit){
   const piece=n=>Array.from(plate.children).find(el=>Number(el.dataset.slot)===n)
   let last=''
   elementsPlay=attachElementsPlay(()=>node.p,piece,change,null,(name,detail,active)=>{
    if(active)caption.textContent=last=name
    else if(caption.textContent===last)caption.textContent=last=''
   },true)
   redraw.push(elementsPlay.sync)
  }
  if(id==='marbles'&&onEdit){
   const at=n=>Array.from(plate.children).find(el=>Number(el.dataset.slot)===n)
   marblesTouch=attachMarbles({get:()=>node.p,at,update:change,gauge:byteGauge(box),rack:true})
   redraw.push(marblesTouch.sync)
  }
  if(id==='plaits'&&onEdit){
   const at=n=>Array.from(plate.children).find(el=>Number(el.dataset.slot)===n)
   plaitsTouch=attachTravel({get:()=>node.p,at,update:change,gauge:travelGauge(box),rack:true})
   redraw.push(plaitsTouch.sync)
  }
  if(id==='tides2'){
   const piece=n=>Array.from(plate.children).find(el=>Number(el.dataset.slot)===n)
   const commit=onEdit?message=>{change();caption.textContent=message}:null
   redraw.push(attachTides2Display(()=>node.p,piece,commit,null,true,box).sync)
  }
  if(id==='clouds'&&onEdit){
   const piece=n=>Array.from(plate.children).find(el=>Number(el.dataset.slot)===n)
   const meter=[3,4,5,6].map(piece)
   let label=''
   const mode=cloudsKeys=attachCloudsMode(piece(7),()=>node.p,change,()=>{
    for(let j=0;j<4;j++)mode.lamp(j,meter[j],meter[j].children[0])
    const next=mode.mode>1?mode.caption():''
    if(label!==next){
     if(next||caption.textContent===label)caption.textContent=next
     label=next
    }
   },undefined,{write:piece(8),freeze:piece(2),rack:true})
   redraw.push(()=>mode.sync())
  }
  if(id==='braids'&&onEdit)redraw.push(braidsDesk(box,()=>node.p,message=>{change();caption.textContent=message}))
  if(id==='peaks'&&onEdit)redraw.push(peakDesk(box,()=>node.p,message=>{change();caption.textContent=message}))
  if(id==='warps'&&onEdit){
   const [main,knob,carrier]=[2,3,4].map(slot=>Array.from(plate.children).find(el=>Number(el.dataset.slot)===slot).children[0])
   const paint=()=>{
    main.style.backgroundColor=knob.style.backgroundColor=warpsLamp(node.p,2)||''
    carrier.style.backgroundColor=warpsLamp(node.p,4)||''
   }
   redraw.push(warpsDesk(box,()=>node.p,message=>{change();caption.textContent=message},true,paint),paint)
  }
  if(id==='frames'&&onEdit)redraw.push(frameDesk(box,()=>node.p,message=>{change();caption.textContent=message}))
  refreshJacks=jacks(node,io,art,g,plate,box,ordinal,title)
  for(const fn of redraw)fn()
  light(null)
 }
 sync()
 return {box,sync,light,cancel:()=>{plaitsTouch?.destroy();marblesTouch?.destroy()}}
}
export function renderPanels(parent,nodes,ports,onEdit,customPanel){
 const root=parent.ownerDocument.createElement('div')
 root.className='rack-panels'
 const items=new Map()
 for(const [i,node] of nodes.entries())items.set(node.key,node.p.id==='inflection'&&customPanel?customPanel(root,node,i):build(root,node,ports,onEdit,i))
 const panels=Array.from(items.values())
 parent.replaceChildren(root)
 return {
  cancel(){for(const item of panels)item.cancel()},
  light(a,visible){
   for(const panel of panels)if(!visible||visible.has(panel.box))panel.light(a)
  },
  sync(key){if(key==null)for(const item of items.values())item.sync();else items.get(key)?.sync()},
  select(key){for(const [k,item] of items)item.box.classList.toggle('rp-active',key===k)}
 }
}
