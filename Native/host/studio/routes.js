// Parallel cords share the source clock. Red slider markers show the applied value.
export function cords(get,send){
 const $=id=>document.getElementById(id),add=$('moreRoutes'),root=$('more')
 let rows=[],lanes=[],targets=[],outputs=[]
 function emit(){
  add.disabled=rows.length===3;add.textContent=add.disabled?'4 routes':'Route +'
  send(rows)
  for(const el of document.querySelectorAll('.indicator'))el.hidden=true
 }
 function render(){
  root.replaceChildren();outputs=[]
  rows.forEach((r,k)=>{
   const div=document.createElement('div');div.className='routeLine'
   const make=(tag,text='',cls='')=>{const el=document.createElement(tag);el.textContent=text;el.className=cls;div.append(el);return el}
   const name='Route '+(k+2)
   make('b','0'+(k+2))
   const source=make('select')
   source.setAttribute('aria-label',name+' source')
   for(const [i,text] of lanes.entries())source.add(new Option(text,String(i)))
   source.value=String(r.channel)
   source.onchange=()=>{r.channel=+source.value;emit()}
   make('span','','wire')
   const target=make('select')
   target.setAttribute('aria-label',name+' destination')
   for(const [v,text] of targets)target.add(new Option(text,v))
   target.value=r.target
   target.onchange=()=>{r.target=target.value;emit()}
   const fader=make('input')
   Object.assign(fader,{type:'range',min:-100,max:100,value:r.amount})
   fader.setAttribute('aria-label',name+' depth')
   const o=make('output',r.amount+'%','depth')
   fader.oninput=()=>{o.textContent=fader.value+'%';r.amount=+fader.value;emit()}
   outputs.push(make('output','—','mod'))
   const remove=make('button','×');remove.setAttribute('aria-label','Remove route '+(k+2))
   remove.onclick=()=>{rows.splice(k,1);render()}
   root.append(div)
  })
  emit()
 }
 function reset(s,t,prev=[]){
  lanes=s?.length?s:['Audio']
  targets=t?.filter(([v])=>v!=='audio'&&v!=='pulse')||[]
  rows=prev;add.hidden=!targets.length
  render()
 }
 add.onclick=()=>{
  if(rows.length<3){rows.push({channel:(get().channel+rows.length+1)%lanes.length,target:String(rows.length),amount:60});render()}
 }
 function tick(values){
  const patch=get()
  if(!patch||!values)return
  for(let i=0;i<=rows.length;i++){
   const r=i?rows[i-1]:patch,k=r.target,value=values[i]
   const read=i?outputs[i-1]:$('cv')
   if(/^(jack|ring|plaits|tides|tides2|warps|clouds|stage|braids|elements|beads|branches|grids|edges|peaks|streams|frames|marbles):/.test(k)){read.textContent=value.toFixed(2)+' V';continue}
   const pitch=k==='pitch'||k==='pulse'
   read.textContent=pitch?value.toFixed(2):Math.round(value*100)+'%'
   if(k==='audio')continue
   const label=$('controls').children[pitch?0:2+Number(k)]
   let dot=label?.querySelector('i')
   if(!label)continue
   if(!dot){dot=document.createElement('i');dot.className='indicator';label.append(dot)}
   dot.hidden=false;dot.style.left=(100*Math.max(0,Math.min(1,pitch?(value-36)/48:value)))+'%'
  }
 }
 return {reset,tick,clear:()=>{for(const el of document.querySelectorAll('.indicator'))el.hidden=true}}
}
