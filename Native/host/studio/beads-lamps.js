// Beads, normal operating mode. See beads-lamps-notes.txt for upstream
// attribution, the distinction between PWM and screen colour, and timing.
import {mediaMeter} from './beads-media.js'
import {PanelLamps} from './panel-lamps.js'

// Each packet is local to one voice. Keep short gates anywhere in its window.
// Everything else (including the VU envelope) is the last rendered reading.
function sample(a,n,f,meta,p,ms,first,levels,offset=0){
 const e=p.extras,valid=!!f?.[63],extended=valid&&!!meta?.[4]
 const held=extended?meta[1]:+(e[10]===2)
 const seed=held||f?.[38]||0,freeze=valid?f[39]:+!!p.freeze
 a[n]=first?freeze:a[n]||freeze
 a[n+1]=first?seed:a[n+1]||seed
 a[n+2]=valid?Math.round(f[37]*255):0
 a[n+3]=valid?f[55]:0
 a[n+4]=valid?f[46]:1
 a[n+5]=extended?meta[0]:e[0]
 a[n+6]=extended?meta[2]:+(e[10]===0||e[10]===5)
 a[n+7]=ms&2047
 a[n+8]=e[0]
 a[n+9]=e[10]
 a[n+10]=+!!p.freeze
 a[n+11]=valid?1:0
 a[n+12]=1
 // The older direct path bypasses GainControl. Preserve its Studio input
 // meter, in full-scale units, without inventing an AGC or external gates.
 a[n+13]=!valid&&levels?Math.max(levels[offset+2]||0,levels[offset+3]||0):0
}
// 1,024-sample scope packets do not necessarily start on a codec boundary.
export function recordBeadsLamps(s,k,pos){
 const j=Math.floor(k/12)
 sample(s.beadsLamps,0,s.beadsFrames[j],s.beadsMeta?.[j],s.p,s.ms-1,!pos,s.levels)
}
// In rack mode a packet contains exactly 48 complete milliseconds.
export function captureBeadsLamps(s,a,n,b){
 for(let j=0;j<4;j++)
  sample(a,n,s.beadsFrames[j],s.beadsMeta?.[j],s.p,s.ms-1,!b&&!j,s.levels)
}

const swatch=['#ffffff','#009e9b','#e9a621','#d84478']
const palette=[[192,192,208],[0,255,192],[255,144,0],[128,0,48]]
const white='#ffffff',button='#d1d96f',off='#363839'
const whitePWM=v=>v?64+(v>>1):0
// Led enum order. Values are the actual timer compares including the RGB
// current sink inversion. Only the normal operating mode is represented.
export function beadsPWM(out,ms,media,reserve,one,freeze,locked,seed,adjusting,vu,e){
 const c=palette[media],gain=Math.fround(reserve*(one?.5:1))
 const r=Math.fround(Math.fround(c[0]*gain)*gain)
 out[0]=255-Math.trunc(r)
 out[1]=255-Math.trunc(Math.fround(c[1]*gain))
 out[2]=255-Math.trunc(Math.fround(c[2]*gain))
 out[3]=freeze?255:0
 let t=(ms&2047)>>2
 if(t>=256)t=511-t
 out[4]=locked?64+((t*3)>>2):seed?255:0
 out[5]=whitePWM(adjusting?(ms&128?128:0):vu)
 for(let j=0;j<3;j++){
  const v=e[18]===3?e[19+j]>>1:e[18]===j?128:0
  out[6+j]=whitePWM(v)
 }
 return out
}
function light(part,color,level){
 const ink=level>0?color:off
 if(part.ink!==ink){
  part.cap.backgroundColor=ink
  part.el.setProperty('--led',ink)
  part.ink=ink
 }
 const opacity=level>0?level:1
 if(part.opacity!==opacity)part.cap.opacity=part.opacity=opacity
}
export class BeadsLamps extends PanelLamps{
 constructor(){
  super()
  this.pwm=new Uint8Array(9)
 }
 attach(c,el,cap){
  if(c.kind==='led'||c.slot===2||c.slot===3)
   this.parts[c.slot]={el:el.style,cap:cap.style}
 }
 single(p,f){
  if(f?.beadsLamps){this.paint(p,f.beadsLamps,0);return}
  if(!f?.beads){this.paint(p,null,0);return}
  const ms=Math.floor((f.rendered??f.time??0)/48)
  sample(this.packet,0,f.beads,null,p,ms,true,f.stats,124)
  this.paint(p,this.packet,0)
 }
 paint(p,a=this.last,n=this.offset){
  if(!a||a.length<n+16||!a[n+12])a=null
  this.last=a;this.offset=n
  const l=this.parts,e=p.extras
  const live=a&&!!a[n+11]===!!e[16]
  // Local controls change while stopped too. A changed control takes
  // precedence until the processor acknowledges the new request.
  const media=live&&a[n+8]===e[0]?a[n+5]:e[0]
  const readSeed=live&&a[n+9]===e[10]
  const freeze=live&&a[n+10]===+!!p.freeze?a[n]:p.freeze
  const locked=readSeed?a[n+6]:e[10]===0||e[10]===5
  const seed=readSeed?a[n+1]:e[10]===2
  const reserve=live?a[n+4]:1
  const pwm=beadsPWM(this.pwm,live?a[n+7]:1023,media,reserve,e[5],
    freeze,locked,seed,live&&a[n+3],live?a[n+2]:0,e)
  const color=palette[media]
  const intensity=(765-pwm[0]-pwm[1]-pwm[2])/(color[0]+color[1]+color[2])
  const meter=mediaMeter(p)
  light(l[7],meter||swatch[media],meter?1:intensity)
  light(l[2],button,pwm[3]/255)
  light(l[3],button,pwm[4]/255)
  light(l[28],white,!e[16]&&live?Math.min(1,3.5*a[n+13]):pwm[5]/191)
  light(l[13],white,e[16]?pwm[6]/128:0)
  light(l[14],white,e[16]?pwm[7]/128:0)
  light(l[21],white,e[16]?pwm[8]/128:0)
 }
}
