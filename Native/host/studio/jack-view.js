import {models,inputs,wiring} from './circuits.js'
import {paintShelves,shelfTouch} from './shelves-view.js'
import {paintMix,mixTouch} from './mix-view.js'
import {paintFilters} from './filter-view.js'
import {paintUtilities} from './utility-view.js'
const $=id=>document.getElementById(id)
const labels={blades:'Spectra',ripples:'Spectra',shelves:'EQ',blinds:'Mix',veils:'Mix',shades:'Mix',links:'Routing',ears:'Follower',kinks:'Logic'}
const legends={Spectra:'Output spectra   /   Cutoff in red',EQ:'Drag frequency + gain   /   Combined response in yellow',Mix:'Drag vertically   /   Linked outputs   ·   Peak volts',Routing:'Buffered copies   /   Sum pair   /   Mix ×0.33',Logic:'Polarity   /   Min + max   /   Sample and hold',Follower:'Envelope   /   Gate thresholds   /   Clip history'}
const displayName=(p,j)=>p.id==='ripples'&&j===2?(p.mode===2?'LP2':'HP'):models[p.id].outputs[j]
let current,signals=false,selectedBand=null
export function drawJack(g,W,h,H,f,p){
 if(!p||!f.jack?.length)return
 if(signals){drawSignals(g,W,h,f,p);return}
 switch(labels[p.id]){
  case 'EQ':paintShelves(g,W,h,f,p);break
  case 'Mix':paintMix(g,W,h,H,f,p);break
  case 'Spectra':paintFilters(g,W,h,H,f,p);break
  default:paintUtilities(g,W,h,H,f,p)
 }
}
function drawSignals(g,W,h,f,p){
 const n=p.id==='ripples'&&p.mode!==2?3:models[p.id].outputs.length,row=h/n,s='#e1e1e1',y='#f5ed59',r='#fe021e'
 const small=W<620,a=small?76:126,b=W-(small?58:112),w=b-a
 const font=Math.min(row*.42,small?12:18)
 g.save();g.textBaseline='middle'
 for(let j=0;j<n;j++){
  const mid=(j+.5)*row,lt=p.wires.monitor[0]===j,rt=p.wires.monitor[1]===j,hi=lt||rt
  const v=f.jack.subarray(j*1024,j*1024+1024)
  let amp=0
  for(let i=0;i<1024;i++)amp=Math.max(amp,Math.abs(v[i]))
  const scale=.39*row/Math.max(.1,amp)
  g.fillStyle='#ffffff42';g.fillRect(a,mid,w,1)
  g.fillStyle=hi?y:s
  g.font='700 '+font+'px Grotesk, sans-serif';g.textAlign='left'
  g.fillText(displayName(p,j),0,mid,a-(small?8:40))
  if(!small&&hi){g.font='700 12px Grotesk, sans-serif';g.fillText(lt&&rt?'L+R':lt?'L':'R',a-32,mid)}
  g.textAlign='right';g.font='700 '+font+'px Grotesk, sans-serif'
  g.fillText(amp.toFixed(2)+' V',W,mid,W-b-6)
  g.lineWidth=small?1.35:1.8;g.strokeStyle=hi?y:s;g.beginPath()
  for(let k=0;k<1024;k++)g.lineTo(a+w*k/1023,mid-scale*v[k])
  g.stroke()
  g.fillStyle=r;g.fillRect(b-2,mid-scale*v[1023]-2,4,4)
  if(j>0){g.fillStyle='#ffffff55';g.fillRect(0,Math.round(j*row),W,1)}
 }
 g.restore()
}
function make(tag,base,text='',cls=''){
 const el=document.createElement(tag);el.className=cls;el.textContent=text;base.append(el);return el
}
function pick(base,name,choices,change){
 const el=make('select',base)
 el.setAttribute('aria-label',name)
 choices.forEach((v,i)=>el.add(new Option(v,i)))
 el.onchange=()=>change(+el.value)
 return el
}
function fader(base,name,min,max,set){
 const x=make('input',base)
 Object.assign(x,{type:'range',min,max,step:.01})
 x.setAttribute('aria-label',name);x.oninput=()=>set(+x.value)
 return x
}
function dump(f,p){
 if(!f?.jack)return
 const m=models[p.id],names=m.outputs.slice(0,p.id==='ripples'&&p.mode!==2?3:m.outputs.length).map((_,j)=>displayName(p,j))
 const rows=['sample,'+names.map(n=>n+' (V)').join(',')]
 for(let i=0;i<1024;i++)rows.push([i,...names.map((v,j)=>f.jack[j*1024+i])].join(','))
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}))
 a.download='Dapres-'+p.id+'-48k-volts.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
