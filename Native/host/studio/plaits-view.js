// OUT and AUX share one time origin and gain. The lower recorder keeps one
// second of firmware controls at their own rate (4,000 updates per second).
import {catalog} from './catalog.js'
const names=catalog.find(r=>r[0]==='plaits')[5].split('|')
const notes=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B']
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const N=4000
const level=x=>x>1/32768?(20*Math.log10(x)).toFixed(1)+' dB':'Silent'
const percent=x=>Math.round(100*x)+'%'

// Anchor both traces to the same fractional rising crossing. For noise,
// percussion, sub-audio or a short buffer, retain the full measured window.
function windowFor(a,j,pitch,model){
 const period=47872.34/(440*Math.pow(2,(pitch-69)/12))
 if(period>430||period<4||model>=16)return [0,1023]
 const span=Math.min(824,Math.max(76,period*(period>250?1.6:2.6)))
 const margin=span*.125,r=clamp(Math.round(period/12),1,36)
 let best=0,begin=1023-span
 for(let i=Math.ceil(margin);i<1023-span+margin;i++){
  const l=a[j+i-1],h=a[j+i]
  if(l>0||h<=0)continue
  const pos=i-1-l/(h-l)-margin
  if(pos<0)continue
  const strength=h-l+.5*(a[j+i+r]-a[j+i-r])
  if(strength>best){begin=pos;best=strength}
 }
 return [begin,span]
}

