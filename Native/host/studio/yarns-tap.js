// MI yarns/ui.cc · Ui::TapTempo(). One millisecond counter per live
// instrument. A saved Multi keeps its BPM, never partial gestures.
import {active} from './yarns-state.js'
const sessions=new WeakMap()
export function clearYarnsTap(p){sessions.delete(p)}
export function tapYarns(p,ms=performance.now()){
 if(!active(p)||p.yarns.external&&!p.yarns.handoff){
  clearYarnsTap(p)
  return {changed:false,text:active(p)?'MIDI clock selected.':'Select MIDI / CV to tap.'}
 }
 const now=Math.floor(ms)>>>0
 let s=sessions.get(p)
 const delta=s?(now-s.time)>>>0:1500
 // A first host tap always primes. A program change or manual tempo edit
 // also starts a fresh series, even if the previous press was recent.
 if(delta>=1500||s.yarns!==p.yarns||s.bpm!==p.bpm){
  sessions.set(p,{time:now,yarns:p.yarns,bpm:p.bpm,sum:0,count:0})
  return {changed:false,text:'Tap again within 1.5 seconds.'}
 }
 s.time=now
 s.sum=(s.sum+Math.max(250,delta))>>>0
 s.count=(s.count+1)>>>0
 const bpm=Math.floor((Math.imul(s.count,60000)>>>0)/s.sum)
 // Start over before a wrapped 32-bit numerator could enter MIDI clock
 // mode (39) or leave the valid internal range of a Studio patch.
 if(!(bpm>=40&&bpm<=240)){clearYarnsTap(p);return tapYarns(p,now)}
 const tookOver=p.yarns.external,changed=tookOver||p.bpm!==bpm
 if(tookOver)p.yarns.external=false
 s.bpm=p.bpm=bpm
 return {changed,tookOver,text:(tookOver?'Internal · ':'')+bpm+' BPM · '+s.count+(s.count===1?' interval':' intervals')}
}

// Called only when a Rack changes settings. Toggle the DIN signature on
// legacy resets, keeping it stable across firmware tempo edits, even if
// the option itself is turned on or off while MIDI clock is selected.
const signatures=new WeakMap()
export function routeClock(instrument){
 const y=instrument.p.yarns
 let s=signatures.get(instrument)
 if(!s){
  s={external:y.external,flag:+y.external};signatures.set(instrument,s)
 }else if(s.external!==y.external){
  if(!y.handoff)s.flag^=1
  s.external=y.external
 }
 return s.flag
}
