// D’APRÈS / Braids. Read the active model and pitch from the same render
// packet as the waveform. META can select a different model on every block.
import {catalog} from './catalog.js'
const models=catalog.find(row=>row[0]==='braids')[5].split('|')
const notes=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B']
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const grid='rgba(225,225,225,.23)',rule='rgba(225,225,225,.52)'
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))

// Prefer a rising crossing with a large, sustained excursion on either side.
// Use a fractional trigger so an otherwise stationary wave does not move one
// sample at a time. Below one available cycle, show the actual full buffer.
function scopeWindow(a,frequency){
 const last=a.length-1,period=48000/frequency
 if(period*2>=last||period<3)return [0,last]
 const span=Math.max(64,period*(period*3.25<last?2.25:1))
 const anchor=.18*span
 const radius=clamp(Math.round(period/10),1,60)
 let begin=last-span,best=0
 for(let j=Math.ceil(anchor);j<last-span+anchor;j++){
  const left=a[j-1],right=a[j]
  if(left>0||right<=0)continue
  const x=j-1-left/(right-left)-anchor
  if(x<0||x+span>last)continue
  const slope=right-left
  const swing=a[Math.min(last,j+radius)]-a[Math.max(0,j-radius)]
  const score=slope+.45*swing
  if(score>best){best=score;begin=x}
 }
 return [begin,span]
}

export function paintBraids(g,W,h,H,f){
 if(!W||!h||!f?.a?.length)return
 const last=H.at(-1),a=f.a
 const model=clamp(Math.round(last?.[2]||0),0,models.length-1)
 const pitch=Number.isFinite(last?.[1])?last[1]:60
 const note=Math.round(pitch),frequency=440*2**((pitch-69)/12)
 const name=notes[((note%12)+12)%12]+(Math.floor(note/12)-1)
 const envelope=clamp(last?.[0]||0,0,1)
 const small=W<530,wide=W>820
 const size=clamp(Math.min(W*.057,h*.112),16,44)
 const smallType=clamp(Math.min(W*.033,h*.053),10,17)
 const header=Math.ceil(size*1.15)+3,rail=Math.max(5,Math.round(size*.25))
 const top=header+rail+Math.round(h*.045),bottom=Math.round(h*.704)
 const mid=(top+bottom)/2,divider=Math.round(h*.747)
 const rect=(x,y,w,d,col)=>{g.fillStyle=col;g.fillRect(x,y,w,d)}
 const font=(s,bold)=>{g.font=(bold?'bold ':'')+s+'px Grotesk, sans-serif'}
 function text(str,x,y,s,col=silver,bold=false,align='left',limit=W){
  font(s,bold)
  g.fillStyle=col;g.textAlign=align
  g.fillText(str,x,y,limit)
 }
 g.save()
 g.textBaseline='middle'
 g.lineJoin='round';g.lineCap='round'
 const headerY=header*.43
 const pitchText=name+'   '+frequency.toFixed(frequency<10?2:1)+' Hz'
 const pitchSize=small?smallType*1.23:size*.68
 font(pitchSize,true)
 const pitchWidth=g.measureText(pitchText).width
 text(pitchText,W-1,headerY,pitchSize,yellow,true,'right')
 const number=String(model+1).padStart(2,'0')
 font(size,true)
 const numberWidth=g.measureText(number).width
 text(number,0,headerY,size,silver,true)
 const nameX=numberWidth+.48*size
 text(models[model],nameX,headerY,size,silver,true,'left',Math.max(6,W-nameX-pitchWidth-14))

 // One position for every firmware shape, including the hidden last model.
 const cell=W/models.length,gap=clamp(cell*.14,1,4)
 for(let j=0;j<models.length;j++){
  const active=j===model
  const d=active?rail+3:j%8===0?rail:Math.ceil(rail*.55)
  rect(j*cell,header+rail-d,cell-gap,d,active?red:j%8===0?silver:rule)
 }

 // Triggered output in the upper pane. The tuning readout is the firmware
 // pitch, not an estimated fundamental of noise or percussion.
 const [begin,span]=scopeWindow(a,frequency)
 const divisions=small?4:wide?12:8
 for(let i=0;i<=divisions;i++){
  const x=Math.round((W-1)*i/divisions)
  rect(x,top,1,bottom-top,grid);rect(x,mid-3,1,7,silver)
 }
 rect(0,mid,W,1,rule)
 const interp=x=>{
  const i=Math.floor(x),u=x-i
  return a[i]+(a[Math.min(a.length-1,i+1)]-a[i])*u
 }
 let peak=.025
 for(let i=Math.floor(begin);i<=Math.ceil(begin+span)&&i<a.length;i++)peak=Math.max(peak,Math.abs(a[i]))
 const gain=(bottom-top)*.474/peak
 g.beginPath();g.moveTo(0,mid-interp(begin)*gain)
 for(let i=Math.floor(begin)+1;i<begin+span;i++){
  g.lineTo((i-begin)*(W-1)/span,mid-a[i]*gain)
 }
 g.lineTo(W-1,mid-interp(Math.min(a.length-1,begin+span))*gain)
 g.lineWidth=clamp(h*.0085,1.65,3.4);g.strokeStyle=silver;g.stroke()

 // Each AD history point is the sampled internal envelope at 64/48000 s.
 // Leave the unrecorded portion blank while the history is filling.
 rect(0,divider,W,1,rule)
 const base=h-5,t=divider+8,chartX=small?51:wide?142:101
 const panelW=W-chartX-4
 text(small?'AD':'AD envelope',0,t+smallType*.48,smallType,silver,true)
 text(Math.round(envelope*100)+'%',0,base-smallType*.75,
  Math.min(size*.89,small?17:30),yellow,true)
 const count=1536,step=panelW/(count-1)
 for(let i=0;i<=8;i++){
  const x=Math.round(chartX+i*panelW/8)
  rect(x,t,1,base-t,grid)
  rect(x,base-3,1,4,silver)
 }
 rect(chartX,base,panelW,1,rule)
 const n=Math.min(count,H.length)
 if(n){
  const x0=chartX+(count-n)*step
  g.beginPath()
  for(let j=0;j<n;j++){
   const x=x0+j*step,y=base-clamp(H[H.length-n+j][0],0,1)*(base-t)
   if(j)g.lineTo(x,y)
   else g.moveTo(x,y)
  }
  g.lineWidth=clamp(h*.006,1.5,2.6);g.strokeStyle=yellow;g.stroke()
  rect(W-7,base-envelope*(base-t)-3.5,7,7,red)
 }
 g.restore()
}

