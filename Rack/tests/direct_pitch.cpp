// SPDX-License-Identifier: AGPL-3.0-only
// Compare the direct pitch tap to the full monitor and repeatedly
// alternate modes on a single voice to check its history.
#include <algorithm>
#include <cmath>
#include <cstring>
#include <cstdio>
#include <memory>
#include <type_traits>
#include "direct/expanded/Network.h"
namespace {
using namespace rack::direct;
static double rate(unsigned i){
    switch((i/137)%6){case 0:return 110.;case 1:return 112.;case 2:return 1.;case 3:return 999.;case 4:return 127.125;default:return 38.;}
}
template <class Voice>
static int test(const char* name){
    auto baseline=std::make_unique<Voice>();
    auto candidate=std::make_unique<Voice>();
    unsigned checked=0,active=0;
    for(unsigned t=0;t<8192;t++){
        if(t==83||t==447||t==5312){baseline->reset();candidate->reset();}
        const double tempo=rate(t);
        if(t%73==0){
            double dial=((t*17417u+71234u)%673u)/672.;
            baseline->v[t%5]=candidate->v[t%5]=dial;
        }
        if(t%131==101||t%131==102){
            float l[96]={},r[96]={};
            double note=36+t%63;
            if constexpr(std::is_same_v<Voice,LeadA>||std::is_same_v<Voice,LeadB>){
                baseline->render(tempo,float(note),l);
                candidate->render(tempo,float(note),r);
            }else if constexpr(std::is_same_v<Voice,Twin>){
                if(!baseline->render(tempo,l,note)||!candidate->render(tempo,r,note))return 2;
            }else{
                baseline->listen(tempo,note,l);
                candidate->listen(tempo,note,r);
            }
            for(unsigned j=0;j<96;j++){
                if(!std::isfinite(l[j])||std::memcmp(l+j,r+j,sizeof(float)))return 3;
                ++checked;
            }
        }else if constexpr(std::is_same_v<Voice,Twin>){
            if(!baseline->render(tempo)||!candidate->template render<true>(tempo))return 4;
            for(int j=0;j<2;j++){
                const double x=baseline->volts[j][47],y=candidate->volts[j][47];
                if(!std::isfinite(x)||std::memcmp(&x,&y,sizeof(x)))return 5;
                ++checked;if(x)++active;
            }
        }else{
            baseline->render(tempo);
            const double x=baseline->volts[47],y=candidate->pitch(tempo);
            if(!std::isfinite(x)||std::memcmp(&x,&y,sizeof(x)))return 6;
            ++checked;if(x)++active;
        }
        if(!baseline->good()||!candidate->good())return 7;
    }
    std::printf("voice=%s steps=8192 identical=%u active=%u\n",name,checked,active);
    return active?0:8;
}
}
int main(){
    int rc=0;
    rc|=test<LeadA>("a");
    rc|=test<LeadB>("b");
    rc|=test<BodyVoice>("body");
    rc|=test<GrainVoice>("grain");
    rc|=test<ScatterVoice>("scatter");
    rc|=test<WarpVoice>("warp");
    rc|=test<PeakVoice>("peak");
    rc|=test<GridVoice>("grid");
    rc|=test<BranchVoice>("branch");
    rc|=test<EdgeVoice>("edge");
    rc|=test<StageVoice>("stage");
    rc|=test<FrameVoice>("frame");
    rc|=test<StreamVoice>("stream");
    rc|=test<MultiVoice>("multi");
    rc|=test<TideVoice>("tide");
    rc|=test<SlopeVoice>("slope");
    rc|=test<Twin>("twin");
    return rc;
}
