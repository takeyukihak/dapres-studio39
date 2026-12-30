// Warps / Contact. Per-instrument readings from the audible control block.
// Only completed pairs are saved. Timing is in 1.6 kHz panel polls.
export function validWarpsTrim(words){
 if(!Array.isArray(words)||words.length!==5)return false
 for(let i=0;i<5;i++)if(!Number.isInteger(words[i])||words[i]<0||words[i]>65535)return false
 const delta=(words[4]-words[0])/65536
 return delta>Math.fround(-.4)&&delta<Math.fround(-.1)
}
// Stored as Low 1, Low 2, High 1, High 2. Only 12-bit scans can create
// these images. Thresholds use the exact original ADC divisor.
const midpoint=(a,b)=>(a+b)/131072
export function validWarpsNormals(words){
 if(!Array.isArray(words)||words.length!==4)return false
 for(let i=0;i<4;i++)if(!Number.isInteger(words[i])||words[i]<0||words[i]>65520||words[i]%16)return false
 for(let i=0;i<2;i++){
  const t=midpoint(words[i],words[2+i])
  if(t<Math.fround(.8)||t>Math.fround(.9))return false
 }
 return true
}
const active=new WeakMap()
export function warpsLive(p){
 const probe=active.get(p)
 const high=probe?.phase===4
 if(!probe||p.extras[2]||p.extras[16]!==2||probe.phase<1||probe.phase>4)return p
 return {...p,warpsForce:high?2:1}
}
const readings=new WeakMap()
export function warpsWords(p,a,n=0,playing,pc8,offset=0){
 if(!a||a.length<n+8||!a[n]){readings.delete(p);return}
 for(let j=1;j<=4;j++)if(!Number.isInteger(a[n+j])||a[n+j]<0||a[n+j]>65535){readings.delete(p);return}
 let last=readings.get(p)
 if(!last){last={pc8:new Float32Array(3),words:new Float32Array(8),setup:new Float32Array(8),id:0};readings.set(p,last)}
 for(let k=0;k<8;k++)last.words[k]=a[n+k]
 for(let k=0;k<3;k++)last.pc8[k]=pc8?.[offset+k]??-1
 for(let j=0;j<4;j++){last.setup[j]=p.extras[3+j];last.setup[j+4]=p.extras[9+j]}
 last.id++;last.time=performance.now();last.playing=playing
}
export function warpsReading(p){
 const r=readings.get(p)
 if(!r||p.extras[2]||r.words[0]!==p.extras[16]+1||performance.now()-r.time>200||r.playing&&!r.playing())return null
 for(let j=0;j<4;j++)if(r.setup[j]!==p.extras[3+j]||r.setup[j+4]!==p.extras[9+j])return null
 return r
}
// UI_MODE_CALIBRATION_C1/C3/ERROR share the original LED codes and clock.
// The carrier press edge has already been consumed when a hold starts.
export class WarpsCalibration{
 constructor(p,notify){
  this.scan=p.extras[16]
  this.notify=notify
  if(this.scan===2)active.set(p,this)
  this.reset()
 }
 close(p){
  if(active.get(p)===this)active.delete(p)
  this.reset()
 }
 reset(){
  this.phase=0;this.down=null;this.button=null;this.until=-1;this.first=null;this.lastId=-1;this.result=''
 }
 begin(t,el){
  if(!this.phase){this.down=t;this.button=el;this.result=''}
 }
 touch(t){if(this.phase===5&&t<=this.until+1)this.until=t+6000}
 cancelHold(){this.down=null;this.button=null}
 poll(p,t){
  if(this.phase===5&&t>this.until)this.reset()
  if(this.down===null)return
  if(this.button?.isConnected===false){this.cancelHold();return}
  const r=warpsReading(p),elapsed=t-this.down
  // In the original Poll the 3 s pitch predicate takes priority even
  // at 6 s. Probe acquisition is opt-in on the physical contact scanner.
  if(elapsed>=4800&&r?.words[7]||elapsed>=9600&&this.scan===2&&r){
   this.phase=r.words[7]?1:3
   this.lastId=r.id;this.cancelHold()
   if(this.scan===2&&this.notify)queueMicrotask(()=>{
    if(active.get(p)===this&&(this.phase===1||this.phase===3))
     this.notify(this.phase===3?'Probe · PC8 low':'Pitch · C1')
   })
  }else if(elapsed>=9600){
   this.cancelHold()
   this.result=this.scan===2?'Play to receive the latest ADC scan.':'Check Level 1 and 2. Choose Jack probe for contact calibration.'
  }
 }
 press(p,t){
  const r=warpsReading(p)
  if(!r||r.id===this.lastId)return this.result='Wait for a fresh control reading.'
  const v=r.words
  if(this.scan===2&&r.pc8[0]!== (this.phase===4?5:2))return this.result='Waiting for the PC8 change.'
  if(this.phase===3||this.phase===4){
   this.lastId=r.id
   if(this.phase===3){
    this.first=[v[1],v[2]]
    this.phase=4;this.result=''
    return 'Low captured. Wait for PC8 high.'
   }
   const pair=[...this.first,v[1],v[2]]
   this.first=null
   if(!validWarpsNormals(pair)){
    this.phase=5;this.until=t+6000
    return this.result='Outside 0.80 to 0.90. Previous thresholds kept.'
   }
   p.warpsNormals=pair
   this.reset()
   return this.result='Both contact thresholds calibrated.'
  }
  if(!(v[5]&1))return this.result='Connect Level 1 or choose DC.'
  this.lastId=r.id
  if(this.phase===1){
   this.first=Array.from(v.subarray(1,5))
   this.phase=2
   this.result=''
   return 'C1 captured. Set Level 1 to +3 V.'
  }
  const pair=[...this.first,v[1]]
  this.first=null
  if(!validWarpsTrim(pair)){
   this.phase=5;this.until=t+6000
   return this.result='Span rejected. Previous calibration kept.'
  }
  p.warpsTrim=pair
  this.reset()
  return this.result='Pitch and CV offsets calibrated.'
 }
 lamps(t){
  if(!this.phase)return null
  if(this.phase===3||this.phase===4){
   if((t&255)<=128)return [0,0,0,0,0]
   return this.phase===3?[255,0,0,255,0]:[0,255,0,0,255]
  }
  if((t&127)<=64)return [0,0,0,0,0]
  return this.phase===1?[0,255,64,255,255]:this.phase===2?[255,0,32,255,0]:[255,0,0,255,0]
 }
}
const tips=['Set Level 1 DC to +1 V and the other CVs to zero. Hold Int osc for 3 s with audio running.',
 'C1 · Confirm +1 V on Level 1 and zero on the other CVs. Press Int osc.',
 'C3 · Set Level 1 to +3 V. Wait for the ADC to settle and press Int osc.']
