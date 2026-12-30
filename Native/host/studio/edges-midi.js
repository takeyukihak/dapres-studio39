// D’APRÈS · Rack-only serial input. No browser MIDI permissions or hardware I/O.
const modes=['Multitimbral','Polyphonic','3 + 1','Chords']
export function edgeMidiConfig(config){
 if(config===undefined)return {mode:0,channel:0}
 const {mode,channel}=config||{}
 return Number.isInteger(mode)&&mode>=0&&mode<4&&Number.isInteger(channel)&&channel>=0&&channel<16?{mode,channel}:null
}
export function edgeMidiPlug(s,on){
 const {mode,channel}=edgeMidiConfig(s.p.edgesMidi)
 s.dsp.edgesDin(+on,mode,channel)
 s.edgesMidiTrace=on?new Int16Array(s.mem.buffer,s.dsp.edgesMidiTrace(),48*12):null
}
// Accumulate short notes until the rack packet. The number readouts and the
// instantaneous gate mask come from the final frame, including IV's buffer.
export function edgeMidiLamps(s,a,n,b){
 const t=s.edgesMidiTrace
 if(!b||!t)a.fill(0,n+4,n+16)
 if(!t)return
 let seen=0
 for(let r=1;r<t.length;r+=12)seen|=t[r]
 a[n+4]|=seen
 for(let k=0;k<4;k++)if(seen&(1<<k))a[n+k]=1
 if(b!==47)return
 const r=47*12
 a[n+5]=t[r+1];a[n+6]=t[r+3]+1;a[n+7]=t[r+4]
 for(let k=0;k<4;k++){
  a[n+8+k]=t[r+8+k]/128
  a[n+12+k]=s.edgesTrace[47*32+k*8]
 }
}
const channels=Array.from({length:16},(_,k)=>[k,'CH '+(k+1)])
const voices=['I','II','III','IV']
function assignments(mode,ch){
 const base=(k=0)=>'CH '+((ch+k)%16+1)
 return [voices.map((v,k)=>v+' '+base(k)).join(' · '),base()+' · four voices',
  base()+' · voices I–III · '+base(1)+' · voice IV',base()+' · all voices together'][mode]
}
export function edgeMidiDesk(area,n,state,ui){
 if(n.p.id!=='edges')return null
 const idx=state.nodes.indexOf(n),wire=state.edges.find(e=>e.to===n.key&&e.input==='din')
 if(!wire)return null
 const {el,button,select,commit,command,title,report}=ui
 const config=edgeMidiConfig(n.p.edgesMidi)
 const base=idx*16,source=state.nodes.find(s=>s.key===wire.from)
 const sec=el(area,'section','','voiceDesk')
 sec.setAttribute('aria-label','Edges MIDI receiver')
 const head=el(sec,'div','','vcHeader')
 el(head,'b','MIDI notes · '+title(source))
 const banner=el(head,'output',assignments(config.mode,config.channel))
 const controls=el(sec,'div','','vcHeader')
 function change(mode,channel){
  n.p.edgesMidi={mode,channel}
  commit('Edges MIDI · '+modes[mode]+' · CH '+(channel+1)+'. Receiver cleared.')
 }
 select(controls,'Edges MIDI voice assignment',modes.map((a,i)=>[i,a]),config.mode,v=>change(+v,config.channel))
 select(controls,'Edges MIDI base channel',channels,config.channel,v=>change(config.mode,+v))
 let learning=false,current=config.channel
 const learn=button(controls,'Learn CH',()=>{
  keep.disabled=true
  command(n.key,learning?3:1)
  report(learning?'Learn cancelled.':'Waiting for a Note On. Keep CH saves a learned channel in this patch.')
 })
 learn.setAttribute('aria-label','Learn or cancel Edges MIDI channel')
 const keep=button(controls,'Keep CH',()=>{if(!keep.disabled)change(config.mode,current)})
 keep.disabled=true
 button(controls,'Release',()=>{
  keep.disabled=true
  command(n.key,2)
  report('Edges MIDI cleared. Saved channel restored. Other gate inputs remain active.')
 })
 const group=el(sec,'div','','vcVoices')
 function cells(label){
  const line=el(group,'div','','vcRow')
  el(line,'strong',label)
  return voices.map(v=>{const o=el(line,'output','—');o.setAttribute('aria-label',label+' '+v);return o})
 }
 const received=cells('MIDI · st'),actual=cells('Pitch · st')
 el(sec,'small','Blue marks MIDI activity over 48 ms. Values show the latest tuning. Note 60 is neutral. MIDI replaces unpatched Hold and ignores transport.')
 return lamps=>{
  if(!lamps?.[base+6])return
  current=lamps[base+6]-1
  learning=!!lamps[base+7]
  keep.disabled=learning||current===config.channel
  learn.textContent=learning?'Cancel learn':'Learn CH'
  learn.setAttribute('aria-pressed',String(learning))
  banner.textContent=learning?'Waiting for Note On':assignments(config.mode,current)
  for(let k=0;k<4;k++){
   const seen=!!(lamps[base+4]&(1<<k)),on=!!(lamps[base+5]&(1<<k))
   const code=lamps[base+8+k],pitch=lamps[base+12+k]
   received[k].textContent=code<0?'—':code.toFixed(2)
   received[k].classList.toggle('sounding',seen)
   received[k].title='Voice '+voices[k]+' · MIDI gate '+(on?'high':'low')+' · bend included at neutral tuning'
   actual[k].textContent=pitch.toFixed(2)
   actual[k].title='Voice '+voices[k]+' · pitch at oscillator before sync, XOR and level'
  }
 }
}
