// Front-panel laws from Émilie Gillet's plaits/ui.cc (Ui::Navigate,
// Ui::UpdateLEDs and Ui::Poll). Slots are firmware order, independent of
// the order in which the Studio catalogue names its models.
export const ranges=['LFO',...Array.from({length:8},(_,i)=>'C'+i+' ±7'),'Octave steps','Full range']
export function engineAfter(engine,button,linear){
 if(linear)return (engine+(button===0?23:1))%24
 const bank=button+1
 return 8*bank+(engine%8+(Math.floor(engine/8)===bank?1:0))%8
}
const f=Math.fround
export function rangeIndex(turn){
 // A real ADC tops out below 1. Clamp the virtual dial's final step.
 return Math.max(0,Math.min(10,Math.trunc(f(f(turn)*11))))
}
export function rangeCentre(index){
 return (index+.5)/11
}
// LED row 0 is at the top of the board. Average the 16 PWM phases so that
// the browser can display stable levels without aliasing the PWM carrier.
export function lpgLight(row,colour,decay){
 const v=f(f(row<4?colour:decay)-f(.001))
 const segment=3-row%4
 return Math.max(0,Math.min(16,Math.ceil((v-segment*.25)*64)))/16
}
export function rangeLight(row,range,triangle){
 const i=7-row
 if(range===0)return +(i!==(triangle>>1))
 if(range===9)return +((i&1)!==((triangle>>3)&1))
 return +(range===10||i===range-1)
}
// The two LEDs sharing one lens are OR-masked independently. Counting
// each channel also handles the two models sharing a row across banks.
// Low byte = red on phases, high byte = green on phases.
export function engineChannels(row,selected,active,triangle,mono=false){
 const bank=active>>3,held=selected>>3
 const a=row===active%8?(mono?16>>(2*bank):16):0
 const s=row===selected%8?(mono?Math.min(triangle,16>>(2*held)):triangle):0
 const r=Math.max(!mono&&bank===1?0:a,!mono&&held===1?0:s)
 const g=Math.max(!mono&&bank===2?0:a,!mono&&held===2?0:s)
 return r|(g<<8)
}
export function engineLight(row,selected,active,triangle,mono=false){
 const value=engineChannels(row,selected,active,triangle,mono)
 return Math.max(value&255,value>>8)/16
}