// Native detail view. CV history keeps both extrema per 2 ms column.
// Envelope and the two final oscillator parameters share the CV time base.
const pointCount=1024,series=7,stride=96
export class BraidsView{
 constructor(){
  this.low=new Float32Array(series*pointCount)
  this.high=new Float32Array(series*pointCount)
  this.events=new Uint8Array(pointCount)
  this.reset()
 }
 reset(){this.pos=this.count=this.phase=0;this.end=null;this.lastGate=false}
 add(f){
  const t=f.braids
  if(!t)return
  if(this.end!=null&&f.rendered!==this.end+pointCount||this.data&&t.legacy!==this.data.legacy)this.reset()
  this.end=f.rendered;this.data=t
  const {low,high,events}=this,b=t.jacks,s=t.state
  for(let i=0;i<pointCount;i++){
   const k=this.pos,o=12*i
   if(!this.phase)events[k]=0
   const gate=b[1024+i]>=(this.lastGate?.5:1)
   if(gate)events[k]|=8
   if(gate&&!this.lastGate)events[k]|=1
   if(s[o+3])events[k]|=2
   if(s[o+7])events[k]|=4
   this.lastGate=gate
   for(let j=0;j<series;j++){
    const v=j===0?s[o]:j<5?b[(1+j)*1024+i]:s[o+j-1]
    const u=j*pointCount+k
    if(!this.phase)low[u]=high[u]=v
    else{low[u]=Math.min(low[u],v);high[u]=Math.max(high[u],v)}
   }
   if(++this.phase===stride){this.phase=0;this.pos=(k+1)&1023;this.count=Math.min(pointCount,this.count+1)}
  }
 }
 print(){
  const t=this.data
  if(!t)return new Float32Array(0)
  const a=new Float32Array(5+t.state.length+t.jacks.length+this.low.length*2+this.events.length+(t.panel?6:0))
  a.set([this.pos,this.count,this.phase,+this.lastGate,+t.legacy])
  let k=5
  for(const b of [t.state,t.jacks,this.low,this.high,this.events]){a.set(b,k);k+=b.length}
  if(t.panel)a.set(t.panel,k)
  return a
 }
 restore(a){
  this.reset()
  const old=5+1024*(12+6+series*2+1)
  if(a?.length!==old&&a?.length!==old+6){this.data=null;return {}}
  this.pos=a[0];this.count=a[1];this.phase=a[2];this.lastGate=!!a[3]
  let k=5
  const read=n=>{const b=a.slice(k,k+n);k+=n;return b}
  this.data={legacy:!!a[4],state:read(12*1024),jacks:read(6*1024)}
  this.low.set(read(this.low.length));this.high.set(read(this.high.length));this.events.set(read(1024))
  if(a.length>old)this.data.panel=read(6)
  return {braids:this.data}
 }
 paint(g,W,h,p){
  if(!W||!h||!this.data)return
  const {state:s,jacks:b,legacy}=this.data,z=s.length-12
  const small=W<535
  const u=clamp(Math.min(W/30,h/17.8),9.5,17)
  const text=(str,x,y,size=u,col=silver,align='left',w=W)=>{
   g.fillStyle=col;g.font='700 '+size+'px Grotesk, sans-serif'
   g.textBaseline='middle';g.textAlign=align;g.fillText(str,x,y,Math.max(1,w))
  }
  const rect=(x,y,w,d,c=silver,a=1)=>{g.fillStyle=c;g.globalAlpha=a;g.fillRect(x,y,w,d);g.globalAlpha=1}
  const fmt=v=>(v<-.005?'−':'+')+Math.abs(v).toFixed(2)+' V'
  const pct=v=>Math.round(v*100)+'%'
  const model=clamp(Math.round(s[z+2]),0,models.length-1)
  const note=s[z+1],n=Math.round(note),hz=440*2**((note-69)/12)
  const title=String(model+1).padStart(2,'0')+'   '+models[model]
  const pitch=notes[((n%12)+12)%12]+(Math.floor(n/12)-1)+'   '+hz.toFixed(hz<10?2:1)+' Hz'
  g.save();g.lineJoin='round';g.lineCap='round'
  const em=clamp(h*.094,16,38),head=em*1.24,cell=W/models.length
  text(title,0,head*.44,em,silver,'left',W*.61)
  text(pitch,W-1,head*.44,Math.min(em*.8,u*1.23),yellow,'right',W*.365)
  for(let j=0;j<models.length;j++){
   const active=j===model,base=j===p?.mode
   const a=active?.7:base?.55:j%8===0?.43:.26
   rect(j*cell,head+u*(.72-a),cell-Math.max(1,cell*.12),u*a,active?red:base?yellow:silver,active||base||j%8===0?1:.52)
  }

  const left=u*(small?4.35:6.2),right=W-u*(small?5.05:8.9),width=right-left
  const top=head+u*1.12,divider=h*.49,mid=(top+divider)*.5
  const a=b.subarray(0,1024),[start,span]=model<28?scopeWindow(a,hz):[0,1023]
  let peak=.04
  for(let i=Math.floor(start);i<Math.min(1024,Math.ceil(start+span)+1);i++)peak=Math.max(peak,Math.abs(a[i]))
  const at=i=>{const j=Math.floor(i);return a[j]+(a[Math.min(1023,j+1)]-a[j])*(i-j)}
  const ay=i=>mid-at(i)*(divider-top)*.445/peak
  text('OUT',0,mid-u*.55);text((span/48).toFixed(1)+' ms',0,mid+u*.63,u*.88,silver,'left',left-3)
  text(fmt(a[1023]),W-1,mid,u,yellow,'right',W-right-4)
  if(!small){
   text('TRIG',0,divider-.6*u,u*.8,silver,'left',left-4)
   text(legacy?'Studio 13':(s[z+10]&1)?fmt(b[2047]):'Open',W-1,divider-.6*u,u*.8,silver,'right',W-right-4)
  }
  for(let j=0;j<=8;j++)rect(left+j*width/8,top,1,divider-top,silver,.2)
  rect(left,mid,width,1,silver,.4)
  g.beginPath();g.moveTo(left,ay(start))
  for(let i=Math.floor(start)+1;i<start+span;i++)g.lineTo(left+(i-start)*width/span,ay(i))
  g.lineTo(right,ay(Math.min(1023,start+span)))
  g.lineWidth=clamp(u*.17,1.5,2.8);g.strokeStyle=silver;g.stroke()

  const y0=divider+u*.45,height=h-y0-u*1.25,row=height/5
  const count=Math.min(this.count,1024-(this.phase?1:0))
  const first=(this.pos+1024-count)&1023,dx=width/1023
  const x=i=>right-(count-1-i)*dx
  for(let j=0;j<=4;j++){
   rect(left+j*width/4,y0,1,height,silver,j===4?.6:.18)
   if(!small||!(j%2))text(j===4?'Now':((4-j)*.512).toFixed(2)+' s',left+j*width/4,h-.47*u,u*.87,silver,j===4?'right':j?'center':'left')
  }
  const labels=['AD','V/oct',p?.extras?.[0]?'META':'FM','Timbre','Colour']
  const draw=(j,center,scale,col,weight,alpha)=>{
   if(!count)return
   g.strokeStyle=col;g.lineWidth=weight;g.globalAlpha=alpha;g.beginPath()
   for(let i=0;i<count;i++){
    const k=j*1024+((first+i)&1023)
    const v=center-clamp(this.low[k],-12,12)*scale,t=center-clamp(this.high[k],-12,12)*scale
    if(!i)g.moveTo(x(i),v)
    else g.lineTo(x(i),v)
    if(v-t>.4)g.lineTo(x(i),t)
   }
   g.stroke();g.globalAlpha=1
  }
  for(let j=0;j<5;j++){
   const cy=y0+(j+.5)*row,bottom=cy+row*.34
   const connected=!legacy&&!!(s[z+10]&(1<<j))
   text(labels[j],0,cy,u,silver,'left',left-4)
   rect(left,j?cy:bottom,width,1,silver,.23)
   const percent=j===0?pct(s[z]):j>=3?pct(s[z+j+1]):''
   const reading=connected?fmt(b[(j+2)*1024-1]):j===1&&legacy?notes[((n%12)+12)%12]:j===2&&legacy?pct(s[z+6]):'Open'
   const label=j===0?percent:j>=3?small?percent:reading+'   '+percent:reading
   text(label,W-1,cy,u,j===0||j>=3?yellow:silver,'right',W-right-4)
   if(j===0){
    for(let i=0;i<count;i++){
     const bits=this.events[(first+i)&1023]
     if(bits&8)rect(x(i),cy-.41*row,Math.max(1,dx+.5),1.5,silver,.55)
     if(bits&1)rect(x(i),cy-.4*row,Math.max(1,dx),.8*row,silver,.7)
     if(bits&2)rect(x(i)-1,cy-.4*row,2.6,.8*row,red)
     if(bits&4)rect(x(i)-1.5,cy-.41*row,3,3,yellow)
    }
    draw(0,bottom,row*.68,yellow,1.65,1)
   }else{
    if(!legacy)draw(j,cy,row*.033,silver,1.35,j>=3?.68:1)
    if(j>=3)draw(j+2,bottom,row*.68,yellow,1.5,1)
   }
  }
  g.restore()
 }
}
