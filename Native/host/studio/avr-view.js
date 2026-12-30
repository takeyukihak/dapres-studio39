import {planes} from './avr-trace.js'
const S='#e1e1e1',Y='#f5ed59',R='#fe021e',B='#0048bd'
const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
const num=n=>String(n).padStart(2,'0')
const names=['I','II','III','IV']
function paper(g,W,H){
 const small=W<510,u=clip(Math.min(H/16,W/36),10,19)
 function text(label,x,y,color=S,size=u,align='left',width=W){
  g.fillStyle=color;g.textAlign=align;g.textBaseline='middle'
  g.font='bold '+size+'px Grotesk, sans-serif'
  g.fillText(String(label),x,y,Math.max(1,width))
 }
 function bar(x,y,w,h,c=S,a=1){
  g.globalAlpha=a;g.fillStyle=c;g.fillRect(x,y,w,h);g.globalAlpha=1
 }
 function dot(x,y,r,c=S,a=1){
  g.globalAlpha=a;g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();g.globalAlpha=1
 }
 function path(begin,end,xy,c,width=1.5,a=1){
  g.strokeStyle=c;g.lineWidth=width;g.globalAlpha=a;g.beginPath()
  for(let i=begin;i<end;i++)g.lineTo(...xy(i))
  g.stroke();g.globalAlpha=1
 }
 return {text,bar,dot,path,u,W,H,small}
}
const stateReady=s=>s[25]>=0
const axis=(w,h)=>Math.min(w*.28,h*.86)
function mapPlot(g,d,p){
 const {text,bar,dot,u,W,H,small}=g
 const {state:s,map,history:h}=d
 const eu=!!s[26],side=axis(W,H),off=side+.018*W
 const row=H/3,step=(W-off)/32
 // The original firmware reads four adjacent drum nodes in a five-by-five map.
 if(!eu){
  const pad=.058*side,size=side-2*pad
  for(let j=0;j<5;j++){
   const v=pad+size*j/4
   bar(pad,v,size,1,S,.26);bar(v,pad,1,size,S,.26)
   for(let k=0;k<5;k++)dot(v,pad+k*size/4,small?1.5:2.5)
  }
  const x=pad+size*s[5]/256,y=pad+size*(1-s[6]/256)
  const dx=pad+size*p.v[0],dy=pad+size*(1-p.v[1])
  const cx=pad+Math.floor(s[5]/64)*size/4,cy=pad+size-(Math.floor(s[6]/64)+1)*size/4
  bar(cx,cy,size/4,size/4,Y,.2)
  bar(x,pad,1,size,Y);bar(pad,y,size,1,Y)
  dot(dx,dy,small?3:5,S)
  dot(x,y,small?5:8,R);dot(x,y,small?2:3,Y)
  const v=side+u*.7
  text('X '+s[5]+'   Y '+s[6],0,v,Y,u,'left',side)
  if(v+u*1.35<H-u*.45)text((s[31]===1?'Ext ':s[31]===2?'Key ':'Int ')+[4,8,24][s[28]]+' PPQN',0,v+u*1.35,s[29]?Y:S,u,'left',side)
 }else{
  for(let j=0;j<3;j++){
   const n=s[14+j],cy=(j+.5)*row,cx=side*.43
   const radius=Math.min(row*.39,side*.36)
   for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n-Math.PI/2,x=cx+radius*Math.cos(a),y=cy+radius*Math.sin(a)
    const hit=map[32*j+i]>0,current=stateReady(s)&&i===s[11+j]
    dot(x,y,current?u*.45:Math.min(u*.32,2.3*radius/n),current?R:hit?Y:S,hit||current?1:.38)
    if(current&&hit)dot(x,y,u*.18,Y)
   }
   text(n,cx,cy,S,Math.min(radius*.88,u*1.55),'center',radius*1.4)
  }
 }
 for(let j=0;j<3;j++){
  const y=j*row,top=y+.27*row,bottom=y+.8*row,sz=bottom-top
  const len=eu?s[14+j]:32,cur=!stateReady(s)||eu&&s[11+j]>=len?-1:eu?s[11+j]:s[2],fill=s[8+j]/255
  const pct=Math.round(fill*100)
  const cw=eu?(W-off)/len:step
  const label=['Kick','Snare','Hat'][j]
  text(label+'   '+pct+'%',off,y+row*.125,S,u)
  const auxName=s[27]?[(eu?'Any reset':'Common'),'Clock',eu?'All reset':'Reset'][j]:eu?'Reset':'Accent'
  const auxHigh=d.levels[j+3]>0,xAux=off+(W-off)*.5
  text(auxName,xAux,y+row*.125,auxHigh?Y:S,u*.9,'center',(W-off)*.26)
  if(auxHigh)bar(xAux-.09*(W-off),y+.215*row,.18*(W-off),2,Y)
  const stepText=cur<0?'–':num(1+cur)
  text(eu?stepText+' / '+num(len):'Step '+stepText,W-1,y+row*.125,Y,u,'right')
  for(let i=0;i<len;i++){
   const n=j*32+i,x=off+i*cw,val=map[n]/255,hot=i===cur
   const w=Math.max(1,cw-.14*Math.min(22,cw)),m=eu?null:h[i]-1
   const fired=m!==null&&m>=0&&!!(m&(1<<j))
   const aux=m!==null&&m>=0&&!!(m&(1<<(j+3)))
   if(hot)bar(x,top,w,sz+.16*row,R)
   bar(x,bottom-sz,w,sz,S,.09)
   const on=eu?val>0:map[n]>(255-s[8+j])
   bar(x,bottom-sz*val,w,Math.max(1.5,sz*val),hot?Y:S,on?1:.29)
   if(!eu){
    if(fired)bar(x,bottom-sz*h[32+n]/255-1,w,2,Y)
    if(m>=0)bar(x,bottom+3,w,Math.max(2,row*.055),fired?Y:S,fired?1:.14)
    if(aux&&!s[27])bar(x,bottom+3+.077*row,w,Math.max(1,row*.022),S)
   }
  }
  if(!eu){
   const level=top+fill*sz
   bar(off,level-1,W-off,1.7,Y)
   bar(off-3,level-3.5,6,7,Y)
  }
 }
}
function decisions(g,d,p){
 const {text,bar,dot,path,u,W,H,small}=g
 const {state:s,history:h}=d
 const half=H/2
 for(let j=0;j<2;j++){
  const count=s[16+j],n=Math.min(32,count),base=j*160
  const at=i=>base+((count-n+i)%32)*5
  const choice=i=>h[at(i)+2],cut=i=>h[at(i)+1]/65535,draw=i=>h[at(i)]/65535
  const y=j*half,top=y+.25*half,span=half*.47,cell=W/32
  const pos=i=>(32-n+i+.5)*cell
  const current=n?choice(n-1):0
  const direct=s[18+j]?'Toggle':'Direct'
  const tag=names[j]+'    '+direct+(s[20+j]?'   Latch':'')
  const fmt=v=>Math.round(v*100)+'%'
  text(tag,0,y+half*.095,S,u,'left',W*.32)
  text((small?'Cut ':'Threshold  ')+fmt(s[j*8+5]/65535),W*.34,y+half*.095,Y,u,'left',W*.32)
  text((n?'Draw '+fmt(draw(n-1))+'   /   '+(current?'B':'A'):'No trigger'),W-1,y+half*.095,S,u,'right',W*.34)
  for(let i=0;i<5;i++)bar(i*(W-1)/4,top,1,span,S,.26)
  for(let i=0;i<3;i++)bar(0,top+i*span/2,W,1,S,.24)
  const offset=32-n
  if(offset)bar(0,top+(1-s[j*8+5]/65535)*span,cell*offset,1.5,Y,.65)
  for(let i=0;i<n;i++){
   const x=pos(i),v=top+(1-draw(i))*span,c=top+(1-cut(i))*span
   bar(x-cell*.5,top,cell,Math.max(0,c-top),S,.085)
   bar(x-cell*.5,c-1,cell,2,Y)
   if(i+1<n){
    const next=top+(1-cut(i+1))*span
    bar(x+cell*.5-1,Math.min(c,next),1.5,Math.abs(next-c),Y)
   }
   dot(x,v,Math.min(u*.4,cell*.28),i===n-1?R:S)
   bar(x-cell*.38,y+half*(choice(i)?.885:.786),cell*.76,.072*half,i===n-1?R:choice(i)?S:Y)
  }
  if(n>1)path(0,n,i=>[pos(i),top+(1-draw(i))*span],S,1,.4)
  // The instantaneous knob marker is distinct from the threshold at each draw.
  const marker=W*clip(p.v[j]);bar(0,y+half*.177,W,1,S,.4)
  bar(clip(marker-3,0,W-6),y+half*.143,6,.073*half,R)
 }
}
function voices(g,d,p){
 const {text,bar,dot,path,u,W,H,small}=g
 const {levels,state:s,jacks,motion}=d
 const side=small?W*.25:Math.min(W*.23,u*12),span=W-side,row=H/5
 for(let j=0;j<=4;j++){
  const y=j*row,h=y+.5*row,a=8*j,mix=j===4
  const cross=(j===1||j===2)&&d.history[j-1]
  const rate=mix?'Mix':names[j]+'    '+s[a+1].toFixed(small?0:1)+' Hz'
  const sub=mix?(levels[5]>=0?Math.round(levels[5]*100)+'%   Staircase':'Dry sum'):
   p?.extras?.[j===3?13:4*j+3]===5?'Step '+(s[a+7]+1)+' / '+p.extras[20+9*j]+' · MIDI '+s[a].toFixed(1):
   cross?'I XOR '+names[j]+(j===1&&levels[7]?' · Sync':''):!s[a+4]?'Gate closed':j===3?['Triangle','NES triangle','Noise','NES long','NES short','Sine'][levels[6]]:
   Math.round(100*s[a+3])+'%  high'+(j===1&&levels[7]?' · Sync':'')
  bar(0,y,W,1,S,.23)
  text(rate,0,y+row*.32,mix?Y:S,u,'left',side-6)
  text(sub,0,y+row*.68,S,u*.87,'left',side-6)
  bar(side,h,span,1,S,.26)
  for(let k=0;k<9;k++)bar(side+k*(span-1)/8,y+row*.07,1,row*.86,S,.17)
  if(j===1&&levels[7])for(let i=0;i<1024;i++)if(motion[i])bar(side+i*span/1024,y,2,row,R)
  const scale=mix?Math.max(1,levels[j]):Math.max(5,levels[j])
  const amp=i=>jacks[j*1024+i]/scale
  path(0,1024,i=>[side+i*(span-1)/1023,h-amp(i)*row*.38],S,mix?1:1.45,mix?.5:1)
  if(mix){
   path(0,1024,i=>[side+i*(span-1)/1023,h-clip(d.shape[i]/scale,-1,1)*row*.38],Y,1.45)
  }else{
   const x=side+clip(s[a+2])*(span-1)
   bar(side,y+row*.9,span,1,S,.24);dot(x,y+row*.9,u*.23,Y)
  }
 }
}
export class AvrView{
 constructor(id){this.id=id}
 add(f){if(f.avr)this.data=f.avr}
 paint(ctx,W,H,p){
  if(!this.data)return
  const g=paper(ctx,W,H)
  if(this.id==='grids')mapPlot(g,this.data,p)
  else if(this.id==='branches')decisions(g,this.data,p)
  else voices(g,this.data,p)
 }
 print(){
  const all=Object.values(this.data),a=new Float32Array(all.reduce((s,x)=>s+x.length,0))
  let i=0
  for(const x of all){a.set(x,i);i+=x.length}
  return a
 }
 restore(a){this.data=planes(this.id,a);return {avr:this.data}}
 touch(p,x,y,W,H,first){
  if(first)this.lane=this.id==='grids'?(x*W<axis(W,H)?-1:Math.min(2,Math.floor(y*3))):Math.min(this.id==='edges'?4:1,Math.floor(y*(this.id==='edges'?5:2)))
  const j=this.lane
  if(this.id==='grids'){
   const w=axis(W,H)
   if(j<0){
    if(p.mode){
     if(first)this.circle=clip(Math.floor(y*3),0,2)
     const lane=this.circle
     if(!p.extras[4])for(let i=0;i<3;i++)p.extras[5+i]=1+(Math.floor(255*clip(p.v[[0,1,3][i]]))>>3)
     p.extras[4]=1;p.extras[5+lane]=1+Math.round(31*clip(x*W/w))
    }else{p.v[0]=clip((x*W/w-.058)/.884);p.v[1]=1-clip((y*H/w-.058)/.884)}
   }else{
    if(!p.extras[0])for(let k=1;k<=3;k++)p.extras[k]=p.v[2]
    p.extras[0]=1;p.extras[j+1]=clip((y*3-j-.27)/.53)
   }
  }else if(this.id==='branches')p.v[j]=clip(x)
  else if(j<4)p.v[j]=clip(1-(y*5-j))
  else if(!p.original)p.v[4]=clip(x)
 }
}
