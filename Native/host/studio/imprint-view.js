// GPL-3.0-or-later. The contours read 32 score cells, 32 instrument readings and a live 512-sample scope.
const yellow='#f5ed59',red='#fe021e',silver='#e1e1e1'
const unit=x=>Math.min(1,Math.max(0,x))
function start(el){
 const w=el.clientWidth,h=el.clientHeight,d=Math.min(2.5,devicePixelRatio||1)
 if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
 const c=el.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h)
 return [c,w,h]
}
function mix(a,p){
 const i=Math.floor(p),v=p-i
 return a[i&31]*(1-v)+a[(i+1)&31]*v
}
export function plot(surface,score,s,focus){
 const [c,w,h]=start(surface)
 if(w<1||h<1)return
 const cx=s.x*w,cy=(1-s.y)*h
 if(s.complement&&s.history){
  drawAperture(c,w,h,s,cx,cy)
 }else if(s.resonator===12&&s.history){
  drawContacts(c,w,h,s,cx,cy)
 }else{
 const cols=Math.min(540,Math.ceil(w*.76)),lines=w<520?28:38
 const selected=Math.floor((1-s.y)*(lines-1)+.5),live=!!s.wave
 const mark=new Float32Array(lines*2)
 function path(l,lit){
  const q=l/(lines-1),v=mix(s.ink,q*31),a=mix(s.trace,q*31)
  const offset=(q-.5)*.55
  c.beginPath()
  for(let j=0;j<=cols;j++){
   const p=j/cols,x=p*w
   const r=p+.22*offset
   const fade=.6+.4*Math.sin(p*Math.PI)
   const f=(r-s.x)*(.87+.25*a)
   const m=mix(s.trace,11*r+q*2+s.serial*.065)
   const k=mix(s.ink,17*r-q*2)
   const shape=.082*Math.sin((r*2.9-q*.94)*Math.PI)+.055*Math.sin((r*(4.75+1.25*s.x)+1.7*q)*Math.PI)
   const fold=Math.exp(-18*f*f)*(.10+.105*s.y+.042*v)
   const band=.245+q*.59+fade*(shape-.19*(m-.49)-.07*k-fold+.058*Math.cos(14.1*f+q*4))
   const scope=live?s.wave[Math.round(p*511)]/(.032+s.peak):0
   const y=h*(band+scope*(lit?.083:.017)*Math.exp(-7*(q-1+s.y)**2))
   if(j===0)c.moveTo(x,y);else c.lineTo(x,y)
   if(j===Math.round(cols*(.055+.89*((q*.79+s.x*.17+.07*a)%1)))){mark[l*2]=x;mark[l*2+1]=y}
  }
  c.strokeStyle=lit?yellow:silver;c.lineWidth=lit?2.35:Math.min(1.55,w/600+.47);c.globalAlpha=lit?1:.62+.36*a;c.stroke()
 }
 for(let l=0;l<lines;l++)if(l!==selected)path(l,false)
 c.globalAlpha=1;c.fillStyle=red
 for(let i=0;i<lines;i++){
  if(!mark[i*2])continue
  const yy=mark[i*2+1],xx=mark[i*2],d=2.5+unit(s.ink[i&31])*5
  c.beginPath();c.moveTo(xx-2,yy+d);c.lineTo(xx-2+d*.32,yy-d);c.lineTo(xx+2+d*.32,yy-d);c.lineTo(xx+2,yy+d);c.fill()
 }
 path(selected,true)
 c.strokeStyle=yellow;c.lineWidth=1;c.globalAlpha=.53;c.setLineDash([2,4]);c.beginPath()
 c.moveTo(cx,0);c.lineTo(cx,h);c.moveTo(0,cy);c.lineTo(w,cy);c.stroke()
 c.setLineDash([]);c.globalAlpha=1;c.fillStyle=yellow
 c.beginPath();c.arc(cx,cy,s.press?10:6,0,2*Math.PI);c.fill()
 c.strokeStyle='#0048bd';c.lineWidth=2;c.stroke()
 }
 const [b,bw,bh]=start(score),d=bw/32
 for(let j=0;j<32;j++){
  const a=unit(s.trace[j]),m=Math.max(3,a*(bh-6)),x=j*d
  b.fillStyle=j===(focus??s.index)?red:s.held?yellow:silver
  b.fillRect(x,bh-m,d-Math.max(1,d*.12),m)
  if(j%8===0){b.fillStyle=yellow;b.fillRect(x,0,d-1,2)}
 }
}

