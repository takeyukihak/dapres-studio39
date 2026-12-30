// One tap history per device. A lock is performance state, never a patch
// setting. HandleTapButton runs every ten polls at the nominal 8 kHz.
const prior=new WeakMap()
export function gridPress(p,action='button',now=performance.now()){
 if(action==='resolution')return {action:4,bpm:0,text:'Resolution · pattern reset'}
 if(action==='unlock'||action==='reset'||(action==='button'&&p.extras[14])){
  prior.delete(p)
  return action==='unlock'?{action:3,bpm:0,text:'Tempo knob active'}:{action:1,bpm:0,text:'Pattern reset'}
 }
 const poll=10*Math.floor(now*.8),before=prior.get(p)
 prior.set(p,poll)
 if(before===undefined)return {action:0,bpm:0,text:'Tap again to set the tempo.'}
 const n=(poll-before)>>>0,bpm=n?Math.floor(480000/n):0
 if(bpm<30||bpm>480)return {action:3,bpm:0,text:'Outside 30–480 BPM. Tempo knob active.'}
 return {action:2,bpm,text:'Tap lock · '+bpm+' BPM'}
}
export function gridDispatch(s,event){
 if(s?.id==='grids'&&event)s.dsp.gridButton?.(event.action,event.bpm)
}
export function gridReadout(lock,external){
 return (external?'External clock · ':'')+(lock?'Tap lock '+lock+' BPM':'Tempo knob')
}