// Preserve every original CAD coordinate. The edit layer changes only the
// destination of four pots. Studio pitch is the extra reset state at 0.
export const plaitsLayers={
 normal:{},lpg:{
  12:['e0','LPG colour','Turn from a dark low-pass gate to amplitude control. The upper four lights show colour.'],
  13:['v3','Decay','Decay of the LPG and internal modulation envelope. The lower four lights show decay.']
 },pitch:{
  5:['e25','Fine tune','Fine tune adjusts the Octave steps range by ±7 semitones. Other ranges retain this setting.'],
  6:['e23','Range','Choose LFO, C0–C7, Octave steps or Full range. Reset returns pitch to Studio note.']
 }
}
export const plaitsTurn=range=>range===0?0:rangeCentre(range-1)
const bulbs=[4,7,8,9,10,11,14,15]
const yellow='#efbd31'
function mix(color){
 const rgb=(s,j)=>parseInt(s.slice(j,j+2),16)
 return Array.from({length:17},(_,k)=>'#'+[1,3,5].map(i=>
  Math.round(((16-k)*rgb(color,i)+k*rgb(yellow,i))/16).toString(16).padStart(2,'0')).join(''))
}
const reds=mix('#f65c48'),greens=mix('#75d689')
export function plaitsLight(c,p,packet,layer,triangle){
 const row=bulbs.indexOf(c.slot),e=p.extras
 let level,color=yellow
 if(layer==='C1'||layer==='C3'||layer==='Error'){
  level=layer==='Error'||!row?triangle/16:0
  color=layer==='C1'?'#75d689':layer==='C3'?yellow:'#fe021e'
 }else if(layer==='lpg')level=lpgLight(row,e[0],p.v[3])
 else if(layer==='pitch')level=rangeLight(row,e[23]-1,triangle)
 else{
  const engine=packet?.state?.at(-24)??p.mode
  const mono=!!(e[6]&2)
  const lit=engineChannels(row,p.mode,engine,triangle,mono)
  const r=lit&255,g=lit>>8
  level=Math.max(r,g)/16
  if(r!==g)color=r>g?reds[g]:greens[r]
 }
 c.el.style.setProperty('--led',level?color:'#262628')
 c.el.firstChild.style.opacity=String(level||1)
}
export function modelSwitch(p,button){
 const old=!!(p.extras[6]&1)
 return {advance:()=>engineAfter(p.mode,button,!old),
  detail:(old?(button?'Red bank. ':'Green bank. ')+(button+1===Math.floor(p.mode/8)?'Advance one model.':'Keep the row when switching banks.'):
   (button?'Next':'Previous')+' of 24 models.')+' Press both to change navigation.'+(p.extras[26]>=3?' On Main, hold both for 2 s to calibrate.':'')+' Hold and turn '+(button?'Frequency or Harmonics.':'Timbre or Morph.')+' Alt-drag works with a mouse.'}
}
// Pointer chords mirror the two buttons. The direct edit-layer tabs also
// make both alternate pages usable with a single pointer and the keyboard.
export class ModelButtons{
 constructor(toggle,open){
  this.toggle=toggle;this.open=open
  this.down=[null,null];this.blocked=[false,false]
 }
 attach(c){
  const el=c.el,index=c.slot-2,other=1-index
  const {onpointerdown:down,onpointerup:up,onclick:click,onkeydown:key}=el
  el.onpointerdown=e=>{
   if(e.button!==0)return
   down(e)
   this.down[index]={id:e.pointerId,start:e.timeStamp}
   this.blocked[index]=false
   if(this.down[other]){
    this.blocked[index]=this.blocked[other]=true
    if(!this.deferChord)this.toggle()
   }
  }
  const end=(e,cancel)=>{
   const held=this.down[index]
   if(held?.id!==e.pointerId)return
   this.down[index]=null
   up(e)
   if(cancel)this.blocked[index]=true
   if(!this.blocked[index]&&e.timeStamp-held.start>=2000){
    this.blocked[index]=true
    this.open(index?'pitch':'lpg')
   }
  }
  el.onpointerup=e=>end(e,false)
  el.onpointercancel=el.onlostpointercapture=e=>end(e,true)
  el.onclick=e=>{
   if(this.blocked[index]&&(e.detail!==0||e.pointerType)){this.blocked[index]=false;return}
   if(e.shiftKey)this.toggle();else click(e)
  }
  el.onkeydown=e=>{
   if(e.shiftKey&&e.key==='Enter'){e.preventDefault();if(!e.repeat)this.toggle();return}
   key(e)
  }
 }
}

// Order is the 24 registrations in dsp/voice.cc. These name the three
// central knobs of the selected model. CV can temporarily select a second
// model, which appears on the live lamps and scope instead.
const fmControls=['Patch','Brightness','Envelope']
const names=[
 ['Resonance','Cutoff','Wave / sub'],
 ['Ratio','Distortion','Pulse width'],
 fmControls,fmControls,fmControls,
 ['Terrain','Radius','Offset'],
 ['Chord','Cutoff','Registration'],
 ['Chord','Arp / invert','Waveform'],
 ['Detune','Shape A','Shape B'],
 ['Waveshape','Fold','Asymmetry'],
 ['Ratio','FM index','Feedback'],
 ['Ratio','Formant','Shape'],
 ['Peaks','Centroid','Slope'],
 ['Table bank','Column','Row'],
 ['Chord','Inversion','Waveform'],
 ['Voice bank','Voice size','Phoneme'],
 ['Pitch spread','Density','Duration'],
 ['Filter mode','Clock rate','Resonance'],
 ['Pitch spread','Density','Space / Q'],
 ['Structure','Brightness','Damping'],
 ['Structure','Brightness','Damping'],
 ['FM / drive','Tone','Decay'],
 ['Snappy','Tone','Decay'],
 ['Noise mix','Tone','Decay']
]
export const plaitsControl=(engine,index)=>names[engine][index]
export const plaitsPanelName=index=>['Harmonics','Timbre','Morph'][index]
