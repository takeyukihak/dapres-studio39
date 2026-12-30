// Beads snapshot. A grain position is the firmware's (stage + phase) / 3,
// so equal intervals on the ruler are envelope stages, not elapsed seconds.
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
const tau=Math.PI*2
const num=n=>String(n).padStart(2,'0')
export function paintBeads(g,W,h,H,f){
 const io=f.beads?.[63]===1?f.beads:null
 const last=io?io.subarray(32,36):H[H.length-1]||f.stats?.subarray(120)||[]
 const delay=last[1]===1,wave=last[1]===2,grains=io?io.subarray(0,32):f.grains
 const taps=delay&&f.beadsTaps?.[20]?f.beadsTaps:null
 const slots=delay?8:32
 let count=0,peak=0
 if(taps){for(let i=0;i<8;i++)if(taps[i]>0)count++}
 else if(grains){for(let i=0;i<slots;i++)if(grains[i]>=0)count++}
 else count=last[0]||0
 if(f.a&&f.b)for(let i=0;i<f.a.length;i++)peak=Math.max(peak,Math.abs(f.a[i]),Math.abs(f.b[i]))
 if(!W||!h)return peak
 g.save()
 const small=clamp(Math.floor(Math.min(h*.052,W*.032)),10,16)
 const big=clamp(Math.round(Math.min(W*.099,h*.16)),21,70)
 const head=big+small,strip=io?Math.ceil(small*1.85):0,top=head+strip,base=Math.round(h*.63)
 const left=Math.ceil(small*4.15),width=W-left,compact=W<555
 const rect=(x,y,w,d,c=silver)=>{g.fillStyle=c;g.fillRect(x,y,w,d)}
 const text=(s,x,y,size,c=silver,align='left',weight=700)=>{
  g.font=weight+' '+size+'px Grotesk, sans-serif';g.textAlign=align
  g.textBaseline='middle';g.fillStyle=c;g.fillText(s,x,y)
 }
 const rule=(x,y,w,d=1)=>{g.globalAlpha=.27;rect(x,y,w,d);g.globalAlpha=1}
 const titleY=head*.44
 text(num(count),0,titleY,big,yellow)
 const titleX=g.measureText(num(count)).width+small*.5
 text(delay?(count===1?'tap':'taps'):(count===1?'grain':'grains'),titleX,titleY+big*.09,Math.round(big*.55))
 if(wave){
  const bank=clamp(Math.round(last[3]||1),1,12)
  const label=(compact?'Bank ':'Wavetable   /   Bank ')+num(bank)
  text(label,W,titleY,small,silver,'right')
  const end=W-g.measureText(label).width-small
  const pitch=Math.min(small*1.3,Math.floor((end-titleX-big*2)/12))
  if(pitch>=3)for(let k=1;k<=12;k++){
   const active=k===bank,d=active?big*.68:big*.29
   rect(end-(13-k)*pitch,titleY-d/2,Math.ceil(pitch*.6),d,active?yellow:silver)
  }
 }else{
  // The sign of the firmware transition determines which player is live.
  const elapsed=last[2]??-1.5
  const before=H[Math.max(0,H.length-10)]?.[2]??elapsed
  const entering=!delay&&elapsed>before&&elapsed<0
  const leaving=delay&&elapsed<before&&elapsed>0
  const label=io?.[56]?'Codec start':io&&io[59]>0?'Auto in '+Math.ceil(10-io[59])+' s':entering?'Delay in '+(-elapsed).toFixed(1)+' s':leaving?'Grains in '+elapsed.toFixed(1)+' s':taps?(taps[23]?'Frozen':'Delay')+(taps[22]?'   /   Solo '+num(taps[22]):''):delay?'Delay':'Granular'
  text(label,W,titleY,small,silver,'right')
  if(entering||leaving){
   const w=g.measureText(label).width
   rect(W-w,titleY+small*.85,w*(1-Math.abs(elapsed)/1.5),2,red)
  }
 }
 if(io){
  // Each meter comes from the same native 250 µs callback as the grain map.
  const y=head+strip*.36,sz=Math.min(small,Math.max(9,W*.03))
  const row=(name,x,active)=>{
   const d=Math.max(5,Math.floor(sz*.56))
   rect(x,y-d/2,d,d,active?yellow:silver)
   text(name,x+d+4,y,sz,active?yellow:silver,'left',active?700:400)
  }
  const level=io[37],width=Math.max(18,W*(compact?.10:.12)),cells=compact?9:20
  const gain=io[36]||0
  text((io[55]?'Auto ':'Gain ')+gain.toFixed(1)+'×',0,y,sz)
  const meterX=Math.max(7.3*sz,W*(compact?.235:.133))
  for(let j=0;j<cells;j++){
   const on=level>j/cells
   g.globalAlpha=on?1:.25
   rect(meterX+j*width/cells,y-sz*.36,Math.max(1,width/cells-1),sz*.72,j===cells-1?red:silver)
  }
  g.globalAlpha=1
  row('Seed',W*(compact?.39:.29),io[38])
  row('Freeze',W*(compact?.59:.405),io[39])
  if(!compact&&W>=700){
   const labels=['Feed','Mix','Verb']
   for(let i=0;i<3;i++){
    const x=W*(.545+i*.106),amount=io[42+i]
    const assigned=io[45]===i||io[45]===3
    text(labels[i]+' '+Math.round(amount*100),x,y,sz,silver,'left',400)
    rule(x,y+.55*sz,W*.084)
    rect(x,y+.55*sz,W*.084*amount,2,assigned?yellow:silver)
   }
  }
  const type=io[58]?'WT':io[40]&&io[41]?'LR':io[40]?'L':io[41]?'R':'Open'
  text(type+' · '+io[47]+'k',W,y,sz,silver,'right',700)
 }
 if(taps){
  // The axis follows the longest active tap. Use named time divisions
  // so a slight movement cannot silently rescale every lane.
  const ms=taps[19],solo=taps[22],frozen=!!taps[16]
  let longest=0
  for(let i=0;i<8;i++)longest=Math.max(longest,taps[i]/ms)
  const horizon=[5,10,25,50,100,250,500,1000,2000,4000,8000,16000,32000,64000].find(t=>t>=longest)||Math.ceil(longest)
  const x0=small*2.1,x1=W-small*(compact?5.1:9.8)
  const tickY=top+small*.64,y0=top+small*1.48
  const pitch=(base-y0)/8,fs=Math.min(small,Math.max(8,Math.floor(pitch*.84)))
  const nx=compact?2:4
  for(let j=0;j<=nx;j++){
   const x=x0+(x1-x0)*j/nx
   rule(x,y0,1,base-y0)
   text((horizon*j/nx)+(j===nx?' ms':''),x,tickY,fs,silver,j===0?'left':j===nx?'right':'center',400)
  }
  if(!compact)text('Gain',W,tickY,fs,silver,'right',400)
  for(let i=0;i<8;i++){
   const y=y0+pitch*(i+.5),d=taps[i]/ms,gain=taps[8+i]
   const x=x0+(x1-x0)*d/horizon,chosen=i+1===solo
   const c=chosen?yellow:silver
   if(i===4)rule(0,Math.floor(y-pitch*.5),W)
   g.globalAlpha=solo&&!chosen?.37:1
   text(num(i+1),0,y,fs,c)
   if(d>0){
    const r=Math.max(1.4,Math.min(pitch*.44,12)*Math.sqrt(clamp(gain,0,1)))
    rect(x0,y-.5,x-x0,1,c)
    g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle=gain>0?yellow:c;g.fill()
    if(frozen)rect(x-1,y-pitch*.39,2,pitch*.78,red)
    text(d.toFixed(d<1000?1:0),compact?W:W-4.35*small,y,fs,c,'right',400)
    if(!compact)text(Math.round(gain*100)+'%',W,y,fs,c,'right',400)
   }
   g.globalAlpha=1
  }
 }else if(delay){
  const dx=W/8,mid=top+(base-top-small)/2
  const radius=Math.min(dx*.36,(base-top-small)*.39)
  const ring=(x,phase,color,weight)=>{
   g.beginPath();g.arc(x,mid,radius,-tau/4,tau*(phase-.25))
   g.strokeStyle=color;g.lineWidth=weight;g.stroke()
  }
  for(let i=0;i<8;i++){
   const x=dx*(i+.5),p=grains?.[i]??-1
   g.globalAlpha=.32;ring(x,1,silver,1);g.globalAlpha=1
   rect(x-1,mid-radius-3,2,5,red)
   if(p>=0){
    const phase=clamp(p,0,1),angle=tau*(phase-.25)
    ring(x,phase,silver,Math.max(2,radius*.17))
    g.beginPath();g.arc(x+radius*Math.cos(angle),mid+radius*Math.sin(angle),Math.max(2,radius*.115),0,tau)
    g.fillStyle=yellow;g.fill()
   }
   text(num(i+1),x,base-small*.57,small,silver,'center')
  }
 }else{
  const gap=(base-top)/3,dx=width/32
  const radius=Math.max(2,Math.min(dx*.34,gap*.265))
  const first=base-radius-1,span=base-top-2*radius-2
  for(let j=0;j<4;j++){
   const y=j===0?base:j===3?top:Math.round(first-span*j/3)
   rule(left,y,width)
   if(j<3)text(['Attack','Sustain','Release'][j],0,first-span*(j+.5)/3,small,silver,'left',400)
  }
  for(let i=0;i<32;i++){
   const x=left+dx*(i+.5),p=grains?.[i]??-1
   const w=Math.max(1,Math.floor(dx*.12))
   if(i&&i%4===0)rule(Math.round(left+dx*i),top,1,base-top)
   if(p<0){
    rect(Math.round(x-w/2),base-Math.max(2,w),w,Math.max(2,w))
    continue
   }
   const y=first-span*clamp(p,0,1)
   rect(Math.round(x-w/2),y,w,base-y)
   g.beginPath();g.arc(x,y,radius,0,tau)
   g.fillStyle=p<1/3?yellow:silver;g.fill()
  }
 }

 // The lower two lanes share a time base and scale. Retain the larger
 // stereo peak in each pixel column so brief input transients survive.
 const mid=Math.round(h*.836)
 const height=Math.floor(Math.min(mid-base-small,h-mid-3))
 const lanes=wave?['L','R']:['In','Out']
 text(lanes[0],0,mid-height*.5,small)
 text(lanes[1],0,mid+height*.5,small)
 rule(left,mid,width)
 const capacity=1536,n=Math.min(capacity,H.length)
 const step=compact?2:Math.max(2,Math.floor(width/380))
 for(let x=0;x<width;x+=step){
  const i0=Math.max(0,Math.floor(capacity*x/width)-capacity+n)
  const i1=Math.min(n,Math.ceil(capacity*(x+step)/width)-capacity+n)
  let a=0,b=0
  for(let j=i0;j<i1;j++){
   const v=H[H.length-n+j]
   if(wave){a=Math.max(a,v[4]);b=Math.max(b,v[5])}
   else{a=Math.max(a,v[6],v[7]);b=Math.max(b,v[4],v[5])}
  }
  const up=Math.round(height*Math.sqrt(Math.min(1,a)))
  const down=Math.round(height*Math.sqrt(Math.min(1,b)))
  const w=Math.min(width-x,step-(compact?0:1))
  if(up)rect(left+x,mid-1-up,w,up)
  if(down)rect(left+x,mid+1,w,down)
 }
 rect(W-3,mid-height,3,height*2,red)
 g.restore()
 return peak
}