export function trimDesk(make,box,get,refresh,notify){
 const controls=make('div',box,'warp-trim','')
 Object.assign(controls.style,{width:'100%',display:'flex',gap:'.5em',flexWrap:'wrap',alignItems:'center'})
 const arm=make('button',controls,'warp-arm','Pitch calibration')
 const probe=make('button',controls,'warp-probe-arm','Probe calibration')
 const undo=make('button',controls,'warp-probe-reset','Reset probe')
 const reset=make('button',controls,'warp-reset','Reset calibration')
 const help=make('small',controls,'warp-trim-help','')
 const rail=make('div',controls,'warp-rail','')
 Object.assign(rail.style,{width:'100%',display:'flex',gap:'2px'})
 const bars=['V/oct','Level 2','Algorithm','Timbre'].map(name=>{
  const cell=make('div',rail,'warp-word','')
  Object.assign(cell.style,{width:'25%',minWidth:'0',color:'#e1e1e1',backgroundColor:'#0048bd',padding:'.28em',fontVariantNumeric:'tabular-nums'})
  const tag=make('small',cell,'',name)
  tag.style.display='block'
  const code=make('b',cell,'',''),line=make('div',cell,'','')
  Object.assign(line.style,{height:'4px',marginTop:'.3em',backgroundColor:'#f5ed59'})
  return {code,line}
 })
 const pitch=make('small',controls,'warp-pitch','')
 const compare=probeComparison(make,controls)
 const write=(el,t)=>{if(el.textContent!==t)el.textContent=t}
 let session
 arm.onclick=()=>{
  const p=get()
  if(!session||p.extras[16]===2)return
  session.trim=session.trim?null:new WarpsCalibration(p,notify)
  refresh()
 }
 probe.onclick=()=>{
  const p=get()
  if(!session||p.extras[16]!==2)return
  const previous=session.trim
  if(previous)previous.close(p)
  session.trim=previous?null:new WarpsCalibration(p,notify)
  refresh()
  if(previous)notify('PC8 returned to automatic probing.')
 }
 undo.onclick=()=>{
  const p=get()
  if(!p.warpsNormals)return
  delete p.warpsNormals
  if(session?.trim?.scan===2){session.trim.close(p);session.trim=null}
  refresh();notify('Nominal contact thresholds restored.')
 }
 reset.onclick=()=>{
  const p=get()
  if(!p.warpsTrim)return
  delete p.warpsTrim
  if(session){session.trim?.close(p);session.trim=null}
  refresh();notify('Nominal pitch and offsets restored.')
 }
 return (p,s)=>{
  session=s
  const trim=s?.trim,valid=!!p.warpsTrim
  const contact=p.extras[16]===2
  controls.hidden=!s&&!valid&&!p.warpsNormals
  probe.hidden=!s||!contact
  undo.hidden=!p.warpsNormals
  probe.setAttribute('aria-pressed',String(!!trim&&contact))
  write(probe,trim&&contact?'Close calibration':'Probe calibration')
  compare(p,contact&&trim?trim:null)
  arm.hidden=!s||contact
  arm.disabled=p.extras[16]===2
  arm.setAttribute('aria-pressed',String(!!trim))
  write(arm,trim?'Close calibration':arm.disabled?'Use explicit jacks to calibrate':'Pitch calibration')
  reset.hidden=!valid
  rail.hidden=pitch.hidden=!trim||contact&&trim.phase!==1&&trim.phase!==2
  if(!trim){
   write(help,valid?'Stored C1 / C3 · '+p.warpsTrim[0]+' / '+p.warpsTrim[4]:'')
   return false
  }
  const r=warpsReading(p),w=r?.words
  if(contact&&trim.phase!==1&&trim.phase!==2){
   const t=trim.phase
   const wait=trim.down===null?'':'Hold · '+Math.min(100,Math.floor((s.count-trim.down)/96))+'%   '
   const guide=t===3?'Low · Open both level jacks. Wait for PC8 low, then press Int osc.':t===4?'High · Keep both level jacks open. Wait for PC8 high, then press Int osc.':t===5?'':trim.result.includes('calibrated.')?'Close calibration to keep this pair.':'Set Level 1 to +3 V and hold Int osc for 6 s. If both input levels meet the pitch conditions, C1 takes priority after 3 s.'
   write(help,wait+(trim.result?trim.result+'   ':'')+guide)
   return true
  }
  for(let j=0;j<4;j++){
   const bar=bars[j]
   write(bar.code,w?String(w[j+1]):'No data')
   bar.line.style.width=w?w[j+1]*100/65536+'%':'0%'
  }
  const state=trim.down!==null?'Hold · '+Math.min(100,Math.floor((s.count-trim.down)/48))+'%   ':''
  const extra=trim.result?trim.result+'  ':''
  const done=trim.result==='Pitch and CV offsets calibrated.'
  write(help,state+extra+(done?'Close calibration to keep it or reset to return to nominal settings.':tips[trim.phase]||''))
  const cal=p.warpsTrim
  const slope=cal?24*65536/(cal[4]-cal[0]):-110
  const offset=cal?12-slope*cal[0]/65536:100
  const level=w?.[5]&1?'Level 1 '+(offset+slope*w[1]/65536).toFixed(3)+' st':'Level 1 open'
  const status=trim.phase===2&&w?validWarpsTrim([...trim.first,w[1]])?'Valid C3 span':'Check C3 span':w?.[7]?'Ready':'Check levels'
  write(pitch,w?'ADC words · '+level+'   /   '+status+'   /   Scale '+slope.toFixed(2):'Play to receive the current ADC words.')
  return true
 }
}

