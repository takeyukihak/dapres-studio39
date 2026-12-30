// Tides 2014. Four simultaneous, pre-monitor outputs. Fast traces use the
// current packet. Slower traces follow the aligned control-history samples.
const blue='#0048bd',silver='#e1e1e1',red='#fe021e',yellow='#f5ed59'
const title=['High','Low','Uni','Bi']
const subtitle=['End of attack','End of release','Unipolar','Bipolar']
const benchNames=['Gate A','Gate B','Uni','Bi']
const benchInfo=['Counter MSB','Counter MSB','DAC A · ramp','DAC B · inverted']
const benchInputs=['Level','V/oct','FM','FM trim','Shape','Slope','Smooth']
export function tideTestLabel(words){
 if(!(words?.[3]&256))return ''
 const state=words[3]&3
 if(!state)return 'Off · inputs in range'
 const mask=words[state===3?2:state===1?1:0]
 const lanes=state===3?['Freeze','Gate','Clock','Level']:[...benchInputs,state===1?'Range':'Mode']
 const names=lanes.filter((_,i)=>mask&(1<<i))
 const colour=state===3?'Orange':state===1?'Red':'Green'
 return colour+' · '+names.slice(0,2).join(' + ')+(names.length>2?' + '+(names.length-2):'')
}
const boundaries=[0,.20,.40,.70,1]
const unit=x=>Math.max(0,Math.min(1,x))
export function paintTides(g,W,h,H,f,p){
 if(!W||!h)return
 if(f?.tidesPlot&&p?.extras?.[17]!==2)return paintPlot(g,W,h,f.tidesPlot,p?.extras?.[17]===1)
 const test=tideTestLabel(f?.tidesFiltered)
 const fast=!!f?.tides&&(test||!p?.extras?.[0]||!H.length||f.tidesPlot)
 const width=fast?1024:1536,n=fast?width:Math.min(H.length,width),offset=H.length-n
 const small=W<540||h<235,head=test?Math.round(h*.145):0,edge=W*.175,right=W*.824,span=right-edge
 const x=i=>right-(n-1-i)*span/(width-1)
 const sample=(j,i)=>fast?f.tides[j*1024+i]:H[offset+i]?.[j]||0
 const bar=(x,y,w,d,color=silver)=>{g.fillStyle=color;g.fillRect(x,y,w,d)}
 const text=(label,x,y,sz,align,max,color=silver,weight=700)=>{
  g.font=weight+' '+sz+'px Grotesk, sans-serif'
  g.textAlign=align;g.fillStyle=color;g.fillText(label,x,y,max)
 }
 g.save()
 bar(0,0,W,h,blue)
 g.textBaseline='middle';g.lineJoin='round'
 if(test){
  const size=Math.min(.049*h,.032*W)
  text('Factory test',0,head*.5,size,'left',W*.28)
  text(test,W*.51,head*.5,size,'center',W*.43,yellow)
  text('Muted',W-1,head*.5,size,'right',W*.18)
  bar(0,head,W,1)
  h-=head
 }
 const pen=Math.max(1.4,Math.min(3,h*.008))
 // End-of-attack and end-of-release marks share the same time axis as
 // both waveform lanes. Keep them sparse at high oscillator rates.
 for(let j=0;j<2;j++){
  let last=-100
  for(let i=1;i<n;i++){
   if(sample(j,i)<=0||sample(j,i-1)>0||x(i)-last<Math.max(7,W*.012))continue
   last=x(i)
   for(let y=head+h*.421;y<head+h*.99;y+=10)bar(last,y,1,3,j?yellow:red)
  }
 }
 for(let j=0;j<4;j++){
  const top=head+h*boundaries[j],height=h*(boundaries[j+1]-boundaries[j]),mid=top+height*.5
  const latest=f?.tides?.[(j+1)*1024-1]??(n?sample(j,n-1):0)
  const gate=j<2,base=top+height*.837,dy=height*.674
  const pos=value=>base-dy*unit(j===3?.5+value/10:value/(j===2?8:5))
  if(j)bar(0,Math.round(top),W,1)
  if(!gate){
   const zero=pos(0)
   bar(edge,zero,span,1)
   for(let k=0;k<=16;k++){
    const x0=Math.round(edge+k*span/16),len=k%4===0?6:3
    bar(x0,zero-len/2,1,len)
   }
  }
  if(n){
   g.lineWidth=pen;g.strokeStyle=silver;g.beginPath()
   let prev=pos(sample(j,0))
   g.moveTo(x(0),prev)
   for(let i=1;i<n;i++){
    const y=pos(sample(j,i))
    if(gate&&prev!==y)g.lineTo(x(i),prev)
    g.lineTo(x(i),y);prev=y
   }
   g.stroke()
   const mark=Math.max(5,pen*3)
   bar(right-mark*.5,prev-mark*.5,mark,mark,yellow)
  }
  const sz=Math.min(W*.048,h*.078)
  text(test?benchNames[j]:title[j],0,mid-(small?0:height*.105),sz,'left',edge-9)
  if(!small)text(test?benchInfo[j]:subtitle[j],0,mid+height*.221,Math.min(h*.04,W*.018),'left',edge-8,silver,400)
  const label=gate?(latest>0?'5 V':'0 V'):latest.toFixed(small?1:2)+' V'
  text(label,W-1,mid,Math.min(h*.073,W*.043),'right',W-right-7,gate&&latest>0?yellow:silver)
 }
 g.restore()
}

