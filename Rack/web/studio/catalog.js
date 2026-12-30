import {preset as inflectionPreset,valid as validCurve} from './inflection-core.js'
import {validDX} from './dx-bank.js'
import {validBank32} from './firmware.js'
import {validStudy} from "./variations.js"
import {hasReturn} from './endpoints.js'
import {validPosition} from './motion.js'
import {validCloudsTrim} from './clouds-trim.js'
import {validEdgeTrim} from './edges-trim.js'
import {edgeInterval} from './edges-panel.js'
import {validLearned} from './marbles.js'
import {validMulti} from './yarns-state.js'
import {ringDefaults,validRing} from "./ring-panel.js"
import {models,wiring,validWiring} from './circuits.js'
import {validPlaitsTrim} from './plaits-cal.js'
import {defaults,keyDefaults,specs} from './panel.js'
import {stageModes} from './stages.js'
import {streamsModes} from './streams.js'
// source, study, role, controls, initial state, modes, display, extension
function circuitRow(id,title,role){
 const m=models[id]
 return [id,title,role,m.labels,m.values,m.modes,'jacks',m.description,m.initialMode||0]
}
export const catalog=[
['plaits','Facet','Macro voice','Harmonics,Timbre,Morph,Decay,Aux width',[.34,.46,.38,.65,.45],'VCF|Phase distortion|FM bank 1|FM bank 2|FM bank 3|Terrain|Strings|Chip|Virtual analog|Shaper|FM|Grain|Additive|Wavetable|Chord|Speech|Swarm|Noise|Particle|String|Modal|Kick|Snare|Hat','spectrum','Spread the difference between OUT and AUX across the stereo field.',12],
['braids','Alloy','Macro oscillator','Timbre,Colour,FM depth,Rate,Mirror',[.43,.51,.55,.24,.25],'CSAW|Morph|Saw square|Sine triangle|Buzz|Square sub|Saw sub|Square sync|Saw sync|Triple saw|Triple square|Triple triangle|Triple sine|Triple ring|Swarm|Comb|Toy|Low pass|Peak|Band pass|High pass|VOSIM|Vowel|FOF|Harmonics|FM|Feedback FM|Chaos FM|Pluck|Bow|Blow|Flute|Bell|Drum|Kick|Cymbal|Snare|Wavetables|Wave map|Wave line|Poly wave|Filtered noise|Twin peaks|Clocked noise|Granular|Particles|Digital|Question mark','spectrum','Mirror reflects timbre around its midpoint on alternating strikes. Switch FM destination to META to move through oscillator models.',14],
['elements','Matter','Physical model','Geometry,Exciter,Brightness,Damping,Alternation',[.33,.48,.71,.55,.27],'Strike|Bow|Blow|Combined','decay','Alternate the geometry of a single resonator while its previous note is still ringing.'],
['clouds','Frost','Texture processor','Position,Size,Density,Texture,Scan',[.17,.45,.74,.68,.18],'Grains|Stretch|Loop delay|Spectral','grain','Scan sweeps the read position inside a frozen or moving recording.'],
['beads','Scatter','Granular processor','Time,Size,Shape,Density,Orbit',[.025,.58,.51,.98,.32],'Steady|Fine scatter|Wide scatter|Diffuse','grain','Orbit moves Size and Shape in a circle. In Delay, yellow lines under the numbers mark open taps. Choose a number to solo it. All restores the mix.'],
['warps','Contact','Cross modulation','Algorithm,Timbre,Drive A,Drive B,Exchange',[.47,.62,.72,.53,.25],'External|Sine · Saw|Triangle · Pulse|Saw · Noise|Shift · External|Shift · Sine|Shift · Harmonics|Shift · Buzzy','phase','Exchange rotates the two input signals before modulation.'],
['peaks','Duet','Dual processor','Tune A,Colour A,Tune B,Colour B,Offset',[.42,.52,.58,.62,.32],'Kick + snare|Snare + hat|Hat + FM|FM + kick','decay','Offset displaces the second attack by up to one beat.'],
['grids','Relief','Drum map','East,North,Density,Chaos,Travel',[.38,.55,.68,.21,.25],'Drum map|Euclidean','steps','Travel moves through the drum map. Each bar shows the strength at one step. The yellow line sets the threshold for that drum.'],
['branches','Fork','Dual Bernoulli gate','Bias I,Bias II,Tone I,Tone II,Coupling',[.54,.47,.48,.67,.39],'Direct|Toggle A|Toggle B|Toggle both','steps','Coupling uses the previous state of channel I to move the probability threshold of channel II.'],
['edges','Pixel','Quad oscillator','Level I,Level II,Level III,Level IV,Staircase',[.6,.35,.25,.75,.33],'Triangle|NES triangle|Noise|NES long|NES short|Sine','stepscope','Three pulse timers and a digital voice. Staircase reduces their bit depth. Timer output is modelled.'],
['stages','Fold','Segment generator','Rise,Fall,Hold,Release,Contour',[.26,.27,.62,.27,.45],stageModes,'curve','Contour continuously transfers the envelope from amplitude to pitch on the monitor.'],
['frames','Quartet','Keyframe mixer','Frame,Depth,Rate,Interval,Crossover',[.33,.7,.45,.43,.28],'Orbit|Manual|Sequencer|Poly LFO|Direct gains','levels','Crossover blends each channel gain with the next. In Sequencer, select Gate or Frame CV in Panel to advance the keyframes.'],
['streams','Press','Dual dynamics','Threshold,Amount,Attack,Release,Parallel',[.3,.72,.12,.3,.18],streamsModes,'energy','Blend the dry transients back into the gain-controlled signal.'],
['yarns','Accord','Four voices','Voice II,Voice III,Voice IV,Spread,Intonation',[.333,.583,.167,.6,.9],'Sine|Saw|Pulse 25%|Square|Triangle|Noise','tune','Morph between equal temperament and history-dependent tuning. Bars show the applied deviation in cents.'],
['tides','Crest','2014 slope generator','Slope,Shape,Smoothness,Balance,Cycle offset',[.42,.65,.49,.25,.29],'Looping|Attack release|Attack decay','phase','Choose two outputs. Offset delays the right monitor by up to half a measured cycle. Patches keep their original timing.'],
['tides2','Current','2018 poly slope','Shape,Shift,Pair,Blend,Rotation',[.4,.68,.31,.5,.2],'Phases|Frequency|Gates|Amplitude','quad','Rotate the four live outputs through a stereo pair.'],
['rings','Resonance','Resonator','Structure,Brightness,Decay,Position,Double strike',[.31,.66,.62,.3,.22],'Modal|Sympathetic|String|FM|Chord|Reverb|String · Formant|String · Chorus|String · Reverb|String · Formant II|String · Ensemble|String · Reverb II|Slack','decay','A delayed second strike hits the opposite position. Choose Map + Rings and tap a lane to drive the resonator.'],
['marbles','Map','Random voltages','Bias,Spread,Déjà Vu,Length,Inversion',[.5,.61,.5,.32,.1],'Local|Shared · T2|Shared · T1|Shared · T3','steps','Invert the three pitch contours around their centre. Pin this map to drive another instrument.'],
circuitRow('blades','Divide','Dual multimode filter'),
circuitRow('ripples','Liquid','Resonant filter'),
circuitRow('shelves','Strata','Four-band equalizer'),
circuitRow('blinds','Polarity','Four polarizers'),
circuitRow('shades','Balance','Three attenuverters'),
circuitRow('veils','Aperture','Four VCAs'),
circuitRow('kinks','Logic','Signal operations'),
circuitRow('links','Junction','Signal router'),
circuitRow('ears','Impact','Contact input'),
['volts','Reference','Power reference','Offset,Depth,Rate,Level,Drift',[.5,.23,.32,.5,.16],'Reference tone','curve','An original reference-tone study. Drift exposes small pitch changes. The hardware power adapter has no audio DSP.'],
['inflection','Inflection','Eight-point score','Articulation,Span,Level,Dynamics,Width',[.5,.5,.75,.5,1],'Resonance|Current','curve','Eight positions and heights define the pitch, articulation and gate of a single gesture.']
]
// Studio and Rack display the four front-panel models first. Patch IDs stay stable.
export function modeChoices(id,modes){
 const choices=modes.split('|').map((name,i)=>[i,name])
 if(id==='rings')choices.splice(3,0,choices.splice(12,1)[0])
 return choices
}
export const isCore=id=>['rings','marbles'].includes(id)
export const type=id=>id==='volts'?'Reference study':models[id]?'Circuit model':['edges','grids','branches'].includes(id)?'AVR source port':'Firmware DSP'
export const modulePath=id=>id==='inflection'?null:isCore(id)?'../engine/core.wasm':type(id).endsWith('model')||id==='volts'?null:id+'.wasm'
const settingsVersion=3
export const settings=([id,,,,v,,vis,,mode=0])=>({settingsVersion,id,...(id==="beads"?{tapSolo:0}:{}),...(id==="warps"?{warpsModel:1}:{}),...(id==="clouds"?{cloudsModel:1}:{}),...(id==="tides2"?{tideModel:1}:{}),...(id==="elements"?{phaseModel:1}:{}),...(id==="rings"?{ring:ringDefaults()}:{}),...(models[id]?{wires:wiring(id)}:{}),v:[...v],mode,vis,note:['clouds','beads'].includes(id)?60:52,bpm:112,freeze:false,extras:defaults(id),keys:id==='frames'?keyDefaults():null,original:false,...(id==='inflection'?{curve:inflectionPreset(),note:43,bpm:104}:{})})

