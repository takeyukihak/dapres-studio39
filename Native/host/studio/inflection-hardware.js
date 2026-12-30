// D’APRÈS / Inflection. Original software panel, GPL-3.0-or-later.
// Controls share the existing patch and transport. No second audio context.
import {clamp,Curve,preset} from './inflection-core.js'
const $=id=>document.getElementById(id)
const list=s=>Array.from($('ih-plate').querySelectorAll(s))
const colours=['#00a2a8','#efa623','#db4061'],off='#424347'
const pct=v=>Math.round(v*100)+'%'
const set=(el,k,val)=>{if(el.getAttribute(k)!==String(val))el.setAttribute(k,val)}
const lamp=(el,c)=>set(el,'fill',c)
export function hardware(api){
 const root=$('original29'),plate=$('ih-plate'),base=preset()
 const lamps=list('[data-lamp]'),lights=list('[data-light]'),ports=list('[data-jack]'),zones=list('[data-zone]')
 const knobs=list('[data-dial]'),faders=list('[data-fader]'),buttons=list('[data-key]')
 const controls=knobs.concat(faders)
 const titles={art:'Articulation',root:'Root',span:'Span',bpm:'Tempo'}
 const limits={art:[0,100],bpm:[30,240],root:[30,54],span:[0,24]}
 const time=k=>k[0]==='t',height=k=>k[0]==='h'
 const keyOf=el=>el.dataset.dial||'h'+el.dataset.fader
 const get=(p,k)=>time(k)||height(k)?p[k[0]][+k[1]]:p[k]
 const bounds=(p,k)=>{
  const j=+k[1]
  if(time(k))return [j?p.t[j-1]+.047:.024,j===7?.976:p.t[j+1]-.047]
  return height(k)?[0,1]:limits[k]
 }
 const desc=(p,k)=>{
  const v=get(p,k),i=+k[1]+1
  if(height(k))return 'Level '+i+' / '+(v?pct(v):'Rest')
  if(time(k))return 'Time '+i+' / '+(v*4).toFixed(2)+' beats'
  return titles[k]+' / '+({root:api.note(v),span:v+' st',bpm:v+' BPM',art:v+'%'})[k]
 }
 let current=new URL(location.href).searchParams.get('view')==='hardware'
 let last=null,down=null,selected=null,active=false,edges=0,blink=0,taps=[],messageTimer=0,transient=0
 const show=s=>{$('ih-reading').textContent=s}
 function display(){
  clearTimeout(messageTimer)
  if(selected)show(desc(api.patch(),selected))
  else show('Drag a knob or fader')
 }
 function hint(text){
  clearTimeout(messageTimer);show(text)
  messageTimer=setTimeout(display,2900)
 }
 function setView(next,push){
  current=next
  if(push){
   const u=new URL(location.href)
   if(next)u.searchParams.set('view','hardware');else u.searchParams.delete('view')
   history.replaceState(null,'',u.pathname+u.search+u.hash)
  }
  root.classList.toggle('hardware29',next)
  $('ih-bank').hidden=!next
  $('ih-reading').hidden=!next
  set($('ih-view'),'aria-pressed',next);set($('ih-curve'),'aria-pressed',!next)
  if(next){display();sync()}
  api.redraw()
 }
 $('ih-view').onclick=()=>setView(true,true)
 $('ih-curve').onclick=()=>setView(false,true)
 function change(el,val){
  const k=keyOf(el),p=api.patch(),[lo,hi]=bounds(p,k)
  val=clamp(val,lo,hi)
  if(height(k))p.h[+k[1]]=val<.012?0:val
  else if(time(k))p.t[+k[1]]=val
  else p[k]=Math.round(val)
  selected=k;display();api.changed()
 }
 for(const el of controls){
  const key=keyOf(el)
  el.onpointerdown=e=>{
   if(e.button!==0||down)return
   el.setPointerCapture(e.pointerId)
   const p=api.patch(),[lo,hi]=bounds(p,key),v=get(p,key)
   const b=plate.getBoundingClientRect(),heightScale=b.height/560
   const y=(e.clientY-b.top)/heightScale
   selected=key;display();api.before()
   down={el,id:e.pointerId,x:e.clientX,y:e.clientY,origin:v,len:hi-lo,scale:heightScale}
   if(height(key)&&Math.abs(331-80*v-y)>14&&!e.shiftKey){
    change(el,(331-y)/80);down.origin=get(p,key)
   }
  }
  el.onpointermove=e=>{
   if(!down||down.el!==el||down.id!==e.pointerId)return
   const dy=down.y-e.clientY,dx=e.clientX-down.x
   const v=height(key)?dy/(80*down.scale):(dy+.35*dx)/150
   change(el,down.origin+v*down.len/(e.shiftKey?8:1))
  }
  el.onlostpointercapture=el.onpointercancel=el.onpointerup=e=>{
   if(down?.id!==e.pointerId||down.el!==el)return
   down=null;api.persist()
  }
  el.ondblclick=e=>{
   e.preventDefault();api.before();change(el,get(base,key));api.persist()
  }
  el.onkeydown=e=>{
   if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Home','End'].includes(e.key))return
   e.preventDefault();const p=api.patch(),[lo,hi]=bounds(p,key)
   const delta=height(key)?.01:time(key)?.0025:1
   const dir=e.key==='ArrowUp'||e.key==='ArrowRight'?1:-1
   api.before();change(el,e.key==='Home'?lo:e.key==='End'?hi:get(p,key)+dir*delta);api.persist()
  }
  el.onfocus=()=>{selected=key;display()}
 }
 function tap(){
  const now=performance.now()
  const interval=now-taps.at(-1)
  if(interval>2010||interval<235)taps=[]
  taps.push(now);if(taps.length>5)taps.shift()
  if(taps.length===1){hint('Clock / Tap again');return}
  api.before();change(knobs.find(el=>el.dataset.dial==='bpm'),60000*(taps.length-1)/(now-taps[0]));api.persist()
  hint('Clock / '+api.patch().bpm+' BPM')
 }
 const actions={play:()=>$('i-play').click(),loop:()=>$('i-loop').click(),flip:()=>$('i-flip').click(),
  res:()=>document.querySelector('[data-voice="0"]').click(),cur:()=>document.querySelector('[data-voice="1"]').click(),
  strike:()=>$('i-hit').click(),clock:tap}
 const guide={env:'ENV / Generated envelope',gate:'GATE / High during a group',pitch:'V/OCT / 0 V at C3',edge:'ONSET / One pulse per attack'}
 for(const b of buttons){
  const k=b.dataset.key
  b.onclick=()=>{
   selected=null
   if(actions[k])actions[k]()
   if(guide[k])hint(guide[k])
   if(k==='flip'){hint('Reversed');blink=performance.now()+170;setTimeout(()=>render(last),185)}
   if(k==='strike'){hint('Strike');transient=performance.now()+120;setTimeout(()=>render(last),130)}
   if(k==='loop')hint(api.loop()?'Loop on':'Loop off')
   if(k==='res'||k==='cur')hint(k==='cur'?'Current / Tides II':'Resonance / Rings')
   render(last)
  }
  b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)b.onclick()}}
 }
 let curve=new Curve(base)
 function sync(){
  if(!current||!active)return
  const p=api.patch()
  curve.configure(p)
  for(const el of controls){
   const k=keyOf(el),v=get(p,k),[lo,hi]=bounds(p,k)
   const num=x=>+(x*(height(k)||time(k)?100:1)).toFixed(3)
   set(el,'aria-valuemin',num(lo));set(el,'aria-valuemax',num(hi));set(el,'aria-valuenow',num(v));set(el,'aria-valuetext',desc(p,k))
   if(height(k))set(el.querySelector('[data-thumb]'),'transform','translate(0 '+(331-v*80)+')')
   else{
    const norm=(v-lo)/(hi-lo)
    set(el.querySelector('[data-spin]'),'transform','rotate('+(-140+280*norm)+')')
   }
  }
  zones.forEach((el,i)=>set(el,'opacity',i===Math.round(p.art/50)?1:.4))
  if(selected)display()
  render(last)
 }
 function render(f){
  last=f
  if(!active||!current)return
  const now=performance.now(),playing=api.running()
  const on={play:playing,loop:api.loop(),res:!api.voice(),cur:!!api.voice(),flip:now<blink}
  for(const el of lights)lamp(el,on[el.dataset.light]?el.dataset.light==='play'?'#ffca1d':'#15c3bb':'#171719')
  for(const el of buttons)if(el.dataset.key in on&&el.dataset.key!=='flip')set(el,'aria-pressed',on[el.dataset.key])
  const live=f&&f.x<1&&playing
  if(f?.edge&&live)edges=now+85
  lamps.forEach((el,i)=>lamp(el,live&&i===f.step?(f.gate?'#ffbd08':'#ef4775'):curve.fired[i]?colours[0]:off))
  const jack={strike:now<transient,clock:live&&f.x*4%1<.12,gate:live&&f.gate,pitch:live&&f.gate,env:live&&f.cv>.06,edge:live&&now<edges}
  for(const el of ports)lamp(el,jack[el.dataset.jack]?(el.dataset.jack==='edge'?'#ff5279':'#f7d548'):'#37373a')
  const volts=(live&&f.gate?(f.note-48)/12:0).toFixed(2)
  $('ih-env').textContent=live?pct(f.cv):'0%'
  $('ih-gate').textContent=jack.gate?'High':'Low'
  $('ih-pitch').textContent=live&&f.gate?volts+' V':'–'
  $('ih-onset').textContent=curve.count+' / bar'
 }
 return {sync,render,open(){active=true;selected=null;last=null;setView(current,false)},close(){active=false;last=null;taps=[];selected=null;down=null}}
}
