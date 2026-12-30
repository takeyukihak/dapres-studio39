// D’APRÈS · Performance studies 01–07 and 17. GPL-3.0-or-later.
// Second performances for Studio. These interventions live outside the
// firmware and change the gestures, jacks and excitation it receives.
// Each closure belongs to a single player. No global performance state.
import {beadsLink} from './beads-panel.js'
import {peaksBus} from './peaks.js'

const clamp=u=>Math.max(0,Math.min(1,u))
// Studio knobs offset each gesture about its catalogue starting point.
// Reserve margin on both sides for the gesture, even at the knob limits.
const set=(v,index,initial,target,amount=.68)=>{v[index]=clamp(target+amount*(v[index]-initial))}
const lane=(n=32)=>new Float32Array(n)
const power=(a,b)=>a*a+b*b

export const voices28={
 plaits:{
  name:'Anagram', x:'Starting slice', y:'Reorder', unit:'slice',
  lead:'Let two notes pass. Slide right to start later in the last attack. Move up to hear OUT and AUX rearrange the next one.',
  design:'Every 15 ms, the engine measures the signed correlation between OUT and AUX. At the top, slices run from opposing to matching waveforms. The resulting score plays Harmonics and Morph on the live additive engine. The imprint steers Timbre.',
  create(){
   const scores=lane(),order=new Uint8Array(32),raw=lane()
   let a=0,b=0,ab=0,t=0,n=0,r=0
   for(let j=0;j<32;j++)order[j]=j
   return h=>{
    const w=h.wet,v=w.p.v
    if(h.hit){
     if(n){
      // Insertion sort indices without writing into the recording.
      for(let j=0;j<32;j++){
       scores[j]=Math.tanh(4*raw[j%n])
       let i=j
       while(i>0&&scores[order[i-1]]>scores[j]){order[i]=order[i-1];i--}
       order[i]=j
      }
     }
     n=t=a=b=ab=0
    }
    const start=Math.round(31*h.x)
    for(let i=0;i<32;i++){
     const j=(i+start)&31
     h.ink[i]=.5+.5*((1-h.y)*scores[j]+h.y*scores[order[j]])
    }
    const k=Math.floor(t/15)&31
    r+=.16*(2*h.ink[k]-1-r)
    set(v,0,.34,.12+.65*h.x+.36*r)
    set(v,1,.46,.12+.48*h.trace[h.index]+.31*h.y)
    set(v,2,.38,.5-.43*r+.34*(h.y-.5))
    w.block()
    if(n<32){
     for(let i=0;i<48;i++){
      const l=w.left[i],q=w.right[i]
      a+=l*l;b+=q*q;ab+=l*q
     }
     if(t%15===14){
      raw[n++]=Math.max(-1,Math.min(1,ab/Math.sqrt(a*b+1e-12)))
      a=b=ab=0
     }
    }
    h.value=1+(h.y>=.5?order[(k+start)&31]:(k+start)&31)
    t++
   }
  }
 },
 braids:{
  name:'By Ear', x:'Edge', y:'Curiosity', unit:'model',
  lead:'Hold high to audition unfamiliar models, then drop down. Slide left for smooth attacks or right for rough ones. The model numbers can jump in either direction.',
  design:'The oscillator builds its own order for twelve models. It measures the first 90 ms of each attack, comparing sample differences to signal energy. At each strike it can revisit a measured neighbour or test a less familiar model. The imprint nudges the target, and each new attack revises the estimate.',
  create(){
   // Broad order of 90 ms attacks measured at the initial controls.
   // These estimates are used only until a model has actually sounded.
   const ids=[11,21,38,32,26,25,3,24,17,30,14,28]
   const edge=lane(ids.length),visits=lane(ids.length)
   let selected=-1,t=0,a=0,b=0,prev=0
   return h=>{
    const w=h.wet,v=w.p.v,target=.82*h.x+.18*h.trace[h.index]
    if(h.hit||selected<0){
     if(selected>=0&&t>=8){
      edge[selected]=clamp(Math.log1p(32*Math.sqrt(a/(1e-9+b)))/3.4)
      visits[selected]++
     }
     let best=Infinity,next=0
     for(let i=0;i<ids.length;i++){
      const known=visits[i]>0
      const prior=i/(ids.length-1)
      const score=Math.abs(target-(known?edge[i]:prior))+
        (known?h.y*(1-1/(1+visits[i])):.43*(1-h.y))+
        (i===selected?.08:0)
      if(score<best){best=score;next=i}
     }
     selected=next;t=a=b=0
    }
    w.p.mode=ids[selected]
    set(v,0,.43,.08+.82*h.x)
    set(v,1,.51,.15+.66*h.y+.15*h.trace[h.index])
    w.block()
    if(t++<90){
     for(let i=0;i<48;i++){
      const u=w.left[i]
      a+=(prev-u)*(prev-u);b+=u*u;prev=u
     }
    }
    for(let j=0;j<32;j++){
     const i=Math.floor(j*ids.length/32)
     h.ink[j]=i===selected?1:edge[i]*.85
    }
    h.value=ids[selected]+1
   }
  }
 },
 elements:{
  name:'Backbow', x:'Cut length', y:'Bow speed', unit:'ms',
  lead:'Listen to the second attack. Slide right for a longer inhale. Move up to scrape the last resonance backwards faster.',
  design:'A second exciter plays a reversed cut of the previous unaltered performance into the physical model’s Blow input while its own striker continues. A short fade softens the edges. The imprint chooses how far into the decay the cut starts. Only the first half second of each note is kept, so the resonance cannot feed back indefinitely.',
  create(){
   let record=lane(24000),play=lane(24000),written=0,start=0,cursor=0,cell=-1
   const bow=lane(48)
   return h=>{
    const w=h.wet
    if(h.hit){
     if(written){
      const tmp=record;record=play;play=tmp
      start=Math.floor(written*(.52+.48*h.trace[h.index]))
     }
     cursor=written=0
    }
    const cut=Math.min(start,Math.floor(48*(35+365*h.x)))
    const pace=.45+1.4*h.y
    for(let i=0;i<48;i++){
     if(written<24000)record[written++]=.65*h.dry.left[i]+.35*h.dry.right[i]
     const pos=start-1-cursor,j=Math.floor(pos),fade=clamp(Math.min(cursor,cut-cursor)/240)
     bow[i]=j>=0&&cursor<cut?8*fade*(play[j]+(pos-j)*(play[Math.min(23999,j+1)]-play[j])):0
     cursor+=pace
    }
    w.element.patch(4,bow)
    w.p.v[0]=clamp(w.p.v[0]+.38*(h.x-.5))
    set(w.p.v,1,.48,.16+.74*h.y)
    w.block()
    if(h.index!==cell){h.ink[h.index]=0;cell=h.index}
    let peak=h.ink[h.index]
    for(let i=0;i<48;i++)peak=Math.max(peak,Math.abs(bow[i]),3*Math.abs(w.left[i]))
    h.ink[h.index]=clamp(peak)
    h.value=Math.round(cut/48)
   }
  }
 },
 clouds:{
  name:'Unequal Time', x:'Memory', y:'Quiet to loud', unit:'% back',
  lead:'Wait for the buffer to fill. Hold a horizontal position and slide up. The read head leaves the spaces between sounds and gathers around the attacks.',
  design:'The 512 peaks of the left recording are read backwards from the actual write head. They form 32 regions with unequal durations on the pad. Quiet regions take more space at the bottom, loud regions at the top. The imprint weights each region. The resulting percentile sets Position before grain scheduling.',
  create(){
   const weights=lane()
   let position=0
   return h=>{
    const w=h.wet,c=w.cloud
    if(!(h.time%24)||h.hit){
     w.dsp.cloudsWave()
     let sum=0,largest=1e-10
     const head=Math.floor(c.state[15]*512)
     for(let i=0;i<32;i++){
      let a=0
      for(let j=0;j<16;j++)a+=c.wave[(head-i*16-j-1)&511]
      const q=.025+a/16
      weights[i]=q**(3*h.y-1.5)*(.25+h.trace[i])
      largest=Math.max(largest,weights[i]);sum+=weights[i]
     }
     let before=0
     for(let i=0;i<32;i++){
      const val=weights[i]
      h.ink[i]=val/largest
      if(before<=h.x*sum)position=(i+clamp((h.x*sum-before)/val))/32
      before+=val
     }
    }
    // Keep a margin for long grains at the far end while memory fills.
    const fill=Math.min(.9,(h.time+1)/Math.max(1000,1000*c.state[16]))
    set(w.p.v,0,.17,.9*position)
    w.p.v[0]=Math.min(fill,w.p.v[0])
    set(w.p.v,1,.45,.25+.35*(1-h.y))
    set(w.p.v,2,.74,.69+.22*h.trace[h.index])
    w.block()
    h.value=Math.round(w.p.v[0]*100)
   }
  }
 },
 beads:{
  name:'Vacancy', x:'Look back', y:'Brood size', unit:'grains',
  lead:'Start at the bottom and let one bar pass. Slide up to grow clusters. Slide right to make the next generation answer older gaps.',
  design:'The grain engine reports which of its 32 voices are still alive. Each cell remembers its busiest instant. A quieter cell earns more Seed pulses on a later pass. Look back selects the parent cell and the imprint sets the local population budget. Existing grains are never stolen by this controller.',
  create(){
   const busy=lane()
   let cell=-1,peak=0,count=0,delay=0,high=0
   const seed=()=>high>0?5:0
   return h=>{
    const w=h.wet,slot=h.index
    if(cell!==slot){
     if(cell>=0)busy[cell]=peak
     peak=0;cell=slot
     const history=busy[(slot-1-Math.round(31*h.x))&31]
     const budget=1+Math.floor(h.y*(3+5*h.trace[slot]))
     count=Math.max(0,Math.min(6,budget-Math.floor(.75*history)))
     delay=0
    }
    if((count>0&&delay<=0)||h.hit){
     high=3;delay=10
     if(count>0)count--
    }
    w.p.extras[10]=1
    set(w.p.v,0,.025,.015+.28*h.x*h.trace[slot])
    set(w.p.v,1,.58,.54+.24*h.y,.44)
    set(w.p.v,3,.98,.5,.28)
    beadsLink(w,'beads:9',w,0,1,seed)
    if(high>0)high--
    delay--
    w.block()
    peak=Math.max(peak,w.info[0])
    for(let j=0;j<32;j++)h.ink[j]=clamp((j===cell?peak:busy[j])/10)
    h.value=w.info[0]
   }
  }
 },
 warps:{
  name:'Splice', x:'Slip', y:'Past cycles', unit:'% past',
  lead:'After a second attack, slide up. The carrier now selects which cycles belong to the last modulator. Slide sideways to shift them against the live signal.',
  design:'The two input jacks are patched before cross modulation. At every positive carrier crossing, a running quota chooses the live modulator or a slipped fragment of its previous half second. A short ramp rounds each seam. The imprint bends the quota and the native algorithm. The old tape wraps at its recorded length.',
  create(){
   let record=lane(24000),play=lane(24000),written=0,size=0,prev=0,debt=0,select=0,mix=0,read=0,slip=0,oldSlip=0,seam=1
   const a=lane(48),b=lane(48)
   return h=>{
    const w=h.wet,src=h.dry.inputs
    if(h.hit&&written){
     const tmp=record;record=play;play=tmp
     size=written;written=0;read=0;slip=oldSlip=Math.floor(h.x*.92*size);seam=1
    }
    const f=h.trace[h.index],quota=clamp(h.y+(f-.5)*h.y*(1-h.y))
    const goal=Math.floor(h.x*.92*size)
    for(let i=0;i<48;i++){
     const u=src[0][2*i+1],v=src[1][2*i+1]
     if(written<24000)record[written++]=v
     if(prev<=0&&u>0){
      if(slip!==goal&&seam>=1){oldSlip=slip;slip=goal;seam=0}
      debt+=quota
      select=debt>=1?1:0
      debt-=select
     }
     prev=u
     mix+=.065*(select-mix)
     a[i]=5*u
     let prior=v
     if(size){
      prior=play[(read+slip)%size]
      if(seam<1){
       prior+=(1-seam)*(play[(read+oldSlip)%size]-prior)
       seam+=1/32
      }
     }
     b[i]=5*(v+mix*(prior-v))
     if(++read>=size)read=0
    }
    w.warp.patch(4,a)
    w.warp.patch(5,b)
    set(w.p.v,0,.47,.25+.41*h.x+.18*f)
    set(w.p.v,1,.62,.18+.7*h.y)
    w.block()
    h.ink[h.index]=clamp(.7*mix+Math.abs(w.left[20])*2)
    h.value=size?Math.round(100*quota):0
   }
  }
 },
 peaks:{
  name:'Half Life', x:'Time mirror', y:'Replies', unit:'replies',
  lead:'The kick goes first. Move up for more snare replies. Drag right to mirror their timing, so the fast part of a roll arrives at the end.',
  design:'The first drum draws a 480 ms energy curve in 32 slices. The next strike divides that energy into equal shares, nudged by the imprint. Each boundary becomes a pulse at the second trigger jack. Time mirror blends those times with their reflection. Replies closer than 13 ms merge.',
  create(){
   const kicks=lane(),times=lane(6),schedule=lane(480),one=lane(48),two=lane(48)
   let t=0,count=0
   return h=>{
    const w=h.wet
    if(h.hit){
     const taps=1+Math.round(h.y*5)
     schedule.fill(0)
     h.ink.fill(0)
     let sum=0
     for(let i=0;i<32;i++){
      kicks[i]*=.5+h.trace[i]
      sum+=kicks[i]
     }
     if(sum<1e-6){kicks.fill(1);sum=32}
     count=0
     for(let j=1;j<=taps;j++){
      let a=j*sum/(taps+1),i=0
      while(i<31&&a>kicks[i]){a-=kicks[i];i++}
      times[j-1]=15*(i+clamp(a/(1e-12+kicks[i])))
     }
     // Pair ascending times with the ascending reflection so the middle
     // of the pad does not collapse all pulses into a single point.
     for(let j=0;j<taps;j++){
      const stamp=Math.round(15+.93*((1-h.x)*times[j]+h.x*(480-times[taps-1-j])))
      let free=true
      for(let z=stamp-12;z<=stamp+12;z++)if(schedule[z])free=false
      if(free){schedule[stamp]=1;h.ink[Math.floor(stamp/15)]=1;count++}
     }
     kicks.fill(0)
     t=0
    }
    // Avoid the Studio button normal on both jacks. Send real, separate pulses.
    w.forced=false
    one.fill(t===0?5:0);two.fill(schedule[t]?5:0)
    peaksBus(w,0,one);peaksBus(w,1,two)
    set(w.p.v,1,.52,.24+.65*h.y)
    set(w.p.v,2,.58,.31+.48*h.x)
    w.block()
    if(t<480)for(let j=0;j<48;j++)kicks[Math.floor(t/15)]+=w.left[j]*w.left[j]
    h.value=count
    t++
   }
  }
 },
 rings:{
  name:'Unstruck', x:'Partial', y:'Sound to gap', unit:'partial',
  lead:'Let a note decay, then strike again. Stay low to reinforce what rang. Move up and listen for the pitches that the first strike barely touched. Slide right for higher partials.',
  design:'Sixteen narrow listening bands follow the last response at multiples of the played pitch. Each strike reads their decaying energy. Three short, windowed tones and a point impulse enter the resonator’s audio input together. Height favours ringing bands or their gaps. The imprint changes their relative weights. The bands follow harmonic multiples, so inharmonic modes can fall between probes.',
  create(){
   const bands=16,tau=2*Math.PI
   const energy=lane(bands),freq=lane(bands),weights=lane(bands)
   const yr=new Float64Array(bands),yi=new Float64Array(bands)
   const co=new Float64Array(bands),si=new Float64Array(bands)
   const partials=new Int32Array(3),amp=lane(3)
   const feed={left:lane(48),right:lane(48)}
   let time=0,note=-1,scale=0,decay=0
   return h=>{
    const w=h.wet
    if(h.hit||note<0){
     let peak=0
     for(let j=0;j<bands;j++)peak=Math.max(peak,energy[j])
     const base=440*2**((w.p.note-69)/12)
     note=w.p.note
     const centre=1+14*h.x
     const damp=Math.exp(-tau*Math.min(65,.17*base)/48000)
     for(let j=0;j<bands;j++){
      const f=(j+1)*base
      freq[j]=tau*f/48000
      co[j]=Math.cos(freq[j])*damp
      si[j]=Math.sin(freq[j])*damp
      const amount=peak>1e-9?Math.sqrt(energy[j]/peak):.5
      const bias=(1-h.y)*amount+h.y*(1-amount)
      const preference=1/(1+.055*(j+1-centre)**2)
      weights[j]=f<19000?(.03+bias*bias)*preference*(.42+.58*h.trace[2*j]):0
      h.ink[2*j+1]=clamp(weights[j])
     }
     let sum=0
     for(let k=0;k<3;k++){
      let best=0
      for(let j=1;j<bands;j++)if(weights[j]>weights[best])best=j
      partials[k]=best
      amp[k]=weights[best];sum+=amp[k]
      weights[best]=0
     }
     scale=.12/(sum+1e-8)
     decay=1/(48*(9+17*h.y))
     time=0;yr.fill(0);yi.fill(0);energy.fill(0)
    }
    w.p.extras[5]=2
    w.feed=feed;w.feedGain=1
    set(w.p.v,3,.3,.08+.8*h.x)
    for(let i=0;i<48;i++,time++){
     let f=0
     if(time<5760){
      for(let k=0;k<3;k++)f+=amp[k]*Math.sin(time*freq[partials[k]])
      f*=scale*Math.exp(-time*decay)*Math.min(1,(5760-time)/480)
     }
     feed.left[i]=feed.right[i]=time===0?.48:f
    }
    w.block()
    // Heterodyne against damped complex unit rotations. A slow release
    // remembers short-lived upper partials between deliberate strikes.
    for(let j=0;j<bands;j++){
     let re=yr[j],im=yi[j]
     const c=co[j],s=si[j]
     for(let i=0;i<48;i++){
      const q=re*c-im*s+.5*(w.left[i]+w.right[i])
      im=im*c+re*s;re=q
     }
     yr[j]=re;yi[j]=im
     const e=power(re,im)
     energy[j]+= (e-energy[j])*(e>energy[j]?.09:.006)
    }
    if(h.time%8===0){
     let peak=.000001
     for(let j=0;j<bands;j++)peak=Math.max(peak,energy[j])
     for(let j=0;j<bands;j++)h.ink[2*j]=Math.sqrt(energy[j]/peak)
    }
    h.value=partials[0]+1
   }
  }
 }
}
