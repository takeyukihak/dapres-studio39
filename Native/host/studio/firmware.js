// Individual WASM memories. One render per millisecond of Studio time.
export const candidates={beads:["beads","restrung"],yarns:["yarns"],plaits:['plaits','palette','padbangers','dub'],tides2:["tides2"],rings:["rings"],marbles:["marbles","grids"],grids:["grids"],branches:["twigs"],clouds:['supercell','clouds','lenticular','overcast'],warps:['warps'],tides:['tides','sheep'],frames:['frames','poly'],peaks:['peaks'],braids:['braids','renaissance'],stages:['stages','segments','bribe','superstage']}
const bank=(label,modes,labels,defaults,limits={})=>({label,modes:modes.split('|'),labels:labels.split('|'),defaults,limits})
const grain='Granular|Stretch|Looping delay|Spectral|Oliverb|Resonestor'
const cloud=(plus)=>bank(plus?'Superparasites':'Parasites',grain+(plus?'|Kammerl beat repeat|Spectral clouds':''),'Position|Size|Density|Texture|Dry / wet|Spread|Feedback|Reverb|Reverse|Quality'+(plus?'|Slice':''),[.34,.4,.72,.43,.72,.54,.22,.16,0,0,...(plus?[.2]:[])],{8:1,9:3})
const tide=s=>bank(s?'Sheep · wavetable':'Parasites',s?'Wavetable':'Function|Two bumps|Two drunks','Slope|Shape|Smoothness|AD / Loop / AR|High / Mid / Low|Pulse width',[.5,.55,.54,1,0,.5],{3:2,4:2})
export function bribeLabels(m){
 const list=t=>Array.from({length:6},(_,i)=>t+' '+(i+1))
 return [...list(['Ratio','Release','Time'][m]),...list(['Shape','Attack','Curve'][m]),m===2?'Group breaks':null,m===1?'Invert':'Bipolar',...list(['Phase × 90°','Gain × 2^','Range'][m])]
}
export const banks={
 dub:bank('DUB STAB PLAITS','Dub Saw|Virtual analog|Waveshape|FM|Phase distortion|Chiptune|Chords|String machine','Harmonics|Timbre|Morph|Envelope|Resonance|Density minus one|Length minus one|Clock ratio|Octave minus one|External trigger|Pattern',[.46,.35,.45,.45,.27,15,15,4,2,0,9],{5:15,6:15,7:7,8:4,9:1,10:100}),
 padbangers:bank('Padbangers Plaits',"Original · Virtual Analog|Original · Waveshaping|Original · Two-op FM|Original · Granular Formant|Original · Harmonic Oscillator|Original · Wavetable|Original · Chords|Original · Toy|Original · Swarm|Original · Filtered Noise|Original · Particle Noise|Original · Inharmonic String|Original · Modal Resonator|Original · Analog Bass Drum|Original · Analog Snare|Original · Analog Hi-hat|Original · VA + VCF|Original · Phase Distortion|Original · 6-Op FM Bank A|Original · 6-Op FM Bank B|Original · 6-Op FM Bank C|Original · Wave Terrain|Original · String Machine|Original · Chiptune|Original · Morph|Original · Saw Square|Original · CSaw|Original · Sub Osc|Original · Wave Paraphonic|Original · Wavetable Scale Stack|Original · Wavetable Diatonic Chord|Original · Rulefield|Alt · Wavetable Diatonic Chord|Alt · Diatonic Chord|Alt · String Machine|Alt · Helix|Alt · Phase Distortion|Alt · Wave Terrain|Alt · Bowed|Alt · Reed Pipe|Alt · GENDY|Alt · Pulsar|Alt · Scanned|Alt · Glisson|Alt · Loopback|Alt · Undertow|Alt · Spectral Spiral|Alt · Rulefield|Alt · Acid|Alt · VA + VCF|Alt · CSaw|Alt · Saw Swarm|Alt · Sub Osc|Alt · Raw FM|Alt · Fold|Alt · Chords Supersaw|Alt · Kick|Alt · Snare|Alt · Analog Clap|Alt · Cymbal|Alt · Analog Percussion|Alt · Skins|Alt · Metalwork|Alt · Shakers|Techno · Saw Square|Techno · Virtual Analog|Techno · Two-op FM|Techno · Sub Osc|Techno · CSaw|Techno · Morph|Techno · Triple|Techno · Waveshaping|Techno · Acid|Techno · VA + VCF|Techno · Undertow|Techno · Phase Distortion|Techno · Fold|Techno · Dual Sync|Techno · Saw Swarm|Techno · Raw FM|Techno · Chords|Techno · Chords Supersaw|Techno · Wave Paraphonic|Techno · Wavetable Diatonic Chord|Techno · String Machine|Techno · Swarm|Techno · Wavetable|Techno · Struck Bell|Techno · Loopback|Techno · Saw Comb|Techno · Ring Mod|Techno · Modal Resonator|Techno · Filtered Noise|Techno · Particle Noise|Techno · Pulsar|Techno · Helix",'Harmonics|Timbre|Morph|Twist|Decay|LPG colour|Stereo|Manual · Step · Turing|Scale|Density|Length minus one|Division|Random order|Pattern|Lock|Range|Filter|Cutoff|Resonance|External trigger|HP branch',[0.32, 0.43, 0.45, 0.5, 0.53, 0.4, 1, 0, 3, 12, 15, 4, 0, 29, 0.35, 0.5, 0, 0.61, 0.32, 0, 0],{"6": 1, "7": 2, "8": 7, "9": 16, "10": 15, "11": 7, "13": 255, "16": 5, "19": 1, "20": 1}),
 superstage:bank('Superstage','Saw + saw|Saw + square|Square + square','Detune|Cutoff|Resonance|Attack|Decay and release|Level|Tune|Filter envelope|Chord|Side mix|Sustain|High pass|Octave · 2 neutral|Filter · 24 or 12 dB|Chorus|Reverb|Drift|Accent|Glide|Loop|Raw saws',[0.48, 0.68, 0.24, 0.1, 0.35, 0.68, 0.5, 0.58, 0.25, 0.56, 0.7, 0.05, 2, 0, 1, 0, 0, 0, 0, 0, 0],{12:4,13:1,14:4,15:2,16:1,17:1,18:1,19:1,20:1}),
 restrung:bank('Restrung','1 bar|2 bars|4 bars|8 bars|16 bars','Density|Order|Size|Shape|Breaks|Wet|Order motion|Size motion|Shape motion|Breaks motion|Idle · Mutate · Restore',[0.6, 0.65, 0.66, 0.34, 0.56, 0.8, 0.5, 0.5, 0.5, 0.5, 0],{10:2}),
 renaissance:bank('Braids Renaissance','Csaw|Morph|Saw Square|Sine Triangle|Buzz|Square Sub|Saw Sub|Square Sync|Saw Sync|Triple Saw|Triple Square|Triple Triangle|Triple Sine|Triple Ring Mod|Chord Saw|Chord Square|Chord Triangle|Chord Sine|Chord Wavetable|Stack Saw|Stack Square|Stack Triangle|Stack Sine|Stack Wavetable|Saw Swarm|Saw Comb|Toy|Digital Filter Lp|Digital Filter Pk|Digital Filter Bp|Digital Filter Hp|Vosim|Vowel|Vowel Fof|Harmonics|Fm|Feedback Fm|Chaotic Feedback Fm|Plucked|Bowed|Blown|Fluted|Struck Bell|Struck Drum|Kick|Cymbal|Snare|Wavetables|Wave Map|Wave Line|Sam1|Sam2|Filtered Noise|Twin Peaks Noise|Clocked Noise|Granular Cloud|Particle Noise','Timbre|Colour|Chord scale',[0.38, 0.41, 2],{2:7}),
 bribe:bank('BRIBESTAGES','Sync LFO|Follow|Linked ramps',bribeLabels(0).map((x,i)=>x||'Group breaks').join('|'),[.23,.37,.52,.6,.76,.86,.31,.25,.4,.33,.29,.48,0,0,0,1,2,3,0,1],{12:31,13:1,14:3,15:3,16:3,17:3,18:3,19:3}),
 lenticular:bank('Lenticular','ARS grains|Stretch|Looping delay|Voice · TD-PSOLA','Position|Size|Density|Texture|Dry / wet|Reese / spread|Feedback|Harmony / reverb|Realization loop|Quality',[0.27, 0.36, 0.68, 0.28, 0.76, 0.38, 0.21, 0.23, 0.5, 0],{9:3}),
 overcast:bank('Overcast','Ensemble strings|Tonewheel organ|Vox choir|FM Glass Pad|DX7 · Bass and synth|DX7 · Keys and percussion|DX7 · Organ, pads, strings|DX7 · Orchestra|DX7 · Keys','Table|Chord|Voicing|Timbre|Character|Spread|Drift|Attack|Release|Cutoff|Envelope to filter|Drone|Glide|Strum|Wave|Chorus rate|Chorus depth|Chorus tone|Chorus mode|Chorus mix|Delay time|Feedback|Wow|Delay mix|Delay tone|Reverse|Plate decay|Predelay|Plate tone|Modulation|Plate mix|Global mix|Volume|Width|Master filter|Tape',[0, 0, 0, 0.58, 0.53, 0.64, 0.18, 0.23, 0.5, 0.8, 0.3, 0, 0, 0.05, 0, 0.38, 0.4, 0.5, 0, 0.28, 0.2, 0.24, 0.16, 0.2, 0.5, 0, 0.6, 0.1, 0.5, 0.2, 0.29, 1, 0.45, 0.5, 0.5, 0],{0:3,1:11,2:7,11:1,14:2,18:3,25:1}),

 palette:bank('Plaits Palette',"Virtual Analog|Virtual Analog Dual|Virtual Analog Crossfade|Waveshaping|Two-op FM|Granular Formant|Harmonic Oscillator|Wavetable|Chords|Speech|Speech Sounds|LPC Words|Swarm|Filtered Noise|Particle Noise|Inharmonic String|Modal Resonator|Analog Bass Drum|Analog Snare|Analog Hi-hat|VA + VCF|Phase Distortion|6-Op FM Bank A|6-Op FM Bank B|6-Op FM Bank C|Wave Terrain|String Machine|Chiptune|Natural Speech|Glisson|GENDY|Scanned|Pulsar|Loopback|Lockstep|Tapfield|Phase Weave|Sideband Bank|Attractor|Undertow|Reed Pipe|Phase Flock|Rulefield|Spectral Spiral|Z Filter|Toy|CSaw|Ring Mod|Fold|Buzz|Dual Sync|Granular Cloud|Morph|Noise Bank|Particle Burst|Saw Square|Saw Swarm|Vowel|Harmonics|VOSIM|Plucked|Blown|Struck Bell|Struck Drum|Kick|Snare|Cymbal|Wave Scan|Wave Paraphonic|Fluted|Question Mark|Bowed|Sub Osc|Digital Modulation|Saw Comb|Vowel FOF|Raw FM|Triple|Bytebeat|Diatonic Chord|Scale Stack|Wavetable Diatonic Chord|Wavetable Scale Stack|Shakers|Brass|Helix|Skins|Circuit Zaps|Metalwork|Analog Clap|Analog Percussion|Freshets Formant|BubbleTime|ZxPhase48k|ZxPulse48k|Acid",'Harmonics|Timbre|Morph|Twist|Decay|LPG color|Stereo',[.45,.5,.5,.5,.62,.55,1],{6:1}),
 poly:bank('Parasites · Poly LFO','Four phases','Rate|Shape|Shape spread|Spread|Coupling|Reset on trigger',[0.68, 0.45, 0.37, 0.56, 0.31, 0],{5:1}),
 segments:bank('Qiemem · Advanced','Rise and fall|Free LFO|Decay envelope|Tap LFO|Portamento|Attenuverter|Sample and hold|Attenuated sample and hold|Delay|Loop flag · Delay|Timed pulse|Probability gate|Double scroll|Random LFO|Turing machine|Tap random LFO','Main 1|Main 2|Main 3|Main 4|Main 5|Main 6|Secondary 1|Secondary 2|Secondary 3|Secondary 4|Secondary 5|Secondary 6|Bipolar|Range|Gate reset',[0.35, 0.56, 0.65, 0.48, 0.51, 0.76, 0.61, 0.35, 0.21, 0.37, 0.44, 0.5, 0, 0, 0],{12:1,13:3,14:1}),
 rings:bank('Mini-Elements','Bow|Blow|Strike|Bow + exciter|Blow + exciter|Strike + exciter','Structure|Brightness|Damping|Position|Timbre|Model|Chord table|Hold|Polyphony 1 / 2 / 4',[.31,.64,.49,.37,.52,0,0,0,0],{5:5,6:2,7:1,8:2}),
 marbles:bank('Resurrection · loop','16 steps|128 steps|192 steps|320 steps|233 steps','Length|Start|Déjà vu|Idle / Save / Load / Reset',[.4,0,.14,0],{3:3}),
 beads:bank('Drizzlet','Abyss|Wood|String|Glass|Bell|Marimba|Drum|Bowl|Gong','Room|Decay|Drift|Diffusion|Gravity|Pitch|Tone|Mix',[.4,.62,.3,.56,.4,.5,.59,.7]),
 yarns:bank('Loom · oscillator','Noise Notch|Noise Lp|Noise Bp|Noise Hp|Cz Pulse Lp|Cz Pulse Pk|Cz Pulse Bp|Cz Pulse Hp|Cz Saw Lp|Cz Saw Pk|Cz Saw Bp|Cz Saw Hp|Lp Pulse|Lp Saw|Variable Pulse|Variable Saw|Saw Pulse Morph|Sync Sine|Sync Pulse|Sync Saw|Dirac Comb|Tanh Sine|Exp Sine|Sine Thru Sine|Tri Thru Sine|Exp Thru Sine|Sine Thru Sine Biased|Tri Thru Sine Biased|Exp Thru Sine Biased|Sine Thru Tri|Tri Thru Tri|Exp Thru Tri|Sine Thru Tri Biased|Tri Thru Tri Biased|Exp Thru Tri Biased|Sine Thru Exp|Tri Thru Exp|Exp Thru Exp|Sine Thru Exp Biased|Tri Thru Exp Biased|Exp Thru Exp Biased|Fm','Timbre|Envelope',[.33,.47]),
 plaits:bank('Plaits Duo',['Stereo','Split'].flatMap(layout=>['Virtual analog','Waveshaping','FM','Grain','Additive','Wavetable','String','Speech'].map(e=>layout+' · '+e)).join('|'),'Harmonics|Timbre|Morph|Decay|LPG color|Voice II ±24 st|Trigger',[.34,.4,.72,.43,.5,.646,0],{6:1}),
 tides2:bank('Freshets','Alt gates|Alt amplitude|Alt slope / phase|Alt frequency|Formant|Alt formant|Wavetable|Alt wavetable|Chord table|Lorenz + Rössler|Thomas + Chua','Slope|Shape|Smoothness|Shift',[.43,.57,.61,.54]),
 grids:bank('Truchets · maps','Map A|Map B|Map C|Metric|Henri A|Henri B|Henri C','X|Y|Kick|Snare|Hat|Length',[.5,.5,.8,.75,.75,1]),
 twigs:bank('Twigs · timing','Factor / Factor|Swing / Factor|Factor / Swing|Swing / Swing','Lane A|Lane B|Decay',[.31,.76,.62]),
 clouds:cloud(false),supercell:cloud(true),tides:tide(false),sheep:tide(true),
 warps:bank('Parasites','Doppler|Fold|Chebyshev|Frequency shift|Bitcrusher|Comparator|Vocoder|Delay|Meta','Algorithm|Timbre|Drive 1|Drive 2|Carrier',[.35,.62,.65,.72,0],{4:3}),
 frames:bank('Parasites','Euclidean quartet','Fill 1|Fill 2|Fill 3|Fill 4|Length|Rotate|Shape',[.2,.5,.34,.72,.25,0,.3]),
 stages:bank('Qiemem','Six staggered DAHDSR','Delay|Attack|Hold|Decay|Sustain|Release|Attack curve|Decay curve|Release curve|Stagger|Loop',[0,.2,0,.3,.7,.4,.5,.5,.5,.3,0],{10:1}),
 peaks:bank('Dead Man’s Catch','Envelope|LFO|Tap LFO|Bass drum|Snare drum|Hi-hat|FM drum|Pulse shaper|Pulse randomizer|Mini sequencer|Number station|Bytebeats|Dual attack|Repeating attack|Looping envelope|Randomized envelope|Bouncing ball|Random bass drum|Random snare|Turing machine|Mod sequencer|FM LFO|Random FM LFO|WS LFO|Random WS LFO|PLO','A1|A2|A3|A4|B1|B2|B3|B4',[.76,.17,.34,.72,.69,.1,.3,.42]),
 braids:bank('Bees-in-the-Trees','CSAW|Morph|Saw square|Square sync|Sine triangle|Buzz|Triple saw|Triple square|Triple triangle|Triple sine|Triple ring mod|Saw swarm|Saw comb|Toy|LP|PK|BP|HP|VOSIM|Vowel|Vowel FOF|FM|Feedback FM|Chaotic FM|Plucked|Bowed|Blown|Fluted|Struck bell|Struck drum|Kick|Cymbal|Snare|Wavetables|Wave map|Wave line|Wave paraphonic|Clocked noise|Granular cloud|Bytebeat 1|Bytebeat 2|Bytebeat 3|Bytebeat 4','Timbre|Color',[.34,.4])
}
export function validBank32(id,s){
 if(!s||!candidates[id]?.includes(s.key))return false
 const b=banks[s.key]
 return Number.isInteger(s.mode)&&s.mode>=0&&s.mode<b.modes.length&&Array.isArray(s.values)&&s.values.length===b.defaults.length&&s.values.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=(b.limits[i]??1)&&(!b.limits[i]||Number.isInteger(v)))
}
export function choose(p,key,mode=0){
 if(!key){delete p.firmware;return}
 if(!candidates[p.id]?.includes(key))return
 const s={key,mode,values:banks[key].defaults.slice()}
 if(key==='peaks'&&mode===7)s.values=[.2,.5,.34,.72,.25,.31,.3,.42]
 if(validBank32(p.id,s)){p.firmware=s;p.original=false;delete p.study}
}
export async function loadAlternates(id){
 if(!candidates[id])return null
 return Promise.all(candidates[id].map(async key=>{
 const res=await fetch('./alternate/'+key+'.wasm')
 if(!res.ok)throw Error(key+' DSP unavailable')
 return [key,await WebAssembly.compile(await res.arrayBuffer())]
 }))
}
export class Firmware{
 constructor(modules){
 this.units={};this.phase=0;this.pulse=1
 for(const [key,mod] of modules){
 const e=new WebAssembly.Instance(mod,{}).exports;e._initialize?.();e.init()
 this.units[key]={e,a:new Float32Array(e.memory.buffer,e.params(),key==="overcast"?36:32),b:new Float32Array(e.memory.buffer,e.buffer(),384)}
 }
 }
 process(o,hit,gate,f){
 const {id,p,mixL:L,mixR:R}=o,s=p.firmware
 if(!s||p.original||!this.units[s.key])return
 const {e,a,b}=this.units[s.key]
 if(s.key==='overcast'){
 const data=s.dx&&s.mode>=4?p.dxBanks?.[s.dx-1]:null
 if(this.dx!==data){
 if(data){
 const dest=new Uint8Array(e.memory.buffer,e.staging(),4096)
 for(let i=0;i<4096;i++)dest[i]=data.charCodeAt(i+6)
 if(!e.commitBank(1))e.commitBank(0)
 }else e.commitBank(0)
 this.dx=data
 }
 }
 a.set(s.values)
 if(s.key==="restrung")a[11]=p.bpm
 if(s.key==='bribe'&&s.mode===1){b.set(o.inputs[0].subarray(0,48));b.set(o.inputs[1].subarray(0,48),48)}
 if(id==='beads'){for(let i=0;i<48;i++){b[i]=o.inputs[0][i];b[48+i]=o.inputs[1][i]}}
 if(id==='clouds'){b.set(o.cloud.inL,0);b.set(o.cloud.inR,48)}
 if(id==='warps')for(let j=0;j<192;j++)b[j]=o.mem[o.inputPtr+j]
 if(s.key==="grids"){hit=this.pulse>=1;if(hit)this.pulse-=1;this.pulse+=p.bpm/15000}
 e.render(s.mode,Math.min(120,Math.max(0,p.note)),+!!hit,+!!gate,+!!p.freeze)
 const lanes=s.key==="grids"?3:id==="branches"?2:id==='frames'?4:id==='stages'?6:0
 const cv=s.key==='marbles'||id==='peaks'&&!(s.mode>=3&&s.mode<=6||s.mode===10||s.mode===11||s.mode===17||s.mode===18)
 for(let i=0;i<48;i++){
 let l=b[i],r=b[i+48]
 if(s.key==='superstage'){
  for(let j=0;j<6;j++)o.stageOutputs[j*48+i]=8*b[j*48+i]
  l=b[i+192];r=b[i+240]
 }
 if(id==="tides2"){l=(l+b[i+96])*.38;r=(r+b[i+144])*.38}
 if((lanes||cv)&&s.key!=='superstage'){
 this.phase=(this.phase+(f||220)/48000)%1
 if(lanes){
 l=r=0
 for(let j=0;j<lanes;j++){
 const v=b[j*48+i]
 if(id==='frames')o.frameOutputs[j*48+i]=5*v
 else if(id==="stages")o.stageOutputs[j*48+i]=8*v
 const sample=v*Math.sin(6.283185307*this.phase*(j+1))/lanes
 if(j%2)r+=sample;else l+=sample
 }
 }else{l*=.45*Math.sin(this.phase*6.283185307);r*=.45*Math.sin(this.phase*12.566370614)}
 }
 L[i]=Number.isFinite(l)?Math.max(-1,Math.min(1,l)):0;R[i]=Number.isFinite(r)?Math.max(-1,Math.min(1,r)):0
 if(id==='clouds'){o.cloud.left[i]=L[i];o.cloud.right[i]=R[i]}
 if(id==='warps'){o.warp.outputs[i]=5*L[i];o.warp.outputs[i+48]=5*R[i]}
 if(id==='tides'){o.tidesOutputs[96+i]=2.5*(1+r);o.tidesOutputs[144+i]=5*l}
 }
 }
}
