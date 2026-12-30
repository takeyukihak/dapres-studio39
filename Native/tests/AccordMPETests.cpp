#include "../host/AccordMPE.h"
#include <cassert>
#include <cstdio>
int main(){
 AccordMPE m;
 auto send=[&](int code,int x,int y=0){m.midi(code,x,y);};
 send(0x90,45,115);assert(m.active==0);
 send(0x91,48,95);send(0xe1,0,96);assert(m.pitch()==72);
 send(0x92,60,100);assert(m.pitch()==60);
 send(0xe1,0,32);send(0xb1,74,3);send(0xd1,113);
 assert(m.slide()==64&&m.pressure()==0);
 send(0x82,60);assert(m.pitch()==24&&m.slide()==3&&m.pressure()==113);
 send(0x81,48);send(0xe1,0,64);assert(m.pitch()==24&&!m.active);
 send(0xe0,0,96);assert(m.pitch()==25);
 for(int i=0;i<4;i++){
  m.configure(48,2,i,0);send(0x91,48,64);send(0xb1,74,17);send(0xd1,96);
  send(0x81,48);send(0xb1,74,48);send(0xd1,32);
  assert(m.pressure()==(i>=2?96:32));assert(m.slide()==(i==0||i==3?17:48));
 }
 send(0xb2,101,0);send(0xb2,100,0);send(0xb2,6,12);assert(m.member==12);
 send(0xb0,101,0);send(0xb0,100,0);send(0xb0,6,60);assert(m.master==24);
 send(0xb0,100,6);send(0xb0,6,15);assert(m.master==2&&m.member==48);
 send(0x91,65,64);send(0x92,55,50);send(0x93,59,80);
 assert(m.active==3);m.configure(48,2,0,1);assert(m.active==2);
 m.configure(48,2,0,2);assert(m.active==1);
 send(0xb0,64,127);send(0x81,65);assert(m.active==1);
 send(0xb0,64,0);assert(m.active==3);
 float a=m.advance(0);send(0xe3,0,96);float b=m.advance(100);
 assert(b>a&&b<m.pitch());
 send(0xb0,123,0);assert(!m.active);
 send(0x9f,64,123);send(0x92,64,86);send(0x92,64,0);assert(m.active==15);
 send(0xbf,120,0);assert(!m.active);
 puts("PASS lower zone, per-channel pressure and CC74, held pitch, four release states, RPN 0/6, master bend, priorities, sustain, glide, equal notes, panic");
}
