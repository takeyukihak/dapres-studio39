// D’APRÈS / Elements. All curves and bars use DSP measurements from one
// packet. The scene is also serializable for the silent Studio preview.
import {cvJacks,cvTicks,acquisitionHz} from './elements-adc.js'
const scanLabels=['V/oct','FM','Strength','Bow','Flow','Blow','Mallet','Strike','Damp','Geo','Pos','Bright','Space']
const silver='#e1e1e1',lemon='#f5ed59',red='#fe021e'
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const hz=f=>f>=10000?(f/1000).toFixed(1)+' kHz':f.toFixed(f<1000?1:0)+' Hz'
const db=x=>x>.0001?Math.round(20*Math.log10(x))+' dB':'<-80 dB'
const fields=[['jacks',4096],['raw',3072],['state',44*48],['modes',256],['detail',640]]
const length=1+fields.reduce((n,[,size])=>n+size,0)
function peak(a,k,n=1024){
 let x=0
 for(let j=k;j<k+n;j++)x=Math.max(x,Math.abs(a[j]))
 return x
}
export class ElementsView{
 add(f){if(f.element)this.data=f.element}
 print(){
  const t=this.data,d=new Float32Array(length+(t?.play?16:0))
  if(!t)return d
  d[0]=t.phase
  let k=1
  for(const [key,n] of fields){if(t[key])d.set(t[key],k);k+=n}
  if(t.play)d.set(t.play,k)
  return d
 }
 restore(d){
  if(d.length<length)return {}
  this.data={phase:d[0]}
  let k=1
  for(const [key,n] of fields){this.data[key]=d.slice(k,k+n);k+=n}
  if(d.length===length+16)this.data.play=d.slice(k,k+16)
  return {element:this.data}
 }
 paint(g,W,H,p){
  const t=this.data
  if(!t||W<100||H<80)return
  const k=Math.floor((t.phase+1023)/24)*48,s=t.state,m=t.modes
  const phone=W<540,u=clamp(Math.min(W/29,H/16),10,19)
  const model=s[k+15],n=s[k+23]|0,on=s[k]>0,bypass=!!s[k+41],hold=!!s[k+40]
  const scan=s[k+42]>=3&&!!t.play?.[0]
  const y0=u*1.83,divider=Math.floor(H*(scan?.54:.61)),line=(H-divider)/(scan?4:3)
  const text=(str,x,y,col=silver,scale=1,align='left',width=W)=>{
   g.fillStyle=col;g.textBaseline='middle';g.textAlign=align
   g.font='bold '+(u*scale)+'px Grotesk, sans-serif'
   g.fillText(String(str),x,y,Math.max(1,width))
  }
  const rect=(x,y,w,h,col=silver,alpha=1)=>{
   g.globalAlpha=alpha;g.fillStyle=col;g.fillRect(x,y,w,h);g.globalAlpha=1
  }
  const dot=(x,y,r,col)=>{
   g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=col;g.fill()
  }
  function scope(a,start,len,x,y,w,h,gain,col,width=phone?1.15:1.55){
   g.beginPath();g.strokeStyle=col;g.lineWidth=width
   for(let i=0;i<len;i++){
    const px=x+i*w/(len-1),py=y-h*.46*clamp(a[start+i]*gain,-1,1)
    if(i)g.lineTo(px,py);else g.moveTo(px,py)
   }
   g.stroke()
  }
  g.save()
  const title=bypass?'Bypass':model===0?'Modal  /  '+n:model===1?'String':model===2?'Strings  /  5':'Ominous  /  FM'
  const fundamental=n?m[0]:440*2**((s[k+3]-69)/12)
  const status=bypass?'Direct':hold?'Freeze':on?'Gate':'Release'
  text(title,0,.76*u,silver,1.15,'left',W*.33)
  const readout=bypass?'Stereo':model===1?Math.round(m[2])+' samples':model===2?'Chord '+String(s[k+24]+1).padStart(2,'0'):model>2?'Index '+s[k+46].toFixed(2)+' / '+s[k+47].toFixed(2):hz(fundamental)
  text(readout,W*.47,.76*u,lemon,1.08,'center',W*.26)
  const indicator=W-u*(status==='Gate'?3.3:4.6)
  dot(indicator,.76*u,.29*u,hold?lemon:on?red:silver)
  text(status,W,.76*u,silver,1,'right',W-indicator-.55*u)
  if(!phone){
   const gain=clamp(s[k+16])
   text('Strength',W*.633,.76*u,silver,.9,'left',W*.105)
   rect(W*.745,.56*u,W*.07,.39*u,silver,.25)
   rect(W*.745,.56*u,W*.07*gain,.39*u,lemon)
  }
  rect(0,1.53*u,W,1,silver,.38)
  if(bypass){
   for(let j=0;j<2;j++){
    const y=y0+(divider-y0)*(j+.5)/2
    const x=5.25*u
    text(j?'Strike in':'Blow in',0,y)
    rect(x,y,W-x,1,silver,.4)
    scope(t.jacks,2048+j*1024,1024,x,y,W-x,(divider-y0)*.48,1,j?lemon:silver)
   }
  }else if(model===0){
   // Position is square-root in Hz. Compare the measured energy of an
   // SVF to the state of its parallel bowed filter on the same dB scale.
   const l=2.9*u,r=W-.45*u,w=r-l,base=divider-1.6*u,top=y0+.7*u
   let maxLevel=0
   for(let i=0;i<n;i++)maxLevel=Math.max(maxLevel,m[i*4+1],m[i*4+3])
   const roof=maxLevel>1?Math.ceil(20*Math.log10(maxLevel)/12)*12:0
   const y=a=>base-clamp((20*Math.log10(Math.max(1e-4,a))+60-roof)/60)*(base-top)
   const x=f=>l+Math.sqrt(clamp(f/16000))*w
   for(let i=0;i<3;i++){
    const py=top+i*(base-top)/2
    text((roof-i*30)+(i===0?' dB':''),l-.42*u,py,silver,.82,'right',l-.42*u)
    rect(l,py,w,1,silver,i===2?.61:.19)
   }
   for(let i=0;i<=4;i++){
    const px=x(i*i*1000)
    rect(px,top,1,base-top,silver,.22)
    text(['0','1k','4k','9k','16k Hz'][i],px,base+.87*u,silver,.87,i===4?'right':i?'center':'left')
   }
   const bar=clamp(w/Math.max(80,n*4),1.3,5)
   for(let i=0;i<n;i++){
    const px=x(m[4*i]),py=y(m[4*i+1]),by=y(m[4*i+3])
    rect(px-bar*.5,py,bar,Math.max(1,base-py),silver,.88)
    if(py<base-1)rect(px-bar*.61,py-1.15,bar*1.22,2.3,lemon)
    if(by<base-1)dot(px,by,clamp(bar*.88,1.5,3.4),red)
   }
  }else{
   // Each acoustic row is one period of live delay memory. An Ominous
   // row contains all 128 samples that entered its oversampled FIR.
   const fm=model>=3,rows=fm?2:model===1?1:5,step=(divider-y0)/rows
   const left=(phone?6.3:7.2)*u,right=W-(phone?5.7:7.7)*u
   for(let i=0;i<rows;i++){
    const y=y0+(i+.5)*step,x=4*i,col=i%2?silver:lemon
    const peakValue=peak(t.detail,128*i,128)
    const gain=fm?.8:Math.min(24,.92/Math.max(.001,peakValue))
    rect(left,y,right-left,1,silver,.29)
    for(let j=0;j<=4;j++)rect(left+j*(right-left)/4,y-.15*step,1,.3*step,silver,.2)
    scope(t.detail,128*i,128,left,y,right-left,step*.92,gain,col)
    dot(left,y,Math.min(2.5,step*.09),col)
    text(hz(m[x]),0,y,col,.93,'left',left-.6*u)
    if(fm){
     text((phone?'Mod ':'Modulator '),W,y-.66*u,silver,.82,'right',W-right-.6*u)
     text(hz(m[x+2]),W,y+.57*u,col,.94,'right',W-right-.6*u)
    }else text(db(peakValue),W,y,col,.89,'right',W-right-.6*u)
   }
  }
  // The raw exciter, resonator and codec taps share one 1024-frame clock.
  const lo=(phone?4.65:6.3)*u,hi=W-(phone?4.7:5.15)*u
  // Width follows the configured sample window. Height follows the
  // actual input ADC code used by the last CvScaler call in the packet.
  if(scan){
   const end=cvTicks[15],scale=(hi-lo)/end,y=divider+.5*line
   const names=144*scale>2.05*u&&line>1.5*u
   const bottom=divider+line-(names?u:2),roof=divider+3
   rect(0,divider,W,1,silver,.42)
   text('CV ADC',0,y,silver,.9,'left',lo-.6*u)
   text(Math.round(end*1e6/acquisitionHz)+' µs',W,y,lemon,.88,'right',W-hi-.5*u)
   for(let j=0;j<13;j++){
    const width=(j<3?480:144)*scale,x=lo+cvTicks[cvJacks[j]]*scale-width
    const code=t.play[j+1]>>4,h=Math.max(1,clamp(code/4095)*(bottom-roof))
    rect(x,roof,width-1,bottom-roof,silver,.15)
    rect(x,bottom-h,width-1,h,code===4095||!code?red:j<3?lemon:silver)
    if(names)text(scanLabels[j],x+width*.5,bottom+.47*u,silver,.72,'center',width-2)
   }
  }
  const split=divider+(scan?line:0)
  for(let i=0;i<3;i++){
   const y=split+line*(i+.5),stereo=i===2||bypass,a=stereo?t.jacks:t.raw
   const ch=i===2?0:i*1024
   const col=i===0?silver:lemon
   rect(0,split+i*line,W,1,silver,i?.18:.42)
   const level=i===2?Math.max(peak(a,0),peak(a,1024)):peak(a,ch)
   const gain=Math.min(16,.92/Math.max(.001,level))
   const name=bypass?['Out L','Out R','L / R'][i]:i===0?(phone?'Source':'Excitation'):i===1?(phone?'Body':'Centre'):'L / R'
   text(name,0,y,col,.9,'left',lo-.6*u)
   text(db(level),W,y,col,.88,'right',W-hi-.5*u)
   rect(lo,y,hi-lo,1,silver,.28)
   if(i===2)scope(a,1024,1024,lo,y,hi-lo,line*.93,gain,silver)
   scope(a,ch,1024,lo,y,hi-lo,line*.93,gain,col)
  }
  g.restore()
 }
}
