// D’APRÈS · Performance studies 08–16 and 18. GPL-3.0-or-later.
// All mutable score, audio and routing state belongs to one create() call.
// The two Instruments are independent. Only the second one is written here.
import {branchesBus} from './branches-panel.js'
import {lengthOf} from './marbles-length.js'
const clip01=x=>Math.max(0,Math.min(1,x))
const cells=n=>new Float32Array(n)
const interp=(a,b,t)=>a+(b-a)*t
const turn=(u,n)=>(u%n+n)%n

export const rhythm28={
 grids:{
  name:'Footpaths',x:'Displacement',y:'Erosion',unit:'% wear',
  lead:'Move right to displace the footprints of the last bar. Move up and listen for the hats taking the place of the kick.',
  design:'Each hit wears down one of 96 patches of ground, more deeply for an accent. The next pass diverts density toward the less worn drum lanes. The imprint steers the map and shifts the shared density. Grids still chooses every onset.',
  create(){
   const wear=cells(96),demand=cells(3)
   let next=0
   return h=>{
    const w=h.wet,v=w.p.v,e=w.p.extras,offset=Math.round(h.x*16)
    const at=(next-offset)&31,scar=h.trace[at]
    e[0]=1
    let avg=0
    for(let j=0;j<3;j++){
     demand[j]=wear[at+32*j]
     avg+=demand[j]/3
    }
    const depth=.22+.78*h.y
    for(let j=0;j<3;j++){
     e[j+1]=clip01(v[2]+depth*(.97*(avg-demand[j])+.45*(.45-scar)))
    }
    v[0]=clip01(v[0]+depth*(h.trace[(at+5)&31]-.38)*.87)
    v[1]=clip01(v[1]+depth*(demand[2]-demand[0])*.6)
    w.block()
    const s=w.gridState
    for(let k=0;k<48;++k)if(s[k+48]&8){
     const pos=s[k+96]&31,mask=s[k]|0
     let high=0
     for(let j=0;j<3;j++){
      const i=pos+32*j,stroke=(mask>>j)&1?((mask>>(3+j))&1?1:.67):0
      wear[i]=.38*wear[i]+.62*stroke
      high=Math.max(high,wear[i])
     }
     h.ink[pos]=high
     next=(pos+1)&31
    }
    h.value=Math.round(100*avg)
   }
  }
 },
 branches:{
  name:'Right of Reply',x:'Wait',y:'Appeals',unit:'pending',
  lead:'Listen after a missing beat. Drag right to delay its reply, then up to give a rejected pulse more chances to return.',
  design:'Each unmonitored A output sends a fresh toss to the opposite gate. The imprint sets the wait and pitch. Replies can themselves appeal up to six times. Pulses arriving together share a toss. Only the two B outputs sound.',
  create(){
   // Two 512 ms queues. Byte value zero is empty, one is the last toss.
   const queue=new Uint8Array(1024),last=new Int32Array(2).fill(-100)
   const pulse=cells(48),depth=new Uint8Array(2),tone=cells(2)
   let pending=0
   return h=>{
    const w=h.wet,t=h.time,k=t&511
    for(let j=0;j<2;j++){
     const z=512*j+k,from=queue[z]
     if(from){pending--;queue[z]=0}
     if(h.hit||from){
      depth[j]=h.hit?2+Math.round(5*h.y):from
      last[j]=t
      tone[j]=clip01(.16*w.p.v[j+2]+.63*h.trace[(h.index+7*j+depth[j])&31]+.21*(1-h.x))
     }
     w.p.v[j+2]=tone[j]
     pulse.fill(t-last[j]<8?5:0)
     branchesBus(w,2*j,pulse)
    }
    w.block()
    const m=w.mem,q=w.outPtr
    for(let j=0;j<2;j++)if(last[j]===t&&depth[j]>1){
     // A is the rejected route when the monitor is set to B.
     if(m[q+96*j+47]>.5){
      const gap=31+Math.round(h.x*295+111*h.trace[(h.index+j*9)&31])
      const z=(1-j)*512+((k+gap)&511)
      if(!queue[z])pending++
      queue[z]=Math.max(queue[z],depth[j]-1)
     }
    }
    h.value=pending
    h.ink[h.index]=Math.max(.12*clip01(pending/6),w.drum[0],w.drum[1])
   }
  }
 },
 edges:{
  name:'Dissent',x:'Rare states',y:'Bit order',unit:'% occupancy',
  lead:'Drag right until the briefest agreements between oscillators cut through. Move up to change which voice has the most significant bit.',
  design:'The four oscillator signs address a sixteen-entry table at audio rate. One bank counts the time spent in each state between strikes. The next translates those counts into a stereo transfer curve, with the imprint rotating the bit order.',
  create(){
   let count=cells(16),previous=cells(16).fill(.0625),n=0,dc=0,lag=0
   const table=cells(16),target=cells(16)
   let last=-1,rotation=0
   return h=>{
    const w=h.wet
    if(h.hit&&n){
     for(let i=0;i<16;i++)previous[i]=count[i]/n
     count.fill(0);n=0
     last=-1
    }
    if(last!==h.index||!(h.time%16)){
     last=h.index
     rotation=(Math.round(3*h.y)+Math.floor(2.99*h.trace[last]))&3
     for(let i=0;i<16;i++){
      const code=((i<<rotation)|(i>>(4-rotation)))&15
      const share=clip01(previous[i]*7)
      target[i]=(code/7.5-1)*(.12+.88*interp(share,1-share,h.x))
      h.ink[i]=clip01(previous[i]*4)
      h.ink[i+16]=.5+.5*target[i]
     }
    }
    w.block()
    const m=w.mem,q=w.outPtr
    let peak=0
    for(let j=0;j<16;j++){
     table[j]+=.16*(target[j]-table[j])
     peak=Math.max(peak,previous[j])
    }
    for(let i=0;i<48;i++){
     const z=q+i
     const code=(m[z]>0)|((m[z+96]>0)<<1)|((m[z+192]>0)<<2)|((m[z+288]>0)<<3)
     count[code]++;n++
     lag+=.42*(table[code]-lag)
     dc+=.0013*(lag-dc)
     const bit=.26*(lag-dc)
     w.left[i]=w.left[i]*.55+bit
     w.right[i]=w.right[i]*.65+bit*.43
    }
    h.value=Math.round(100*peak)
   }
  }
 },
 stages:{
  name:'Equal Areas',x:'Time fold',y:'Return',unit:'weighted ms',
  lead:'Raise the pad to hear the previous envelope swell under this one. Move right to make its loudest moments last longer.',
  design:'A strike closes a recording of up to two seconds of the actual envelope. Its integral becomes a second clock. A reverse voice retraces the envelope in equal areas, dwelling on peaks, while the original segments continue forward. The imprint weights each millisecond.',
  create(){
   const history=cells(2000),clock=cells(2001),play=cells(2000)
   let n=0,size=0,pos=0,phase=0,level=0,hold=0
   return h=>{
    const w=h.wet
    if(h.hit&&n){
     size=n
     play.set(history)
     let sum=0
     for(let i=0;i<n;i++){
      const a=play[i],weight=.5+h.trace[(h.index+Math.floor(i*32/n))&31]
      sum+=.035+weight*a*a
      clock[i+1]=sum
     }
     for(let i=1;i<=n;i++)clock[i]=interp(i/n,clock[i]/sum,h.x)
     pos=n-1
     hold=Math.round(sum)
     n=0
    }
    w.p.v[0]=clip01(w.p.v[0]+.12*(h.trace[h.index]-.3)*h.y)
    w.p.v[3]=clip01(w.p.v[3]+.11*h.x)
    w.block()
    const amp=clip01(w.info[0]),now=n
    if(n<2000)history[n++]=amp
    let a=0
    if(now<size){
     const u=1-now/size
     while(pos>0&&clock[pos]>u)pos--
     a=play[pos]*Math.min(1,(size-now)/8,now/8)
    }
    const freq=440*2**((w.p.note-69)/12)
    const target=a*(.1+.9*h.y)
    for(let i=0;i<48;i++){
     level+=.012*(target-level)
     phase+=freq*(1.5+.5*level)/48000
     phase-=Math.floor(phase)
     const voice=Math.sin(phase*2*Math.PI)*level*.215
     w.left[i]=w.left[i]*.92+voice*.4
     w.right[i]=w.right[i]*.62+voice
    }
    h.ink[h.index]=clip01(.5*amp+.5*level)
    h.value=hold
   }
  }
 },
 frames:{
  name:'Empty Chairs',x:'Direction',y:'Neglect',unit:'seat',
  lead:'Move right to reverse the visiting order. Raise the pad and listen for the quietest player to take the next solo.',
  design:'Each of the four channels accumulates exposure from its actual squared gain. At each new stop the least heard channels compete with a preferred direction. The imprint sets the travel time. All interpolated levels still come from the four factory keyframes.',
  create(){
   const heard=cells(4)
   let seat=0,start=0,position=0,elapsed=0,length=0
   return h=>{
    const w=h.wet
    if(h.hit||elapsed>=length){
     let best=-Infinity,dest=0
     for(let j=0;j<4;j++)if(j!==seat){
      const k=turn(j-seat,4),bias=interp(3-k,k-1,h.x)/2
      const v=(1-.83*h.y)*bias-h.y*heard[j]*3.8+.29*h.trace[(h.index+8*j)&31]
      if(v>best){best=v;dest=j}
     }
     start=position;seat=dest;elapsed=0
     length=Math.round((80+340*h.trace[(h.index+seat*5)&31])*(1.45-w.p.v[2]))
    }
    let u=++elapsed/length
    position=interp(start,seat/3,u*u*(3-2*u))
    w.p.mode=1
    w.p.v[0]=interp(w.p.v[0],position,Math.sqrt(w.p.v[1]))
    w.block()
    for(let j=0;j<4;j++){
     let e=0
     for(let i=j*48;i<(j+1)*48;i++)e+=w.frameBlend[i]*w.frameBlend[i]
     heard[j]+=.0009*(e/48-heard[j])
    }
    h.ink[h.index]=w.p.v[0]
    h.value=seat+1
   }
  }
 },
 streams:{
  name:'Undertow',x:'Transfer time',y:'Pressure',unit:'% reduction',
  lead:'Move right to separate a transient from the dip it leaves in the other channel. Raise the pad to let that dip reshape the next attack.',
  design:'The two reduction meters write to separate two-second memories. Each side presses on the other with a delayed rise in gain reduction. The imprint bends the compressor threshold. The feedback path carries control values only.',
  create(){
   const left=cells(2048),right=cells(2048)
   let gl=1,gr=1,p=0,baseL=0,baseR=0
   return h=>{
    const w=h.wet,k=h.time&2047,delay=Math.round(19+1981*h.x)
    const a=right[(k-delay)&2047],b=left[(k-delay)&2047]
    p+=.07*(h.trace[h.index]-p)
    w.p.v[0]=clip01(w.p.v[0]+(.32-p)*.5*h.y)
    w.p.v[1]=clip01(w.p.v[1]+(.5*(a+b)-.4)*h.y*.28)
    w.block()
    const m=w.mem,q=w.outPtr
    let l=0,r=0
    for(let i=0;i<48;i++){
     l-=m[q+i+192];r-=m[q+i+288]
    }
    l/=48;r/=48
    // Isolate the changing pressure. A sustained reduction must not
    // close the partner channel permanently.
    baseL+=.005*(l-baseL);baseR+=.005*(r-baseR)
    left[k]=clip01(9*(l-baseL))
    right[k]=clip01(9*(r-baseR))
    const depth=.16+.77*h.y
    for(let i=0;i<48;i++){
     gl+=.006*(1-depth*a-gl)
     gr+=.006*(1-depth*b-gr)
     w.left[i]*=gl;w.right[i]*=gr
    }
    h.ink[h.index]=1-(gl+gr)*.5
    h.value=Math.round(100*h.ink[h.index])
   }
  }
 },
 yarns:{
  name:'Common Ground',x:'Pivot',y:'Reach',unit:'pivot · st',
  lead:'Play a few strikes. Move right to choose which voice stays put. Raise the pad to widen the movements of the other two upper voices.',
  design:'One upper interval survives each change. The other two search a one-octave lattice for fresh intervals, guided by the imprint and penalised for repeating recent pairwise distances. Yarns applies its own tuning after the search. Voice IV keeps its built-in octave displacement.',
  create(){
   const voices=new Int8Array(4),source=new Int8Array(4),usage=cells(13)
   let pivot=1,fresh=true
   return h=>{
    const w=h.wet,v=w.p.v
    for(let j=1;j<=3;j++){
     const desired=Math.round(12*v[j-1])
     if(fresh||desired!==source[j])voices[j]=source[j]=desired
    }
    fresh=false
    if(h.hit){
     pivot=Math.min(3,1+Math.floor(h.x*3))
     for(let i=0;i<13;i++)usage[i]*=.63
     for(let i=1;i<4;i++)for(let j=0;j<i;j++)usage[Math.abs(voices[i]-voices[j])]++
     for(let j=1;j<=3;j++)if(j!==pivot){
      let best=-Infinity,next=voices[j]
      const step=1+Math.floor(h.y*9)
      const ref=h.trace[(h.index+7*j)&31]
      for(let k=1;k<=12;k++){
       const delta=Math.abs(k-voices[j])
       if(delta>step||!delta)continue
       let score=-Math.abs(k-12*ref)*.18-.19*delta*(1-h.y)
       for(let l=0;l<4;l++)if(l!==j){
        const d=Math.abs(k-voices[l])
        score-=.37*usage[d]+(d===0?4:0)
       }
       if(score>best){best=score;next=k}
      }
      voices[j]=next
     }
    }
    for(let j=1;j<=3;j++)v[j-1]=voices[j]/12
    w.block()
    for(let j=0;j<4;j++)h.ink.fill(voices[j]/12,j*8,j*8+8)
    h.value=voices[pivot]+(pivot===3?12:0)
   }
  }
 },
 tides:{
  name:'Shoreline',x:'Cycle age',y:'Splice',unit:'cycles',
  lead:'Drag up to graft an older wave into the middle of each cycle. Move right to reach further back, then change your touch and listen for the older contour to persist.',
  design:'The Low output marks cycle boundaries. A bank stores up to 64 bipolar cycles of at most 2048 samples each. The imprint bends the live slope. An older cycle is read backwards at the measured period, with a tapered splice that leaves both ends of the new cycle intact.',
  create(){
   const bank=cells(64*2048),lengths=new Uint16Array(64)
   let prev=0,slot=0,at=0,filled=0,period=0,age=0,old=0,mod=.5
   let dc=0
   return h=>{
    const w=h.wet
    mod+=.06*(h.trace[h.index]-mod)
    w.p.v[0]=clip01(.8*w.p.v[0]+.52*(mod-.18))
    w.p.v[1]=clip01(.6*w.p.v[1]+.4*h.x)
    w.block()
    const raw=w.tidesOutputs
    for(let i=0;i<48;i++){
     const low=raw[48+i],bi=.2*raw[144+i]
     if(low&&!prev){
      if(at>=8&&at<=2048){
       lengths[slot]=period=at
       slot=(slot+1)&63
       filled=Math.min(63,filled+1)
       age=Math.min(filled,1+Math.round(h.x*62))
       old=(slot-age)&63
      }
      at=0
     }
     prev=low
     if(at<2048)bank[slot*2048+at]=bi
     if(period&&at<period){
      const u=at/period,b=4*u*(1-u),span=lengths[old]
      const position=(1-u)*(span-1),z=position|0
      const rev=interp(bank[old*2048+z],bank[old*2048+Math.min(span-1,z+1)],position-z)
      const delta=(rev-bi)*b*b*(.15+.85*h.y)
      dc+=.0013*(delta-dc)
      w.left[i]+=.18*(delta-dc)
      w.right[i]-=.08*(delta-dc)
     }
     at++
    }
    h.ink[h.index]=clip01(.5+.1*raw[191])
    h.value=age
   }
  }
 },
 tides2:{
  name:'Passing Places',x:'Crossings',y:'Return ban',unit:'swaps',
  lead:'Drag right to let the four waves trade places where they meet. Move up to prevent the same pair from immediately undoing its move.',
  design:'The four real slope outputs feed a stereo switchboard. Two paths can swap only as their voltages cross. Each pair then waits out a refractory interval set by the imprint. The original phase relationships remain available at the four jacks.',
  create(){
   const lanes=new Uint8Array([0,1,2,3]),prev=cells(4),available=new Float64Array(16)
   let count=0,dcL=0,dcR=0,seen=false,budget=0
   return h=>{
    const w=h.wet
    w.block()
    if(h.hit)count=0
    const cutoff=.05+.95*h.x,raw=w.slopeOutputs
    for(let i=0;i<48;i++){
     const t=h.time*48+i
     if(seen)for(let a=0;a<3;a++)for(let b=a+1;b<4;b++){
      const key=a*4+b
      if(available[key]>t)continue
      const before=prev[a]-prev[b],now=raw[48*a+i]-raw[48*b+i]
      if((before<0)===(now<0))continue
      budget+=cutoff
      if(budget<1)continue
      budget--
      const route=lanes[a]
      lanes[a]=lanes[b];lanes[b]=route
      available[key]=t+Math.round(8+h.y*h.y*1200*(.25+h.trace[(h.index+key)&31]))
      count++
     }
     seen=true
     let l=0,r=0
     for(let j=0;j<4;j++){
      const v=prev[j]=raw[48*j+i],lane=lanes[j]
      if(lane===0)l+=v
      else if(lane===1)r+=v
      else if(lane===2)l-=v*.6
      else r-=v*.6
     }
     dcL+=.0013*(l-dcL);dcR+=.0013*(r-dcR)
     w.left[i]=.32*w.left[i]+.037*(l-dcL)
     w.right[i]=.32*w.right[i]+.037*(r-dcR)
    }
    h.ink[h.index]=(lanes[0]+1)*.25
    h.value=count
   }
  }
 },
 marbles:{
  name:'Lost Property',x:'Which draw',y:'Exchange',unit:'stored',
  lead:'Wait for the first few draws. Move right to pick higher voltages from the pool. Raise the pad to pass more of those pitches between the three lanes.',
  design:'After three deposits an X event can withdraw a voltage previously drawn elsewhere, then deposit its own. A withdrawn value leaves the pool. The imprint decides when to trade. Up to 32 unedited voltages circulate. Native timing, Y and the Déjà Vu loop remain untouched.',
  create(){
   const pool=cells(32),owner=new Uint8Array(32),order=new Uint8Array(32)
   const paint={steps:Array.from({length:4},()=>Array(16).fill(null)),mute:Array.from({length:4},()=>new Uint8Array(16))}
   let total=0,write=0
   return h=>{
    const w=h.wet,d=h.dry
    // The two generators run the same unedited clock and RNG. The dry
    // block exposes the next rise before the monitor on the wet twin runs.
    w.p.original=false
    w.p.v[4]=0
    w.p.paint=paint
    const length=lengthOf(w.p)
    for(let i=0;i<48;i++){
     const mask=d.trace[i*5]|0
     for(let j=0;j<3;j++)if(mask&(1<<j)){
      const value=d.rawMap[i*4+j],pos=(w.positions[j]+1)%length
      let n=0
      for(let k=0;k<total;k++)if(owner[k]!==j){
       let at=n++
       while(at>0&&pool[k]<pool[order[at-1]]){
        order[at]=order[at-1];at--
       }
       order[at]=k
      }
      const ink=h.trace[(h.index+j*5+total)&31]
      const trade=n>0&&total>=3&&(.25+.75*h.y>=ink)
      const rank=Math.round((n-1)*clip01(h.x+.36*(ink-.5)))
      const pick=trade?order[rank]:total<32?total++:write++&31
      paint.steps[j][pos]=trade?pool[pick]:null
      owner[pick]=j;pool[pick]=value
      h.ink[pick]=clip01(.5*value)
     }
    }
    w.block()
    h.value=total
   }
  }
 }
}
