// Synchronous voltage scope. A decimated column keeps both extrema so a
// sub-column gate is visible even at the slowest time base. No synthetic LFO.
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const titles=['I','II','III','IV','TRIG','CLK']
const spans=['21.3 ms','2.05 s','8.19 s'],stride=[1,96,384]
const clamp=(a,b,c)=>Math.min(c,Math.max(a,b))
export class TidesView{
 constructor(){
  this.low=new Float32Array(6144);this.high=new Float32Array(6144)
  this.now=new Float32Array(6);this.range=-1
  this.write=0;this.count=0;this.phase=0
 }
 add(f){
  const t=f.tide
  if(!t?.jacks)return
  const gap=this.end!==undefined&&f.rendered!==this.end+1024
  this.end=f.rendered
  if(gap||this.range!==t.range||this.legacy!==t.legacy||this.probe!==t.probe){
   this.range=t.range;this.legacy=t.legacy
   this.write=0;this.count=0;this.phase=0
  }
  this.mask=t.mask;this.mode=t.mode;this.probe=t.probe;this.detected=t.detected
  const {low,high,now}=this,b=t.jacks,d=stride[this.range]
  if(d===1){
   low.set(b);high.set(b);this.count=1024;this.write=0
  }else for(let i=0;i<1024;i++){
   for(let j=0;j<6;j++){
    const k=j*1024+this.write,v=b[j*1024+i]
    if(!this.phase)low[k]=high[k]=v
    else {low[k]=Math.min(v,low[k]);high[k]=Math.max(v,high[k])}
   }
   if(++this.phase===d){this.phase=0;this.write=(this.write+1)&1023;this.count=Math.min(this.count+1,1024)}
  }
  for(let j=0;j<6;j++)now[j]=b[j*1024+1023]
 }
 paint(g,W,h){
  if(!this.count)return
  g.save()
  const font=clamp(Math.round(Math.min(h*.047,W*.032)),10,16)
  const l=Math.round(3.7*font),r=W-Math.round(font*5.3)
  const top=1.85*font,aux=font*1.67,step=(h-top-2*aux)/4
  const lane=y=>y<4?top+step*(y+.5):top+4*step+aux*(y-3.5)
  const text=(s,x,y,align='left',col=silver,bold=false)=>{
   g.font=(bold?'700 ':'500 ')+font+'px Grotesk, sans-serif';g.textAlign=align
   g.textBaseline='middle';g.fillStyle=col;g.fillText(s,x,y)
  }
  const rect=(x,y,w,t,c,alpha=1)=>{g.globalAlpha=alpha;g.fillStyle=c;g.fillRect(x,y,w,t);g.globalAlpha=1}
  const {low,high,now}=this
  const n=Math.min(this.count,1024-(this.phase?1:0)),first=(this.write+1024-n)&1023
  const dx=(r-l)/1023,x=i=>r-(n-1-i)*dx
  text(this.legacy?'STUDIO 11':['PHASE','FREQUENCY','GATES','AMPLITUDE'][this.mode],1,.72*font,'left',silver,true)
  text(spans[this.range],(l+r)/2,.72*font,'center')
  const fm=(this.detected^this.mask)&2?'WAIT':this.detected&2?'FM':'FINE'
  text(this.probe?'PROBE · '+fm:'VOLTS',W-1,.72*font,'right',this.probe?yellow:silver)
  for(let j=0;j<=8;j++){
   const a=Math.round(l+(r-l)*j/8)
   rect(a,top,1,h-top,silver,j===8?.58:j===0?.35:.14)
   rect(a,top-4,1,4,silver,.58)
  }
  for(let j=0;j<4;j++){
   const mid=lane(j),col=j===0?yellow:silver
   const y=v=>mid-clamp(v,-8.15,8.15)*step*.054
   rect(l,Math.round(mid),r-l,1,silver,.2)
   text(titles[j],1,mid,'left',col,true)
   const v=now[j]
   text((v<-.005?'−':'+')+Math.abs(v).toFixed(2),W-1,mid,'right',col,true)
   g.beginPath()
   for(let i=0;i<n;i++){
    const k=j*1024+((i+first)&1023),a=x(i),b=y(low[k]),c=y(high[k])
    if(!i)g.moveTo(a,b)
    else g.lineTo(a,b)
    if(b-c>.45)g.lineTo(a,c)
   }
   g.lineWidth=step<42?1.5:2.1;g.lineJoin='round';g.strokeStyle=col;g.stroke()
   const dot=Math.max(4,Math.round(font*.42))
   rect(r-dot*.5,y(v)-dot*.5,dot,dot,col)
  }
  for(let j=4;j<6;j++){
   const mid=lane(j),active=this.mask&(1<<(j+2)),col=j===4?red:yellow
   text(titles[j],1,mid,'left',silver,true)
   const pending=this.probe&&((this.detected^this.mask)&(1<<(j+2)))
   text(pending?'WAIT':active?(now[j]?'5.00':'0.00'):'OPEN',W-1,mid,'right',pending?yellow:silver)
   rect(l,Math.round(mid),r-l,1,silver,.2)
   let start=-1
   for(let i=0;i<=n;i++){
    const on=i<n&&high[1024*j+((first+i)&1023)]>0
    if(on&&start<0)start=i
    if(!on&&start>=0){
     rect(x(start),mid-.27*aux,Math.max(2,dx*(i-start)),.54*aux,col)
     start=-1
    }
   }
  }
  g.restore()
 }
}
