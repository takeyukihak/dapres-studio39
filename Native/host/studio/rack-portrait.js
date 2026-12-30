// Two virtual probes, before monitor selection and output volume.
// Probing a normalled socket must not change the jack detect circuit.
const block=48
export const span=block*48
const cap=span*32
export class PortraitCapture{
 constructor({x,y,token}){
  this.x=x;this.y=y
  this.packet={token,count:0,end:0,x:new Float64Array(span),y:new Float64Array(span)}
 }
 read(graph,probe,a,k){
  const s=graph.nodes.get(probe.key)
  if(!s||s.id!==probe.id)return false
  if(probe.bus){
   const b=graph.rows?.get(probe.key)?.ports.get(probe.port)?.bus
   if(!b)return false
   a.set(b,k)
  }else{
   if(!/^\d+$/.test(probe.port))return false
   const ch=+probe.port
   for(let i=0;i<block;i++)a[k+i]=graph.read(probe.key,ch,i)
  }
  return true
 }
 append(graph,b,end){
  const p=this.packet
  if(!b||end!==p.end+block)p.count=0
  if(this.read(graph,this.x,p.x,p.count)&&this.read(graph,this.y,p.y,p.count)){
   p.count+=block;p.end=end
  }else p.count=0
 }
}
const clamp=(x,l,r)=>Math.max(l,Math.min(r,x))
export class PortraitHistory{
 constructor(){
  this.x=new Float64Array(cap)
  this.y=new Float64Array(cap)
  this.reset()
 }
 reset(){this.start=this.end=0}
 add(p){
  const {end,count,x,y}=p
  if(!Number.isSafeInteger(end)||!Number.isSafeInteger(count)||count<1||count>span||count>end||!(x?.length>=count)||!(y?.length>=count))return false
  for(let i=0;i<count;i++)if(!Number.isFinite(x[i])||!Number.isFinite(y[i]))return false
  if(!this.end||this.end!==end-count)this.start=end-count
  this.end=end
  this.start=Math.max(this.start,end-cap)
  for(let i=0,k=end-count;i<count;i++,k++){
   this.x[k%cap]=x[i];this.y[k%cap]=y[i]
  }
  return true
 }
 // Positive lag means the Y probe is read later. Never wrap across the
 // end of the measured take. Positions refer to X on the render clock.
 view(length,lag,position=null,mode='free',threshold=0){
  const a=this.start+Math.max(0,-lag),b=this.end-Math.max(0,lag)
  if(b<=a)return null
  const n=Math.min(length,b-a),pre=Math.floor(n/4)
  let pos=b-1,lo=b-n,locked=false
  if(position!==null){
   pos=clamp(position,a,b-1)
   lo=clamp(pos-pre,a,b-n)
  }else if(mode!=='free'){
   // Only lock when the complete pre/post history has arrived.
   for(let t=b-n+pre;t>=Math.max(a+pre,a+1);t--){
    const u=this.x[(t-1)%cap],v=this.x[t%cap]
    if(mode==='rise'?u<threshold&&v>=threshold:u>threshold&&v<=threshold){
     lo=t-pre;pos=t;locked=true;break
    }
   }
  }
  return this.slice(lo,lo+n,pos,lag,locked)
 }
 // Manual operation on the display history only. All candidates use
 // EXACTLY the same X frames and a complete ±480-sample Y history.
 // Remove DC, so a DC offset cannot bias the lag toward higher levels.
 findDelay({lo,hi}){
  const a=Math.max(lo,this.start+480),b=Math.min(hi,this.end-480)
  const n=b-a
  if(n<96)return {reason:'Try a longer span or an earlier point'}
  const x=new Float64Array(n),y=new Float64Array(n+960)
  let sx=0,sxx=0
  for(let i=0;i<n;i++)sx+=x[i]=this.X(a+i)
  for(let i=0;i<n;i++){x[i]-=sx/n;sxx+=x[i]*x[i]}
  if(sxx<=n*1e-18)return {reason:'X is constant'}
  for(let i=0;i<y.length;i++)y[i]=this.Y(a+i,-480)
  let best=-1,runner=-1,lag=0,corr=0
  for(let j=0;j<=960;j++){
   let sy=0,syy=0,sxy=0
   for(let i=0;i<n;i++)sy+=y[j+i]
   const mean=sy/n
   for(let i=0;i<n;i++){
    const v=y[j+i]-mean
    syy+=v*v;sxy+=x[i]*v
   }
   if(syy<=n*1e-18)continue
   const r=clamp(sxy/Math.sqrt(sxx*syy),-1,1)
   if(Math.abs(r)>best){runner=best;best=Math.abs(r);lag=j-480;corr=r}
   else runner=Math.max(runner,Math.abs(r))
  }
  if(best<0)return {reason:'Y is constant'}
  if(best<.95)return {reason:'No close match'}
  if(best-runner<1e-8)return {reason:'Multiple offsets fit'}
  return {lag,corr,n,lo:a,hi:b}
 }
 slice(lo,hi,pos,lag,locked=false){
  let power=0,xpk=0,ypk=0,peak=0,at=lo,sum=0,xx=0,xy=0
  for(let t=lo;t<hi;t++){
   const x=this.x[t%cap],y=this.y[(t+lag)%cap],d=y-x
   power+=d*d;sum+=d;xx+=x*x;xy+=x*y
   if(Math.abs(d)>peak){at=t;peak=Math.abs(d)}
   xpk=Math.max(xpk,Math.abs(x));ypk=Math.max(ypk,Math.abs(y))
  }
  const gain=xx>(hi-lo)*1e-18?xy/xx:null
  let residual=null
  if(gain!==null){
   let r=0
   for(let t=lo;t<hi;t++){
    const d=this.y[(t+lag)%cap]-gain*this.x[t%cap]
    r+=d*d
   }
   residual=Math.sqrt(r/(hi-lo))
  }
  return {lo,hi,pos,lag,locked,xpk,ypk,peak,at,rms:Math.sqrt(power/(hi-lo)),bias:sum/(hi-lo),gain,residual}
 }
 X(t){return this.x[t%cap]}
 Y(t,lag){return this.y[(t+lag)%cap]}
 csv({lo,hi,lag},x,y){
  const key=v=>v.key+'_'+v.id+'_'+(v.bus?'sum':'out')+'_'+v.port.replace(/:/g,'_')+'_v'
  const lines=['x_sample,y_sample,x_'+key(x)+',y_'+key(y)+',y_minus_x_v']
  for(let t=lo;t<hi;t++){
   const u=this.X(t),v=this.Y(t,lag)
   lines.push([t,t+lag,u,v,v-u].join(','))
  }
  return lines.join('\n')+'\n'
 }
}
