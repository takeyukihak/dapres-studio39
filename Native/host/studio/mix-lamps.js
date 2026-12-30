// Hardware indicator drives for Blinds, Shades, Veils and Links.
// Signed peaks remain separate so a bipolar signal can illuminate both dies.
// See mix-notes.txt for pin records, current law and display assumptions.
import {PanelLamps} from './panel-lamps.js'
import {loaded} from './mix-load.js'
import {linksGain} from './links-load.js'
export const mixLights=id=>id==='blinds'||id==='shades'||id==='veils'||id==='links'
const green='#69dc97',red='#fd5044',mint='#72ebd2',pink='#fd93c1',amber='#f5ce39',off='#363839'
const links=[0,3,5]
function peak(a,i,data,start,length,stride=1,scale=1){
 let pos=a[i],neg=a[i+1]
 for(let k=start;k<start+length;k+=stride){
  const x=data[k]*scale
  if(x>pos)pos=x
  if(-x>neg)neg=-x
 }
 a[i]=pos;a[i+1]=neg
}
function drives(p,a,n,raw,patch,solo,receivers){
 const id=p.id,isLinks=id==='links',count=isLinks||id==='shades'?3:4
 // Blinds and Veils sense the amplifier output, Links the common node.
 // Shades' feedback and sense points are already on the jack side of R4.
 const scale=id==='shades'?1:loaded(p,isLinks?51:id==='veils'?510:402)
 for(let j=0;j<count;j++){
  const channel=isLinks?links[j]:j
  const plugged=patch?.[channel]
  const inverse=isLinks&&p.extras?.[11]?1/linksGain(p,channel,plugged,receivers):plugged?1/scale:1
  if(solo)peak(a,n+2*j,raw,1024*channel,1024,1,inverse)
  else peak(a,n+2*j,raw[channel],0,48,1,inverse)
 }
}
export function captureMixLamps(s,a,n,b){
 const c=s.circuit
 if(!b)a.fill(0,n,n+16)
 drives(s.p,a,n,c.raw,c.io.patched,false,c.engine.receivers)
 const g=c.engine.gainPeak
 if(g)for(let j=0;j<8;j++)if(g[j]>a[n+8+j])a[n+8+j]=g[j]
}
// Slider B is driven through 24.9k. E returns to ground through 24.9k
// and to a virtual ground through 1M. The servo sets E to 2.5 - Vcontrol.
// Current in mA, ideal matched 2164, nominal 33 mV/dB, bounded driver.
export function sliderCurrent(gain){
 if(!(gain>0))return 0
 const v=2.5+.66*Math.log10(gain),conductance=1/24.9+1/1000
 return conductance*Math.max(0,Math.min(v,(10.5-2.1)/(1+24.9*conductance)))
}
function shine(light,tint,power){
 if(!light)return
 const ink=power>0?tint:off
 if(light.ink!==ink){
  light.cap.backgroundColor=ink
  light.el.setProperty('--led',ink)
  light.ink=ink
 }
 const opacity=power>0?.14+.86*Math.sqrt(Math.min(1,power)):1
 if(light.opacity!==opacity){light.cap.opacity=opacity;light.opacity=opacity}
}
function dual(light,plus,minus,series){
 const a=plus/series,b=minus/series
 const tint=a>2*b?green:b>2*a?red:amber
 shine(light,tint,Math.max(a,b)/3)
}
const greenSteps=Array.from({length:33},(_,i)=>
 'rgb('+Math.round(54+i*1.2)+','+Math.round(56+i*5.5)+','+Math.round(57+i*2.9)+')')
function slide(light,gain){
 if(!light)return
 const step=Math.min(32,Math.round(32*Math.sqrt(sliderCurrent(gain)/.145)))
 if(step===light.step)return
 light.step=step
 // Scope to the existing slider stripe. The cap keeps its original contrast.
 light.cap.setProperty('--s',greenSteps[step])
 light.cap.setProperty('--rp-silver',greenSteps[step])
}
export class MixLamps extends PanelLamps{
 attach(c,el,cap){
  if(c.kind==='slider'||c.kind==='led')this.parts[c.slot]={el:el.style,cap:cap.style}
 }
 single(p,f){
  if(!f?.jack){this.paint(p,null,0);return}
  const a=this.packet
  a.fill(0)
  drives(p,a,0,f.jack,f.patched||p.wires?.patched,true)
  if((p.id==='blinds'||p.id==='veils')&&f.stats)
   for(let j=0;j<4;j++)peak(a,8+2*j,f.stats,j,f.stats.length,8)
  this.paint(p,a,0)
 }
 paint(p,a=this.last,n=this.offset){
  if(!a||a.length<n+16)a=null
  this.last=a;this.offset=n
  const l=this.parts,id=p.id
  for(let j=0;j<(id==='links'||id==='shades'?3:4);j++){
   const k=n+2*j,pos=a?a[k]:0,neg=a?a[k+1]:0
   if(id==='links')dual(l[1+5*j],pos,neg,1)
   if(id==='shades'){
    if(p.extras[6]===1)dual(l[8+3*j],pos,neg,1)
    else{
     shine(l[7+4*j],mint,(pos/39)/.16)
     shine(l[10+4*j],pink,(neg/39)/.16)
    }
   }
   if(id==='blinds'){
    dual(l[9+9*j],pos,neg,2.4)
    const drive=33.2/6.65
    dual(l[10+9*j],a?a[k+8]*drive:0,a?a[k+9]*drive:0,2.4)
   }
   if(id==='veils'){
    dual(l[p.mode===1?8+7*j:24+j],pos,neg,2.4)
    if(!p.mode)slide(l[12+j],a?a[k+8]:0)
   }
  }
 }
}
