import {ringAxis} from './rings-view.js'
import {voices,noteName} from './yarns-state.js'
const silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
const roman=['I','II','III','IV']
// A bucket contains the lowest and highest real jack sample, and the
// first and last high samples within it. Gate times come from the jack.
export class YarnsView{
 constructor(){this.rows=[];this.pulses=[];this.last=null}
 add(f){
  if(!f.midi){this.last=null;this.rows.length=this.pulses.length=0;return}
  const m=f.midi
  if(m.layout!==this.last?.layout)this.rows.length=this.pulses.length=0
  const end=f.rendered??(this.end??-1)+1024
  if(end<=this.end)this.rows.length=this.pulses.length=0
  this.last=m;this.end=end
  const from=end-(f.aligned?192000:98304)
  // Only the rendered virtual MIDI output is authoritative for this row.
  // Keep tick offsets independent of the waveform reduction below.
  if(m.out)for(let k=0;k<m.out.length;k+=4){
   const status=m.out[k+1]
   if(status===248||status===250||status===252)this.pulses.push({at:end-1023+m.out[k],status})
  }
  let past=0
  while(past<this.pulses.length&&this.pulses[past].at<=from)past++
  if(past)this.pulses.splice(0,past)
  for(let k=0;k<1024;k+=64){
   const frame=new Float32Array(16)
   for(let j=0;j<4;j++){
    let lo=Infinity,hi=-Infinity,gate=64,off=-1
    for(let x=1024*j+k;x<1024*j+k+64;x++){
     const v=m.jacks[x]
     lo=Math.min(lo,v);hi=Math.max(hi,v)
     if(m.jacks[x+4096]>0){off=x-k-1024*j;gate=Math.min(gate,off)}
    }
    frame[j*4]=lo;frame[j*4+1]=hi;frame[j*4+2]=gate;frame[j*4+3]=off
   }
   this.rows.push({first:end-1023+k,frame})
  }
  let i=0;while(i<this.rows.length&&this.rows[i].first+63<=from)i++
  if(i)this.rows.splice(0,i)
 }
 paint(g,w,h,p,paired=0){
  const history=this.rows,m=this.last,y=p.yarns,n=w<540
  const axis=paired?ringAxis(w,paired):{left:n?54:88,right:w-(n?62:96),frames:98304}
  const clock=y.handoff===1
  const {left,right:end,frames}=axis,span=end-left,row=(h-(clock?50:26))/4
  const sz=paired?Math.min(15,Math.max(10,(w-end)/3.95),h/12):Math.min(n?13:18,w/25,h/13)
  const xOf=t=>left+span*(1+(t-this.end)/frames)
  const box=(x,a,b,c,color)=>{g.fillStyle=color;g.fillRect(x,a,b,c)}
  const text=(s,x,a,size,color=silver,weight=400,align='left')=>{
   g.textAlign=align;g.font=weight+' '+size+'px Grotesk,sans-serif';g.fillStyle=color;g.fillText(s,x,a)
  }
  const map=volts=>Math.max(0,Math.min(1,(8-volts)/11))
  for(let tick=0;tick<=8;tick++)box(Math.round(left+span*tick/8),1,1,h-25,tick%2?'#ffffff23':'#ffffff45')
  for(let j=0;j<4;j++){
   const top=j*row,amp=row*.66,x0=top+row*.045
   const on=m&&m.jacks[4096+j*1024+1023]>0
   const audio=m&&m.state[26+j]>=0,voiced=j<voices[y.layout]&&![8,9].includes(y.layout)
   const value=m?.jacks[j*1024+1023]
   const note=voiced&&m?noteName(Math.max(0,Math.min(127,Math.round(m.state[8+j])))):''
   const color=on||m?.selected===j?yellow:silver
   box(0,top+row-1,w,1,'#ffffff50')
   box(left,x0+map(0)*amp,span,1,'#ffffff40')
   text(roman[j],0,top+row*.43,sz*1.53,color,700)
   text(audio?(paired?'Osc':'Audio'):note||'CV '+(j+1),0,top+row*.78,paired?Math.min(sz,left/2.7):sz,color)
   text(m?value.toFixed(2)+' V':'—',w-1,top+row*.42,sz,color,700,'right')
   text('G'+(j+1)+'  '+(on?'5 V':'0 V'),w-1,top+row*.78,sz*.85,silver,400,'right')
   g.beginPath()
   let prev=0,adjacent=-1
   for(const {first,frame:b} of history){
    const x=xOf(first-1),k=j*4,low=x0+amp*map(b[k]),high=x0+amp*map(b[k+1])
    if(first!==adjacent)g.moveTo(x,low)
    else g.lineTo(x,prev)
    g.lineTo(x,low);g.lineTo(x,high);prev=high;adjacent=first+64
    if(b[k+3]>=0){
     const l=xOf(first+b[k+2]),r=xOf(first+b[k+3]+1)
     box(l,top+.79*row,Math.min(end-l,Math.max(1,r-l+.25)),Math.max(4,row*.105),yellow)
    }
   }
   g.strokeStyle=silver;g.lineWidth=1.65;g.stroke()
  }
  if(clock){
   const top=h-49,size=Math.min(13,Math.max(9,sz*.82),left/4,(w-end)/5)
   text('CLK',0,top+16,size,yellow,700)
   text('MIDI out',w-1,top+16,size,silver,500,'right')
   box(left,top,span,22,'#00328d')
   for(const pulse of this.pulses){
    const x=Math.round(xOf(pulse.at))
    if(x<left||x>=end)continue
    const tick=pulse.status===248
    box(x,top+(tick?6:0),tick?1:2,tick?10:22,tick?silver:pulse.status===250?yellow:red)
   }
  }
  box(end-2,0,2,h-26,red)
  if(paired)for(let j=0;j<4;j++)text('−'+(4-j)+' s',left+span*j/4,h-5,axis.small,silver,400,'center')
  else text('−2.048 s',left,h-5,sz*.86)
  text('Now',end,h-5,paired?axis.small:sz*.86,silver,700,paired?'center':'right')
  if(!paired)text('CV',0,h-5,sz*.86,silver,700)
  if(!paired)text('Gate',w-1,h-5,sz*.86,yellow,700,'right')
  if(!m)text(y.external?'Waiting for MIDI clock':'Play or press a key',left+.5*span,h*.5-14,sz,silver,700,'center')
  g.textAlign='left'
 }
}
