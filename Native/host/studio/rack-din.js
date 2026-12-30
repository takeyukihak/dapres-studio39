// Decoded MIDI, kept outside the signed voltage summing path. No hardware I/O.
import {edgeMidiPlug,edgeMidiConfig} from './edges-midi.js'
import {active} from './yarns-state.js'
import {routeClock} from './yarns-tap.js'
export const DIN='din'
export function compatible(a,b){
 return (a===DIN)===(b===DIN)
}
// One physical input, optional host fan-out, no MIDI echo loops. The small
// graph is validated on patch edits, never during the sample loop.
export function acceptDin(parents,e,a,b){
 if(e.out!==DIN&&e.input!==DIN)return true
 if(e.out!==DIN||e.input!==DIN||e.amount!==1||!active(a)||(b?.id!=='grids'&&b?.id!=='edges'&&!active(b))||parents.has(e.to))return false
 if(b?.id==='edges'&&!edgeMidiConfig(b.edgesMidi))return false
 for(let n=e.from;n!==undefined;n=parents.get(n))if(n===e.to)return false
 parents.set(e.to,e.from)
 return true
}
export function checkDin(nodes,edges){
 if(!edges.some(e=>e.out===DIN||e.input===DIN))return
 const parents=new Map(),info=new Map(nodes.map(n=>[n.key,n.p]))
 for(const e of edges)if(!acceptDin(parents,e,info.get(e.from),info.get(e.to)))throw Error('Invalid MIDI DIN route')
}
export function dinCable(e,src,dst,loop){
 const c={...e,midi:true,parent:src,source:src.s.midi,previous:loop?new Uint8Array(16384):null,
  size:0,count:0,dropped:0,last:0,readLoss:src.s.midi.skip,pastLoss:0}
 dst.din=c
 return c
}
export function snapshotDin(c){
 const m=c.source,n=m.outSize||0
 c.pastLoss=m.skip
 c.size=n
 for(let i=0;i<n;i++)c.previous[i]=m.messages[i]
}
// A layout change can drop an outstanding Note Off. Reset the affected
// receivers once, propagating to all subsequent links, even on a knob edit.
export function syncDin(rows){
 for(const row of rows){
  const grid=row.s.id==='grids',edge=row.s.id==='edges'
  if(!grid&&!edge&&row.s.id!=='yarns')continue
  let signature=(grid||edge)&&row.din?row.s.id+'/'+(+!!row.din.previous):'',r=grid||edge?row.din?.parent:row
  if(edge&&row.din){
   const config=edgeMidiConfig(row.s.p.edgesMidi)
   signature+='/'+config.mode+'/'+config.channel
  }
  // Flush both ends of a latency change. Removing an analogue return at
  // the exact block containing a Note Off must never lose that release.
  if(row.din)while(r){
   const y=r.s.p.yarns
   signature+='|'+r.key+'/' +y.layout+'/'+routeClock(r.s)+'/'+(+!!r.din?.previous)
   for(const part of y.parts){
    const a=part.settings
    signature+='.'+part.mode+'-'+a[16]
    for(let k=0;k<6;k++)signature+='-'+a[k]
   }
   r=r.din?.parent
  }
  const s=row.s
  if((s.dinSignature||'')!==signature){
   if(grid)s.dsp.gridDin(+!!row.din)
   else if(edge)edgeMidiPlug(s,!!row.din)
   else{
    s.midi.clear()
    if(s.rackYarns)s.rackYarns.layout=-1
   }
   if(row.din)row.din.flush=true
  }
  if(!s.ms&&signature&&!s.dinSignature)s.forced=false
  s.dinSignature=signature
  s.dinPlug=!!row.din
 }
}
export function sendDin(c,s){
 const m=s.midi,src=c.source
 const q=c.previous||src.messages,n=c.previous?c.size:src.outSize
 c.count=0
 if(c.flush){c.flush=false;if(c.previous)return}
 const skipped=c.previous?c.pastLoss:src.skip,lost=Math.max(0,skipped-c.readLoss)
 c.readLoss=skipped
 if(!n&&!lost)return
 // Edges polls its own UART. Never leave a note on after an overrun.
 if(s.id==='edges'){
  let ok=!lost
  for(let i=0;i<n&&ok;i+=4)ok=s.dsp.edgesMidi(q[i],q[i+1],q[i+2],q[i+3])
  if(!ok){
   s.dsp.edgesCommand(2)
   c.dropped+=lost+n/4;c.last=0
  }else if(n){
   c.count=n/4;c.last=q[n-3]*65536+q[n-2]*256+q[n-1]
  }
  return
 }
 // Grids polls a serial receiver. Keep channel data in the byte stream
 // since it affects the arrival time of subsequent real-time messages.
 if(s.id==='grids'){
  if(lost){
   s.dsp.gridDin(1)
   c.dropped+=lost+n/4;c.last=0
   return
  }
  for(let i=0;i<n;i+=4){
   if(!s.dsp.gridMidi(q[i],q[i+1],q[i+2],q[i+3])){c.dropped++;continue}
   c.last=q[i+1]*65536+q[i+2]*256+q[i+3]
   c.count++
  }
  return
 }
 // Reserve events for setup, paired note releases and Studio key presses.
 // A detected loss follows the MIDI chain and clears any downstream hold.
 // Reject a burst atomically so an orphan Note On cannot hang downstream.
 const room=m.rackEvent?512:248-4*(1+(s.p.original?0:s.p.yarns.intervals?.length||0))
 if(lost||n/4+m.queue.length>room){
  c.dropped+=lost+n/4;m.skip+=lost+n/4;m.clear()
  c.last=0
  if(s.rackYarns)s.rackYarns.layout=-1
  return
 }
 for(let i=0;i<n;i+=4){
  m.event([m.frame+q[i],q[i+1],q[i+2],q[i+3]])
  c.last=q[i+1]*65536+q[i+2]*256+q[i+3]
 }
 c.count=n/4
}
