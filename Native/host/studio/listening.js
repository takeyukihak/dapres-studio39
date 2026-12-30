// GPL-3.0-or-later. Process the final monitor only. Each stream owns its history.
import {Stage} from './stage.js'
import {Motion} from './motion.js'
import {eligible} from './endpoints.js'
export class Listener{
 constructor(){
  this.stage=new Stage()
  this.motion=new Motion()
  this.last=null;this.ready=false;this.enabled=false
 }
 reset(){
  this.stage.reset();this.motion.reset()
  this.ready=false;this.enabled=false
 }
 // The gesture advances once per millisecond of rendered audio. The display
 // clock, callback size and offline worker's wall time never drive playback.
 render(stereo,enabled,position){
  const place=this.motion.tick(position)
  this.enabled=enabled
  this.ready=true
  return this.stage.process(stereo,enabled,place.angle,place.distance)
 }
 // Only send the position used by the current block, never the whole path.
 stamp(packet){
  if(this.enabled){
   const {angle,distance,phase}=this.motion
   packet.motion={angle,distance,phase,
    renderedAngle:this.stage.angle,renderedDistance:this.stage.distance}
  }
  return packet
 }
 process(s){
  if(this.last!==s){
   this.reset();this.last=s
  }
  if(!s)return s
  // A gate or a voice cannot enter even the fade-out of a former stereo return.
  if(!eligible(s)){
   if(this.ready)this.reset()
   return s
  }
  return this.render(s,s.p.binaural===true,s.p.position)
 }
}
