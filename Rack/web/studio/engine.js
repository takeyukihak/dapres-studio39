import {Variations} from "./variations.js"
import {applyEdgeTrim} from './edges-trim.js'
import {applyPlaitsTrim} from './plaits-cal.js'
import {applyPlaitsBank} from './plaits-bank.js'
import {MarblesClock} from './marbles-clock.js'
import {jackScan} from './marbles-jacks.js'
import {applyPanel,rateFor} from './marbles-panel.js'
import {applyScales} from './marbles.js'
import {edgesCross} from './edges-cross.js'
import {branchesBlock} from './branches-panel.js'
import {levelInit,levelAudio,frameSample} from './rack-level.js'
import {BraidsRun} from './braids-run.js'
import {ElementsRun} from './elements-run.js'
import {beadsPrepare} from './beads-panel.js'
import {CloudsRun} from './clouds-run.js'
import {WarpsRun} from './warps-run.js'
import {TidesRun} from './tides2-run.js'
import {tidesBlock} from './tides-panel.js'
import {MidiRun} from './yarns-run.js'
import {active as multiActive} from './yarns-state.js'
import {lengthOf} from './marbles-length.js'
import {RingInput} from './ring-panel.js'
import {Slack,ringStartup} from './slack.js'
import {Circuit,models} from './circuits.js'
import {stageBlock} from './stages.js'
import {peaksPrepare} from './peaks.js'
// Audio and display signals are generated in the same block. GPL-3.0-or-later.
import {isCore} from './catalog.js'
const tau=Math.PI*2, hz=n=>440*2**((n-69)/12),sin=x=>Math.sin(tau*x),limit=x=>Math.max(0,Math.min(1,x)),clip=x=>Math.max(-1,Math.min(1,x))
function instantiate(mod){
 const wasm=mod?.nativeFile?globalThis.nativeDsp(mod.nativeFile):new WebAssembly.Instance(mod).exports
 let dsp=wasm
 if(wasm.render&&!mod?.nativeFile){
  // Keep the arguments and receiver attached to one instance. Direct
  // calls to distinct copies of the seven-argument resonator at the same
  // call site can read the wrong memory after JavaScriptCore tiers up.
  const args=new Float64Array(7)
  dsp={...wasm,render(position,structure,brightness,damping,note,hit,mode){
   args[0]=position;args[1]=structure;args[2]=brightness;args[3]=damping
   args[4]=note;args[5]=hit;args[6]=mode
   return Reflect.apply(wasm.render,wasm,args)
  }}
 }
 dsp._initialize()
 return {dsp,jacks:dsp.jacks?.()/4,outGates:dsp.gateOut?.()/4,controlPtr:dsp.controls?.()/4,bufferPtr:dsp.buffer?.()/4,mem:new Float32Array(dsp.memory.buffer),inputPtr:dsp.init(33)/4}
}
// Phase increments are positive. Avoid remainder while still within one turn.
const gridPeriods=[4,8,24]
const externalInput=['elements','plaits','marbles','frames','tides2','braids']
const wrapTurn=a=>a>=0&&a<1?a:a%1
export class Instrument{
 // Conditional fields are declared once so switching from one instrument
 // to another retains the same object shape in the hot per-sample loops.
 // Undefined means the capability has not been attached. No extra DSP
 // buffers or plug-in instances are created.
 dsp;jacks;outGates;controlPtr;travelRevision;bufferPtr;mem;inputPtr;pins;pinMask;bankTurn;bankSlot;bankPage;feed;feedGain;outPtr;keyGate;manual;
 braid;
 element;
 cloud;
 beadsInputs;beadsOutputs;beadsFrames;beadsMeta;beadsTaps;beadsLamps;beadsMask;beadsConnected;
 warp;
 peaksPins;peaksTrace;triggerRack;peaksStrike;peaksHigh;
 gridInputs;gridLedStates;gridState;gridMap;avrLight;avrPatch;gridStep;gridSwing;
 branchesStrike;branchesTrace;branchesPins;branchesMask;
 edgeMix;edgesTrace;edgesPins;edgesCrossState;edgeTake;edgeCodes;edgeTrimState;edgeMeterHistory;edgeCoefficients;
 stageInputs;stageOutputs;stageGates;stageActive;stageGroups;stageMonitor;stageMask;stageConnected;ribbon;
 levelPins;levelWires;levelMask;frameOutputs;framesTrace;frameCommon;frameInputs;frameBlend;frameSpeed;frameTaps;knownKeys;
 streamsTrace;streamsLeds;streamsTiming;streamsColours;
 midi;dinSignature;dinPlug;rackYarns;userStrike;yarnsLedWords;yarnsLamps;
 tidesPlotTrace;tidesValue;tidesFiltered;
 tidesOutputs;tidesInputs;tidesMask;tidesDelay;tidesPeriod;tidesRise;tidesLow;tidesCold;
 slopeOutputs;tide;
 strumLag;strumLine;
 slack;ringStartup;slackContact;slackCount;slackVelocity;slackActive;
 ringInput;ringsOutputs;ringsStrum;ringsPitch;ringsHigh;ringsEdges;lampMemory;ringTap;evenTap;
 marblesClock;rawMap;overlays;gateRises;degrees;muted;randomBlock;randomPanel;learnSlots;
 rackHistory=true;oscPitch;oscLast;lastHz=0;lastNote=NaN;
 circuit;auditionCache;plaitsCalibration;plaitsActiveTrim;memoLeft;memoRight;traceBase;traceView;gateView;
 macLamps;macScan;macPrevious;hostVCA;velocity;latchPanel;sleeping;railOnly;owner;remote;
 constructor(p,mod){
 this.p=p;this.id=p.id
 this.variations=new Variations(p.id)
 if(p.id==='marbles'){
  this.oscPitch=new Float64Array(3);this.oscLast=new Float32Array(3)
  this.marblesClock=null
  this.rawMap=new Float32Array(48*4)
  this.overlays=new Uint8Array(48)
 }
 if(p.id==='rings'){
  this.ringInput=new RingInput();this.ringsOutputs=new Float32Array(96)
  this.ringsStrum=null;this.ringsPitch=null;this.ringsHigh=false
  this.ringsEdges=new Int8Array(2)
  this.slackContact=this.slackCount=0;this.slackVelocity=1;this.slackActive=false
 }
 if(mod)Object.assign(this,instantiate(mod))
 if(mod&&p.id==='rings')this.ringStartup=ringStartup(mod,this.mem)
 if(p.id==='yarns')this.midi=new MidiRun(this.dsp)

 this.n=['elements','clouds','stages'].includes(p.id)?32:['warps','braids'].includes(p.id)?96:48
 // The native monitor owns these views for the lifetime of the instrument.
 // Keep double precision up to the DC blocker and round only its outputs.
 const bank=this.macMeter=globalThis.nativeMeterBank?.()
 this.left=bank?.left??new Float32Array(48);this.right=bank?.right??new Float32Array(48)
 this.mixL=bank?.mixL??new Float64Array(48);this.mixR=bank?.mixR??new Float64Array(48)
 this.info=new Float32Array(4);this.levels=bank?.levels??new Float32Array(4);this.phase=new Float64Array(8);this.drum=new Float32Array(4);this.cv=new Float32Array(4)
 if(models[p.id])this.circuit=new Circuit(p.id,this.info)
 this.lag=new Float32Array(4096)
 this.inputs=bank?[bank.inputL,bank.inputR]:[new Float32Array(96),new Float32Array(96)]
 levelInit(this)
 if(p.id==='peaks')this.peaksTrace=new Float32Array(this.mem.buffer,this.dsp.peaksTrace(),48*16)
 if(p.id==='frames'){
  this.framesTrace=new Float32Array(this.mem.buffer,this.dsp.framesTrace(),48*24)
  this.frameCommon=new Float64Array(48)
  this.frameInputs=new Float64Array(192)
  this.frameBlend=new Float32Array(192)
  this.frameSpeed=new Float64Array(4)
 }
 if(p.id==='streams'){
  this.streamsTrace=new Float32Array(this.mem.buffer,this.dsp.streamsTrace(),48*24)
  if(this.dsp.streamsTiming)this.streamsTiming=new Float32Array(this.mem.buffer,this.dsp.streamsTiming(),48*32)
  this.streamsLeds=new Float32Array(this.mem.buffer,this.dsp.streamsLeds(),48*8)
  if(this.dsp.streamsColours)this.streamsColours=new Uint32Array(this.mem.buffer,this.dsp.streamsColours(),48*8)
 }
 if(p.id==='braids')this.braid=new BraidsRun(this)
 if(p.id==='elements')this.element=new ElementsRun(this)
 if(p.id==='warps')this.warp=new WarpsRun(this)
 if(p.id==='clouds')this.cloud=new CloudsRun(this)
 if(p.id==='tides2')this.tide=new TidesRun(this)
 if(p.id==='plaits'){
  if(this.dsp.plaitsCalibration)this.plaitsCalibration=new Float32Array(this.mem.buffer,this.dsp.plaitsCalibration(),48)
  this.pins=new Float32Array(this.mem.buffer,this.dsp.plaitsInputs(),384);this.pinMask=0
 }
 if(p.id==='grids'){
  if(this.dsp.gridLedStates)this.gridLedStates=new Uint8Array(this.mem.buffer,this.dsp.gridLedStates(),48)
  this.gridState=new Float32Array(this.mem.buffer,this.dsp.gridState(),48*24)
  this.gridMap=new Float32Array(this.mem.buffer,this.dsp.gridMap(),96*3)
 }
 if(p.id==='edges'){
  this.edgeMix=new Float32Array(48)
  if(this.dsp.edgesMeters){
   this.edgeMeterHistory=new Int16Array(this.mem.buffer,this.dsp.edgesMeters(),48*12)
   this.edgeCoefficients=new Int32Array(this.mem.buffer,this.dsp.edgesCoefficients(),12)
   this.edgeCodes=new Int16Array(24)
   this.edgeTrimState=new Float64Array(4)
  }
  this.edgesTrace=new Float32Array(this.mem.buffer,this.dsp.edgesTrace(),48*4*8)
  this.edgesPins=new Float32Array(this.mem.buffer,this.dsp.edgesPins(),48*8)
 }
 this.pulseTracks=p.id==='edges'?new Float32Array(4*512):null
 this.grains=p.vis==='grain'?new Float32Array(p.id==='beads'?32:64):null
 this.gateBits=new Uint8Array(48);this.gateChanges=[];this.previousGates=0;this.strums=new Uint8Array(48);this.gatePlaces=new Int16Array(3);this.pendingOffset=0;this.echoOffset=0
 this.trace=new Float32Array(240);this.events=[];this.pulses=0;this.positions=new Int32Array(4).fill(-1);this.voltages=new Float32Array(4)
 this.ms=0;this.beat=0;this.step=-1;this.forced=true;this.env=0;this.seed=321;this.prev=0;this.pos=0;this.dcL=0;this.dcR=0;this.age=0;this.at=-1;this.source=null
 }
 osc(i,f,sr=48000){this.phase[i]=wrapTurn(this.phase[i]+f/sr);return sin(this.phase[i])}
 input(note,x,speed=hz(note)){
 const {inputs,phase,age,feed,source,pos,feedGain}=this
 const n=this.cloud?.highRate()?48:this.n
 // Equal controls alone do not make two default audition signals equal.
 // Test both phases, noise seed and envelope position. A cable or local
 // audio source always bypasses the memo and still advances its own clock.
 const memo=!feed&&!source&&this.circuit&&n===48&&!this.mem?this.auditionCache:null
 if(memo&&memo.speed===speed&&memo.age===age&&memo.seed===this.seed&&
  Object.is(memo.a,phase[5])&&Object.is(memo.b,phase[6])){
  inputs[0].set(memo.left);inputs[1].set(memo.right)
  phase[5]=memo.endA;phase[6]=memo.endB;this.seed=memo.endSeed
  this.pos=pos+48
  return
 }
 const turn=this.id==='warps'?x*1.570796:0,l=Math.cos(turn),r=Math.sin(turn)
 const incA=speed/(n*1000),incB=speed*1.501/(n*1000)
 const env=.17+.83*Math.exp(-age/100),decay=Math.exp(-age/15)
 // Always advance the oscillator and RNG, even during external playback.
 // A later disconnect must resume the same deterministic audition source.
 const startA=phase[5],startB=phase[6]
 let a=startA,b=startB,seed=this.seed
 const left=inputs[0],right=inputs[1]
 const render=globalThis.nativeSource
 const end=render&&!source?(feed?
  render(left,right,phase,n,seed,incA,incB,env,decay,l,r,feed.left,feed.right,feedGain):
  render(left,right,phase,n,seed,incA,incB,env,decay,l,r)):false
 if(end!==false){
  a=phase[5];b=phase[6];seed=end
 }else for(let i=0;i<n;i++){
  a=wrapTurn(a+incA);b=wrapTurn(b+incB)
  seed=(Math.imul(1664525,seed)+1013904223)>>>0
  let A,B
  if(feed){
   const idx=Math.floor(i*48/n)
   A=feed.left[idx]*feedGain;B=feed.right[idx]*feedGain
  }else if(source){
   const idx=Math.floor(pos+i*48/n)%source[0].length
   A=source[0][idx];B=source[1][idx]
  }else{
   const v=sin(a),u=sin(b),noise=(seed/2147483648-1)*decay
   A=(.44*v+.22*u+.14*sin(5*a))*env+noise*.24
   B=(.48*u+.26*v)*env+noise*.29
  }
  left[i]=clip(A*l+B*r);right[i]=clip(B*l-A*r)
 }
 if(memo){
  memo.speed=speed;memo.age=age;memo.seed=this.seed;memo.a=startA;memo.b=startB
  memo.endSeed=seed;memo.endA=a;memo.endB=b
  // The second half of an input buffer is not part of this 48-frame call.
  memo.left.set(this.memoLeft??=left.subarray(0,48));memo.right.set(this.memoRight??=right.subarray(0,48))
 }
 this.seed=seed;phase[5]=a;phase[6]=b;this.pos=pos+48
 if(this.mem&&!isCore(this.id)){this.mem.set(left,this.inputPtr);this.mem.set(right,this.inputPtr+96)}
 }
 block(){
 const {id,p,mem:m,dsp:v,info:t,inputs:I}=this
 if(id==='rings'&&this.slackActive&&p.mode!==12){
  // Drop the old frozen native tail before controls and audio are copied in.
  this.ringStartup.target.set(this.ringStartup.data)
 }
 this.variations.before(p)
 if(v?.controls&&p.extras){
  if(id==='edges'){
   if(v.edgesExtended&&p.extras.length===55)m.set(p.extras,this.controlPtr)
   else for(let j=0;j<16;j++)m[this.controlPtr+j]=p.extras[j]
   v.edgesClock?.(p.extras[18]||0)
   applyEdgeTrim(this,p)
  }
  else {
   m.set(p.extras,this.controlPtr)
  }
 }
 const params=p.v,a=params[0],b=params[1],c=params[2],d=params[3],ext=params[4],x=p.original?0:ext,mode=p.mode,note=p.note,ms=this.ms
 if(note!==this.lastNote){this.lastNote=note;this.lastHz=hz(note)}
 const f=this.lastHz
 const period=60000/p.bpm/(id==='grids'?gridPeriods[p.extras[11]]:id==='branches'?2:1)*(this.gridSwing||1)
 const jack=id==='rings'&&this.ringsStrum
 if(id==='peaks')this.peaksStrike=this.forced&&this.ms>0
 if(id==='branches')this.branchesStrike=this.forced&&this.ms>0
 let hit=this.forced||(id!=='grids'&&!jack&&!this.manual&&this.beat>=1)
 if(id==='rings'){
  this.ringsEdges.fill(-1)
  if(jack){
   const bits=globalThis.nativeMix?.strum(jack,this.ringsHigh)??false
   if(bits!==false){
    this.ringsEdges[0]=(bits&31)-1;this.ringsEdges[1]=((bits>>5)&31)-1;this.ringsHigh=!!(bits&1024)
   }else for(let j=0;j<48;j++){
    const high=jack[j]>=(this.ringsHigh?.5:1),half=j<24?0:1
    if(high&&!this.ringsHigh&&this.ringsEdges[half]<0)this.ringsEdges[half]=j%24
    this.ringsHigh=high
   }
   const edges=this.ringsEdges
   if(edges[0]>=0||edges[1]>=0){
    hit=true;this.pendingOffset=edges[0]>=0?edges[0]:24+edges[1]
   }
  }else this.ringsHigh=false
 }
 if(id==='rings'){
  this.strums.fill(0)
  if(hit)this.echoOffset=this.pendingOffset
  this.pendingOffset=0
 }
 this.forced=false
 if(hit){this.beat=0;this.step++;this.age=0;this.at=Math.round(x*(id==='rings'?160:period-1))}
 this.beat+=1/period
 const clockScale=p.bpm/112,alt=this.step%2,gate=this.manual?this.keyGate:this.beat<.45,second=this.age===this.at,wave=id==='clouds'||id==='beads'?sin(clockScale*ms*.00029):0,sw=id==='beads'||id==='volts'?sin(clockScale*ms*.00029+.25):0
 if(p.firmware?.key==='bribe'&&p.firmware.mode===1)this.input(note,0,f)
 if(this.circuit||id==='clouds'||id==='beads'||id==='warps'||id==='streams')this.input(note,id==='warps'&&!p.extras[2]?0:x,f)
 if(id==='streams')levelAudio(this)
 const extAudio=!!(this.source||this.feed)
 if(id==='elements'&&!extAudio)m.fill(0,this.inputPtr,this.inputPtr+192)
 // A disconnected Slack audio jack must not synthesize the Studio test
 // signal: its noise could strike the fitting without a real excitation.
 if(id==='rings'&&p.mode===12&&p.extras[5]===2&&!extAudio){I[0].fill(0);I[1].fill(0)}
 else if(extAudio&&externalInput.includes(id)||id==='rings'&&p.extras?.[5]===2)this.input(note,0,f)
 if(id==='rings'&&p.extras?.[5]===2)for(let i=0;i<48;i++)m[this.bufferPtr+i]=I[0][i]
 if(id==='plaits'){
  const travel=p.plaitsTravel
  if(v.plaitsTravel&&this.travelRevision!==travel?.revision){
   this.travelRevision=travel?.revision
   for(let j=0;j<4;j++){
    const a=travel?.values[j]
    if(a)v.plaitsTravel(j,...a)
    else v.plaitsTravel(j,-1,0,0,0,0,0,0,0)
   }
  }
  applyPlaitsTrim(this,p)
  applyPlaitsBank(this,p);m[this.controlPtr+6]=+extAudio;v.plaitsPatch(this.pinMask);this.pinMask=0}
 if(id==='tides2')this.tide.prepare(this,p,gate,hit,extAudio)
 if(id==='frames'&&p.keys&&this.knownKeys!==p.keys){
   m.set(p.keys.flat(),v.keyPtr()/4);v.keys(p.keys.length);this.knownKeys=p.keys
 }
 const bufferDSP=v&&!isCore(id)
 let q=0
 if(bufferDSP){
 let A=a,B=b,C=c,D=d,G=gate,H=hit,N=note
 switch(id){
 case 'warps':this.warp.prepare(this,p,gate,hit);break
 case 'peaks':peaksPrepare(this,p,period);A=limit(a+(note-52)/72);C=limit(c+(note-52)/72);G=second;break
 case 'braids':
  this.braid.prepare(this,p,gate,hit,extAudio)
  if(p.extras[18]){A=alt?a+x*(1-2*a):a;C=c*sin(ms*(.0001+d*.007))}
  else A=this.braid.timbre
  break
 case 'elements':A=limit(a+(alt?1:-1)*.4*x);break
 case 'clouds':G=p.freeze;A=limit(a+x*.4*wave);break
 case 'beads':beadsPrepare(this,p);G=p.freeze;B=b>=.99?b:limit(b+.29*x*wave);C=limit(c+.29*x*sw);break
 case 'frames':A=mode?a:limit(a+b*.5*sin(clockScale*ms*(.00008+.001*c)));break
 case 'grids':v.gridHost(p.bpm,+!!this.manual,x);break
 case 'yarns':m[this.controlPtr+15]=p.original?1:x;break
 }
 if(id==='yarns'&&multiActive(p)){
  q=this.midi.render(p)
 }else if(id==='stages'){q=stageBlock(this,p,gate,hit)}
 else if(id==='branches'){q=branchesBlock(this,p,gate,hit)}
 else if(id==='elements'){q=this.element.render(this,p,A,gate,hit,extAudio)}
 else if(id==='clouds'){q=this.cloud.render(this,p,A,gate,hit,extAudio)}
 else if(id==='tides'){q=tidesBlock(this,p,gate,hit)}else{
  if(this.midi?.prev)this.midi.clear()
  q=v.run(N,A,B,C,D,mode,+G,+H)/4
 }
 this.outPtr=q
 if(id==='edges')edgesCross(this,q)
 if(id==='plaits')for(let h=0;h<4;h++)t[h]=m[q+192+h]
 if(id==='elements'){t[0]=m[q+192];t[1]=m[q+193];t[2]=m[q+194]}
 if(id==='peaks'){t[0]=m[q+192];t[1]=m[q+288];t[2]=v.peaksMode(0);t[3]=v.peaksMode(1)}
 if(this.grains){
 let count=globalThis.nativeMix?.grains(m,q+192,this.grains,this.grains.length)??false
 if(count===false){
  count=0
  for(let k=0;k<this.grains.length;k++){const y=m[q+192+k];this.grains[k]=y;if(y>=0)count++}
 }
 t[0]=count
 if(id==='beads'){t[1]=m[q+288];t[2]=m[q+289];t[3]=m[q+290]}
 }
 if(id==='branches')this.prev=m[q+48]
 }
 const loopLength=id==='marbles'?lengthOf(p):0
 if(id==='marbles'){
 this.gateRises=0;this.gatePlaces.fill(-1)
 applyScales(this,p)
 if(p.marblesTake||this.marblesRecorder)v.clockRecording?.(+(p.marblesTake?.stage===1))
 applyPanel(p,m,this.controlPtr)
 const rate=rateFor(p)
 if(p.extras[27]===1)this.marblesClock??=new MarblesClock()
 else if(this.marblesClock){
  this.marblesClock=null
  m.fill(0,this.jacks,this.jacks+16)
 }
 for(let j=0;j<6;j++){
 if(p.extras[20])for(let i=0;i<8;i++){
  m[this.jacks+i]=extAudio?I[0][j*8+i]:+gate
  m[this.jacks+i+8]=extAudio?I[1][j*8+i]:+gate
 }
 const k=this.randomBlock?this.randomBlock(this,j,loopLength)/4:
   this.marblesClock?this.marblesClock.block(this,j,loopLength,rate)/4:
   v.clockblock(rate,loopLength,a,c,b,mode)/4
 this.gateBits.set(this.gateView??=m.subarray(this.outGates,this.outGates+8),j*8)
 if(this.traceBase!==k){
  this.traceBase=k;this.traceView=m.subarray(k+8,k+48)
 }
 this.trace.set(this.traceView,40*j)
 if(j===5&&(p.marblesTake||this.marblesRecorder))jackScan(this,I,extAudio)
 }
 }
 if(this.circuit)this.circuit.begin(p,f,ms,gate,hit,true)
 // Select the rendering law once per block. A 28-module patch would
 // otherwise branch on instrument type 1,344,000 times each second.
 const left=this.mixL,right=this.mixR,mix=globalThis.nativeMix
 if(this.circuit){
  const c=this.circuit,il=I[0],ir=I[1]
  if(!c.recordHistory)c.renderRack(p,il,ir,left,right)
  else for(let i=0;i<48;i++){
   c.tick(p,i,il[i],ir[i])
   left[i]=c.l;right[i]=c.r
  }
  c.clear()
 }else switch(id){
  case 'plaits':
   if(!p.original&&mix?.plaits(m,q,left,right,t,x))break
   if(p.original)this.stereo(q)
   else for(let i=0;i<48;i++){
    const l=m[q+i],r=m[q+96+i],mid=(l+r)*.5,side=(l-r)*x
    left[i]=mid+side;right[i]=mid-side
   }
   break
  case 'braids':{
   const braid=this.braid
   if(mix?.braids(m,q,left,right,t,braid.outputs,braid.state.byteOffset/4)){
    braid.out=left[47];break
   }
   for(let i=0;i<48;i++){
    braid.sample(this,q,i)
    left[i]=right[i]=braid.out
   }
   break
  }
  case 'edges':{
   const k=2**(12-10*x),track=this.pulseTracks
   if(mix?.edges(m,q,left,right,t,k,this.edgeMix,track,(ms*48)%512,p.original))break
   for(let i=0;i<48;i++){
    let sum=0
    for(let h=0;h<4;h++){
     const y=m[q+i+96*h]
     t[h]=y;track[512*h+((ms*48+i)%512)]=y;sum+=y
    }
    const y=p.original?sum/4:Math.round(sum*.25*k)/k
    left[i]=right[i]=y;this.edgeMix[i]=y
   }
   break
  }
  case 'peaks':
   if(!p.original&&mix?.peaks(m,q,left,right))break
   if(p.original)this.stereo(q)
   else for(let i=0;i<48;i++){
    const l=m[q+i],r=m[q+96+i]
    left[i]=l+.22*r;right[i]=r+.22*l
   }
   break
  case 'streams':{
   const il=I[0],ir=I[1]
   if(mix?.streams(m,q,left,right,t,x,il,ir))break
   for(let i=0;i<48;i++){
    const z=q+i
    t[0]=m[z+240];t[1]=m[z+336];t[2]=m[z+192];t[3]=m[z+288]
    left[i]=m[z]*(1-x)+il[i]*x;right[i]=m[z+96]*(1-x)+ir[i]*x
   }
   break
  }
  case 'clouds':
   left.set(this.cloud.left);right.set(this.cloud.right);break
  case 'warps':{
   const run=this.warp
   if(mix?.warps(m,q,left,right,t,run.outputs,run.state.byteOffset/4,run.left,run.right)){
    run.l=left[47];run.r=right[47];break
   }
   for(let i=0;i<48;i++){
    run.sample(this,q,i)
    left[i]=run.l;right[i]=run.r
   }
   break
  }
  case 'tides2':{
   const run=this.tide
   if(globalThis.nativeSlopes?.(m,q,left,right,t,this.phase,this.slopeOutputs,c,d,run.turn,run.freq,
     run.left,run.right,run.legacy,run.control)){
    run.ptr=q;run.l=left[47];run.r=right[47];break
   }
   for(let i=0;i<48;i++){
    run.sample(this,q,i)
    left[i]=run.l;right[i]=run.r
   }
   break
  }
  case 'rings':this.resonance(hit,second,x,jack);break
  case 'elements':case 'stages':this.resample(q,f,x);break
  case 'marbles':case 'grids':case 'branches':
   this.rhythm(q,f,c,d,x,loopLength)
   break
  case 'yarns':
   if(mix?.yarns(m,q,left,right,t,d))break
   for(let i=0;i<48;i++){
    let l=0,r=0
    for(let h=0;h<4;h++){
     const z=q+i+96*h,y=m[z]*.24,pan=.5+d*(h/3-.5)
     t[h]=m[z+48];l+=y*(1-pan);r+=y*pan
    }
    left[i]=l;right[i]=r
   }
   break
  case 'frames':this.quartet(q,d,x,extAudio,f);break
  case 'volts':{
   const offset=5*a+(.05*x+b*.45)*sin(clockScale*ms*(.0001+c*.002))+x*.015*sw
   const speed=f*2**(offset-2.5)
   t[0]=offset/5
   for(let i=0;i<48;i++)left[i]=right[i]=this.osc(0,speed)*d
   break
  }
  // Tides and Beads already have a 48-frame stereo audition buffer.
  default:this.stereo(q)
 }
 this.variations.after(this,hit,gate,f)
 this.firmware?.process(this,hit,gate,f)
 this.monitor()
 this.age++;this.ms++
 }
 edgeRead(k){
  for(let j=0;j<12;j++){
   this.edgeCodes[j]=this.edgeMeterHistory[k*12+j]
   this.edgeCodes[12+j]=this.edgeCoefficients[j]
  }
  return this.edgeCodes
 }
 stereo(q){
  const {mem:m,mixL:left,mixR:right}=this
  if(globalThis.nativeMix?.stereo(m,q,left,right))return
  for(let i=0;i<48;i++){
   left[i]=m[q+i];right[i]=m[q+i+96]
  }
 }
 resample(q,f,x){
  const {mem:m,mixL:left,mixR:right,info:t}=this,stage=this.id==='stages'
  const mix=globalThis.nativeMix
  if(mix&&(stage?mix.stages(m,q,left,right,t,x,this.phase,f,this.n):this.n===32&&mix.elements(m,q,left,right)))return
  for(let i=0;i<48;i++){
   const j=this.n===32?Math.floor(i*32/48):i,z=q+j
   let l=m[z],r=m[z+96]
   if(this.n===32&&j<31){
    const ratio=i*2/3-j
    l+=(m[z+1]-l)*ratio;r+=(m[z+97]-r)*ratio
   }
   if(stage){
    t[0]=l;t[1]=r;t[2]=m[z+192];t[3]=m[z+288]
    l=r=t[3]?l*.75:this.osc(0,f*2**(x*l))*l*.58
   }
   left[i]=l;right[i]=r
  }
 }
 resonance(hit,second,x,jack){
  const {mem:m,dsp:v,p,info:t,mixL:left,mixR:right}=this
  const blue=p.mode===12
  this.slackContact=0
  if(blue){
   if(!this.slack)this.slack=new Slack(this)
   else if(!this.slackActive)this.slack.reset()
  }
  const transition=blue!==this.slackActive&&this.ms>0
  const prevL=left[47],prevR=right[47]
  this.slackActive=blue
  let T=0
  for(let i=0;i<48;i++){
   let l,r
   if(i%24===0){
    const offset=this.echoOffset,edge=this.ringsEdges[i?1:0],local=edge>=0?edge:offset%24
    const fire=edge>=0||((hit||second&&x>0)&&i===offset-offset%24)
    // The firmware accepts a full 24-sample excitation buffer. Place the impulse
    // at the selected jack edge, including hits in the second half-block.
    const precise=!(p.extras[10]===2&&jack)&&p.extras[5]===0&&(p.extras[1]===0||p.extras[1]===3)
    m[this.controlPtr+7]=i;m[this.controlPtr+13]=precise?local:0
    const pitchCV=this.ringsPitch?Math.max(-96,Math.min(96,this.ringsPitch[i]*12)):0
    T=this.ringInput.render(p,i,second&&x>0,+fire,blue?this.slack:v,m,this.controlPtr,pitchCV,this)/4
    const strum=m[this.controlPtr+11]
    this.strums[i+(precise?local:0)]=strum
    t[2]=i?t[2]||strum:strum;t[3]=m[this.controlPtr+12]
    if(!blue&&!transition&&!this.ringTap&&globalThis.nativePlate?.(m,T,left,right,this.ringsOutputs,i)){
     i+=23
     continue
    }
   }
   if(blue){l=this.slack.odd[i%24];r=this.slack.even[i%24]}
   else{l=m[T+i%24];r=m[T+i%24+24]}
   this.ringsOutputs[i]=l*5;this.ringsOutputs[i+48]=r*5
   if(this.ringTap)this.ringTap[i]=this.evenTap?r:l
   // Physical jacks stay isolated. Centre the plate in the stereo
   // audition and place the fitting just to its right.
   if(blue){left[i]=l+.52*r;right[i]=.83*l+.95*r}
   else{left[i]=l;right[i]=r}
   if(transition){
    // One millisecond of de-click on the monitor, never on the patch jacks.
    const z=(i+1)/48,fade=z*z*(3-2*z)
    left[i]=prevL+(left[i]-prevL)*fade
    right[i]=prevR+(right[i]-prevR)*fade
   }
  }
 }
 rhythm(q,f,c,d,x,loopLength){
  const {id,p,ms,mem:m,info:t,mixL:left,mixR:right,oscPitch,oscLast}=this,mode=p.mode
  // p.note and the extension depth are constant over a 48-frame call.
  // Re-evaluate each changing voltage, including single-sample edits.
  const marbles=id==='marbles',branches=id==='branches'
  const edit=!marbles||p.original||p.paintBypass||this.marblesRecorder?.stage===1?null:p.paint
  const render=globalThis.nativeRhythm
  // Edited loops and recorder histories need the full event stream below.
  if(render&&(!marbles||!edit&&!this.rackHistory)){
   const {phase,drum,cv}=this
   let result
   if(marbles){
    result=render(phase,drum,cv,t,left,right,f,c,d,x,2,this.trace,this.gateBits,this.previousGates,
      this.positions,this.gatePlaces,this.rawMap,oscPitch,oscLast,this.pulses)
    if(result!==false){
     this.previousGates=result&255;this.gateRises=(result>>8)&255;this.pulses+=result>>16
     this.overlays.fill(0);this.muted=0
     for(let z=0;z<4;z++)this.voltages[z]=this.rawMap[188+z]
    }
   }else if(branches){
    const lanes=(p.extras[2]?1:0)|(p.extras[3]?2:0)
    result=render(phase,drum,cv,t,left,right,f,c,d,x,1,m,q,lanes,this.step)
   }else{
    const st=this.gridState
    result=render(phase,drum,cv,t,left,right,f,c,d,x,0,m,st.byteOffset/4,mode,p.extras[9])
    if(result!==false){
     this.gridStep=st[143];this.step=st[23*48+47];this.gridSwing=st[4*48+47]
    }
   }
   if(result!==false)return
  }
  for(let i=0;i<48;i++){
   const z=q+i
   let l=0,r=0
   if(id==='grids'){
    const st=this.gridState,flags=st[48+i],mask=st[i]
    this.gridStep=st[96+i];this.step=st[23*48+i];this.gridSwing=st[4*48+i]
    for(let h=0;h<3;h++){
     const fire=(mask>>h)&1
     this.cv[h]=fire
     if(fire&&(flags&8))this.drum[h]=mode||mask&(1<<(3+(p.extras[9]?0:h)))?1:.72
    }
   }
   if(id==='branches'){
    for(let h=0;h<2;h++){
     this.cv[h]=m[z+96*h+(p.extras[2+h]?0:192)]
     if(m[z+96*h+240])this.drum[h]=1
    }
   }
   if(id==='marbles'){
    const at=i*5,mask=this.trace[at],bits=this.gateBits[i]
    if(bits!==this.previousGates){
     const rises=bits&~this.previousGates
     for(let t=0;t<3;t++)if((rises&(1<<t))&&this.gatePlaces[t]<0)this.gatePlaces[t]=i
     this.gateRises|=rises
     this.previousGates=bits
     if(this.rackHistory){
      this.gateChanges.push([ms*48+i,bits])
      if(this.gateChanges.length>512)this.gateChanges.shift()
     }
    }
    const length=loopLength
    let muted=0,pinned=0
    for(let z=0;z<4;z++){
      if(mask&(1<<z))this.positions[z]++
      const pos=this.positions[z]%length
      const pin=edit?.steps[z][pos]
      if(pin!=null)pinned|=1<<z
      if(edit?.mute[z][pos])muted|=1<<z
      const range=p.extras[z===3?19:8]
      this.rawMap[i*4+z]=this.trace[at+1+z]
      const voltage=pin==null?this.trace[at+1+z]:Math.max(range===2?-5:0,Math.min(range?5:2,pin))
      this.trace[at+1+z]=this.voltages[z]=voltage
    }
    this.overlays[i]=(pinned<<4)|muted
    this.muted=muted
    if(mask){
      if(mask&2)this.pulses++
      if(this.rackHistory){
       this.events.push([ms*48+i,mask,...this.voltages,muted,pinned,...this.positions])
       if(this.events.length>128)this.events.shift()
      }
      for(let z=0;z<3;z++)if(mask&(1<<z))this.drum[z]=(muted&(1<<z))?0:1
    }
    for(let z=0;z<3;z++)this.cv[z]=this.voltages[z]
   }
   for(let h=0;h<3;h++){
    const e=this.drum[h],val=this.cv[h];t[h]=id==='marbles'?e:val
    let pitch
    if(marbles){
     if(!i||oscLast[h]!==val){
      oscLast[h]=val
      oscPitch[h]=f*.6674*2**(h+(val-1)*(1-2*x))
     }
     pitch=oscPitch[h]
    }else pitch=branches?f*(h?2+d*2:1+c):(h===0?52+83*e:h===1?183:3770)*f/164.814
    const y=this.osc(h,Math.min(pitch,18000))*e*.43
    l+=y*(1-h*.32);r+=y*(.36+h*.32);this.drum[h]*=h===2&&id==='grids'?.996:.99953
   }
   t[3]=id==='marbles'?this.pulses:id==='grids'?this.gridStep:this.step
   left[i]=l;right[i]=r
  }
 }
 quartet(q,d,x,extAudio,f){
  const {mem:m,info:t,inputs:I,p,mixL:left,mixR:right}=this
  for(let h=0;h<4;h++)this.frameSpeed[h]=f*2**(h*(p.mode===4?p.extras[11]:d))
  const w=this.levelWires
  if(globalThis.nativeFrames?.(m,q,left,right,t,this.phase,this.frameSpeed,this.frameCommon,this.frameInputs,
    this.frameOutputs,this.frameBlend,x,p.extras[12],this.levelMask,this.frameTaps||0,extAudio,
    I[0],I[1],w[0],w[1],w[2],w[3],w[4]))return
  for(let i=0;i<48;i++){
   const z=q+i,u=I[0][i],w=I[1][i]
   let l=0,r=0
   frameSample(this,i,z)
   for(let h=0;h<4;h++){
    const k=m[z+96*h]*(1-x)+m[z+96*((h+1)%4)]*x
    t[h]=k;this.frameBlend[h*48+i]=k
    const lane=this.levelMask&(2<<h)?this.levelWires[h+1]:this.levelMask&1?this.levelWires[0]:null
    const y=(lane?.2*lane[i]:extAudio?(h%2?w:u):this.levelMask&31?0:this.osc(h,this.frameSpeed[h]))*k*.28
    const pan=(h/3-.5)*.72
    l+=y*(.5-pan);r+=y*(.5+pan)
   }
   left[i]=l;right[i]=r
  }
 }
 monitor(){
  if(this.macMeter){
   const bank=this.macMeter,h=bank.history
   h[0]=this.dcL;h[1]=this.dcR
   if(!bank.monitor())throw Error('Nonfinite signal: '+this.id)
   this.dcL=h[0];this.dcR=h[1];return
  }
  const {id,levels:L,inputs:I,left,right,mixL,mixR}=this,il=I[0],ir=I[1]
  if(globalThis.nativeMonitor){
   const history=this.macHistory??=new Float64Array(2)
   history[0]=this.dcL;history[1]=this.dcR
   if(globalThis.nativeMonitor(mixL,mixR,il,ir,left,right,L,history)){
    this.dcL=history[0];this.dcR=history[1];return
   }
  }
  let dcL=this.dcL,dcR=this.dcR
  let peakL=0,peakR=0,peakInL=0,peakInR=0
  for(let i=0;i<48;i++){
   const l=mixL[i],r=mixR[i],u=il[i],w=ir[i]
   if(!Number.isFinite(l+r))throw Error('Nonfinite signal: '+id)
   peakL=Math.max(peakL,Math.abs(l));peakR=Math.max(peakR,Math.abs(r))
   peakInL=Math.max(peakInL,Math.abs(u));peakInR=Math.max(peakInR,Math.abs(w))
   dcL+=.0013*(l-dcL);dcR+=.0013*(r-dcR)
   // A mono signal often has identical filter histories on both sides.
   // Compare the exact DC-blocked values (including the sign of zero).
   const aL=l-dcL,aR=r-dcR
   left[i]=aL===0?aL:Math.tanh(.66*aL)*.58
   right[i]=Object.is(aL,aR)?left[i]:aR===0?aR:Math.tanh(.66*aR)*.58
  }
  this.dcL=dcL;this.dcR=dcR
  L[0]=peakL;L[1]=peakR;L[2]=peakInL;L[3]=peakInR
 }
}
