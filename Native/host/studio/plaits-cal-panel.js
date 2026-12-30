import {meterSource,pitchFit,validPlaitsTrim} from './plaits-cal.js'

// Ui::ReadSwitches runs every fourth 4 kHz Poll. A switch starting at FF
// reaches 80 after seven closed samples, 00 at eight. The latter increments
// press_time_ for the first time. Pointer duration is measured in ms.
export const chordTime=2007
export function calDesk(root,get,update,now,at,rack){
 root.replaceChildren()
 let p=get(),stage='',first=null,review=null,feed=null,seen=-Infinity
 let id=-1,ref=0,message='',down=null,timer=0
 const make=(parent,tag,cls)=>{
  const el=(parent.ownerDocument||document).createElement(tag)
  el.className=cls;parent.append(el);return el
 }
 const line=make(root,'div','pc-title'),title=make(line,'b',''),value=make(line,'span','')
 const desc=make(root,'div','pc-text'),meter=make(root,'div','pc-bars')
 const bars=Array.from({length:8},()=>make(meter,'i',''))
 const detail=make(root,'div','pc-text'),keys=make(root,'div','pc-buttons')
 const action=fn=>{
  const b=make(keys,'button','')
  b.type='button';b.onclick=()=>{if(p===get()&&armed())fn()}
  return b
 }
 const armed=()=>p?.id==='plaits'&&p.extras[26]>=3
 const fresh=()=>feed&&now()-seen<220
 const source=n=>{
  if(n===ref)return false
  ref=n;meterSource(p,n);feed=null;message=''
  return true
 }
 const stop=()=>{clearTimeout(timer);timer=0;down=null}
 function reset(){
  stop();stage='';message='';first=review=feed=null;seen=-Infinity;id=-1
  return source(0)
 }
 function begin(){
  if(!armed()||stage)return
  stage='C1';message='';show()
 }
 function fire(){
  if(!armed())return
  if(!stage){begin();return}
  if(stage==='Error'){reset();show();return}
  if(stage==='Review')return
  if(!fresh()){message='Play to read the converter.';show();return}
  if(!(feed[8]&2)){message='Connect V/oct or choose a DC reference.';show();return}
  if(stage==='C1'){
   first=Array.from(feed.slice(0,8));stage='C3';message='';show();return
  }
  review={enabled:true,words:[...first,feed[1]]}
  stage=validPlaitsTrim(review)?'Review':'Error'
  if(source(0))update()
  show()
 }
 const main=action(()=>{
  if(stage==='Review'){
   p.plaitsTrim=review;reset();update();show();return
  }
  fire()
 })
 const reference=action(()=>{
  const refV=stage==='C1'?1:3
  if(source(ref===refV?0:refV))update()
  show()
 })
 const back=action(()=>{
  if(stage){if(reset())update()}
  else if(p.plaitsTrim){p.plaitsTrim={...p.plaitsTrim,enabled:!p.plaitsTrim.enabled};update()}
  show()
 })
 const clear=action(()=>{if(!stage){delete p.plaitsTrim;update();show()}})
 const pins=['Model','V/oct','FM','Harmonics','Timbre','Morph','Trigger','Level']
 let prev=''
 function show(){
  root.hidden=!armed()
  if(root.hidden)return
  const t=p.plaitsTrim,taking=stage==='C1'||stage==='C3',current=fresh()
  const data=stage==='Review'||stage==='Error'?review?.words:stage?'':t?.words
  const fit=data&&pitchFit(data[1],data[8])
  title.textContent=stage||'V/oct trim'
  value.textContent=taking?current?feed[1].toFixed(1)+' ADC':'No live data':stage==='Error'?'Span rejected':fit?'×'+fit.scale.toFixed(3):'Nominal'
  desc.textContent=taking?(stage==='C1'?'Apply +1 V. Zero the other inputs.':'Apply +3 V. Let pitch settle.')+' Press either model button.':
   stage==='Error'?'Pitch span outside the firmware window. Previous trim retained.':
   stage==='Review'?'C1 '+data[1].toFixed(1)+'   /   C3 '+data[8].toFixed(1)+'   ·   Offset '+fit.offset.toFixed(3):
   (t?(t.enabled&&!p.original?'User trim':'Bypassed')+'   /   ':'')+'Hold both model buttons for 2 s.'
  const visible=data||(taking&&current?feed:null)
  meter.hidden=!visible
  if(visible)for(let j=0;j<8;j++){
   const v=visible[j],a=bars[j]
   a.style.height=Math.max(2,Math.abs(v)*100/32768)+'%'
   a.style.backgroundColor=v<0?'#fe021e':'#0048bd'
   a.title=pins[j]+' '+v.toFixed(1)
  }
  detail.textContent=message||(taking?(ref?'DC '+ref+' V · Cables override DC.':'Live jacks · DC opens other local inputs.'):
   data?'ADC   '+Array.from(data).slice(0,8).map(v=>Math.round(v)).join('  '):'Virtual ADC · Play to sample.')
  main.textContent=stage==='Review'?'Apply trim':stage==='Error'?'Dismiss':taking?'Read '+stage:'Calibrate'
  reference.hidden=!taking
  reference.textContent=ref===(stage==='C1'?1:3)?'Live inputs':stage==='C1'?'DC +1 V':'DC +3 V'
  back.hidden=!stage&&!t;back.textContent=stage?'Cancel':t?.enabled?'Bypass':'Enable'
  clear.hidden=!!stage||!t;clear.textContent='Clear'
  lamps()
 }
 function lamps(){
  if(!rack)return
  const layer=led()
  if(!layer&&!prev)return
  prev=layer
  const counter=(Math.floor(now()/16)&31),triangle=counter<16?counter:31-counter
  ;[4,7,8,9,10,11,14,15].forEach((slot,i)=>{
   const lamp=at(slot)?.children[0]
   if(!lamp)return
   const color=layer==='Error'?'#fe021e':i?'#29292c':layer==='C1'?'#75d689':'#efbd31'
   lamp.style.backgroundColor=layer?color:''
   lamp.style.opacity=layer?String(i&&layer!=='Error'?1:triangle/16):''
  })
 }
 function led(){return stage==='Review'?'':stage}
 return {armed,led,fire,active:()=>!!stage,begin,
  press(t){
   if(!armed()||stage)return
   down=t
   timer=setTimeout(()=>{if(down!==null&&get()===p)begin()},chordTime)
  },
  release(t,abort){
   if(down===null)return false
   const long=t-down>=chordTime||!!stage
   stop()
   if(abort){if(stage){reset();show()}return false}
   if(long){begin();return false}
   return true
  },
  feed(a,n=0){
   if(!armed()||p!==get()||!a?.[n+11]||a[n+10]===id)return
   id=a[n+10];feed=a.slice(n,n+12);seen=now()
   if(stage){message='';show()}
  },
  sync(){
   if(p!==get()||!armed()){reset();p=get()}
   show()
  },
  cancel(destroy=false){
   const old=p,changed=reset()
   if(destroy)root.hidden=true
   else show()
   if(changed)queueMicrotask(()=>{if(get()===old)update()})
  }
 }
}