export class PlaitsView{
 constructor(){
  this.audio=new Float32Array(2048)
  this.last=new Float32Array(24)
  this.trigger=new Uint8Array(N)
  this.decay=new Float32Array(N)
  this.lpg=new Float32Array(N)
  this.pos=0;this.n=0;this.next=0
 }
 add(f){
  const packet=f?.plaits
  if(!packet||packet.jacks?.length!==2048||packet.state?.length!==86*24)return
  if(this.end!==undefined&&f.rendered!==this.end+1024)this.n=this.pos=0
  this.end=f.rendered
  const {state,jacks}=packet
  this.audio.set(jacks)
  for(let k=0;k<24;k++)this.last[k]=state[85*24+k]
  this.next=(12-packet.phase)%12
  let i=this.next
  for(;i<1024;i+=12){
   const offset=Math.floor((packet.phase+i)/12)*24,j=this.pos
   this.trigger[j]=state[offset+8]
   this.decay[j]=state[offset+1]
   this.lpg[j]=state[offset+11]?-1:state[offset+2]
   this.pos=(j+1)%N
  }
  this.n=Math.min(N,this.n+(i-this.next)/12)
  this.next=i-1024
 }
 paint(g,W,h,p){
  if(!this.n||!W||!h)return 0
  g.save()
  const narrow=W<500,wide=W>=830
  const title=clamp(Math.min(W*.062,h*.115),16,47)
  const size=clamp(Math.min(W*.035,h*.053),10,18)
  const line=clamp(h*.007,1.5,3)
  const gutter=Math.ceil(clamp(size*(narrow?5.1:7),52,134))
  const probe=p?.extras?.[26]>=3
  const strip=probe?Math.ceil(size*1.62):0
  const railEnd=Math.round(Math.max(title*1.56,h*.175))
  const header=railEnd+strip
  const divider=Math.round(.677*h)
  const width=W-gutter-3,trackHeight=(divider-header)/2
  const rect=(x,y,w,t,col=silver,alpha=1)=>{
   g.globalAlpha=alpha;g.fillStyle=col;g.fillRect(x,y,w,t);g.globalAlpha=1
  }
  const label=(s,x,y,px,col=silver,align='left',max=W)=>{
   g.font='bold '+px+'px Grotesk, sans-serif';g.fillStyle=col;g.textAlign=align
   g.fillText(s,x,y,max)
  }
  const stroke=(col,lw=line)=>{
   g.strokeStyle=col;g.lineWidth=lw;g.stroke()
  }
  g.textBaseline='middle';g.lineJoin='round';g.lineCap='round'
  const z=this.last,model=clamp(Math.round(z[0]),0,23),pitch=z[3],note=Math.round(pitch)
  const pitchName=notes[(note%12+12)%12]+(Math.floor(note/12)-1)
  const pitchText=(narrow?'':'Pitch   ')+pitchName+'   '+pitch.toFixed(2)
  const pitchWidth=Math.min(W*.34,size*(narrow?6.9:10.8))
  const nameRight=wide?W*.505:W-pitchWidth-12
  const center=railEnd*.405
  label(String(model+1).padStart(2,'0'),0,center,title,yellow)
  const nameX=title*1.6
  label(names[model],nameX,center,title,silver,'left',nameRight-nameX)
  label(pitchText,W-2,center,size*1.14,silver,'right',pitchWidth)
  if(wide){
   const start=W*.514,cell=(W-start-pitchWidth-16)/3
   for(let i=0;i<3;i++){
    const x=start+cell*i
    label(['Harm','Timbre','Morph'][i],x,center*.84,size*.84,silver,'left',cell*.49)
    label(percent(z[4+i]),x+cell*.9,center*.84,size*.91,yellow,'right',cell*.39)
    rect(x,center+.53*size,cell*.9,3,silver,.25)
    rect(x,center+.53*size,cell*.9*z[4+i],3,silver)
   }
  }
  // Three banks of eight positions. The short silver mark is the panel
  // selection when the CV-selected engine is different.
  const bankGap=clamp(W*.012,5,18),cell=(W-bankGap*2)/24
  const rail=clamp(railEnd*.105,3,8)
  for(let i=0;i<24;i++){
   const x=i*cell+Math.floor(i/8)*bankGap
   const active=i===model,selected=i===p?.mode
   const hh=active?rail+2:selected?rail:Math.ceil(rail*.58)
   rect(x,railEnd-hh-1,cell*.88,hh,active?yellow:silver,active||selected?1:.34)
  }

  if(probe){
   const pins=[2,4,5,6,7],labels=narrow?['FM','TIM','MOR','TRG','LVL']:['FM','Timbre','Morph','Trigger','Level']
   const cell=W/5
   for(let i=0;i<5;i++){
    const on=!!(z[13]&(1<<pins[i])),col=on?yellow:silver
    label(labels[i]+(on?'  In':'  Open'),(i+.5)*cell,railEnd+strip*.48,Math.max(9,size*.88),col,'center',cell-6)
    rect(i*cell+2,header-2,cell-4,2,col,on?1:.22)
   }
  }
  const audio=this.audio,peaks=[0,0]
  for(let i=0;i<2048;i++)peaks[i>>10]=Math.max(peaks[i>>10],Math.abs(audio[i]))
  const peak=Math.max(...peaks)
  const [start,span]=windowFor(audio,peaks[0]>.14*peak?0:1024,pitch,model)
  const scale=trackHeight*.421/Math.max(.1,peak)
  const grid=wide?12:narrow?4:8
  for(let j=0;j<=grid;j++)rect(Math.round(gutter+width*j/grid),header+4,1,divider-header-8,silver,.2)
  for(let k=0;k<2;k++){
   const y=header+(k+.5)*trackHeight,offset=k*1024,col=k?yellow:silver
   rect(gutter,y,width,1,silver,.4)
   label(k?'AUX':'OUT',1,y-.45*size,size*1.27,col)
   label(level(peaks[k]),1,y+.86*size,size*.88,silver,'left',gutter-7)
   const read=t=>{
    const j=Math.floor(t),v=audio[offset+j]
    return v+(audio[offset+Math.min(1023,j+1)]-v)*(t-j)
   }
   g.beginPath();g.moveTo(gutter,y-read(start)*scale)
   for(let j=Math.floor(start)+1;j<start+span;j++){
    g.lineTo(gutter+width*(j-start)/span,y-audio[offset+j]*scale)
   }
   g.lineTo(gutter+width,y-read(Math.min(start+span,1023))*scale)
   stroke(col)
  }
  rect(0,divider,W,1,silver,.66)

  const base=h-4,top=divider+5,row=(base-top)/3
  const trHeight=Math.max(5,row*.42),envTop=top+row,envHeight=base-envTop-1
  const trY=top+(row-trHeight)/2
  for(let k=0;k<3;k++){
   const col=k===2?yellow:silver
   const key=['TRIG','DECAY','LPG'][k]
   const val=[z[8]&2?'Open':z[8]&4?'High':'Low',percent(z[1]),z[11]?'Bypass':percent(z[2])][k]
   const y=top+row*(k+.5)
   label(key,1,y,size*.95,col)
   if(!narrow)label(val,gutter-7,y,size*.82,col,'right',gutter*.41)
   else if(k===2&&z[11])label('off',gutter-5,y,size*.8,col,'right',gutter*.31)
  }
  for(let i=0;i<=4;i++){
   const x=Math.round(gutter+width*i/4)
   rect(x,top,1,base-top,silver,.22);rect(x,base-3,1,4,silver)
  }
  rect(gutter,base,width,1,silver,.54)
  rect(gutter,trY+trHeight,width,1,silver,.37)
  const first=(this.pos+N-this.n)%N
  const step=width/(N-1),left=gutter+width-(this.n-1)*step
  let pulse=-1
  for(let i=0;i<=this.n;i++){
   const t=i<this.n?this.trigger[(first+i)%N]:0
   if(t&4){
    if(pulse===-1)pulse=i
   }else if(pulse!==-1){
    rect(left+pulse*step,trY,Math.max(1,(i-pulse)*step),trHeight,red)
    pulse=-1
   }
  }
  for(const [data,col] of [[this.decay,silver],[this.lpg,yellow]]){
   let connected=false
   g.beginPath()
   for(let i=0;i<this.n;i++){
    const v=data[(first+i)%N]
    if(v<0){connected=false;continue}
    const x=left+i*step,y=base-envHeight*v
    if(connected)g.lineTo(x,y)
    else g.moveTo(x,y)
    connected=true
   }
   stroke(col,Math.max(1.3,line*.84))
  }
  g.restore()
  return peak
 }
}