// Each column is a measured one-ms window of physical jack voltage.
// The two envelopes face one another across the contact register.
function drawContacts(c,w,h,s,cx,cy){
 const m=s.history,n=500,dx=w/n,mid=h*.5
 const gap=Math.min(h*.13,Math.max(9,h*(.038+.09*s.params[0])))
 const extent=h*.46-gap
 const skew=Math.tan(8.7*Math.PI/180)
 const width=Math.max(1,1.04*dx)
 c.lineWidth=width
 for(let j=0;j<2;j++){
  c.strokeStyle=j?red:silver
  const sign=j?1:-1,base=mid+sign*gap
  c.beginPath()
  for(let k=0;k<n;k++){
   const a=m[3*((s.cursor+k)%n)+j]
   const len=1+extent*Math.tanh(Math.sqrt(a)*.92)
   const x=(k+.5)*dx
   c.moveTo(x,base)
   c.lineTo(x-sign*len*skew,base+sign*len)
  }
  c.stroke()
 }
 c.fillStyle=yellow
 for(let k=0;k<n;k++){
  const impact=m[3*((s.cursor+k)%n)+2]
  if(!impact)continue
  const x=(k+.5)*dx,r=(.17+.8*Math.sqrt(impact))*gap,d=skew*r,b=Math.max(.9,dx*.59)
  c.beginPath();c.moveTo(x+d-b,mid-r);c.lineTo(x+d+b,mid-r)
  c.lineTo(x-d+b,mid+r);c.lineTo(x-d-b,mid+r);c.fill()
 }
 c.strokeStyle=silver;c.lineWidth=1;c.globalAlpha=.74
 c.setLineDash([2,4]);c.beginPath()
 c.moveTo(cx,0);c.lineTo(cx,h);c.moveTo(0,cy);c.lineTo(w,cy);c.stroke()
 c.setLineDash([]);c.globalAlpha=1;c.fillStyle=silver
 c.beginPath();c.arc(cx,cy,s.press?10:6,0,2*Math.PI);c.fill()
 c.strokeStyle='#0048bd';c.lineWidth=2;c.stroke()
}

// Two sums. Each pair shares a zero line. Stroke heights are the actual
// gains from the circuit, not a reconstruction from the position of the pad.
function drawAperture(c,w,h,s,x,y){
 const a=s.history, columns=Math.min(250,Math.floor(w/3.6)), step=w/columns
 c.save()
 c.lineWidth=Math.max(1,step*.53)
 for(let j=0;j<columns;j++){
  const t=(j+.5)*step,k=4*((s.cursor+Math.floor(j*500/columns))%500)
  for(let pair=0;pair<2;pair++){
   const mid=h*(.25+.50*pair)
   for(let arm=0;arm<2;arm++){
    const size=h*.223*unit(a[k+pair*2+arm])
    c.strokeStyle=arm?red:silver
    c.beginPath();c.moveTo(t,mid+(arm?1:-1));c.lineTo(t,mid+(arm?1:-1)*(size+1));c.stroke()
   }
  }
 }
 // The yellow cursor belongs to the hand. The two traces keep moving if
 // the score is still changing the CV with the hand held motionless.
 c.strokeStyle=yellow;c.lineWidth=1.2
 c.setLineDash([2,4]);c.globalAlpha=.83
 c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.moveTo(0,y);c.lineTo(w,y);c.stroke()
 c.setLineDash([]);c.globalAlpha=1;c.fillStyle=yellow;c.strokeStyle='#0048bd';c.lineWidth=2
 c.beginPath();c.arc(x,y,s.press?11:7,0,2*Math.PI);c.fill();c.stroke();c.restore()
}
