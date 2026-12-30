// Fold / Stages. No DOM access in the worklet.
export const stageModes='Envelope|Six segments|Loop|Steps|Quantized|Decay|Timed pulse|Chance gate|Sample & hold|Slew|CV delay|Free LFO|Tap LFO|Oscillator|PLL oscillator|Six sources'
const indices=[0,1,2,3,4,5]
export const stageSpec=[
 [0,'Signal path',1,'Studio 12 · Direct|Firmware · I/O|Ouroboros'],
 [14,'Gate detection',0,'Studio · instant|Firmware · probe'],
 [7,'Tempo clock',2,'1 PPQN|2 PPQN|4 PPQN|8 PPQN|16 PPQN|24 PPQN'],
 ...indices.map(i=>[1+i,'Gate '+(i+1),0,'Normal|Open|Gate|Pulse|Tempo|Pitch']),
 ...indices.map(i=>[8+i,'CV '+(i+1)+' · ±8 V',0,null,-1])
]
export const stageTargets=Array.from({length:12},(_,i)=>['stage:'+i,'In · '+(i<6?'Gate ':'CV ')+(i%6+1)])
export const stageOutputs=['Monitor',...indices.map(i=>'Out '+(i+1))]
function prepare(s){
 if(s.stageOutputs)return
 const view=(base,n)=>s.mem.subarray(base/4,base/4+n)
 s.stageInputs=view(s.dsp.stagePorts(),576)
 s.stageOutputs=view(s.dsp.stageJacks(),288)
 s.stageGates=view(s.dsp.stageGates(),288)
 s.stageActive=view(s.dsp.stageActive(),288)
 s.stageGroups=view(s.dsp.stageHeads(),6)
 s.stageMonitor=new Float32Array(48)
 s.stageMask=0
}
export function stageLink(s,target,d,ch,depth,sourceVolts,values,start=0){
 prepare(s)
 const jack=Number(target.slice(6)),raw=d.circuit?.raw[ch]
 if(!Number.isInteger(jack)||jack<0||jack>11||d.circuit&&!raw)return 0
 // Every cable contributes independently. Clear last block's inputs on
 // first write, preserving the active block for inspection by the view.
 if(!s.stageMask)s.stageInputs.fill(0)
 s.stageMask|=1<<jack
 if(raw&&!values&&globalThis.nativeMix){
  const end=globalThis.nativeMix.addJack(s.mem,s.stageInputs.byteOffset/4+jack*48,raw,depth)
  if(end!==false)return end
 }
 let last=0
 for(let i=0;i<48;i++){
  const v=raw?raw[i]:sourceVolts(d,ch,i)
  last=Number.isFinite(v)?depth*v:0
  s.stageInputs[jack*48+i]+=last
  if(values)values[start+i]=last
 }
 return last
}
export function stageBlock(s,p,gate,hit){
 prepare(s)
 const m=s.mem,k=s.controlPtr,[a,b,c,d]=p.v
 stagePatch(s,p)
 if(!s.stageMask)s.stageInputs.fill(0)
 s.stageConnected=s.stageMask
 m[k+17]=p.extras[14]||0 // Control 14 is reserved for the cable mask in WASM.
 m[k+14]=s.stageMask;m[k+15]=p.bpm
 const q=(s.ribbon?s.ribbon.run(p.note,+gate,+hit):s.dsp.run(p.note,a,b,c,d,p.mode,+gate,+hit))/4
 s.stageMask=0
 s.n=p.extras[0]?48:32
 if(globalThis.nativeMix?.stageJack(m,q,s.stageMonitor,s.n))return q
 for(let i=0;i<48;i++)s.stageMonitor[i]=s.n===48?m[q+i]*8:m[q+Math.floor(i*2/3)]*5
 return q
}
const ramp=0,step=1,hold=2,osc=3,loop=4,trigger=8,free=16
const single=[
 ramp+trigger,hold+trigger,hold+loop+trigger,step+trigger,step+free,hold+free,
 ramp+free+loop,ramp+trigger+loop,osc+free+loop,osc+trigger+loop
]
const defs=[
 [[8,.26,.1],[0,.27,.3],[0,.18,.6],[6,.62,.1],[0,.27,.3]],
 [[8,.2,.33],[0,.15,.8],[0,.07,.5],[2,.45,.14],[0,.13,.46],[0,.21,.61]],
 [[8,.19,.28],[4,.08,.7],[2,.27,.15],[0,.09,.4],[6,.97,.11],[0,.16,.55]],
 ...[10,8].map(k=>[[k,0,.35],[1,.35,.02],[1,.8,.12],[1,.41,.19],[1,.2,.11],[1,.64,.22]]),
 ...single.map(k=>[[k,.62,k===14?.91:.24]]),
 [[8,.57,.24],[9,.65,.18],[10,.86,.29],[12,.51,.47],[20,.51,.4],[23,.4,.64]]
]
function defaults(mode,path){
 const preset=defs[mode]||defs[0]
 const rows=Array.from({length:6},(_,j)=>preset[j]?.slice()||[path?8:0,.26,.5])
 if(path&&mode===15){
  // The final two oscillators must have a clock jack of their own after
  // the first four patched generators. Open jacks would join the last group.
  rows[4][0]=12;rows[5][0]=15
 }
 return {mode,n:preset.length,listen:0,rows}
}
function state(p){
 if(!p.stages||p.stages.mode!==p.mode)p.stages=defaults(p.mode,p.extras?.[0])
 return p.stages
}
function isSequencer(st){
 if(st.n<3||(st.rows[0][0]&3)===step||(st.rows[0][0]&loop))return false
 for(let j=1;j<st.n;j++)if((st.rows[j][0]&27)!==step)return false
 return true
}
function isEnvelope(st){
 if(st.mode||st.n!==5)return false
 for(let j=0;j<5;j++)if(st.rows[j][0]!==defs[0][j][0])return false
 return true
}
export function stagePatch(s,p){
 const st=state(p),m=s.mem,k=s.inputPtr,n=st.n
 const path=p.extras?.[0]||0
 m[k]=path?6:n;m[k+1]=Math.min(st.listen,path?5:n-1)
 const [a,b,c,d]=p.v,seq=isSequencer(st),env=isEnvelope(st)
 for(let j=0;j<(path?6:n);j++){
  const [type,u,v]=st.rows[j]
  let x=u,y=v
  if(path===2){if(!j){x=a;y=b}else{x=u+c-.62;y=v+d-.27}}
  else if(j>=n){/* Additional physical channels have their own controls. */}
  else if(env){
   if(j===0)x=a
   if(j===1)x=b
   if(j===3)x=c
   if(j===4)x=d
  }else if(n===1){
   // Map plot to primary and secondary. A second raw CV can be scanned in with the host clock.
   x=a+(path?c-.62:c)*.5*Math.sin(2*Math.PI*s.beat)
   y=b+(path?d-.27:d)*.5*Math.cos(2*Math.PI*s.beat)
  }else{
   const kind=type&3
   if(seq&&!j){x=v>=6/7||a>.8?a:0;y=v}
   else if(seq){x=.5+(u-.5)*2**((b-.27)*2)+c-.62;y=v+d-.27}
   else{
    x=u+(kind===ramp?a-.26:c-.62)
    y=v+(kind===step?d-.27:b-.27)
   }
  }
  m[k+2+j*3]=type;m[k+3+j*3]=x;m[k+4+j*3]=y
 }
}
let panel,activeKey,activePatch,led=-1
const panelKey=(p,st)=>p.mode+'-'+(p.extras?.[0]||0)+'-'+JSON.stringify(st)
export function stageLED(segment,activeMask){
 const mask=Number.isInteger(activeMask)?activeMask&63:segment>=0&&segment<6?1<<segment:0
 if(!panel||led===mask)return
 led=mask
 for(const el of panel.querySelectorAll('[data-seg]')){
  const on=!!(mask&(1<<Number(el.dataset.seg)))
  el.classList.toggle('st-active',on)
 }
}
const css=`
#st-panel{padding:1.05em var(--e);color:var(--s);background:var(--b)}
#st-panel .st-nav{display:flex;gap:1.5em;align-items:center;flex-wrap:wrap;margin-bottom:1em}
#st-panel select{color:inherit;background-color:var(--b);font:inherit;max-width:100%}
#st-panel .st-grid{display:grid;gap:1.1em;grid-template-columns:repeat(6,minmax(0,1fr))}
#st-panel .st-cell{display:flex;flex-direction:column;gap:.55em;min-width:0;overflow-wrap:anywhere;border-top:3px solid var(--s);padding-top:.5em}
#st-panel .st-active{border-color:var(--y)}
#st-panel .st-monitor strong{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.16em}
#st-panel .st-active strong{color:var(--y)}
#st-panel strong{font-weight:700;font-size:1.35em}
#st-panel label{display:flex;align-items:center;justify-content:space-between;gap:.4em}
#st-panel label[for]{flex-wrap:wrap}
#st-panel input[type=range]::-webkit-slider-runnable-track{background:var(--s)}
#st-panel input[type=range]::-webkit-slider-thumb{background:var(--s)}
#st-panel input[type=range]::-moz-range-track,#st-panel input[type=range]::-moz-range-thumb{background:var(--s)}
#st-panel output{font-variant-numeric:tabular-nums}
#st-panel .st-note{margin:.7em 0 0;max-width:62em;font-size:.95em}
#st-panel .st-muted{opacity:.6}
@media(max-width:850px){#st-panel .st-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:480px){#st-panel .st-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#st-panel .st-nav{gap:.7em 1em}}
`
function select(label,list,val,fn){
 const e=document.createElement('select')
 e.setAttribute('aria-label',label)
 list.forEach(([v,name])=>e.add(new Option(name,v,false,val===v)))
 e.onchange=()=>fn(+e.value)
 return e
}
const roles=['Time','Level','Level','Rate']
const params=['Curve','Glide','Time','Shape']
const directions=['Forward','Reverse','Pendulum','Alternate','Random','No repeats','Address']
const tag=(el,txt)=>{const l=document.createElement(el);l.textContent=txt;return l}
export function stageUI(p,send){
 if(p.id!=='stages'){panel?.remove();panel=null;activeKey=activePatch=null;return}
 const controls=document.getElementById('controls'),st=state(p)
 const path=p.extras?.[0]||0,ouro=path===2,count=path?6:st.n
 const single=!ouro&&st.n===1,seq=!ouro&&isSequencer(st),env=!ouro&&isEnvelope(st),head=st.rows[0][0],kind=head&3,address=seq&&st.rows[0][2]>=6/7
 const labels=ouro?['Coarse','Fine','Partials','Tuning']:env?['Rise','Fall','Hold','Release']:single?
  [kind===ramp||kind===osc?head&loop?head&trigger?'Ratio':'Rate':'Decay':'Level',
   kind===step?'Glide':kind===hold?(head&loop&&head&trigger?'Chance':'Time'):'Shape','CV A','CV B']:
  [seq?address?'Address':'Reset':'Time trim',seq?'Spread':'Shape trim','Level trim','Glide trim']
 labels.forEach((txt,i)=>{
  const l=controls.children[2+i],slider=l?.querySelector('input')
  if(!slider)return
  if(l.firstChild.nodeType===3)l.firstChild.nodeValue=txt
  slider.setAttribute('aria-label',txt)
 })
 const key=panelKey(p,st)
 if(activeKey===key&&activePatch===p&&panel?.isConnected)return
 activePatch=p
 activeKey=key
 panel?.remove();led=-1;panel=document.createElement('div');panel.id='st-panel'
 const nav=tag('div',''),grid=tag('div','')
 nav.className='st-nav';grid.className='st-grid'
 const refresh=()=>{activeKey=null;stageUI(p,send);send()}
 const channels=Array.from({length:6},(_,i)=>[i+1,String(i+1)])
 if(!path)nav.append(tag('b','Segments'),select('Number of segments',channels,st.n,v=>{st.n=v;st.listen=Math.min(v-1,st.listen);refresh()}))
 nav.append(tag('b','Monitor'),select('Monitor output',channels.slice(0,count),Math.min(count,st.listen+1),v=>{st.listen=v-1;refresh()}))
 nav.append(tag('span',ouro?'Ouroboros · 31.25 kHz':'31.25 kHz'))
 panel.append(tag('style',css),nav,grid)
 for(let i=0;i<count;i++){
  const row=st.rows[i],type=row[0]&3,cell=tag('div','')
  cell.className='st-cell';cell.dataset.seg=i
  if(i===Math.min(count-1,st.listen))cell.classList.add('st-monitor')
  const prefix='Segment '+(i+1)+' '
  const header=tag('label','')
  const box=document.createElement('input')
  box.type='checkbox';box.checked=!!(row[0]&loop);box.setAttribute('aria-label',prefix+'loop')
  box.onchange=()=>{row[0]^=loop;refresh()}
  header.append(tag('strong','0'+(i+1)),tag('span','Loop'),box)
  if(ouro){
    const shapes=['Sine','Triangle','Square · 2','Square · 3','Saw','Pulse 75%','Pulse 90% · 6','Pulse 90% · 7']
   cell.append(tag('strong','0'+(i+1)),select(prefix+'waveform',shapes.map((s,k)=>[k,s]),row[0]&7,v=>{row[0]=(row[0]&24)|v;refresh()}))
   if(!i)cell.append(tag('span','Coarse and fine above'))
  }else{
   cell.append(header,select(prefix+'type',[[0,'Ramp'],[1,'Step'],[2,'Hold'],[3,'Alt']],type,v=>{row[0]=(row[0]&~3)|v;refresh()}))
   const grouping=path?[[trigger,'Gate'],[0,'Open']]:[[trigger,'Gate'],[free,'Free']]
   if(i&&!path)grouping.unshift([0,'Join'])
   const assigned=path?(row[0]&24)===trigger?trigger:0:row[0]&24
   cell.append(select(prefix+'input',grouping,assigned,v=>{row[0]=(row[0]&7)|v;refresh()}))
  }
  for(let j=1;j<=2;j++){
   const separate=i===count-1||(st.rows[i+1][0]&(path?trigger:24))
   const role=ouro?(j===1?'Amplitude':'Ratio'):j===1?roles[type]:type===hold&&(row[0]&loop)&&(row[0]&trigger)&&separate?'Chance':params[type]
   if(!i&&(single||ouro))continue
   if(seq&&!i&&j===2){
    cell.append(select('Direction',directions.map((s,k)=>[k,s]),Math.min(6,Math.floor(row[j]*7)),v=>{row[j]=(v+.5)/7;refresh()}))
    continue
   }
   if(env&&j===1&&[0,1,3,4].includes(i)){cell.append(tag('span',labels[[0,1,3,4].indexOf(i)]+' above'));continue}
   if(seq&&!i){cell.append(tag('span',labels[0]+' above'));continue}
   const input=document.createElement('input'),l=tag('label',role),o=tag('output',Math.round(row[j]*100)+'%')
   input.type='range';input.min=0;input.max=100;input.value=Math.round(row[j]*100)
   input.id='st-row-'+i+'-'+j;input.setAttribute('aria-label',prefix+role)
   input.oninput=()=>{row[j]=+input.value/100;o.textContent=input.value+'%';activeKey=panelKey(p,st);send(false)}
   l.htmlFor=input.id;l.append(o);cell.append(l,input)
  }
  grid.append(cell)
 }
 const message=ouro?'Out 1 carries the sum. Outs 2–6 carry individual oscillators. A gate on a partial resets its decay. Normal leaves all gates open.':path?'A gate starts a group. Each open jack before the first gate runs independently. Open jacks after a gate join its group after 2.048 s. Clock and cable selections override these defaults.':single?'Drag the plot for the two parameters. CV A and B add clocked modulation. A free Ramp needs Loop enabled.':seq?address?'Move Address to step through the active range.':'Segment 1 sets direction. Move Reset above 80% to return to the first step.':'Gate starts a group. Join extends it. Loop one segment to hold, or mark two endpoints. Monitor selects a physical output.'
 const hint=path===1&&single?' CV A and B scan the first slider and pot around their positions. Set them to 62% and 27% for no scan.':''
 panel.append(tag('p',message+hint));panel.lastChild.className='st-note'
 controls.after(panel)
}
