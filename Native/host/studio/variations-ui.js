import {initial,labels,options} from './variations.js'
let owner,stamp
export function variations(p,row,send){
 const box=document.getElementById('variations')
 if(!box)return
 const s=p.study||initial()
 if(!p.study&&['links','marbles'].includes(p.id))s.channel=1
 const key=[p.id,p.original,p.firmware?.key,s.program].join('/')
 if(owner===p&&key===stamp)return
 owner=p;stamp=key
 box.replaceChildren()
 function add(tag,parent,text){const e=document.createElement(tag);e.textContent=text||'';parent.append(e);return e}
 const commit=()=>{delete p.firmware;p.study=s;send()}
 const title=add('summary',box,'D’APRÈS   /   Variations   ·   '+(p.original?'Bypassed':options[p.id]?.[s.program-1]||'Sequence'))
 const grid=add('div',box);grid.className='variation-fields'
 function select(name,field,choices){
  const l=add('label',grid,name),el=add('select',l)
  choices.forEach(t=>add('option',el,t));el.selectedIndex=s[field]
  el.onchange=()=>{s[field]=el.selectedIndex;commit()}
 }
 function range(name,group,k){
  const l=add('label',grid,name),v=add('output',l),input=add('input',l)
  input.type='range';input.min=0;input.max=100;input.value=v.value=Math.round(group[k]*100)
  input.setAttribute('aria-label',name)
  input.oninput=()=>{group[k]=+input.value/100;v.value=input.value;commit()}
 }
 if(options[p.id])select('Study','program',['Off',...options[p.id]])
 if(s.program){
  const name=options[p.id][s.program-1]
  for(const [i,k] of labels[name].split(',').entries())range(k,s.values,i)
  if(!['Model sequence','Pitch latch','Geometry selection','Clock rotation'].includes(name))range('Study mix',s,'mix')
 }
 select('Sequence target','channel',row[3].split(',').slice(0,4))
 range('Sequence depth',s,'drive')
 select('Steps per beat','rate',['¼','½','1','2','4','8'])
 select('Transition','smooth',['Step','Glide'])
 for(let i=0;i<8;i++)range('Step '+(i+1),s.steps,i)
 const note=add('p',box,p.original?'Turn Extension on to listen.':'Raise Sequence depth to animate the selected control. These studies are independent implementations. Hardware diagrams show the base engine.')
 const reset=add('button',box,'Reset variations')
 reset.onclick=()=>{delete p.study;owner=null;send()}
 const link=add('a',box,' Sources and scope');link.href='../studies.html';link.target='_blank'
}
