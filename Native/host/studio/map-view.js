// Seven lanes from the same output sample clock. Widths always encode time.
const silver='#e1e1e1',red='#fe021e',yellow='#f5ed59',blue='#0048bd'
export const gatesFraction=.33
export function mapLane(y){
 y=Math.max(0,Math.min(.999999,y))
 return y<gatesFraction?{trigger:1+Math.floor(3*y/gatesFraction)}:{channel:Math.floor(4*(y-gatesFraction)/(1-gatesFraction))}
}
export function paintMap(g,W,h,f,e,gates,paired=0){
 const loop=f.loop||6,now=f.sample??e.at(-1)?.[0]??0,step=f.period||13000,focus=f.channel??1
 const span=paired?192000:Math.max(1,step*(W<550?16:32)),from=paired?now-span:Math.max(0,now-span)
 const small=Math.max(10,Math.min(15,Math.round(Math.min(W*.032,paired*.043))))
 const space=paired?3*small:W>570?108:W>365?78:35,right=paired?Math.round(Math.max(38,Math.min(170,W*.125))):6,grid=W-space-right
 const x=t=>space+(t-from)*grid/span
 const tH=h*gatesFraction/3,uH=(h-3*tH)/4
 const rect=(x,y,w,t,k=silver)=>{g.fillStyle=k;g.fillRect(x,y,w,t)}
 function text(v,xx,y,size,col=silver,bold=true){
  g.font=(bold?'bold ':'')+size+'px Grotesk, sans-serif';g.fillStyle=col;g.fillText(v,xx,y)
 }
 const cols=!paired&&W<550?8:16
 for(let i=0;i<=cols;i++){
  const xx=space+i*grid/cols
  rect(xx,0,1,h,i%4?'#ffffff28':'#ffffff50');rect(xx,0,1,4);rect(xx,h-4,1,4)
 }
 for(let j=0;j<3;j++){
  const y=tH*(j+.5),bit=1<<j,lit=(f.gateBits&bit)!==0
  const selected=f.trigger===j+1,col=selected?yellow:silver
  const size=Math.max(11,Math.min(18,tH*.71))
  text('T'+(j+1),0,y+size*.34,size,col)
  if(paired){
   const xx=W-right+7
   rect(xx,y-3,6,6,lit?red:'#ffffff62')
   if(right>67)text(lit?'High':'Low',xx+14,y+4,12,col,false)
  }else if(space>=78){
   rect(34,y-3,6,6,lit?red:'#ffffff62')
   if(space>78)text(lit?'High':'Low',50,y+4,12,col,false)
  }
  rect(space,y,grid,1,'#ffffff38')
  for(let k=0;k<gates.length;k++){
   const row=gates[k],end=gates[k+1]?.[0]??now
   if(end<=from||!(row[1]&bit)||row[0]>now)continue
   const xx=x(Math.max(from,row[0])),w=x(Math.min(now,end))-xx
   rect(xx,y-.27*tH,Math.max(1.5,w),.54*tH,col)
   if(w>6)rect(xx,y-.27*tH,2,.54*tH,red)
  }
 }
 for(let j=0;j<4;j++){
  const top=tH*3+j*uH,mid=top+uH/2,col=focus===j?yellow:silver
  const range=j===3?(f.yrange??2):(f.range||0),max=range?5:2,min=range===2?-5:0
  const V=f.volts?.[j]??e.at(-1)?.[j+2]??0
  rect(0,top,W,j?1:1.5,j?'#ffffff55':silver)
  const size=Math.max(12,Math.min(!paired&&space===78?17:!paired?21:23,uH*.53))
  text(['X1','X2','X3','Y'][j],0,mid+size*.35,size,col)
  if(paired)text(V.toFixed(right<54?1:2)+(right>74?' V':''),W-right+6,mid+4,right>84?15:right>58?13:11,col,false)
  else if(space>=78)text(V.toFixed(2)+(space>78?' V':''),space>78?39:32,mid+4,space>78?15:12,col,false)
  const rows=e.filter(v=>v[1]&(1<<j))
  let cursor=0
  for(let k=0;k<rows.length;k++){
   const row=rows[k],next=rows[k+1]?.[0]??now
   if(next<from||row[0]>now)continue
   const xx=x(Math.max(from,row[0])),end=x(next),yy=top+uH*(.84-.67*Math.max(0,Math.min(1,(row[j+2]-min)/(max-min))))
   const color=k===rows.length-1?red:col
   if(row[6]&(1<<j)){rect(xx,mid,4,4,red);cursor=0;continue}
   if(cursor)rect(xx,Math.min(cursor,yy),1,Math.abs(cursor-yy),col)
   if(row[7]&(1<<j))rect(xx,yy-6,4,12,red)
   rect(xx,yy-1.25,Math.max(2.5,end-xx-1),uH<32?2.5:3.5,color)
   rect(xx-1,yy-3.5,4,7,color)
   if(uH>32&&k>=loop&&Math.abs(row[j+2]-rows[k-loop][j+2])<1e-5){
    g.beginPath();g.arc(xx+3,top+5,2.25,0,Math.PI*2);g.fillStyle=col;g.fill()
   }
   cursor=yy
  }
 }
 rect(x(now)-1,0,3,h,red)
}
