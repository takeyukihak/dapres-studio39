// D’APRÈS / Imprint. The paint clock consumes completed measurements only.
const samples=new Float32Array(input),n=kind
const id='plaits braids elements clouds beads warps peaks grids branches edges stages frames streams yarns tides tides2 rings marbles blades ripples shelves blinds shades veils kinks links ears volts inflection'.split(' ')[n-1]
const family=n<8?voiceMeter:n<19?rhythmMeter:circuitMeter
const plate=n<8?voices:n<19?rhythm:circuit
const label=n<8?voiceLabel:n<19?rhythmLabel:circuitLabel
let state,step,opening=true,mode=-1,clock=0,quiet=0,status=0
const clip=x=>Math.max(0,Math.min(1,x))
function reset(modeId){
 mode=modeId;quiet=0;opening=true;status=0;dirty=true
 state={id,time:0,index:0,x:.68,y:.58,monitor:1,frame:new Float32Array(256),ink:new Float32Array(32),trace:new Float32Array(32),params:[.5],cursor:0,phase:0,value:0}
 if(n===17&&mode===12)state.history=new Float32Array(1500)
 if(n!==17&&n!==29)step=family(n,state)
}
function resonator(k,m){
 const f=state.frame
 if(mode===12){
  const j=3*state.cursor
  state.history[j]=m.info[0];state.history[j+1]=m.info[1];state.history[j+2]=Math.min(1,m.info[2])
  state.cursor=(state.cursor+1)%500
  return
 }
 let top=0
 for(let j=0;j<16;j++)top=Math.max(top,samples[k+32+j],samples[k+48+j])
 let prior=false
 for(let j=0;j<16;j++){
  f[j]=samples[k+48+j]/Math.max(.00001,top)
  prior=prior||f[j]>0
  state.ink[2*j]=samples[k+32+j]/Math.max(.00001,top)
 }
 f[38]=+prior;f[39]=1
}
function partial(){
 const f=state.frame,b=state.ink
 const order=Array.from({length:16},(_,i)=>i).sort((i,j)=>b[j*2]-b[i*2])
 for(let j=0;j<3;j++){f[32+j]=order[j];f[35+j]=b[2*order[j]]}
}
function observe(k){
 const a=samples,time=a[k],mId=a[k+16],by=a[k+31]
 if(clock+1!==time||mId!==mode||(!by&&status===3))reset(mId)
 clock=time
 if(by){status=3;return}
 const peak=a[k+5]
 if(peak>1e-6){quiet=0;opening=false;status=1}
 else if(++quiet>=80){
  if(!opening)status=2
  // Continue clocking history through rests without moving the held print.
  if(quiet>2100)return
 }
 const m={time,l:a[k+1],r:a[k+2],a:a[k+3],b:a[k+4],peak,pl:a[k+6],pr:a[k+7],il:a[k+8],ir:a[k+9],input:a[k+10],
  corr:a[k+11],z:a[k+12],rough:a[k+13],hit:a[k+14],note:a[k+15],mode,bpm:a[k+17],p:a.subarray(k+18,k+23),
  info:a.subarray(k+23,k+27),voltages:a.subarray(k+27,k+30),phase:a[k+30]}
 const s=state,i=Math.floor((time-1)/62.5)%32
 if(s.index!==i)s.trace[i]=0
 s.trace[i]=Math.max(s.trace[i],clip(peak));s.time=time;s.index=i;s.x=m.p[0];s.y=m.p[1];s.phase=m.phase
 if(n===17){s.params[0]=m.p[0];resonator(k,m)}
 else if(n!==29)step(m)
}
function inflection(c,w,h,rebuild){
 const a=samples,k=512*64
 const p={h:a.slice(k,k+8),t:a.slice(k+8,k+16),art:100*a[k+16],bpm:a[k+17],root:a[k+18],span:a[k+19]}
 for(let j=0;j<8;j++)p.t[j]=Math.max(j?p.t[j-1]+.047:.024,Math.min(.976-(7-j)*.047,p.t[j]))
 if(rebuild)atlas(c,w,h,p)
 if(status===1){
  const t=clip(state.phase),x=w*(.023+.954*t),y=h*(.888-.77*new Curve(p).at(t))
  a[k+20]=x;a[k+21]=y
 }
}
let dirty=true
function expose(count,w,h,model,forced){
 const last=status
 if(!state||(!count&&n===17&&model!==mode))reset(model)
 for(let i=0;i<count;i++)observe(i*64)
 if(!forced&&!dirty&&last===status&&(status!==1||!count))return status+4
 dirty=false
 const c=ctx
 c.save()
 if(forced||n!==29){c.fillStyle='#0048bd';c.fillRect(0,0,w,h)}
 if(n===29)inflection(c,w,h,forced)
 else if(n===17&&mode===12)drawContacts(c,w,h,state,0,0)
 else{
  const data=opening?{id,...first[id],preview:true,press:false,x:.68,y:.58,monitor:1}:state
  if(n===17){if(!opening)partial();drawPartial(c,w,h,data,0,0)}
  else plate(page(c,w,h),data)
 }
 c.restore()
 return status
}
globalThis.expose=expose
