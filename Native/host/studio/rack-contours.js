import {stageSwitchDesk} from './stages-switches.js'
import {jackReport,liveGates,jackInspector} from './stages-jacks.js'
import {stagePatch} from './stages.js'
import {specialBind} from './hw-control.js'
import {stageBoard,canJoin,join,ribbons} from './rack-rear.js'
import {pad,limits} from './rack-state.js'

// The UI keeps the full line history independently of panel selection.
// Audio packets have exactly one signed voltage per ms per output.
const span=1536
export class HistoryBank{
 constructor(){this.clear()}
 clear(){this.lastGate=null;this.banks=new Map();this.focus=new Map()}
 receive(state,d){
  this.lastGate=d.ribbonGates?{packet:d,at:performance.now()}:null
  if(!d.contours||d.contours.length!==state.nodes.length*288)return
  for(let i=0;i<state.nodes.length;i++){
   const n=state.nodes[i]
   if(n.p.id!=='stages'||d.lamps[i*16+14]<2)continue
   let b=this.banks.get(n.key)
   if(!b){b={at:0,used:0,data:new Float32Array(6*span)};this.banks.set(n.key,b)}
   for(let k=0;k<6;k++){
    const at=i*288+k*48
    b.data.set(d.contours.subarray(at,at+48),k*span+b.at)
   }
   b.at=(b.at+48)%span;b.used=Math.min(b.used+48,span)
  }
 }
}
function plot(canvas,b,selected){
 const w=canvas.width,h=canvas.height,g=canvas.getContext('2d'),dx=w/(span-1)
 g.clearRect(0,0,w,h)
 g.fillStyle='#e1e1e1';g.globalAlpha=.24
 for(let x=1;x<6;x++)g.fillRect(Math.round(w*x/6),0,1,h)
 for(let k=0;k<6;k++)g.fillRect(0,Math.round((k+.82)*h/6),w,1)
 g.globalAlpha=1
 if(!b)return
 for(let k=0;k<6;k++){
  g.strokeStyle=k===selected?'#f5ed59':'#e1e1e1'
  g.lineWidth=k===selected?3.4:2.1;g.beginPath()
  for(let t=span-b.used;t<span;t++){
   const v=b.data[k*span+(b.at+t)%span]
   g.lineTo(t*dx,(k+.82-Math.max(-.14,Math.min(.76,v*.092)))*h/6)
  }
  g.stroke()
 }
}
export function rearDesk(parent,n,state,bank,ui){
 if(!stageBoard(n))return null
 const {el,button,select,title,setActive,commit,extend,change}=ui
 const group=ribbons(state.nodes).find(x=>x.includes(n))||[n]
 const candidates=state.nodes.filter(x=>stageBoard(x)&&canJoin(state.nodes,n.key,x.key))
 const box=el(parent,'section','','rear'),header=el(box,'div','','rearTools')
 el(header,'b',group.length===1?'Rear link':pad(group.length*6)+' channels')
 const left=el(header,'label','Left neighbour ')
 select(left,'Left neighbour',[['','Open'],...candidates.map(x=>[x.key,title(x)])],n.rear||'',v=>{
  join(state.nodes,n.key,v||undefined)
  commit(v?'Rear link connected. Gate sockets set the groups.':'Rear link opened.')
 })
 const end=group.at(-1)
 if(group.length<6&&state.nodes.length<limits.modules)
  button(header,'+ Six segments',()=>extend(end,group.length))
 if(group.length===1){el(header,'small','Link up to six units in Firmware.');return null}
 const signature=group.map(x=>x.key).join('/')
 const cursor=bank.focus.get(signature)||{owner:n.key,pick:group.indexOf(n)*6}
 if(cursor.owner!==n.key){cursor.owner=n.key;cursor.pick=group.indexOf(n)*6}
 bank.focus.set(signature,cursor)
 let paused=!!cursor.saved,last
 const hold=button(header,paused?'Resume view':'Hold view',()=>{
  paused=!paused
  hold.textContent=paused?'Resume view':'Hold view'
  hold.setAttribute('aria-pressed',paused)
  if(paused){
   cursor.saved={d:last,banks:structuredClone(bank.banks)}
   frozen=last;refresh(last,true)
  }else{delete cursor.saved;refresh(last)}
 })
 hold.setAttribute('aria-pressed',paused)
 el(header,'small','1.536 s   /   256 ms per division')
 const grid=el(box,'div','','rearGrid')
 const columns=group.map((board,i)=>{
  const card=el(grid,'div','','rearUnit'),at=state.nodes.indexOf(board)*16
  const label=button(card,title(board)+'   /   '+pad(6*i+1)+'–'+pad(6*i+6),()=>setActive(board.key))
  label.setAttribute('aria-pressed',board.key===n.key)
  const scope=el(card,'canvas')
  scope.width=768;scope.height=246
  scope.setAttribute('aria-label',title(board)+' · six output voltages, first at top')
  const strip=el(card,'div','','rearStrip')
  const taps=Array.from({length:6},(_,j)=>{
   const k=6*i+j+1
   const tap=button(strip,pad(k),()=>{
    // Leave the hardware and the current patch alone. Select a channel
    // here to read its gate grouping and exact signed output voltage.
    cursor.pick=pick=i*6+j;editor()
    if(!paused)refresh(last)
    else refresh(frozen,true)
   })
   tap.setAttribute('aria-label','Inspect segment '+k)
   return tap
  })
  return {board,at,scope,taps}
 })
 const status=el(box,'output','','rearData')
 let pick=cursor.pick,frozen=cursor.saved?.d
 const gate=el(box,'label','Gate ')
 const src=select(gate,'Gate at selected segment',['Normal','Open','Gate','Pulse','Tempo','Pitch'].map((v,i)=>[i,v]),0,value=>{
  const board=group[Math.floor(pick/6)]
  bank.lastGate=null
  board.p.extras[(pick%6)+1]=+value
  change(board.key)
 })
 const inspect=jackInspector(box,ui)
 const edit=el(box,'div','','rearEdit')
 function editor(){
  const board=group[Math.floor(pick/6)],k=pick%6,p=board.p
  edit.replaceChildren()
  el(edit,'b','Segment '+pad(pick+1))
  const bind=key=>specialBind(p,key+k)
  const kind=bind('kind')
  const menu=(title,b)=>select(el(edit,'label',title+' '),title,Array.from({length:b.max+1},(_,i)=>[i,b.format(i)]),b.read(),v=>{
   bind(b===kind?'kind':'shape').write(+v);change(board.key);editor();switches()
  })
  menu('Type',kind)
  const temp={...p}
  if(!temp.stages)stagePatch({mem:new Float32Array(20),inputPtr:0,beat:0},temp)
  const looping=()=>!!(temp.stages.rows[k][0]&4)
  const loop=button(edit,'Loop',()=>{
   if(!p.stages)p.stages=temp.stages
   p.stages.rows[k][0]^=4
   change(board.key);editor();switches()
  })
  loop.setAttribute('aria-pressed',looping())
  const names=[['Time','Shape'],['Level','Glide'],['Level','Time'],['Rate','Shape']][kind.read()]
  for(let j=0;j<2;j++){
   const key=j?'shape':'stage',b=bind(key)
   if(b.format){menu('Direction',b);continue}
   const field=el(edit,'label',names[j]+' '),read=el(field,'output',Math.round(100*b.read())+'%')
   const f=el(field,'input');f.type='range';f.min=0;f.max=1000;f.value=Math.round(b.read()*1000);f.setAttribute('aria-label','Segment '+(pick+1)+' '+names[j])
   f.oninput=()=>{
    const v=Number(f.value)/1000
    bind(key).write(v);read.textContent=Math.round(v*100)+'%';change(board.key,'segment'+pick+key)
   }
  }
 }
 editor()
 const switches=stageSwitchDesk(box,group,state,ui,editor,()=>liveGates(bank,group,state,ui.playing))
 function refresh(d,readOnly=false){
  if(!readOnly){last=d;switches.gates();if(paused)return;frozen=d}
  const report=jackReport(group,state,d)
  inspect(report,pick,paused)
  for(let i=0;i<columns.length;i++){
   const c=columns[i],sel=Math.floor(pick/6)===i,k=pick%6,a=d?.lamps
   const valid=a&&a[c.at+14]===group.length&&a[c.at+13]===i
   plot(c.scope,(cursor.saved?.banks||bank.banks).get(c.board.key),sel?k:-1)
   c.taps.forEach((b,j)=>{
    b.setAttribute('aria-pressed',sel&&k===j)
    b.classList.toggle('lit',!!(valid&&a[c.at+12]&(1<<j)))
   })
   if(sel){
    const patched=state.edges.some(e=>e.to===c.board.key&&e.input==='stage:'+k)
    // Read the source of the same delayed output sample as the voltage.
    const head=valid?(report?.lanes[pick].output??a[c.at+k]):-1
    const free=report&&!report.wait&&!report.lanes[head]?.poll
    const where=!free&&head>=0&&head<group.length*6?'Head '+pad(head+1):'Free'
    status.textContent='Out '+pad(pick+1)+'   /   '+(valid?where+'   /   '+a[c.at+6+k].toFixed(3)+' V':'Press Play')+(patched?'   /   Gate patched':'')
    src.value=c.board.p.extras[k+1]
    src.disabled=patched
   }
  }
 }
 if(paused)refresh(frozen,true)
 return refresh
}