export function bay({get,send,plot,redraw,patches}){
 const bar=$('circuitBar'),bay=$('bay'),body=$('socketGrid'),breaker=$('breaker')
 const left=$('jackL'),right=$('jackR')
 let cells=[],breaks=[]
 function reset(){
  selectedBand=null;signals=false;current=null
  bar.hidden=bay.hidden=!models[get().id]
  bay.open=false
  $('scope').classList.toggle('analog',!bar.hidden)
 }
 function sync(){
  const p=get(),m=models[p.id]
  if(!m)return
  const w=p.wires,tag=labels[p.id]
  if(p!==current){
   current=p;body.replaceChildren();breaker.replaceChildren();cells=[];breaks=[]
   $('unitView').textContent=tag
   $('portCount').textContent=m.inputs.length+' in   /   '+m.outputs.length+' out'
   for(const [c,el] of [left,right].entries()){
    el.replaceChildren(...m.outputs.map((n,i)=>new Option(n,i)))
    el.onchange=()=>{w.monitor[c]=+el.value;send();sync();redraw()}
   }
   m.inputs.forEach(([name],i)=>{
    const box=make('div',body,'','socket')
    make('b',box,name)
    const label=make('output',box)
    const from=pick(box,name+' source',inputs,v=>{w.inputs[i]=v;send();sync()})
    const gain=fader(box,name+' trim',-2,2,v=>{w.trim[i]=v;send();sync()})
    const dc=fader(box,name+' volts',-10,10,v=>{w.dc[i]=v;send();sync()})
    gain.ondblclick=()=>{w.trim[i]=1;send();sync()}
    cells.push({label,from,gain,dc})
   })
   if(tag==='Mix'){
    make('b',breaker,'Break cascade')
    m.outputs.slice(0,-1).forEach((name,i)=>{
     const b=make('button',breaker,name)
     b.onclick=()=>{w.patched[i]=1-w.patched[i];send();sync()}
     breaks.push(b)
    })
   }
   breaker.hidden=!breaks.length
  }
  if(p.id==='ripples'){
   $('portCount').textContent=p.mode===2?'5 in   /   4 out':'6 in   /   3 out'
   cells[1].from.parentElement.hidden=p.mode===2
  }
  $('unitView').setAttribute('aria-pressed',!signals)
  $('signalView').setAttribute('aria-pressed',signals)
  const controlCurves=tag==='Spectra'&&p.extras[12]===1
  if(tag==='Spectra')$('unitView').textContent=controlCurves?'Curves':tag
  const legend=signals?'Tap a row to solo   /   21 ms   ·   Peak volts':controlCurves?
   (p.id==='blades'?'Fold travel   /   Loaded branch gains':'LP gain   /   Control voltage in V'):legends[tag]
  $('legend').textContent=legend;$('scope').setAttribute('aria-label',legend)
  const routes=patches()
  for(let j=0;j<2;j++){
   const el=j?right:left
   for(let k=0;k<m.outputs.length;k++){
    el.options[k].textContent=displayName(p,k)
    el.options[k].disabled=p.id==='ripples'&&p.mode!==2&&k===3
   }
   el.value=w.monitor[j]
  }
  cells.forEach(({label,from,gain,dc},k)=>{
   const linked=routes.some(r=>r.target==='jack:'+k),fixed=w.inputs[k]===9&&!linked
   from.value=w.inputs[k];from.disabled=linked
   dc.value=w.dc[k];dc.hidden=!fixed
   gain.value=w.trim[k];gain.disabled=!linked&&!w.inputs[k]
   label.textContent=(linked?'Patched · ':fixed?w.dc[k].toFixed(2)+' V · ':'')+(gain.disabled?'':Math.round(w.trim[k]*100)+'%')
  })
  breaks.forEach((b,j)=>b.setAttribute('aria-pressed',!!w.patched[j]))
 }
 function toggle(mode){signals=mode;sync();redraw()}
 $('unitView').onclick=()=>toggle(false)
 $('signalView').onclick=()=>toggle(true)
 $('csvJacks').onclick=()=>dump(plot()?.f,get())
 $('resetBay').onclick=()=>{get().wires=wiring(get().id);send();current=null;sync();redraw()}
 function touch(x,y,r,first){
  const p=get(),m=models[p.id]
  if(!m)return false
  if(signals){
   const j=Math.min((p.id==='ripples'&&p.mode!==2?3:m.outputs.length)-1,Math.floor(y*(p.id==='ripples'&&p.mode!==2?3:m.outputs.length)))
   if(first){p.wires.monitor=[j,j];redraw()}
   return true
  }
  if(labels[p.id]==='Mix'){
   const [i,v]=mixTouch(x,y,p);p.v[i]=v
   return true
  }
  if(p.id==='shelves'){
   selectedBand=shelfTouch(p,x,y,r.width,r.height,first?null:selectedBand)
   return true
  }
  return false
 }
 return {sync,reset,touch}
}