// Version 1 (including unversioned local saves) reserved zero-filled panel
// slots. Never interpret those unused slots as a new low-resolution preset.
import {validElementsControls} from './elements-play.js'
import {validBank} from './plaits-bank.js'
import {validTide2Trim} from './tides2-scale.js'
import {validWarpsTrim,validWarpsNormals} from './warps-trim.js'
export function restoreSettings(row,saved){
 if(!row||!saved||saved.id!==row[0])return null
 if(!validElementsControls(saved))return null
 if(saved.warpsForce!==undefined||saved.warpsNormals!==undefined&&(saved.id!=='warps'||!validWarpsNormals(saved.warpsNormals)))return null
 if(saved.warpsTrim!==undefined&&(saved.id!=='warps'||!validWarpsTrim(saved.warpsTrim)))return null
 const version=saved.settingsVersion??1
 if(![1,2,settingsVersion].includes(version))return null
 if(version<3&&models[row[0]]){
  const base=settings(row)
  // The old algorithms used different controls. Keep source pitch, clock,
  // bypass and any unchanged controls. Never reinterpret old offsets as CVs.
  const live={...base,original:!!saved.original,note:saved.note,bpm:saved.bpm}
  if(['shades','blinds','veils','shelves'].includes(base.id)&&Array.isArray(saved.v)){
   for(let j=0;j<(base.id==='shades'?3:4);j++)live.v[j]=saved.v[j]
  }
  return restoreSettings(row,live)
 }
 if(saved.vis!==row[6]||!validWiring(saved.id,saved.wires))return null
 const initial=settings(row),id=initial.id,old=saved.extras
 if(saved.userBank!==undefined&&(id!=='plaits'||!validBank(saved.userBank)))return null
 const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
 const unit=n=>Number.isFinite(n)&&n>=0&&n<=1
 if(saved.tides2Calibration!==undefined&&(id!=='tides2'||!validTide2Trim(saved.tides2Calibration)))return null
 if(saved.tides2Display!==undefined&&(id!=='tides2'||saved.tides2Display!==1))return null
 if(saved.plaitsTrim!==undefined&&(id!=='plaits'||!validPlaitsTrim(saved.plaitsTrim)))return null
 if(saved.plaitsTravel!==undefined)return null
 if(saved.tidesCapture!==undefined||saved.tidesKeys!==undefined)return null
 if(saved.peaksGPIO!==undefined)return null
 if(saved.edgesTrim!==undefined&&(id!=='edges'||!validEdgeTrim(saved.edgesTrim)))return null
 if(saved.tidesTrim!==undefined){
  const t=saved.tidesTrim
  if(id!=='tides'||!Array.isArray(t)||t.length!==5||
   ![0,1,3].every(i=>integer(t[i],0,65535))||!integer(t[2],-24000,24000)||
   !integer(t[4],-32400,32400)||t[4]!==Math.trunc(t[2]*27/20))return null
 }
 if(saved.braidsFace!==undefined){
  const f=saved.braidsFace,c=f?.cal
  if(id!=='braids'||!f||!integer(f.brightness,0,2)||!Array.isArray(c)||c.length!==3||
     !integer(c[0],-4096,4096)||!integer(c[1],10000,22000)||!integer(c[2],0,4095)||
     !Array.isArray(f.message)||f.message.length>54||!f.message.every(n=>integer(n,32,160)))return null
 }
 if(saved.dxBanks!==undefined&&(id!=='clouds'||!validDX(saved.dxBanks)))return null
 const dx=saved.firmware?.dx
 if(dx!==undefined&&(!integer(dx,0,3)||saved.firmware.key!=='overcast'||saved.firmware.mode<4||(dx&&!saved.dxBanks?.[dx-1])))return null
 if(saved.firmware!==undefined&&!validBank32(saved.id,saved.firmware))return null
 if(saved.study!==undefined&&!validStudy(id,saved.study))return null
 const vector=(a,len)=>Array.isArray(a)&&a.length===len&&a.every(unit)
 if(!integer(saved.note,12,105)||!(id==='inflection'?integer(saved.bpm,30,240):id==='yarns'&&saved.yarns?.enabled?integer(saved.bpm,40,240):integer(saved.bpm,42,198))||
    !integer(saved.mode,0,row[5].split('|').length-1)||!vector(saved.v,initial.v.length)||
    !Array.isArray(old)||!old.every(Number.isFinite))return null
 if(id==='inflection'&&!validCurve(saved.curve))return null
 if(saved.binaural!==undefined&&(!hasReturn(id)||typeof saved.binaural!=='boolean'))return null
 if(saved.position!==undefined&&(!hasReturn(id)||!validPosition(saved.position)))return null
 if(saved.complement!==undefined&&(id!=='veils'||typeof saved.complement!=='boolean'))return null
 const p={...initial,...structuredClone(saved),settingsVersion}
 if(version===1&&old.length===16){
  const e=initial.extras
  if(id==='marbles'){
   e[22]=0
   for(const i of [0,1,2,4,5,6,7,8,9,10,11])e[i]=old[i]
  }else if(id==='frames'){
   for(let i=0;i<4;i++)e[i]=old[i]
  }else if(id==='beads'){
   for(let i=0;i<=8;i++)e[i]=old[i]
  }else if(id==='rings'){
   // The earlier adapter sent the strum directly and used a manual chord.
   for(const i of [0,4,5,6])e[i]=old[i]
   e[1]=3;e[2]=e[3]=e[8]=e[9]=e[10]=0
  }else if(id!=='braids'){
   for(let i=0;i<(id==='elements'?11:old.length);i++)e[i]=old[i]
  }
  p.extras=e
 }
 if(id==='warps'&&saved.warpsModel!==1&&old.length===16){
  p.extras=[...old.slice(0,2),...defaults(id).slice(2)];p.extras[2]=1;p.warpsModel=1
 }
 if(saved.cloudsTrim!==undefined&&(id!=='clouds'||!validCloudsTrim(saved.cloudsTrim)))return null
 if(saved.cloudsRate!==undefined&&(id!=='clouds'||!integer(saved.cloudsRate,0,1)))return null
 if(id==='clouds'&&old.length===16){
  p.extras=[...old.slice(0,5),...defaults(id).slice(5)];p.extras[5]=1;p.cloudsModel=1
 }
 if(id==='plaits'&&old.length===16){
  p.extras=[...old.slice(0,6),...defaults(id).slice(6)];p.extras[26]=0
 }
 if(id==='tides'&&old[10]===0&&old.slice(2).every(x=>x===0)){
  p.extras=defaults(id);p.extras[0]=old[0];p.extras[1]=old[1];p.extras[10]=0
 }
 if(id==='tides'&&p.extras.length===16)p.extras.push(0,0)
 if(id==='tides2'&&saved.tideModel!==1&&p.extras.length===16)p.extras[5]=1
 if(id==='elements'&&saved.phaseModel!==1&&p.extras[0]===3)p.extras[0]=4
 if(id==='yarns'&&p.yarns!==undefined&&!validMulti(p.yarns))return null
 if(id==='rings'&&!validRing(p.ring))return null
 if(id==='marbles'){
  if(!validLearned(p.learned))return null
  if(p.paintBypass!==undefined&&typeof p.paintBypass!=='boolean')return null
  if(p.paint!=null){
   for(const k of ['steps','mute']){
    const a=p.paint[k]
    if(!Array.isArray(a)||a.length!==4)return null
    for(let i=0;i<4;i++){
     const r=a[i]
     if(!Array.isArray(r)||r.length!==16)return null
     for(let n=0;n<16;n++){
      const x=r[n]
      if(k==='mute'?typeof x!=='boolean':x!==null&&(!Number.isFinite(x)||Math.abs(x)>5))return null
     }
    }
   }
  }
 }
 if(id==='elements'&&p.extras.length===16&&initial.extras.length>16){
  p.extras=[...p.extras.slice(0,11),...initial.extras.slice(11)]
 }
 if(id==='elements'&&[16,28].includes(old.length)){
  p.extras=[...p.extras.slice(0,28),...defaults(id).slice(28)];p.extras[28]=0
 }
 if(id==='braids'&&(old.length===18||version===1&&old.length===16)){
  p.extras=[...p.extras.slice(0,18),...defaults(id).slice(18)];p.extras[18]=1
 }
 if(id==='beads'&&!integer(p.tapSolo,0,8))return null
 if(id==='beads'&&old.length===16){
  p.extras=[...p.extras.slice(0,16),...defaults(id).slice(16)];p.extras[16]=0
 }
 if(id==='streams'&&p.extras.length===16&&!p.extras[15])p.extras=defaults(id)
 if(id==='streams'&&p.extras.length===16)p.extras[14]=0 // Never replay contact events from history or a file.
 if(id==='edges'&&p.extras.length===16)p.extras.push(0,0)
 if(id==='edges'&&p.extras.length===18)p.extras.push(0)
 if(id==='edges'&&p.extras.length===19)p.extras.push(...defaults(id).slice(19))
 if(id==='warps'&&saved.warpsModel===1&&old.length===16&&initial.extras.length===17)p.extras[16]=0
 if(p.extras.length!==initial.extras.length)return null
 if(id==='grids'&&!integer(p.extras[15],0,256))return null
 for(const [i,,,choices,min=0,max=1] of specs[id]||[]){
  const n=p.extras[i]
  if(id==='edges'&&edgeInterval(i)){
   if(!Number.isFinite(n)||!integer(n*128,min*128,max*128))return null
   continue
  }
  if(choices?!integer(n,0,choices.split('|').length-1):max===1?!(n>=min&&n<=max):!integer(n,min,max))return null
 }
 if(id==='frames'&&(!Array.isArray(p.keys)||!integer(p.keys.length,2,64)||
    !p.keys.every((r,i)=>vector(r,5)&&(!i||r[0]>p.keys[i-1][0]))))return null
 if(id==='stages'&&p.stages){
  const s=p.stages
  if(s.mode!==p.mode||!integer(s.n,1,6)||!integer(s.listen,0,p.extras[0]?5:s.n-1)||
     !Array.isArray(s.rows)||s.rows.length!==6||
     !s.rows.every(r=>Array.isArray(r)&&r.length===3&&integer(r[0],0,31)&&unit(r[1])&&unit(r[2])))return null
 }
 if(id==='peaks'&&p.peaks){
  const channels=p.peaks.channels
  if(!Array.isArray(channels)||channels.length!==2||!channels.every(c=>c&&
     integer(c.fn,0,11)&&integer(c.division,1,8)&&integer(c.width,1,98)&&
     integer(c.manual,0,2)&&integer(c.half,0,1)&&vector(c.values,4)))return null
 }
 return p
}
