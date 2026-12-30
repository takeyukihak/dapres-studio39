import {exportTrace} from './map-samples.js'
import {rateFor} from './marbles-panel.js'
const $=id=>document.getElementById(id)
export function traceDesk(current,mapSource,refresh,postMap){
 const bar=$('research')
 const range=$('sampleCursor')
 const buttons=Array.from(bar.querySelectorAll('button[data-range]'))
 let span=0,split=false,delta=0,near={}
 const focus=()=>current().source||current().view
 const timeline=()=>focus()?.timeline
 function mode(n){
  span=n
  split=span===1024&&current().view?.id==='rings'
  if(!n||!current().held)delta=0
  sync()
  const {view,source}=current()
  view?.paint();source?.paint()
 }
 function sync(){
  const {view,held,source}=current()
  const rings=view?.id==='rings',m=mapSource()
  bar.hidden=!rings&&!m
  if(bar.hidden)return
  const t=timeline()
  const limit=t?Math.min(t.packets.length*1024,span===1024?192000:span):1024
  delta=held&&span?Math.min(delta,Math.max(0,limit-1)):0
  if(t){
   t.span=span
   t.back=span===1024&&held?Math.floor(delta/1024):0
  }
  for(const b of buttons){
   b.hidden=!m&&+b.dataset.range!==0&&+b.dataset.range!==1024
   b.setAttribute('aria-pressed',+b.dataset.range===span)
  }
  $('overview').textContent=m?'Sequence':'Resonance'
  $('pinScope').textContent=rings?'Odd / Even':'21 ms'
  const shift=(t?.back||0)*1024,offset=delta-shift
  if(view){
   view.shiftSamples=shift
   view.pastJacks=shift&&rings?t.selected()?.ringJacks:null
  }
  if(t)t.offset=offset
  if(view){
   view.zoomSecond=span===48000
   view.showOutputs=split
   view.inspectOffset=offset
   view.markTime=!!(held&&t&&t.size()&&!split)
  }
  if(m){
   $('editBypass').textContent=m.original?'Extension off':m.paintBypass?'Edits off':'Edits on'
   $('editBypass').disabled=!!m.original
   $('editBypass').setAttribute('aria-pressed',!m.original&&!m.paintBypass)
   $('rateLaw').value=String(m.extras[24]||0)
   $('rateKnob').hidden=!m.extras[24]
   if(m.extras[24]){
    $('mapRate').value=m.extras[25]
    $('rateSemitones').textContent=+rateFor(m).toFixed(2)+' st'
   }
  }
  $('cursorBar').hidden=!held||!span||!view?.f||!(t?.size()||view.f.ringJacks)
  $('seek').hidden=$('cursorBar').hidden||!t
  if(!$('seek').hidden){
   near=t.neighbors(delta,limit)
   const kind=rings?'hit':'T2'
   for(const [id,label] of [['earlier','Prev '],['later','Next ']]){
    $(id).disabled=near[id]===null
    $(id).textContent=label+kind
   }
  }
  if(!$('cursorBar').hidden){
   range.min=String(1-Math.min(t?.size()||1024,limit-shift))
   range.value=String(-offset)
   $('sampleTime').textContent='n '+((t?.end??view.f.rendered)-delta)+'   /   '+(-delta/48).toFixed(3)+' ms'
  }else range.value='0'
  const src=focus()?.f
  $('traceFile').disabled=!view?.f||!(view.f.ringJacks||src?.samples)||!!source&&(!src?.samples||src.preview&&!rings||src.sample!==view.f.rendered)
  if((rings||view?.id==='marbles')&&!current().midi){
   $('legend').textContent=split?'Odd + Even   /   Jack volts   ·   21.33 ms':span?(rings?'Resonance + T / X / Y':'Gates + voltages')+'   /   '+(span===1024?'21.33 ms':(span/48000)+' s'):source?'Tap T for rhythm   /   Tap X or Y for pitch':view.label
  }
  $('traceTip').textContent=span===1024?(rings?'21.33 ms   /   Red marks a strum':'21.33 ms   /   1,024 samples'):!span?(m?'Dots mark repeats':'Peak history   /   4 s'):src?.preview?'Recorded outputs':'Red marks rests'
 }
 for(const b of buttons)b.onclick=()=>mode(+b.dataset.range)
 function seek(value){
  if(value===null||!current().held)return
  delta=value
  sync();current().view?.paint();current().source?.paint()
 }
 for(const id of ['earlier','later'])$(id).onclick=()=>seek(near[id])
 range.oninput=()=>seek((timeline()?.back||0)*1024-Number(range.value))
 $('traceFile').onclick=()=>{
  const {view,source}=current()
  const frame=timeline()?.selected(timeline().offset)
  if(frame)return exportTrace(frame)
  if(view?.f)exportTrace(source?{...view.f,sourceMap:source.f}:view.f)
 }
 $('editBypass').onclick=()=>{const m=mapSource();m.paintBypass=!m.paintBypass;postMap();refresh()}
 $('rateLaw').onchange=()=>{
  const p=mapSource()
  p.extras[24]=Number($('rateLaw').value)
  postMap();refresh()
 }
 $('mapRate').oninput=()=>{mapSource().extras[25]=Number($('mapRate').value);postMap();refresh()}
 return {sync,reset(){span=0;split=false;delta=0;range.value='0'}}
}