// Trace the actual Uni and Bi jack voltages. The bipolar output stage inverts
// the Y code, so negative Bi points upwards in the original drawing.
function paintPlot(g,W,h,t,moves){
 const {x,y,pen,mode,pc,phase}=t,index=phase-1
 const side=Math.min(.58*W,.96*h),left=(W-side)/2,top=(h-side)/2
 const X=i=>left+x[i]*side/8,Y=i=>top+(.5+y[i]/10)*side
 const line=Math.max(1.25,side*.008),sz=Math.min(left*.206,h*.078)
 g.save()
 g.fillStyle=blue;g.fillRect(0,0,W,h)
 g.lineJoin='round';g.lineCap='round'
 for(let pass=moves?-1:1;pass<=1;pass+=2){
  g.strokeStyle=pass<0?red:silver;g.lineWidth=pass<0?line*.65:line
  g.beginPath()
  for(let i=0;i<pen.length;i++){
   if(pen[i]!==pass)continue
   const j=i?i-1:pen.length-1
   if(!pen[j])continue
   g.moveTo(X(j),Y(j));g.lineTo(X(i),Y(i))
  }
  g.stroke()
 }
 if(index>=0){
  const dot=Math.max(5,line*3)
  g.fillStyle=yellow;g.fillRect(X(index)-dot/2,Y(index)-dot/2,dot,dot)
 }
 g.textBaseline='middle'
 const field=(r,row,name,value)=>{
  g.textAlign=r?'right':'left';g.fillStyle=silver
  const u=r?W-1:1,v=(.12+row*.333)*h
  g.font='400 '+(sz*.82)+'px Grotesk,sans-serif';g.fillText(name,u,v,left-4)
  g.font='700 '+sz+'px Grotesk,sans-serif';g.fillText(value,u,v+sz*1.25,left-4)
 }
 field(0,0,'Plotter',moves?'All moves':'Strokes')
 field(0,1,'X · Uni',index>=0?x[index].toFixed(2)+' V':'Hold')
 field(0,2,'Y · Bi',index>=0?y[index].toFixed(2)+' V':'Hold')
 field(1,0,'Sample',phase+' / '+pen.length)
 field(1,1,'Instruction',pc+' / 204')
 field(1,2,'Monitor',mode===1?'Muted':'X / Y')
 g.restore()
}
