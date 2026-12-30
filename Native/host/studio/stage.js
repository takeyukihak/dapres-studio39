// SPDX-License-Identifier: GPL-3.0-or-later
// D’APRÈS • stereo headphone stage at 48 kHz. One instance per output.
import { Ears } from './ears.js'
import { filters } from './stage-bank.js'

const taps = 112, frames = 48, span = taps * 2, ramp = 960
const wrap = x => ((x + 180) % 360 + 360) % 360 - 180
const clamp = (x,a,b) => Math.max(a,Math.min(b,x))
const radius = 1.4 / Math.sqrt(3)
const halfWidth = d => d === 1.4 ? 30 : Math.atan(radius / d) * 180 / Math.PI

// The table stores near and far filters. Positive stage azimuth is right.
function speaker(out, offset, az){
 const x = wrap(az), cell = Math.abs(x) / 5
 const row = Math.min(Math.floor(cell), 35), t = cell - row
 const a = row * span, b = a + span
 const left = offset + (x > 0 ? taps : 0)
 const right = offset + (x > 0 ? 0 : taps)
 for(let k = 0; k < taps; k++){
  out[left+k] = filters[a+k] + t*(filters[b+k]-filters[a+k])
  out[right+k] = filters[a+taps+k] + t*(filters[b+taps+k]-filters[a+taps+k])
 }
}
function prepare(out, angle, d){
 const width = halfWidth(d)
 speaker(out, 0, angle-width)
 speaker(out, span, angle+width)
 // Both virtual speakers can reach the same ear first. Tame the broad
 // centre-level rise there, without a signal-dependent gain controller.
 let power=0
 for(let k=0;k<span;k++){
  const v=out[k]+out[k+span]
  power+=v*v
 }
 const trim=clamp(Math.pow(1.8208336050339802/power,.35),.8,1.08)
 for(let k=0;k<2*span;k++) out[k]*=trim
}
// Evaluate at the physical transit time beyond the reference listening radius.
// Cubic interpolation away from the causal boundary, linear for the first sample.
function read(buf, head, delay){
 const lag = Math.floor(delay), x = delay-lag, p = head-lag
 const b = buf[p&1023], c = buf[(p-1)&1023]
 if(lag === 0) return b+x*(c-b)
 const a = buf[(p+1)&1023], d = buf[(p-2)&1023]
 return b + x * ((c-a) + x * ((2*a-5*b+4*c-d) + x*(3*(b-c)+d-a))) * .5
}

export class Stage extends Ears {
 constructor(){
  super()
  this.rawL = new Float32Array(1024)
  this.rawR = new Float32Array(1024)
  this.histL = new Float32Array(taps-1+frames)
  this.histR = new Float32Array(taps-1+frames)
  this.prev = new Float32Array(2*span)
  this.next = new Float32Array(2*span)
  this.reset()
 }
 reset(){
  super.reset()
  if(!this.rawL) return // Ears constructor calls reset before the new buffers exist.
  this.rawL.fill(0); this.rawR.fill(0)
  this.histL.fill(0); this.histR.fill(0)
  this.head = this.lowL = this.lowR = this.angle = 0
  this.distance = 1.4
  this.stationary = true
  prepare(this.prev, 0, 1.4)
 }
 process(stereo, enabled, angle=0, distance=1.4){
  angle = Number.isFinite(angle) ? wrap(angle) : 0
  distance = Number.isFinite(distance) ? clamp(distance,.5,6) : 1.4
  const l = stereo.left, r = stereo.right, hl = this.histL, hr = this.histR
  const rawL = this.rawL, rawR = this.rawR
  const first = this.fresh, neutral = angle === 0 && distance === 1.4
  let head = this.head
  if(!this.stationary && neutral && this.angle===0 && this.distance===1.4){
   for(let i=frames;i<hl.length;i++){
    this.mid[i]=.5*(hl[i]+hr[i]); this.side[i]=.5*(hl[i]-hr[i])
   }
   this.stationary=true
  }
  hl.copyWithin(0,frames); hr.copyWithin(0,frames)
  if(this.stationary && neutral){
   // Delegate the reference pose exactly, including the original fade law.
   for(let i=0;i<frames;i++){
    hl[taps-1+i]=l[i]; hr[taps-1+i]=r[i]
    rawL[head]=l[i]; rawR[head]=r[i]; head=(head+1)&1023
    this.lowL+=.54*(l[i]-this.lowL); this.lowR+=.54*(r[i]-this.lowR)
   }
   this.head = head
   return super.process(stereo,enabled)
  }
  this.stationary = false
  if(first){
   this.angle = angle; this.distance = distance
   prepare(this.prev,angle,distance)
   this.step = enabled ? ramp : 0; this.fresh = false
  }
  const delta = wrap(angle-this.angle), radial = distance-this.distance
  const newAngle = Math.abs(delta)<.0001 ? angle : wrap(this.angle+clamp(delta*.065,-2.5,2.5))
  const newDistance = Math.abs(radial)<1e-6 ? distance : this.distance+clamp(radial*.045,-.032,.032)
  const prev = this.prev, next = this.next
  const moving = this.angle!==newAngle || this.distance!==newDistance
  if(moving) prepare(next,newAngle,newDistance)
  const dry = !enabled && !this.step
  let step=this.step, lowL=this.lowL, lowR=this.lowR
  for(let i=0;i<frames;i++){
   const t=(i+1)/frames, d=this.distance+t*(newDistance-this.distance)
   rawL[head]=l[i]; rawR[head]=r[i]
   const delay = Math.max(0,d-1.4) * (48000/343)
   const a = read(rawL,head,delay), b = read(rawR,head,delay)
   head=(head+1)&1023
   lowL+=.54*(a-lowL); lowR+=.54*(b-lowR)
   const air = .76*(d-1.4)/(d+1.4)
   const gain = 2.3/(d+.9)
   hl[taps-1+i] = gain*(a+air*(lowL-a))
   hr[taps-1+i] = gain*(b+air*(lowR-b))
   if(dry) continue
   let left=0, right=0, endL=0, endR=0
   for(let k=0,j=taps-1+i;k<taps;k++,j--){
    const x=hl[j], y=hr[j]
    left  += x*prev[k] + y*prev[span+k]
    right += x*prev[taps+k] + y*prev[span+taps+k]
    if(moving){
     endL += x*next[k] + y*next[span+k]
     endR += x*next[taps+k] + y*next[span+taps+k]
    }
   }
   if(moving){
    left+=t*(endL-left); right+=t*(endR-right)
   }
   const peak = Math.max(Math.abs(left),Math.abs(right))
   if(peak>.95){
    const over=peak-.95, scale=(.95+over/(1+20*over))/peak
    left*=scale; right*=scale
   }
   if(enabled ? step<ramp : step>0) step+=enabled ? 1 : -1
   const q=step/ramp, wet=q*q*(3-2*q)
   this.left[i]=l[i]+wet*(left-l[i])
   this.right[i]=r[i]+wet*(right-r[i])
  }
  this.head=head; this.step=step
  this.lowL=lowL; this.lowR=lowR
  this.angle=newAngle; this.distance=newDistance
  if(moving){this.prev=next;this.next=prev}
  return dry ? stereo : this
 }
}
