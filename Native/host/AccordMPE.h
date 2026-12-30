// Accord lower-zone 1M adapter. See licenses/Yarns-MPE.txt.
// Fixed storage, one current note per member channel. No allocations during MIDI.
#pragma once
#include <algorithm>
#include <cstdint>
#include <cmath>
struct AccordMPE {
 struct Finger {
  int key=-1,velocity=0,bend=8192,slide=64,pressure=0,msb=127,lsb=127;
  unsigned long long order=0;
  bool down=false,held=false;
 };
 Finger channels[16]{};
 int active=0,releaseChannel=0,priority=0,hold=0,member=48,master=2;
 int lastMember=-1,lastMaster=-1;
 unsigned long long counter=0;
 float heldPitch=0,heldPressure=0,heldSlide=64,velocity=0,current=-1;
 bool sustain=false,strike=false;
 void configure(int br,int mb,int hr,int np){
  if(lastMember!=br){member=lastMember=br;}
  if(lastMaster!=mb){master=lastMaster=mb;}
  hold=hr;
  if(priority!=np){priority=np;select();}
 }
 float pitch() const{
  const auto& f=channels[active];
  return (active?f.key+(f.bend-8192)*(member/8192.f):heldPitch)
       +(channels[0].bend-8192)*(master/8192.f);
 }
 float pressure()const{return active?channels[active].pressure:hold>=2?heldPressure:channels[releaseChannel].pressure;}
 float slide()const{return active?channels[active].slide:hold==0||hold==3?heldSlide:channels[releaseChannel].slide;}
 void select(){
  int winner=0;
  for(int i=1;i<16;i++){
   const auto& f=channels[i];const auto& best=channels[winner];
   if(!f.down&&!f.held)continue;
   if(!winner||((!priority||f.key==best.key)?f.order>best.order:priority==1?f.key<best.key:f.key>best.key))winner=i;
  }
  if(active&&!winner){
   const auto& f=channels[active];releaseChannel=active;
   heldPitch=f.key+(f.bend-8192)*(member/8192.f);
   heldPressure=f.pressure;heldSlide=f.slide;
  }
  if(winner!=active)strike=winner!=0;
  active=winner;
  if(active)velocity=channels[active].velocity/127.f;
 }
 void midi(int status,int a,int b){
  int ch=status&15,t=status&240;
  if(a<0||b<0||a>127||b>127)return;
  auto& f=channels[ch];
  if(t==224){f.bend=a+128*b;return;}
  if(t==208&&ch){f.pressure=a;return;}
  if(t==176){
   if(a==74&&ch)f.slide=b;
   if(a==101)f.msb=b;
   if(a==100)f.lsb=b;
   if(a==99||a==98)f.lsb=f.msb=127;
   if(a==6&&!f.msb){
    if(!f.lsb){if(ch)member=std::min(48,b);else master=std::min(24,b);}
    if(!ch&&f.lsb==6&&b){member=48;master=2;}
   }
   if(a==64&&!ch){
    sustain=b>=64;if(!sustain){for(auto& x:channels)x.held=false;select();}
   }
   if(a==123||a==120){
    if(ch)f.down=f.held=false;
    else{for(auto& x:channels)x.down=x.held=false;sustain=false;}
    select();
   }
   return;
  }
  if(!ch)return;
  if(t==144&&b){
   f.down=true;f.held=false;f.velocity=b;f.key=a;f.order=++counter;
   select();if(active==ch)strike=true;
  }else if((t==128||t==144)&&f.key==a&&f.down){f.down=false;f.held=sustain;select();}
 }
 float advance(float glideMs){
  float goal=std::clamp(pitch(),0.f,127.f);
  if(current<0||glideMs<=0)current=goal;
  else current+=(goal-current)*(1.f-std::exp(-1.f/glideMs));
  return current;
 }
};
