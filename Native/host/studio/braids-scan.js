// Studio contact editor. Each column represents a simultaneous sample of
// PC13, PC14 and PC15. All decoding and menu operations stay in Braids.
const cases=[
 ['Forward',0,[5,1,3,7,7,7,7,7]],
 ['Reverse',0,[3,1,5,7,7,7,7,7]],
 ['Missed edge',0,[1,7,1,7,1,7,1,7]],
 ['Contact bounce',0,[5,1,5,1,3,7,7,7]],
 ['Click and turn',8,[7,7,7,7,7,5,1,3]],
 ['Hold and turn',805,[4,0,2,6,7,7,7,7]],
 ['Blank',0,[7,7,7,7,7,7,7,7]]
]
const direction=v=>v>0?'+'+v:String(v)
const switchBits=x=>(x&255).toString(2).padStart(8,'0')
export class BraidsScan{
 constructor(face){
  this.face=face
  this.choose(0)
 }
 get active(){return this.cursor>0&&this.cursor<8}
 clear(){
  this.cursor=this.turns=this.clicks=this.holds=this.elapsed=0
  this.samples=[]
  this.last=null
 }
 choose(i){
  if(this.active||!Number.isInteger(i)||!cases[i])return
  this.clear()
  this.index=i;this.lead=cases[i][1];this.pins=[...cases[i][2]]
 }
 edit(i,bit){
  if(this.active||!Number.isInteger(i)||i<0||i>7||![1,2,4].includes(bit))return
  this.clear();this.pins[i]^=bit
 }
 setLead(value){
  if(this.active||!Number.isFinite(value))return
  this.clear()
  this.lead=Math.max(0,Math.min(806,Math.round(value)))
 }
 sample(n,pins,tail=false){
  const m=this.face,w=m.w
  const latched=w.contactBits()&256
  m.transact('sample',()=>w.scan(n,pins))
  const word=w.encoderSample(),history=word&255
  // This reads the firmware increment and debouncer after Poll. The
  // release marker is a click only without the long-press inhibit latch.
  const turn=((word>>>24)&3)-1,inhibit=!!(word&(1<<26))
  const click=history===127&&!inhibit,hold=inhibit&&!latched
  this.turns+=turn;this.clicks+=+click;this.holds+=+hold
  this.elapsed+=n
  this.last={word,turn,click,hold,tail,ms:this.elapsed}
  this.samples.push(this.last)
 }
 step(){
  if(!this.active){
   this.clear()
   this.face.notice=''
   if(this.lead)this.sample(this.lead,6)
  }
  this.sample(1,this.pins[this.cursor++])
  if(this.cursor===8){
   // Complete the release in the real debounce state machine. No click
   // is injected. Record all eight samples including any release event.
   for(let i=0;i<8;i++)this.sample(1,7,true)
  }
 }
 run(){
  do{this.step()}while(this.active)
 }
 cancel(){
  if(!this.active)return
  this.face.w.abortContact()
  this.face.w.readPanel()
  this.clear()
 }
}
const blue='#0048bd',silver='#e1e1e1',yellow='#f5ed59'
export function scanDesk(box,add,menu,notify,refresh){
 const toggle=add(box,'button','bm-scan-toggle','Contact scan')
 toggle.type='button'
 toggle.title='Edit the three encoder contacts, one millisecond at a time.'
 const scope=add(box,'div','bm-scan')
 Object.assign(scope.style,{flex:'0 0 100%',minWidth:'0',boxSizing:'border-box',backgroundColor:blue,color:silver,padding:'10px 8px',font:'500 11px/1.4 ui-monospace,monospace',fontVariantNumeric:'tabular-nums'})
 scope.hidden=true
 const header=add(scope,'div','bm-scan-header')
 Object.assign(header.style,{display:'flex',alignItems:'center',flexWrap:'wrap',gap:'5px 9px',marginBottom:'8px'})
 const preset=add(header,'select','bm-scan-case')
 preset.setAttribute('aria-label','Contact pattern')
 for(let n=0;n<cases.length;n++)add(preset,'option','',cases[n][0]).value=String(n)
 const custom=add(preset,'option','','Custom')
 custom.value='custom';custom.disabled=true
 const label=add(header,'label','','Pre-hold ')
 const lead=add(label,'input','bm-scan-lead')
 lead.type='number';lead.min='0';lead.max='806';lead.step='1'
 lead.setAttribute('aria-label','Encoder pre-hold in milliseconds')
 add(label,'span','',' ms')
 for(const el of [preset,lead])Object.assign(el.style,{color:blue,backgroundColor:silver,font:'inherit',border:'0',borderRadius:'0',minHeight:'26px',maxWidth:'100%',boxSizing:'border-box',padding:'2px 4px'})
 lead.style.width='6ch'
 const grid=add(scope,'div','bm-scan-grid')
 Object.assign(grid.style,{display:'grid',gridTemplateColumns:'4.8ch repeat(8,minmax(0,1fr))',alignItems:'center',gap:'3px',textAlign:'center'})
 const head=text=>{const title=add(grid,'span','',text);title.style.textAlign='left'}
 head('ms')
 const ticks=Array.from({length:8},(_,i)=>add(grid,'b','',String(i+1)))
 const cells=[]
 const redraw=fn=>{
  const m=menu(),s=m?.probe
  if(!s||s.active)return
  fn(s);paint(m,true)
 }
 preset.onchange=()=>redraw(s=>s.choose(Number(preset.value)))
 lead.onchange=()=>redraw(s=>s.setLead(Number(lead.value)))
 for(const [bit,name,pin] of [[1,'Push',13],[2,'A',14],[4,'B',15]]){
  head(name)
  for(let i=0;i<8;i++){
   const b=add(grid,'button','bm-scan-pin')
   b.type='button'
   b.setAttribute('aria-label',name+' PC'+pin+' at '+(i+1)+' ms, pressed closes contact')
   Object.assign(b.style,{padding:'0',minHeight:'26px',boxSizing:'border-box',borderRadius:'0',font:'inherit',width:'100%',border:'1px solid '+silver})
   b.onclick=()=>redraw(s=>s.edit(i,bit))
   cells.push({b,bit,i})
  }
 }
 head('Read')
 const decoded=ticks.map(()=>add(grid,'b','bm-scan-event'))
 const result=add(scope,'div','bm-scan-result')
 result.setAttribute('role','status')
 const events=add(scope,'div','bm-scan-times')
 events.style.paddingBottom='6px'
 Object.assign(result.style,{padding:'8px 0 6px',color:yellow})
 const buttons=add(scope,'div','bm-scan-buttons')
 Object.assign(buttons.style,{display:'flex',flexWrap:'wrap',gap:'5px'})
 const action=(name,kind)=>{
  const b=add(buttons,'button','bm-scan-'+kind,name)
  b.type='button'
  Object.assign(b.style,{font:'inherit',color:silver,backgroundColor:blue,padding:'6px 8px',minHeight:'30px'})
  b.onclick=()=>{
   const m=menu(),s=m?.probe
   if(!s||m.contact||b.disabled)return
   s[kind]()
   paint(m,true)
   refresh();notify(m.caption())
  }
  return b
 }
 const step=action('Step','step'),run=action('Run','run'),cancel=action('Cancel','cancel')
 const guide=add(scope,'div','bm-scan-help','0 closes a contact. 1 leaves it open. Eight final open samples release the switch. C is click, H is hold.')
 guide.style.marginTop='6px'
 let previous=null,key=''
 toggle.onclick=()=>{
  const m=menu()
  if(!m||m.contact||!m.w.encoderSample)return
  closeScan(m,!m.probe)
  refresh()
 }
 function paint(m,force=false){
  const s=m?.probe
  toggle.hidden=!m
  toggle.setAttribute('aria-pressed',String(!!s))
  toggle.setAttribute('aria-expanded',String(!!s))
  const text=s?'Close scan':'Contact scan'
  if(toggle.textContent!==text)toggle.textContent=text
  toggle.disabled=!!m?.contact||!m?.w.encoderSample
  scope.hidden=!s
  if(!s){previous=null;return}
  const v=s.cursor+' '+m.a[0]+' '+m.a[2]
  if(!force&&previous===s&&key===v)return
  previous=s;key=v
  const source=cases[s.index]
  preset.value=s.lead===source[1]&&s.pins.every((v,j)=>v===source[2][j])?String(s.index):'custom'
  if(force||lead.value!==String(s.lead))lead.value=String(s.lead)
  lead.disabled=preset.disabled=s.active
  cancel.hidden=!s.active
  step.disabled=run.disabled=m.a[0]===0&&!s.active
  run.textContent=s.active?'Finish':'Run'
  for(const {b,bit,i} of cells){
   const level=!!(s.pins[i]&bit)
   b.textContent=level?'1':'0'
   b.disabled=s.active
   b.setAttribute('aria-pressed',String(!level))
   b.style.backgroundColor=level?blue:silver
   b.style.color=level?silver:blue
  }
  for(let i=0;i<8;i++){
   const q=s.samples[i+(s.lead?1:0)]
   const event=q?(q.hold?'H':q.click?'C':'')+(q.turn>0?'+':q.turn<0?'−':''):''
   ticks[i].style.color=i+1===s.cursor?yellow:silver
   decoded[i].style.fontSize=event.length===2?'10px':'11px'
   decoded[i].textContent=event||(q?'0':'·')
   decoded[i].style.color=event?yellow:silver
   decoded[i].title=q?'Switch '+switchBits(q.word)+' · A '+switchBits(q.word>>>8)+' · B '+switchBits(q.word>>>16):''
  }
  const history=s.last?s.elapsed+' ms · Push '+switchBits(s.last.word)+' · ':''
  const summary='Turn '+direction(s.turns)+' · Click '+s.clicks+' · Hold '+s.holds
  result.textContent=history+summary+(s.cursor===8?' · Released':'')
  const readings=s.samples.filter(v=>v.click||v.hold||v.turn).map(v=>{
   const change=[v.hold?'Hold':v.click?'Click':'',v.turn?'turn '+direction(v.turn):''].filter(Boolean).join(' then ')
   return v.ms+' ms · '+change
  })
  events.textContent=readings.join('   /   ')||(s.cursor===8?'No event decoded.':'')
  events.hidden=!events.textContent
 }
 return paint
}
export function closeScan(m,start=false){
 if(!m)return
 m.probe?.cancel()
 m.probe=start?new BraidsScan(m):null
}
