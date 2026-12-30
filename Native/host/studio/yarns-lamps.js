// Yarns, normal UI mode. Raw readings are the four firmware brightness
// bytes, not the physical gate outputs. See yarns-lamps-notes.txt.
import {PanelLamps} from './panel-lamps.js'
import {active} from './yarns-state.js'

// Latch the brightest observed poll for one screen packet. Keep the final
// poll separately for people inspecting the signal at the packet boundary.
function observe(s,a,n,offset,first){
 const d=s.dsp
 if(!d?.yarnsLeds){a[n+9]=0;return}
 const words=s.yarnsLedWords??=new Uint8Array(d.memory.buffer,d.yarnsLeds(),8)
 const mode=s.midi?.prev?s.midi.layout:-1
 const reset=first||!a[n+9]||mode!==a[n+8]
 for(let j=0;j<4;j++){
  const x=words[offset+j]
  a[n+j]=reset?x:Math.max(a[n+j],x)
  a[n+4+j]=x
 }
 a[n+8]=mode;a[n+9]=1
}
// A Studio packet can start or stop inside the current millisecond.
// The new poll is visible from sample 42, never earlier.
export function recordYarnsLamps(s,k,pos){
 const a=s.yarnsLamps??=new Float32Array(16)
 observe(s,a,0,k<42?0:4,!pos)
}
export function captureYarnsLamps(s,a,n,b){
 if(!b)observe(s,a,n,0,true)
 observe(s,a,n,4,false)
}

// ChannelLeds::Write increments an 8-bit counter by 16 every 1 ms and
// drives each pin high iff its brightness is greater than the counter.
export const yarnsDuty=x=>((x+15)>>4)/16
export class YarnsLamps extends PanelLamps {
 single(p,f){this.paint(p,f?.yarnsLamps??f?.midi?.lamps??f?.driverMidi?.lamps??null,0)}
 paint(p,a=this.last,n=this.offset){
  if(!a||a.length<n+16||!a[n+9])a=null
  this.last=a;this.offset=n
  const ready=a&&a[n+8]===(active(p)?p.yarns.layout:-1)
  for(let j=0;j<4;j++){
   const part=this.parts[11+4*j]
   if(!part)continue
   const power=ready?yarnsDuty(a[n+j]):0
   if(part.power===power)continue
   part.power=power
   const color=power?'#fd5044':'#363839'
   part.el.setProperty('--led',color)
   part.cap.backgroundColor=color
   part.cap.opacity=power||1
  }
 }
}
