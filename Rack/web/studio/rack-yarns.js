// The two inputs below belong to Studio. The physical MIDI DIN sockets
// remain MIDI-only. Route decoded Note On and Note Off through MidiRun,
// leaving Multi to assign voices and produce its own DAC and gate signals.
import {active} from './yarns-state.js'
function ports(p,input){
 if(!active(p))return
 input('yarns:0','Studio gate',null,'gate')
 input('yarns:1','Studio V/oct',null,'pitch')
}
function prepare(s){
 // Reserve a second event budget for local gates so a sustained DIN
 // chord can coexist with gate transitions at every sample in the block.
 s.midi.rackEvent=s.dsp.yarnsRackEvent
 const r=s.rackYarns??={gate:null,pitch:null,plug:false,high:false,
  count:0,held:new Uint8Array(8),layout:-1,ext:false,note:-1,channel:0,phase:1,end:0}
 r.gate=r.pitch=null
}
function send(s,j,bus){
 if(j!==0&&j!==1)throw new Error('Unknown Yarns input')
 // An external gate suppresses Instrument's automatic startup strike.
 // A subsequent rack strike, including one at frame zero, remains explicit.
 if(j===0&&!s.ms)s.forced=false
 return ()=>{if(j===0)s.rackYarns.gate=bus;else s.rackYarns.pitch=bus}
}
function off(m,r,t){
 if(r.note<0)return
 for(let i=0;i<r.count;i++)m.event([t,0x80+r.channel,r.held[i],0])
 r.count=0
 r.note=-1
}
function apply(s){
 const p=s.p,y=p.yarns,m=s.midi,r=s.rackYarns
 if(!active(p)){r.layout=-1;return}
 if(r.layout!==y.layout||(!y.handoff&&r.ext!==y.external)){
  // MidiRun will reinitialise Multi during this block.
  r.layout=y.layout;r.ext=y.external;r.note=-1;r.phase=1;r.high=r.plug=false
 }
 r.ext=y.external
 const plug=!!r.gate||!!s.dinPlug||!!s.hostMidi
 if(r.plug!==plug){
  off(m,r,m.frame)
  r.plug=plug;r.high=false;r.phase=1
 }
 const speed=p.bpm/2880000,channel=y.parts[0].settings[0]&15
 // Internal notes last 45% of a quarter. An inserted gate overrides the
 // internal source even at zero volts. Strike remains available on demand.
 const strike=s.forced&&(s.ms>0||plug||s.userStrike)
 s.userStrike=false
 for(let k=0;k<48;k++){
  const t=m.frame+k
  const high=!!r.gate&&r.gate[k]>=(r.high?.5:1)
  const up=high&&!r.high,down=!high&&r.high
  r.high=high
  const clock=!plug&&!y.external&&r.phase>=1-1e-10
  if(down||t>=r.end)off(m,r,t)
  if(clock||up||(!k&&strike)){
   off(m,r,t)
   const cv=r.pitch?r.pitch[k]:0
   r.note=Math.max(0,Math.min(127,Math.round(p.note+12*cv)))
   r.channel=channel
   r.held[0]=r.note;r.count=1
   if(!p.original&&y.intervals)for(const offset of y.intervals){
    if(r.note+offset<=127)r.held[r.count++]=r.note+offset
   }
   for(let i=0;i<r.count;i++)m.event([t,0x90+channel,r.held[i],100])
   r.end=high?Infinity:t+Math.round(.45/speed)
   r.phase=clock?Math.max(0,r.phase-1):0
  }
  if(!plug&&!y.external)r.phase+=speed
 }
}
function restore(s){s.midi.frame+=48}
export const yarnsBank={ports,prepare,send,apply,restore}