// Display the last pair and the actual active thresholds on the same scale.
// The reference rule is always 0.85. No preview dots before a measurement.
function probeComparison(make,root){
 const box=make('div',root,'warp-compare','')
 Object.assign(box.style,{backgroundColor:'#0048bd',color:'#e1e1e1',width:'100%',fontSize:'12px',lineHeight:'1.25',padding:'.65em',fontVariantNumeric:'tabular-nums'})
 const status=make('b',box,'warp-pc8','')
 const lanes=[0,1].map(i=>{
  const label=make('div',box,'warp-pair','')
  label.style.marginTop='.6em'
  const rail=make('div',box,'warp-probe-rail','')
  Object.assign(rail.style,{height:'13px',position:'relative',borderBottom:'1px solid',margin:'.25em 4px'})
  const marker=(color,width,height)=>{
   const mark=make('span',rail,'','')
   Object.assign(mark.style,{position:'absolute',bottom:0,left:'50%',width:width+'px',marginLeft:-width*.5+'px',height:height+'px',backgroundColor:color})
   return mark
  }
  marker('#e1e1e1',1,13)
  return {label,target:marker('#fe021e',3,10),low:marker('#f5ed59',6,7),high:marker('#f5ed59',6,7)}
 })
 const note=make('div',box,'','Yellow · pair   /   Red · active   /   White · 0.85')
 note.style.fontSize='11px'
 const write=(el,v)=>{if(el.textContent!==v)el.textContent=v}
 const set=(el,v)=>{
  el.hidden=v==null
  if(!el.hidden)el.style.left=Math.max(0,Math.min(100,(v-.7)/.3*100))+'%'
 }
 return (p,c)=>{
  const saved=p.warpsNormals
  box.hidden=!c&&!saved
  if(box.hidden)return
  const r=c?warpsReading(p):null,pin=r?.pc8[0],words=r?.words
  write(note,'Yellow · pair   /   Red · '+(r?'active':saved?'stored':'nominal')+'   /   White · 0.85')
  const forced=pin===2?'Low':pin===5?'High':null
  const source=forced?'PC8 · '+forced:pin===1||pin===0?'PC8 · Auto '+(pin?'high':'low'):saved?'Stored pair':'Play to receive PC8'
  write(status,source+(forced&&words[5]&3?'   /   Level cable or source still connected':''))
  for(let j=0;j<2;j++){
   const row=lanes[j]
   const low=c?.phase===3?pin===2?words[1+j]:null:c?.phase===4?c.first[j]:saved?.[j]
   const high=c?.phase===3?null:c?.phase===4?pin===5?words[1+j]:null:saved?.[2+j]
   const active=r?.pc8[j+1]>0?r.pc8[j+1]:saved?midpoint(saved[j],saved[2+j]):Math.fround(.85)
   const midpointText=low!=null&&high!=null?'   /   Mid '+midpoint(low,high).toFixed(5):''
   const now=c&&words?'   /   ADC '+words[j+1]:''
   write(row.label,'Level '+(j+1)+now+'   /   Low '+(low??'…')+'   High '+(high??'…')+midpointText+'   /   '+(r?'Active ':saved?'Stored ':'Nominal ')+active.toFixed(5))
   set(row.target,active)
   set(row.low,low==null?null:low/65536)
   set(row.high,high==null?null:high/65536)
  }
 }
}
