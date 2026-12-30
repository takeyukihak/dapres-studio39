// D’APRÈS / Inflection. GPL-3.0-or-later.
import {clamp,Curve,preset,even,scores,valid,signals} from './inflection-core.js'
import {hardware} from './inflection-hardware.js'
import {Display,project} from './inflection-view.js'
import {waveFile} from './imprint-wav.js'
const $=id=>document.getElementById('i-'+id)
const txt=(id,t)=>$(id).textContent=t
const pressed=(el,v)=>el.setAttribute('aria-pressed',String(v))
const keys=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B']
const note=n=>keys[n%12]+(Math.floor(n/12)-1)
const json=JSON.stringify
const key='dapres.inflection.1'
function download(file,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),18000)
}
export function mount({context,compile,hold,kept}){
 const display=new Display($('curve'),$('scope'))
 let p=preset(),voice=0,loop=true,vol=.62,active=false,frame=null,selection=null,raf=0
 let ctx,moduleReady,node,loading=false,revision=0,url,rec=false,timer,msgTimer
 const undo=[],knobs=[],art=[...document.querySelectorAll('[data-art]')],tabs=[...document.querySelectorAll('[data-voice]')]
 const panel=hardware({patch:()=>p,voice:()=>voice,loop:()=>loop,running:()=>!!node,note,
  persist:()=>persist(),changed,before,redraw:draw})
 const snapshots=()=>({format:'Dapres.Inflection/1',patch:p,voice,loop})
 const snapshot=()=>json(snapshots())
 const persist=()=>{try{localStorage.setItem(key,snapshot())}catch{}}
 function decode(data){
  if(data?.format!=='Dapres.Inflection/1'||![0,1].includes(data.voice)||typeof data.loop!=='boolean'||!valid(data.patch))throw Error('Invalid Inflection patch.')
  const {t,h,art,bpm,root,span}=data.patch
  return {p:{h,t,art,bpm,root,span},voice:data.voice,loop:data.loop}
 }
 function apply(data){
  const state=decode(data);p=state.p;voice=state.voice;loop=state.loop
  send({patch:p,voice,loop});sync();persist()
 }
 function before(){
  const v=snapshot()
  if(undo.at(-1)!==v)undo.push(v)
  if(undo.length>64)undo.shift()
  $('undo').disabled=false
 }
 const report=(s,t=3700)=>{clearTimeout(timer);txt('status',s);if(s&&t)timer=setTimeout(()=>txt('status',''),t)}
 const message=s=>{clearTimeout(msgTimer);txt('msg',s);msgTimer=setTimeout(()=>txt('msg',''),4800)}
 const send=m=>node?.port.postMessage(m)
 function draw(){
  if(!active||raf)return
  raf=requestAnimationFrame(()=>{
   raf=0;if(!active)return
   display.draw(p,selection,frame);panel.render(frame)
   txt('point',selection===null?'Drag any yellow point':'Point '+(selection+1)+' / '+Math.round(p.t[selection]*100)+'% · '+Math.round(p.h[selection]*100)+'%')
   txt('reading',frame&&frame.x<1?note(frame.note)+'  /  '+Math.round(100*frame.cv)+'%':'Envelope / Gate')
  })
 }
 function transport(){
  panel.render(frame)
  txt('play',loading?'Loading…':node?'Stop':'Play');$('play').disabled=loading
  $('play').classList.toggle('is-playing',!!node)
  $('rec').classList.toggle('is-playing',rec);txt('rec',rec?'Stop take':'Record WAV')
  $('rec').disabled=loading
 }
 function sync(){
  const c=new Curve(p)
  txt('count',c.count+' attack'+(c.count===1?'':'s'))
  txt('clock','4 beats / '+(c.period/1000).toFixed(2)+' s')
  $('shape').value=p.art;txt('value',p.art+'%')
  for(const b of art)pressed(b,+b.dataset.art===p.art)
  for(const b of tabs)pressed(b,+b.dataset.voice===voice)
  for(const [i,el] of [...$('presets').firstElementChild.children].entries())pressed(el,json(preset(i))===json(p))
  for(const [k,inp,out] of knobs){inp.value=p[k];out.textContent=k==='root'?note(p[k]):k==='span'?p[k]+' st':p[k]}
  txt('loop',loop?'Loop on':'Loop off');pressed($('loop'),loop)
  txt('source',voice?'Current / Tides II':'Resonance / Rings')
  txt('voice-info',voice?'Current sends the pitch to the oscillator’s V/oct input. The slope changes the shape of the wave and the spacing of its four phases.':'Each attack taps the resonator. The moving line keeps rubbing its surface, changing pressure with height and shifting the point of contact as it rises or falls.')
  $('undo').disabled=!undo.length;panel.sync();draw()
 }
 function changed(){send({patch:p});sync()}
 function replace(q){before();p=q;changed();persist()}
 function stop(){
  revision++;loading=false
  if(node){
   const old=node
   if(rec)send({rec:false})
   send({volume:0});node=null
   setTimeout(()=>{old.port.postMessage({exit:true});old.disconnect()},85)
  }
  frame=null;rec=false;transport();draw()
 }
 function receive(n,m){
  if(m.pcm){n.parts.push(m.pcm.subarray(0,m.count));return}
  if(m.done){
   if(!n.parts.length)return
   if(url)URL.revokeObjectURL(url)
   url=URL.createObjectURL(waveFile(n.parts));n.parts=[]
   const a=$('wav');a.href=url;a.download='Inflection.wav';a.hidden=false
   if(node===n){rec=false;transport();report('Take ready. Choose Save WAV.')}
   return
  }
  if(n!==node)return
  if(m.ended){stop();return}
  if(m.wave){frame=m;draw()}
 }
 async function start(record=false){
  if(loading||node||!active)return
  const id=++revision;loading=true;transport();report('')
  try{
   ctx=context()
   if(!ctx.audioWorklet||ctx.sampleRate!==48000)throw Error('Open in a browser with 48 kHz Web Audio support.')
   const ready=ctx.resume()
   moduleReady??=ctx.audioWorklet.addModule(new URL('./inflection-worklet.js',import.meta.url)).catch(e=>{moduleReady=null;throw e})
   const [a,b]=await Promise.all([compile('rings'),compile('tides2'),moduleReady,ready])
   if(id!==revision||!active)return
   const n=new AudioWorkletNode(ctx,'inflection',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{patch:p,modules:[a,b],loop,voice,volume:vol,rec:record}})
   n.parts=[];n.port.onmessage=({data})=>receive(n,data)
   n.onprocessorerror=()=>{if(node===n){stop();report('Audio interrupted. Press Play to restart.',0)}}
   n.connect(ctx.destination);node=n;rec=record
  }catch(e){if(id===revision){stop();report(e.message||'Unable to start audio.',0)}}
  finally{if(id===revision){loading=false;transport()}}
 }
 const strike=()=>{if(node){ctx.resume();send({trigger:true})}else start()}
 $('play').onclick=()=>node?stop():start()
 $('hit').onclick=strike
 $('loop').onclick=()=>{loop=!loop;send({loop});sync();persist()}
 $('volume').oninput=e=>{vol=+e.target.value/100;send({volume:vol})}
 $('rec').onclick=()=>{
  if(!node){start(true);return}
  if(!rec&&frame?.x===1)send({trigger:true})
  rec=!rec;send({rec});transport();if(rec)report('Recording up to 60 seconds.')
 }
 for(const b of tabs)b.onclick=()=>{voice=+b.dataset.voice;send({voice});sync();persist()}
 for(const b of art)b.onclick=()=>{before();p.art=+b.dataset.art;changed();persist()}
 function bind(el,k){
  let editing=false
  el.oninput=()=>{if(!editing){before();editing=true}p[k]=+el.value;changed()}
  el.onchange=el.onblur=()=>{editing=false;persist()}
 }
 bind($('shape'),'art')
 for(const [k,title,lo,hi] of [['bpm','BPM',30,240],['root','Root',30,54],['span','Span',0,24]]){
  const l=document.createElement('label'),out=document.createElement('output'),inp=document.createElement('input')
  inp.type='range';inp.min=lo;inp.max=hi;inp.setAttribute('aria-label',title);bind(inp,k)
  l.append(title,out,inp);$('knobs').append(l);knobs.push([k,inp,out])
 }
 for(const [i,[name]] of scores.entries()){
  const b=document.createElement('button');b.textContent=name;b.onclick=()=>replace(preset(i));$('presets').firstElementChild.append(b)
 }
 const rotate=document.createElement("button");rotate.textContent="Rotate heights";rotate.onclick=()=>replace({...p,h:[p.h[7],...p.h.slice(0,7)]});$("even").after(rotate)
 $('undo').onclick=()=>{if(undo.length)apply(JSON.parse(undo.pop()))}
 $('even').onclick=()=>replace({...p,t:even()})
 $('flip').onclick=()=>replace({...p,h:[...p.h].reverse(),t:p.t.map(x=>1-x).reverse()})
 const canvas=$('curve')
 let pointer=null,down=null
 function coords(e){
  const b=canvas.getBoundingClientRect()
  return project((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
 }
 function move(i,x,y){
  p.h[i]=y<.023?0:clamp(y)
  p.t[i]=clamp(x,i?p.t[i-1]+.047:.024,i===7?.976:p.t[i+1]-.047)
  changed()
 }
 canvas.onpointerdown=e=>{
  if(pointer!==null||e.button!==0)return
  pointer=e.pointerId;canvas.setPointerCapture(pointer)
  const [x,y]=coords(e);let i=0
  for(let j=1;j<8;j++)if(Math.abs(p.t[j]-x)<Math.abs(p.t[i]-x))i=j
  selection=i;before()
  const near=Math.abs(y-p.h[i])*canvas.clientHeight*.77<23
  down={dx:p.t[i]-x,dy:near?p.h[i]-y:0}
  if(!near)move(i,p.t[i],y)
  if(!node)start()
  else if(!loop&&frame?.x===1)strike()
  draw()
 }
 canvas.onpointermove=e=>{
  if(pointer!==e.pointerId)return
  const [x,y]=coords(e)
  move(selection,x+down.dx,y+down.dy)
 }
 canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{
  if(pointer===e.pointerId){pointer=null;selection=null;persist();draw()}
 }
 canvas.onkeydown=e=>{
  if(e.code==='Space'){e.preventDefault();strike();return}
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault();selection??=0
  const i=selection,dx=(e.key==='ArrowRight')-(e.key==='ArrowLeft'),dy=(e.key==='ArrowUp')-(e.key==='ArrowDown')
  if(dx&&!e.shiftKey)selection=(i+dx+8)%8
  else{before();move(i,p.t[i]+dx*.01,p.h[i]+dy*.03);persist()}
  draw()
 }
 canvas.onblur=()=>{if(pointer===null){selection=null;draw()}}
 $('save').onclick=()=>download(new Blob([snapshot()],{type:'application/json'}),'Inflection.json')
 $('open').onclick=()=>$('file').click()
 $('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return
  try{
   if(f.size>10000)throw Error()
   const doc=JSON.parse(await f.text());decode(doc);before();apply(doc);message('Patch loaded.')
  }catch{message('Choose an Inflection patch saved here.')}
  e.target.value=''
 }
 $('cv').onclick=()=>{
  download(waveFile([signals(p)]),'Inflection-CV-Gate.wav')
  message('Control signals only. Left is CV, right is gate. Do not play through speakers.')
 }
 $('keep').onclick=()=>{hold(new Curve(p).score(),'Inflection');message('Curve kept. Choose another instrument to play it.')}
 $('read').onclick=()=>{
  const score=kept()
  if(!score)return message('Keep a score in another instrument first.')
  const h=even().map((_,i)=>Math.max(...score.cells.slice(i*4,i*4+4)))
  replace({...p,h,t:even()});message('Loaded from '+score.title+'.')
 }
 try{apply(JSON.parse(localStorage.getItem(key)))}catch{}
 new ResizeObserver(draw).observe(canvas)
 window.addEventListener('pagehide',()=>{if(active){persist();stop()}})
 return {
  open(playing){active=true;panel.open();sync();transport();if(playing)start()},
  close(){const playing=!!node||loading;active=false;panel.close();stop();return playing}
 }
}
