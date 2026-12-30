// Copyright 2014 Emilie Gillet.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.

// D’APRÈS · Warps. Panel-only controls from Émilie Gillet's warps/ui.cc,
// cv_scaler.h, cv_scaler.cc and resources/lookup_tables.py. The input to
// this scanner is always the four physical pots. CV never enters the code.
import {trimDesk} from './warps-trim.js'
const f=Math.fround,amount=f(f(.33)*f(.08))
const from=[0,.006,.014,.16,.33,.5,.67,.84,.96,.994,1]
const to=[0,.1,.125,.25,.375,.5,.625,.75,.875,.9,1]
const curve=Float32Array.from({length:513},(_,k)=>{
 const x=k/512
 let j=0
 while(x>from[j+1])j++
 const t=(x-from[j])/(from[j+1]-from[j])
 return +(to[j]+t*(to[j+1]-to[j])).toExponential(9)
})
export function warpsUnwrap(x){
 const i=x*512,n=Math.floor(i)
 if(n>=512)return 1
 return f(curve[n]+f(f(curve[n+1]-curve[n])*(i-n)))
}
const normal=[[0,192,64],[64,255,0],[255,255,0],[255,64,0],[255,0,0],[255,0,64],[255,0,255],[0,0,255],[0,255,192],[0,255,192]]
const shift=[[0,0,64],[0,0,255],[0,255,192],[0,192,64],[64,255,0],[255,255,0],[255,192,0],[255,64,0],[255,0,0],[255,0,0]]
const sequence=[2,4,3,6,1,5]
export function warpsRGB(mode,value,ticks,dancing){
 if(dancing)return [...shift[(ticks>>>9)%9],0,(ticks&127)>64?255:0]
 const zone=Math.max(0,Math.min(8,value*8)),k=Math.floor(zone),fraction=Math.floor((zone-k)*256)
 const colors=mode>3?shift:normal,shape=mode&3
 const rgb=colors[k].map((a,i)=>a+(((colors[k+1][i]-a)*fraction)>>8))
 return [...rgb,shape>=2?255:0,shape===1||shape===2?255:0]
}
export class WarpsButton{
 constructor(mode){
  this.mode=mode;this.count=0;this.until=-1
  this.pots=new Float32Array(4)
  this.history=[0,0,0,0,0,0]
 }
 scan(n,values,bits=12){
  this.count+=n
  for(let k=0;k<4;k++){
   const scale=bits===16?65536:4096
   const target=Math.min(scale-1,Math.floor(f(values[k])*scale))/scale
   let x=this.pots[k]
   for(let i=0;i<n;i++){
    const y=f(x+f(amount*f(target-x)))
    if(x===y)break
    x=y
   }
   this.pots[k]=x
  }
 }
 get ready(){
  return this.pots[1]<f(.05)&&this.pots[2]<f(.05)&&this.pots[3]<f(.05)
 }
 get digit(){return this.ready?Math.floor(f(8*warpsUnwrap(this.pots[0])+.5)):0}
 get dancing(){return this.count<=this.until}
 // DoEvents consumes a switch edge before checking idle time.
 touch(){
  this.trim?.touch(this.count)
  if(this.until>=0&&this.count<=this.until+1)this.until=this.count+6000
 }
 get progress(){
  for(let n=6;n>0;n--)if(sequence.slice(0,n).every((v,i)=>this.history[i+6-n]===v))return n
  return 0
 }
 press(){
  this.history.shift()
  this.history.push(this.digit)
  const recognized=this.progress===6
  this.mode=recognized?((this.mode&4)^4)|1:(this.mode&4)|((this.mode+1)&3)
  if(recognized)this.until=this.count+6000
  else this.touch()
  return recognized
 }
}
const sessions=new WeakMap()
const poll=()=>Math.floor(performance.now()*1.6)
function available(p){return p?.id==='warps'&&!p.extras[2]}
export function enableWarpsButton(p,enabled,now=poll()){
 sessions.get(p)?.trim?.close(p)
 sessions.delete(p)
 if(!enabled||!available(p))return
 const s=new WarpsButton(p.mode)
 s.values=p.v.slice(0,4);s.bits=p.extras[16]?12:16;s.last=now
 // Joining a panel in mid-performance. Start with stationary controls,
 // then scan the previous position up to each subsequent edit.
 s.scan(4096,s.values,s.bits);s.count=0
 sessions.set(p,s)
 return s
}
export function warpsScan(p,now=poll()){
 const s=sessions.get(p)
 if(!s)return
 if(!available(p)){s.trim?.close(p);sessions.delete(p);return}
 if(p.mode!==s.mode){
  s.mode=p.mode;s.history.fill(0);s.until=-1
 }
 if(now>s.last){s.scan(now-s.last,s.values,s.bits);s.last=now}
 for(let j=0;j<4;j++)if(s.values[j]!==p.v[j]){
  s.values[j]=p.v[j]
  s.refreshUntil=s.count+650
 }
 s.bits=p.extras[16]?12:16
 if(s.trim&&s.trim.scan!==p.extras[16]){s.trim.close(p);s.trim=null}
 s.trim?.poll(p,s.count)
 return s
}
export function warpsPress(p,now=poll()){
 const s=warpsScan(p,now)
 if(!s)return ''
 if(s.trim?.phase>=1&&s.trim.phase<=4)return s.trim.press(p,s.count)
 const change=s.press()
 p.mode=s.mode
 const bank=p.mode>=4?'Shift':'Normal'
 return change?bank+' · Carrier 1':bank+' · Carrier '+(p.mode&3)+' · Digit '+s.digit
}
const rgb=(r,g,b)=>r||g||b?'rgb('+r+','+g+','+b+')':''
export function warpsLamp(p,slot,parameter){
 const s=warpsScan(p)
 if(!s)return null
 let zone=parameter
 if(zone==null){
  zone=p.mode>=4?s.pots[0]:warpsUnwrap(s.pots[0])
  if(p.mode<4&&zone<=.125)zone=Math.max(0,f(f(zone*f(1.08))-f(.01)))
 }
 const a=s.trim?.lamps(s.count)||warpsRGB(p.mode,zone,s.count,s.dancing)
 return slot===2?rgb(a[0],a[1],a[2]):rgb(a[3],a[4],0)
}
export function attachWarpsButton(el,get,notify){
 const down=el.onpointerdown,key=el.onkeydown,click=el.onclick
 // In firmware mode the press edge advances the carrier. Avoid advancing
 // a second time on the browser's following click. An accessibility click
 // without pointer events is one complete switch event by itself.
 let swallow=false,held
 const release=(cancel=false)=>{
  if(cancel)held?.trim?.cancelHold()
  if(held&&warpsScan(get())===held)held.touch()
  held?.trim?.cancelHold()
  held=null
 }
 for(const name of ['onpointerup','onpointercancel','onlostpointercapture','onkeyup','onblur']){
  const previous=el[name]
  el[name]=e=>{release(name!=='onpointerup'&&name!=='onkeyup');previous?.call(el,e)}
 }
 el.onpointerdown=e=>{
  swallow=false
  down?.call(el,e)
  if(e.button!==0)return
  const session=warpsScan(get()),arm=session?.trim&&!session.trim.phase
  const message=warpsPress(get())
  if(!message)return
  swallow=true;held=warpsScan(get())
  if(arm&&held?.trim){
   if(e.pointerId!=null)try{el.setPointerCapture?.(e.pointerId)}catch{}
   held.trim.begin(held.count,el)
  }
  notify(message)
 }
 el.onkeydown=e=>{
  if(!warpsScan(get()))return key?.call(el,e)
  if(e.key!==' '&&e.key!=='Enter')return key?.call(el,e)
  e.preventDefault();e.stopPropagation()
  if(!e.repeat){
   held=warpsScan(get())
   const arm=held?.trim&&!held.trim.phase
   const message=warpsPress(get())
   if(arm)held.trim.begin(held.count,el)
   notify(message)
  }
 }
 el.onclick=(e={detail:0})=>{
  if(swallow&&e.detail!==0){swallow=false;return}
  swallow=false
  const message=warpsPress(get())
  if(message)notify(message)
  else click?.call(el,e)
 }
}
export function warpsDesk(parent,get,notify,physical=false,repaint){
 const make=(type,root,name,label)=>{
  const el=parent.ownerDocument.createElement(type)
  el.className=name;el.textContent=label
  if(type==='button')el.type='button'
  root.append(el)
  return el
 }
 const box=make('div',parent,'frame-desk warps-desk','')
 const enable=make('button',box,'warp-enable','Original button')
 enable.title='Use the four carrier positions and the original shift sequence. Applies to this instance only.'
 const button=make('button',box,'warp-osc','Int osc')
 const read=make('b',box,'warp-read','')
 const guide=make('small',box,'warp-guide','')
 const strip=make('div',box,'warp-sequence','')
 strip.style.width='100%'
 const marks=sequence.map(v=>{
  const m=make('span',strip,'warp-digit',String(v))
  Object.assign(m.style,{display:'inline-block',width:'16.666%',padding:'.35em 0',textAlign:'center',fontVariantNumeric:'tabular-nums'})
  return m
 })
 read.setAttribute('role','status')
 const trim=trimDesk(make,box,get,refresh,notify)
 let raf=0
 const label=(e,value)=>{if(e.textContent!==value)e.textContent=value}
 const later=()=>{raf=0;if(box.isConnected!==false){refresh();repaint?.()}}
 const guideText='Set Timbre and both levels (Drive A and B) to zero. Turn Algorithm to about 16%, 50%, 33%, 84%, 1%, 67%. Press Int osc at each digit. Repeat to return.'
 function refresh(){
  const p=get(),s=warpsScan(p)
  box.hidden=!available(p)
  if(box.hidden)return
  const calibrating=trim(p,s)
  enable.setAttribute('aria-pressed',String(!!s))
  button.hidden=!s||physical
  guide.hidden=strip.hidden=!s||calibrating
  if(!s){label(read,'Direct · 8 modes');return}
  const digit=s.digit,progress=s.progress
  const current=s.mode>=4?'Shift':'Normal'
  if(!calibrating)label(read,current+' · '+(s.ready?'Digit '+digit:'Lower levels and Timbre')+' · '+progress+'/6')
  label(guide,guideText)
  for(let i=0;i<6;i++){
   const m=marks[i],lit=i<progress
   m.style.color=lit?'#0048bd':'#e1e1e1'
   m.style.backgroundColor=lit?'#f5ed59':'#0048bd'
   m.style.boxShadow=i===progress?'inset 0 -3px #fe021e':'none'
  }
  if(calibrating)label(read,s.trim.phase===1?'C1':s.trim.phase===2?'C3':s.trim.phase===3?'Low':s.trim.phase===4?'High':s.trim.phase===5?'Out of range':s.trim.scan===2?'PC8':'Pitch calibration')
  if(!raf&&(calibrating||s.count<s.refreshUntil||s.dancing)&&typeof requestAnimationFrame==='function')
   raf=requestAnimationFrame(later)
 }
 enable.onclick=()=>{
  const p=get()
  if(!available(p))return
  enableWarpsButton(p,!warpsScan(p))
  refresh()
  notify(warpsScan(p)?'Original carrier switch':'Direct · 8 modes')
 }
 attachWarpsButton(button,get,message=>{refresh();notify(message)})
 refresh()
 return refresh
}
