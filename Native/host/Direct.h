// C translations of Studio 34 alternate engines for Frost and Resonance.
#pragma once
#include "gen/altrings.h"
#include "gen/altclouds.h"
#include "gen/altlenticular.h"
#include "gen/altovercast.h"
#include "wasm-rt-impl.h"
#include "wasm-rt-exceptions.h"
#include <vector>
#include <cstring>
namespace dapres {
struct Direct {
 w2c_altrings ring{};w2c_altclouds cloud{};
 w2c_altlenticular lens{};w2c_altovercast sky{};int family;
 bool isRing,ready=false,hit=false,active=false;
 float* io=nullptr;float* v=nullptr;
 int pos=0,note=60;float vol=1;double beat=1;
 wasm_rt_memory_t* mem=nullptr;
 std::vector<unsigned char> initial;
 float out[64]{};
 explicit Direct(int id):family(id),isRing(id==1){
  wasm_rt_init();
  int err=wasm_rt_impl_try();if(err)return;
  if(isRing){
   wasm2c_altrings_instantiate(&ring);w2c_altrings_0x5Finitialize(&ring);w2c_altrings_init(&ring);
   mem=w2c_altrings_memory(&ring);
   io=reinterpret_cast<float*>(mem->data+w2c_altrings_buffer(&ring));
   v=reinterpret_cast<float*>(mem->data+w2c_altrings_params(&ring));
  }else if(family==2){
   wasm2c_altlenticular_instantiate(&lens);w2c_altlenticular_0x5Finitialize(&lens);w2c_altlenticular_init(&lens);
   mem=w2c_altlenticular_memory(&lens);
   io=reinterpret_cast<float*>(mem->data+w2c_altlenticular_buffer(&lens));
   v=reinterpret_cast<float*>(mem->data+w2c_altlenticular_params(&lens));
  }else if(family==3){
   wasm2c_altovercast_instantiate(&sky);w2c_altovercast_0x5Finitialize(&sky);w2c_altovercast_init(&sky);
   mem=w2c_altovercast_memory(&sky);
   io=reinterpret_cast<float*>(mem->data+w2c_altovercast_buffer(&sky));
   v=reinterpret_cast<float*>(mem->data+w2c_altovercast_params(&sky));
  }else{
   wasm2c_altclouds_instantiate(&cloud);w2c_altclouds_0x5Finitialize(&cloud);w2c_altclouds_init(&cloud);
   mem=w2c_altclouds_memory(&cloud);
   io=reinterpret_cast<float*>(mem->data+w2c_altclouds_buffer(&cloud));
   v=reinterpret_cast<float*>(mem->data+w2c_altclouds_params(&cloud));
  }
  initial.assign(mem->data,mem->data+mem->size);ready=true;
 }
 ~Direct(){if(isRing)wasm2c_altrings_free(&ring);else if(family==2)wasm2c_altlenticular_free(&lens);else if(family==3)wasm2c_altovercast_free(&sky);else wasm2c_altclouds_free(&cloud);}
 std::array<unsigned char,4096> dx{};
 bool custom=false;
 void setDX(const unsigned char* data) noexcept {
  if(!ready||family!=3)return;
  if(wasm_rt_impl_try()){ready=false;return;}
  if(data){
   if(data!=dx.data())std::memcpy(dx.data(),data,dx.size());
   std::memcpy(mem->data+w2c_altovercast_staging(&sky),dx.data(),dx.size());
  }
  custom=data!=nullptr;
  w2c_altovercast_commitBank(&sky,custom);
 }
 void reset(){
  if(!ready)return;
  std::memcpy(mem->data,initial.data(),initial.size());
  if(custom)setDX(dx.data());
  pos=0;hit=active=false;beat=1;vol=1;std::memset(out,0,sizeof out);
 }
 Stereo voice(const Parameters&p,bool gate,float bend){
  if(!ready||!active)return {};
  if(!pos){
   v[0]=p.structure;v[1]=p.brightness;v[2]=p.damping;v[3]=p.position;v[4]=.52f;v[5]=v[6]=v[7]=v[8]=0;
   int err=wasm_rt_impl_try();if(err){ready=false;return {};}
   w2c_altrings_render(&ring,p.mode-13,std::clamp(note+int(std::round(bend)),0,120),hit,gate,0);hit=false;
  }
  Stereo y{io[pos]*vol,io[pos+48]*vol};pos=(pos+1)%48;return y;
 }
 Stereo effect(Stereo x,const Parameters&p,double bpm){
  if(!ready)return {};
  if(x.l!=0||x.r!=0)active=true;
  if(!active)return {};
  Stereo y{out[pos],out[32+pos]};
  int j=pos*3/2;
  io[j]=x.l;io[j+48]=x.r;
  if(pos&1){io[j+1]=x.l;io[j+49]=x.r;}
  if(++pos==32){
   pos=0;
   v[0]=p.position;v[1]=p.size;v[2]=p.density;v[3]=p.texture;v[4]=1;v[5]=p.spread;v[6]=p.feedback;v[7]=p.reverb;v[8]=p.scan;v[9]=0;
   bool trig=beat>=1;if(trig)--beat;
   int err=wasm_rt_impl_try();if(err){ready=false;return {};}
   if(family==2)w2c_altlenticular_render(&lens,p.study-23,60+int(std::round(p.pitch)),trig,beat<.2,p.freeze);
   else if(family==3){
    float settings[]={0,std::round(p.position*11),std::round(p.size*7),p.density,p.texture,p.spread,.15f,.16f,.5f,.78f,.2f,0,0,.05f,0,.32f,.45f,.5f,0,p.scan,.26f,p.feedback,.08f,.2f,.5f,0,.62f,.08f,.5f,.2f,p.reverb,1,.45f,.5f,.5f,0};
    std::copy_n(settings,36,v);
    w2c_altovercast_render(&sky,p.study-27,60+int(std::round(p.pitch)),trig,beat<.2,p.freeze);
   }else w2c_altclouds_render(&cloud,p.study-17,60+int(std::round(p.pitch)),trig,beat<.2,p.freeze);
   beat+=bpm/60000.;
   for(int k=0;k<32;k++)for(int c=0;c<2;c++){
    int offset=48*c+(k*3)/2;
    out[c*32+k]=k%2?.5f*(io[offset]+io[offset+1]):io[offset];
   }
  }
  return y;
 }
};
}
