import {controlChart} from './blades-curve-view.js'
// Spectra of the actual voltage at every socket, before the monitor stage.
// Pair two real channels per FFT. Zero-padding only interpolates the display.
const N=2048,window=new Float64Array(1024),reverse=new Uint16Array(N)
const cs=new Float64Array(1024),sn=new Float64Array(1024)
const real=new Float64Array(N),imag=new Float64Array(N)
const levels=Array.from({length:4},()=>new Float64Array(1025))
const silver='#e1e1e1',yellow='#f5ed59',red='#fe021e'
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
for(let i=0;i<N;i++){
 reverse[i]=(reverse[i>>1]>>1)|((i&1)<<10)
 if(i<1024){
  const a=Math.PI*i/1024
  window[i]=.5-.5*Math.cos(2*a)
  cs[i]=Math.cos(a);sn[i]=-Math.sin(a)
 }
}
function transform(jacks,start,n){
 real.fill(0);imag.fill(0)
 const offset=start*1024
 for(let k=0;k<1024;k++){
  const i=reverse[k]
  real[i]=jacks[offset+k]*window[k]
  if(start+1<n)imag[i]=jacks[offset+1024+k]*window[k]
 }
 for(let size=2;size<=N;size*=2){
  const half=size/2,stride=N/size
  for(let k=0;k<N;k+=size){
   for(let i=k,t=0;i<k+half;i++,t+=stride){
    const j=i+half,x=cs[t]*real[j]-sn[t]*imag[j],y=cs[t]*imag[j]+sn[t]*real[j]
    real[j]=real[i]-x;imag[j]=imag[i]-y
    real[i]+=x;imag[i]+=y
   }
  }
 }
 for(let i=1;i<=1024;i++){
  const a=real[i],b=imag[i],c=real[N-i],d=imag[N-i]
  levels[start][i]=((a+c)**2+(b-d)**2)/262144
  levels[start+1][i]=((a-c)**2+(b+d)**2)/262144
 }
}
const freqText=hz=>hz>=10000?(hz/1000).toFixed(1)+' kHz':Math.round(hz)+' Hz'
export function paintFilters(g,W,h,H,f,p){
 const blades=p.id==='blades',legacy=!blades&&p.mode===2
 const labels=blades?['Main','I','II']:legacy?['LP VCA','BP2','LP2','LP4']:['LP VCA','BP','HP']
 const n=labels.length
 const now=H[H.length-1]||f.stats?.subarray(120)||[]
 let peak=0
 if(f.a&&f.b)for(let k=0;k<f.a.length;k++)peak=Math.max(peak,Math.abs(f.a[k]),Math.abs(f.b[k]))
 if(!W||!h)return peak
 if(p.extras?.[12]===1){controlChart(g,W,h,p,now,f);return peak}
 const hasData=f.jack?.length>=n*1024
 if(hasData)for(let j=0;j<n;j+=2)transform(f.jack,j,n)
 g.save()
 const compact=W<550,sm=clamp(Math.floor(Math.min(h*.047,W*.033)),10,16)
 const big=clamp(Math.floor(Math.min(h*.137,W*.064)),18,58)
 const left=Math.ceil(sm*4.5),right=W-sm*1.1,plot=right-left
 const top=big+sm*1.6,base=h-sm*1.8,rh=(base-top)/n
 const x=freq=>left+plot*clamp(Math.log2(freq/46.875)/9,0,1)
 const rect=(a,b,w,d,color=silver)=>{g.fillStyle=color;g.fillRect(a,b,w,d)}
 const text=(s,a,b,size,color=silver,align='left',weight=700)=>{
  g.fillStyle=color;g.textAlign=align;g.textBaseline='middle'
  g.font=weight+' '+size+'px Grotesk, sans-serif';g.fillText(s,a,b)
 }
 const cy=top*.41
 if(blades){
  text('I',0,cy,sm)
  text(freqText(now[0]),sm,cy,big,yellow)
  text('II',W,cy,sm,silver,'right')
  text(freqText(now[1]),W-sm*1.15,cy,big,yellow,'right')
  const t=now[2]??.5
  const route=t===0?'Single':t===1?'Series':t===.5?'Parallel':'Mix '+Math.round(t*100)+'%'
  text(route,W/2,cy-sm*.24,sm,silver,'center')
  const line=Math.min(W*.18,180)
  rect((W-line)/2,cy+sm*.65,line,1)
  rect((W-line)/2+t*line-2,cy+sm*.4,4,sm*.57,red)
 }else{
  text(freqText(now[0]),0,cy,big,yellow)
  const blend=clamp(now[3]||0,0,1)
  const label=blend===0?'2-pole':blend===1?'4-pole':'4-pole   '+Math.round(blend*100)+'%'
  text((legacy?'Original':'2020')+'   /   '+label,W,cy-sm*.26,sm,silver,'right')
  const len=Math.min(W*.29,210)
  rect(W-len,cy+sm*.62,len,1)
  rect(W-len+(len-4)*blend,cy+sm*.38,4,sm*.57,red)
 }

 // Shared log-frequency ruler, shared voltage scale. One column retains
 // the strongest bin in its band, so a narrow resonant peak remains visible.
 for(let j=0;j<=9;j++){
  const a=Math.round(left+plot*j/9)
  g.globalAlpha=.22;rect(a,top,1,base-top);g.globalAlpha=1
  const label=['47','94','188','375','750','1.5k','3k','6k','12k','24k'][j]
  if(!compact||j%2===0&&j!==8||j===9)text(label,a,base+sm,sm,silver,'center',400)
 }
 const columns=Math.floor(plot/Math.max(3,Math.round(plot/165))),dx=plot/columns
 for(let j=0;j<n;j++){
  const y=top+j*rh,bottom=Math.round(y+rh-1)
  const l=f.mon?.[0]===j,r=f.mon?.[1]===j,active=l||r
  text(labels[j],0,y+rh*(active?.37:.5),sm,active?yellow:silver)
  if(active)text(l&&r?'L + R':l?'L':'R',0,y+rh*.68,sm,yellow,'left',400)
  g.globalAlpha=.42;rect(left,bottom,plot,1);g.globalAlpha=1
  if(hasData){
   const row=levels[j]
   let best=-1,topPower=0,bestHeight=0
   for(let k=0;k<columns;k++){
    const lo=2**(1+9*k/columns),hi=2**(1+9*(k+1)/columns)
    const index=Math.floor(lo)
    let power=row[index]+(row[index+1]-row[index])*(lo-index)
    for(let q=index+1;q<=hi&&q<=1024;q++)power=Math.max(power,row[q])
    if(power<=1e-7)continue
    const d=Math.max(1,Math.round((rh-6)*clamp((70+10*Math.log10(power))/90,0,1)))
    const a=Math.round(left+k*dx)
    rect(a,bottom-d,Math.max(1,Math.round(left+(k+1)*dx)-a-1),d)
    if(power>topPower){best=a;topPower=power;bestHeight=d}
   }
   if(best>=0)rect(best,bottom-bestHeight,Math.max(2,Math.round(dx)-1),bestHeight,yellow)
  }
  const cutoff=blades&&j===2?now[1]:now[0]
  const mark=(freq,index)=>{
   if(!(freq>0))return
   const a=Math.round(x(freq)),w=compact?2:3
   rect(a-1,Math.round(y)+3,w,bottom-Math.round(y)-3,red)
   if(index)rect(a-(index===1?4:0),Math.round(y)+3,5,4,red)
  }
  mark(cutoff,blades?j===2?2:1:0)
  if(blades&&j===0)mark(now[1],2)
 }
 g.restore()
 return peak
}
