// SPDX-License-Identifier: AGPL-3.0-only
export const $=id=>document.getElementById(id)
export const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
export const el=(parent,tag,text='',cls='')=>{
 const x=document.createElement(tag)
 if(cls)x.className=cls
 if(text!=='')x.textContent=text
 if(tag==='button')x.type='button'
 parent.append(x);return x
}
export function button(parent,label,fn,cls=''){
 const x=el(parent,'button',label,cls);x.onclick=fn;return x
}
export function options(s,items,v){
 s.replaceChildren(...items.map(([k,label])=>new Option(label,k)))
 s.value=String(v)
}
export function select(parent,label,items,v,fn){
 const s=el(parent,'select');s.setAttribute('aria-label',label)
 options(s,items,v);s.onchange=()=>fn(s.value);return s
}
export function fader(parent,name,v,lo,hi,step,onValue,show=x=>String(x)){
 const l=el(parent,'label','','fader'),t=el(l,'span',name),i=el(l,'input'),out=el(l,'output')
 Object.assign(i,{type:'range',min:lo,max:hi,step,value:v})
 i.setAttribute('aria-label',name);t.title=name
 const sync=raw=>{i.value=raw;out.textContent=show(raw);i.setAttribute('aria-valuetext',out.textContent)}
 i.oninput=()=>{sync(+i.value);onValue(+i.value)}
 sync(v)
 return {i,sync}
}
export function svg(parent,tag,attrs){
 const e=document.createElementNS('http://www.w3.org/2000/svg',tag)
 for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v)
 parent.append(e);return e
}
export function curveEditor(parent,p,changed){
 const root=svg(parent,'svg',{class:'knots',viewBox:'0 0 320 176',preserveAspectRatio:'none',role:'group','aria-label':'Inflection · drag a point horizontally for time or vertically for height'})
 const t=p.curve.t,h=p.curve.h
 svg(root,'rect',{width:320,height:176,fill:'#0048bd'})
 for(let i=0;i<=8;i++)svg(root,'line',{x1:12+37*i,y1:16,x2:12+37*i,y2:160,stroke:'#487ed4'})
 const polygon=svg(root,'polyline',{fill:'none',stroke:'#e1e1e1','stroke-width':2})
 const pts=t.map((_,k)=>svg(root,'circle',{tabindex:0,role:'slider','aria-label':'Knot '+(k+1),'aria-valuemin':0,'aria-valuemax':100,r:7,fill:'#f5ed59'}))
 const cursor=svg(root,'line',{y1:8,y2:168,stroke:'#fe021e','stroke-width':2,'pointer-events':'none'})
 function sync(){
  polygon.setAttribute('points',pts.map((e,i)=>{
   const x=12+t[i]*296,y=160-h[i]*144
   e.setAttribute('cx',x);e.setAttribute('cy',y);e.setAttribute('aria-valuenow',Math.round(h[i]*100));e.setAttribute('aria-valuetext',Math.round(h[i]*100)+'% at '+Math.round(100*t[i])+'%')
   return x+','+y
  }).join(' '))
 }
 function move(i,x,y){
  t[i]=clamp(x,i?t[i-1]+.047:.024,i<7?t[i+1]-.047:.976)
  h[i]=clamp(y,0,1);sync();changed()
 }
 pts.forEach((e,k)=>{
  e.onpointerdown=ev=>{if(ev.button!==0)return;ev.preventDefault();e.setPointerCapture(ev.pointerId)}
  e.onpointermove=ev=>{
   if(!e.hasPointerCapture(ev.pointerId))return
   const r=root.getBoundingClientRect()
   move(k,((ev.clientX-r.left)*320/r.width-12)/296,(160-(ev.clientY-r.top)*176/r.height)/144)
  }
  e.onkeydown=ev=>{
   if(!ev.key.startsWith('Arrow'))return
   ev.preventDefault();const q=ev.shiftKey?.002:.01
   move(k,t[k]+(ev.key==='ArrowRight'?q:ev.key==='ArrowLeft'?-q:0),h[k]+(ev.key==='ArrowUp'?q:ev.key==='ArrowDown'?-q:0))
  }
 })
 sync()
 return phase=>{const x=12+296*clamp(phase||0,0,1);cursor.setAttribute('x1',x);cursor.setAttribute('x2',x)}
}
