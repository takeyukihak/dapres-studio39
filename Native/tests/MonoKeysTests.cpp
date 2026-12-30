// Standalone C++17 test. No audio host or sample data required.
#include "../host/MonoKeys.h"
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <random>
#define REQUIRE(cond) do {if(!(cond)){std::fprintf(stderr,"FAIL line %d: %s\n",__LINE__,#cond);std::exit(1);}} while(false)
int main(){
    MonoKeys k;
    REQUIRE(!k.down() && k.pitch()==-1);
    REQUIRE(k.midi(144,60,96).trigger);
    k.midi(144,64,103);
    REQUIRE(k.note()==64 && k.midi(128,64,0).trigger);
    REQUIRE(k.note()==60 && k.velocity()==96/127.f);
    k.midi(145,60,119); // distinct channel, identical pitch
    k.midi(129,60,64);
    REQUIRE(k.note()==60 && k.velocity()==96/127.f);
    k.midi(144,60,105); // two matching note-offs required
    k.midi(144,60,0);
    REQUIRE(k.down());
    k.midi(176,64,127);k.midi(128,60,0);
    REQUIRE(k.down());
    k.midi(176,64,0);
    REQUIRE(!k.down());
    k.midi(224,127,127);k.midi(144,60,103);
    REQUIRE(k.pitch()==62);
    k.midi(225,0,0);k.midi(145,72,96);
    REQUIRE(k.pitch()==70);
    REQUIRE(k.midi(177,120,0).mute && k.pitch()==62);
    k.midi(176,121,0);REQUIRE(k.pitch()==60);
    k.midi(176,123,0);REQUIRE(!k.down());
    k.midi(144,127,80);k.midi(224,127,127);REQUIRE(k.pitch()==127);
    k.midi(144,0,100);k.midi(224,0,0);REQUIRE(k.pitch()==0);
    k.reset();
    for(int i=0;i<2048;++i)k.midi(144+i/128,i%128,127);
    for(int i=2047;i>=0;--i){
        REQUIRE(k.note()==i%128);
        k.midi(128+i/128,i%128,0);
    }
    REQUIRE(!k.down());
    // Compare the fixed linked list against a deliberately slow scanning model.
    struct Slot {int held=0,order=0,velocity=0;};
    std::array<Slot,2048> model{};
    bool pedal[16]={}; int bend[16]={};
    std::mt19937 r(35);
    for(int n=1;n<=30000;++n){
        const int ch=r()%16,a=r()%128,b=r()%128,i=128*ch+a;
        auto& s=model[i];
        switch(r()%10){
        case 0:case 1:case 2:case 3:
            k.midi(144+ch,a,1+b%127);
            ++s.held;s.order=n;s.velocity=1+b%127;break;
        case 4:case 5:case 6:
            k.midi((b&1?128:144)+ch,a,0);
            if(s.held && !--s.held && !pedal[ch]) s={};
            break;
        case 7:
            k.midi(224+ch,a,b);bend[ch]=a+128*b-8192;break;
        default:{
            const int cc[]={64,64,64,121,120,123,124,125,126,127};
            int c=cc[r()%10];
            k.midi(176+ch,c,b);
            pedal[ch]=c==64 && b>=64;
            if(c==121)bend[ch]=0;
            if(!pedal[ch])for(int j=128*ch;j<128*(ch+1);++j)
                if((c!=64&&c!=121)||!model[j].held)model[j]={};
            break;
        }}
        int best=-1;
        for(int j=0;j<2048;++j)
            if(model[j].order && (best<0 || model[j].order>model[best].order)) best=j;
        REQUIRE(k.down()==(best>=0));
        if(best>=0){
            REQUIRE(k.note()==best%128 && k.velocity()==model[best].velocity/127.f);
            int v=bend[best/128];
            REQUIRE(k.pitch()==std::clamp(best%128+2.f*v/(v>=0?8191.f:8192.f),0.f,127.f));
        }
    }
    for(float a:{.018f,.0012f}){
        REQUIRE(gainCoefficient(a,48000)==a);
        for(int rate:{8000,44100,48000,88200,96000,192000,384000,768000}){
            const double c=gainCoefficient(a,rate);
            REQUIRE(std::abs(std::log1p(-c)*rate/(std::log1p(-double(a))*48000.)-1)<1.e-6);
        }
    }
    std::puts("PASS mono MIDI, 2048 slots, 30000 randomized events and attack/release at 8 rates");
}
