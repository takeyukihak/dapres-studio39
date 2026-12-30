// Edges / Two pitch references and FM centre. GPL-3.0-or-later.
// Analogue input is a virtual 12-bit word. The adapter calls the original
// Settings::Calibrate. This mirror is used only for the graph and validation.
export const defaults=[1229,2048,2048,1]
const channels=['I','II','III','IV']
const word=x=>Number.isInteger(x)&&x>=0&&x<=4095
export function coefficients(row){
 if(!row)return [1536,15360,-7680]
 const [low,high,fm]=row
 const slope=Math.trunc(12582912/(high-low))
 return [7680-(slope*((low+high)>>1)>>12),slope,-(slope*fm>>12)]
}
export function validRow(r){
 if(!Array.isArray(r)||r.length!==4||![0,1,2].every(i=>word(r[i]))||![0,1].includes(r[3])||r[1]-r[0]<385)return false
 const [offset,slope]=coefficients(r)
 return (4095*slope>>12)+offset<=32703
}
export const validEdgeTrim=rows=>Array.isArray(rows)&&rows.length===4&&[0,1,2,3].every(k=>rows[k]===null||validRow(rows[k]))
const pitchPath=k=>19+9*k
function enabled(p,k){
 const row=p.edgesTrim?.[k]
 return row?.[3]&&!p.original&&p.extras[pitchPath(k)]?row:null
}
export function applyEdgeTrim(s,p){
 if(!s.edgeTrimState)return
 for(let k=0;k<4;k++){
  const r=enabled(p,k)
  // A single exact 36-bit key avoids repeated writes when the host
  // rebuilds settings during an unrelated knob movement.
  const key=r?1+r[0]+4096*(r[1]+4096*r[2]):0
  if(s.edgeTrimState[k]===key)continue
  if(!s.dsp.edgesTrim(k,r?r[0]:-1,r?r[1]:-1,r?r[2]:-1))throw Error('Invalid Edges references.')
  s.edgeTrimState[k]=key
 }
}
const views=new WeakMap()
export function edgeWords(p,words,base=0){
 if(p?.id!=='edges')return
 views.get(p)?.read(words,base)
}
export function channelTrim(root,get,change,live,locked=()=>false){
 const doc=root.ownerDocument||globalThis.document
 const make=(parent,tag,cls='',title='')=>{
  const el=doc.createElement(tag)
  if(cls)el.className=cls
  if(title)el.textContent=title
  parent.append(el);return el
 }
 const button=(parent,title,fn)=>{
  const el=make(parent,'button','',title)
  el.type='button';el.onclick=fn;return el
 }
 const sec=make(root,'section','edge-trim')
 const head=make(sec,'div','et-head')
 const more=button(head,'Pitch calibration',()=>toggle(!open))
 const voices=make(head,'div','et-voices')
 let k=0,p,open=false,stage=0,message='',codes=null,values=[...defaults],dirty=false
 const choices=channels.map((title,j)=>button(voices,title,()=>select(j)))
 const path=make(head,'select','et-path')
 path.setAttribute('aria-label','Pitch conversion')
 for(const [i,name] of ['Studio','12-bit','Quantized'].entries())make(path,'option','',name).value=String(i)
 path.onchange=()=>{
  if(!locked()){p.extras[pitchPath(k)]=+path.value;changed()}
  else draw()
 }
 const flag=make(head,'output','et-flag')
 const body=make(sec,'div','et-body')
 const graph=make(body,'div','et-graph')
 const label=make(graph,'output','et-now')
 const trace=make(graph,'div','et-readings')
 const actual=make(trace,'output','et-pitch')
 const predicted=make(trace,'output','et-error')
 const line=make(graph,'div','et-range')
 const low=make(line,'span','et-low','C2'),high=make(line,'span','et-high','C4')
 const point=make(line,'b','et-cursor')
 const result=make(graph,'output','et-words')
 const form=make(body,'div','et-form')
 const fields=['C2','C4','FM zero'].map((name,j)=>{
  const box=make(form,'label','',name)
  const field=make(box,'input')
  field.setAttribute('aria-label',name+' ADC code')
  field.setAttribute('type','number')
  field.min='0';field.max='4095';field.step='1';field.inputMode='numeric'
  field.oninput=()=>{
   values[j]=field.value===''?NaN:Number(field.value)
   stage=0;dirty=true;message='';draw()
  }
  return field
 })
 const foot=make(body,'div','et-foot')
 const one=button(foot,'Read C2',()=>capture(0))
 const two=button(foot,'Read C4 + FM',()=>capture(1))
 const apply=button(foot,'Apply codes',()=>save())
 const bypass=button(foot,'Bypass',()=>{
  const q=stored()
  if(!q||locked())return
  q[3]=1-q[3];load();changed()
 })
 const reset=button(foot,'Factory',()=>{
  if(locked())return
  if(p.edgesTrim){
   p.edgesTrim[k]=null
   if(!p.edgesTrim.some(Boolean))delete p.edgesTrim
  }
  load();changed()
 })
 const hint=make(body,'div','et-hint')
 hint.setAttribute('role','status')
 const stored=()=>p?.edgesTrim?.[k]
 function fill(){for(let i=0;i<3;i++)fields[i].value=Number.isFinite(values[i])?String(values[i]):''}
 function load(){
  values=[...(stored()||defaults)];stage=0;dirty=false;message='';fill()
 }
 function changed(){
  change('Voice '+channels[k]+' · '+(enabled(p,k)?'Pitch correction active.':'Factory coefficients.'))
  draw()
 }
 function select(j){
  k=j;open=true;load();draw()
 }
 function toggle(on){
  open=on
  if(!open)load()
  draw()
 }
 function capture(j){
  if(!codes||!live()||locked()){message='Press Play and wait for a fresh reading.';draw();return}
  values[j]=codes[k]
  if(j)values[2]=codes[4+k]
  stage=j?0:2;dirty=true;message='';fill();draw()
 }
 function save(){
  if(locked()||!validRow(values)||!dirty&&stored())return
  const rows=p.edgesTrim??=Array(4).fill(null)
  rows[k]=[values[0],values[1],values[2],1]
  load();changed()
 }
 function draw(){
  sec.hidden=p?.id!=='edges'
  if(sec.hidden)return
  more.setAttribute('aria-expanded',String(open))
  voices.hidden=body.hidden=path.hidden=!open
  const q=stored(),active=enabled(p,k)
  const [o,s,fm]=coefficients(active)
  const at=12+3*k
  const waiting=codes&&live()&&(codes[at]!==o||codes[at+1]!==s||codes[at+2]!==fm)
  flag.textContent=channels[k]+'  /  '+(waiting?'Pending':active?'Calibrated':!q?'Factory':p.original?'Original':!q[3]?'Bypassed':'Select 12-bit or Quantized')
  if(!open)return
  choices.forEach((choice,j)=>choice.setAttribute('aria-pressed',String(k===j)))
  const ready=!!codes&&live(),ok=validRow(values),block=locked()
  path.value=String(p.extras[pitchPath(k)]);path.disabled=block
  one.disabled=two.disabled=!ready||block
  apply.disabled=block||!ok||(!dirty&&!!q)
  bypass.disabled=!q||block;reset.disabled=(!q&&!dirty)||block
  bypass.textContent=q&&!q[3]?'Enable':'Bypass'
  low.hidden=!word(values[0]);high.hidden=!word(values[1]);point.hidden=!ready
  const place=(el,x)=>{if(el.style)el.style.left=(x/4095*100)+'%'}
  if(!low.hidden)place(low,values[0])
  if(!high.hidden)place(high,values[1])
  if(ready)place(point,codes[k])
  label.textContent=ready?'ADC   '+codes[k]+'    /    FM   '+codes[k+4]:'ADC   0 – 4095'
  const [base,slope,zero]=ok?coefficients(values):[]
  actual.textContent=ready?'Pitch   '+(codes[k+8]/128).toFixed(3)+' st':'Pitch    —'
  actual.title='Latest pitch command after tuning, arpeggiation, MIDI and FM. Units of one semitone.'
  predicted.textContent=''
  if(ok&&ready){
   const pitch=(offset,scale)=>Math.max(0,Math.min(16383,((scale*codes[k])>>12)+offset))
   const cents=100*(pitch(base,slope)-pitch(1536,15360))/128
   predicted.textContent=(dirty||!active||waiting?'Preview    ':'Trim    ')+(cents>0?'+':'')+cents.toFixed(1)+' ct'
   predicted.title='Pitch difference before quantization, FM and arpeggiation. Calculated from the codes shown.'
  }
  result.textContent=ok?(dirty?'Draft    ':q?'Stored    ':'Example    ')+slope+'   /   '+base+'   /   '+zero:'Check the two pitch references'
  hint.textContent=block?'Finish or discard the arpeggio take first.':message||(!ok?'Enter ascending 12-bit codes with a representable pitch range.':
    stage===1?'Set the lower reference. Tap a Wave button or Read C2.':
    stage===2?'Set the upper reference and centre FM. Tap a Wave button or Read C4 + FM.':
    dirty?'Check the scale, pitch offset and FM offset above. Apply codes saves this voice.':
    p.original?'Original uses factory coefficients. Switch to the extension to audition.':
    !p.extras[pitchPath(k)]?'Choose 12-bit or Quantized for the selected pitch input. Studio pitch bypasses calibration.':
    'Enter two pitch codes and FM zero, or sample the live inputs. The red marker follows the latest reading.')
 }
 function sync(){
  const next=get()
  if(next!==p){
   if(p&&views.get(p)===api)views.delete(p)
   p=next;k=0;open=false;codes=null;load()
   if(p?.id==='edges')views.set(p,api)
  }
  draw()
 }
 const api={sync,
  read(a,start=0){
   if(!a||a.length<start+24)codes=null
   else{
    codes??=new Int16Array(24)
    for(let i=0;i<24;i++)codes[i]=a[start+i]
   }
   if(open)draw()
  },
  begin(i){select(i);stage=1;draw();sec.scrollIntoView?.({block:'nearest'})},
  advance(){
   if(!stage||!open)return false
   capture(stage-1);return true
  },
  stop(){codes=null;toggle(false)}
 }
 sync();return api
}
