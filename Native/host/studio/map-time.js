// Each window ends at the very sample used by the audio packet. Keep the
// original packets for scrubbing. Sixteen-sample extrema speed up the long
// views without hiding single-sample peaks. Never join discontinuous takes.
import {gatesFraction} from './map-view.js'
import {ringAxis} from './rings-view.js'
const paper='#e1e1e1',red='#fe021e',yellow='#f5ed59',blue='#0048bd'
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
const width=1024,capacity=188
const names=['X1','X2','X3','Y']
export function packMap(q){
 const peaks=new Float32Array(8*128)
 const gates=[],edits=[]
 let pinned=0
 for(let i=0;i<width;i++){
  if(!i||q.gates[i]!==q.gates[i-1])gates.push(i,q.gates[i])
  if(!i||q.edits[i]!==q.edits[i-1])edits.push(i,q.edits[i])
  pinned|=q.edits[i]>>4
 }
 for(let c=0;c<8;c++){
  const plane=c<4?q.out:q.raw,off=(c&3)*width
  for(let j=0;j<64;j++){
   const i=off+16*j,z=c*128+2*j
   let lo=plane[i],hi=lo
   for(let k=1;k<16;k++){
    const v=plane[i+k]
    if(v<lo)lo=v
    if(v>hi)hi=v
   }
   peaks[z]=lo;peaks[z+1]=hi
  }
 }
 return {q,peaks,gates,edits,pinned}
}
export class MapTime{
 constructor(){this.packets=[];this.span=0;this.offset=0;this.back=0;this.end=-1}
 add(f){
  if(!f?.samples){
   this.packets.length=0;this.end=-1;this.offset=0;this.back=0
   return
  }
  if(this.end+width!==f.sample){this.packets.length=0;this.offset=0;this.back=0}
  this.end=f.sample
  const packet=packMap(f.samples)
  packet.a=f.a;packet.b=f.b;packet.ringJacks=f.ringJacks
  packet.marks=[]
  if(f.ringJacks){
   const hits=f.ringJacks.strum
   for(let i=0;i<width;i++)if(hits[i])packet.marks.push(i)
  }else{
   let prior=this.packets.at(-1)?.q.gates[width-1]
   for(let i=0;i<packet.gates.length;i+=2){
    const mask=packet.gates[i+1]
    if(prior!==undefined&&!(prior&2)&&(mask&2))packet.marks.push(packet.gates[i])
    prior=mask
   }
  }
  this.packets.push(packet)
  if(this.packets.length>capacity)this.packets.shift()
 }
 size(){return Math.min((this.packets.length-this.back)*width,this.span)}
 // All cursor coordinates refer to the most recent sample of the held take.
 // The raw view selects a packet without copying the audio or changing time.
 selected(delta=0){
  const prior=this.back+Math.floor(delta/width),p=this.packets.at(-1-prior)
  if(!p?.a||!p.b)return null
  return {samples:p.q,a:p.a,b:p.b,ringJacks:p.ringJacks,rendered:this.end-prior*width}
 }
 neighbors(delta,limit){
  let earlier=null,later=null
  for(let b=0;b<this.packets.length&&b*width<limit;b++){
   for(const i of this.packets.at(-1-b).marks){
    const d=(b+1)*width-1-i
    if(d>=limit)continue
    if(d<delta&&(later===null||d>later))later=d
    if(d>delta&&(earlier===null||d<earlier))earlier=d
   }
  }
  return {earlier,later}
 }
 point(offset=this.offset){
  if(!this.size())return
  const back=clamp(Math.round(offset),0,this.size()-1),i=1023-back%width
  const q=this.packets.at(-1-this.back-(back>>10)).q
  const at=j=>j*width+i
  return {index:this.end-this.back*width-back,gate:q.gates[i],change:q.changed[i],edit:q.edits[i],
   volts:names.map((_,j)=>q.out[at(j)]),raw:names.map((_,j)=>q.raw[at(j)])}
 }
 draw(g,W,H,f,paired){
  if(!this.size())return
  const {left:L,right:R,small}=ringAxis(W,paired||H)
  const h=H*gatesFraction/3,cell=(H-h*3)/4,sz=clamp(small,W>580?12:10,Math.min(16,h*.8))
  const span=this.span,t=(R-L)/span,at=i=>R+i*t
  const n=this.size(),list=this.back?this.packets.slice(0,-this.back):this.packets,k0=list.length-Math.ceil(n/width)
  const current=this.point(),gates=current.gate
  const y=(j,v)=>{
   const range=j===3?f.yrange:f.range
   const lo=range===2?-5:0,hi=range?5:2
   return h*3+cell*(j+.86-.71*clamp((v-lo)/(hi-lo),0,1))
  }
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  const text=(label,x,y,color,limit=90,weight=700)=>{
   g.fillStyle=color;g.font=weight+' '+sz+'px Grotesk, sans-serif'
   g.textBaseline='middle';g.textAlign='left';g.fillText(label,x,y,limit)
  }
  g.save()
  g.globalAlpha=.28
  for(let i=0;i<=16;i++)rect(L+(R-L)*i/16,0,1,i%4?5:H,paper)
  for(let j=0;j<4;j++)rect(L,h*3+j*cell,R-L,1,paper)
  g.globalAlpha=1
  for(let j=0;j<3;j++){
   const col=f.trigger===j+1?yellow:paper,yy=(j+.5)*h
   text('T'+(j+1),0,yy,col)
   rect(L,yy+h*.27,R-L,1,'#e1e1e14a')
   const high=(gates&(1<<j))!==0
   rect(R+6,yy-3,6,6,high?red:'#e1e1e14a')
   if(W-R>=60)text(high?'High':'Low',R+18,yy,col,W-R-18,400)
  }
  let pins=0
  // Merge adjacent packet runs before rasterization so there is no seam in
  // long pulses. Keep the exact onset even for an isolated one-sample gate.
  for(const kind of ['gates','edits']){
   let start=-n,bits=0
   const flush=end=>{
    if(!bits||end<=start)return
    const x=at(start),w=Math.max(1,at(end)-x)
    if(kind==='gates'){
     for(let j=0;j<3;j++)if(bits&(1<<j))rect(x,(j+.24)*h,w,.54*h,f.trigger===j+1?yellow:paper)
    }else{
     pins|=bits>>4
     for(let j=0;j<4;j++){
      if(bits&(1<<j))rect(x,3*h+(j+1)*cell-3,w,3,red)
      if(bits&(16<<j))rect(x,3*h+j*cell,w,1.25,yellow)
     }
    }
   }
   for(let z=k0;z<list.length;z++){
    const a=list[z][kind],base=(z-list.length)*width
    for(let i=0;i<a.length;i+=2){
     if(bits===a[i+1])continue
     const boundary=Math.max(-n,base+a[i])
     flush(boundary);start=boundary;bits=a[i+1]
    }
   }
   flush(0)
  }
  for(let j=0;j<4;j++){
   const col=f.channel===j?yellow:paper,v=current.volts[j],middle=h*3+cell*(j+.5)
   text(names[j],0,middle,col)
   text(v.toFixed(W-R<65?1:3)+(W-R>=84?' V':''),R+6,middle,col,W-R-7,400)
   // The original trajectory remains visible beneath edited voltages.
   for(let raw=(pins>>j)&1;raw>=0;raw--){
    const c=j+4*raw
    g.beginPath()
    let first=true
    for(let z=k0;z<list.length;z++){
     const a=list[z],base=(z-list.length)*width,start=Math.max(0,-n-base)
     if(span===width){
      const data=raw?a.q.raw:a.q.out
      for(let k=start;k<width;k++){
       const value=y(j,data[j*width+k]),x=at(base+k)
       if(first){g.moveTo(x,value);first=false}
       else g.lineTo(x,value)
       g.lineTo(x+t,value)
      }
     }else{
      for(let k=start;k<width;k+=16){
       const i=c*128+(k>>3),x=at(base+k+8),low=y(j,a.peaks[i]),high=y(j,a.peaks[i+1])
       if(first){g.moveTo(x,low);first=false}
       else g.lineTo(x,low)
       if(high!==low)g.lineTo(x,high)
      }
     }
    }
    g.strokeStyle=raw?paper:col;g.globalAlpha=raw?.42:1
    g.lineWidth=raw?1:col===yellow?2.1:1.55
    g.stroke();g.globalAlpha=1
   }
  }
  const x=at(current.index-this.end+this.back*width)
  rect(x-1,0,2,H,red)
  if(this.offset)for(let j=0;j<4;j++){
   const Y=y(j,current.volts[j])
   rect(x-4,Y-4,8,8,blue);rect(x-2.5,Y-2.5,5,5,j===f.channel?yellow:paper)
  }
  g.restore()
 }
}
