// SPDX-License-Identifier: AGPL-3.0-only
#include <array>
#include <cmath>
#include <algorithm>
#include <memory>
#include <cstdio>
#include "direct/Playback.h"
struct Message {unsigned char status,a,b;};
int main(){
    using namespace rack::direct;
    Profile initial,edit;
    const Message note{144,60,100};
    int errors=0;
    for(int before:{127,128,129,240}){
        auto direct=std::make_unique<Playback>();
        auto control=std::make_unique<Playback>();
        for(int i=0;i<before;i++){
            edit.volume=(i%31)/31.;
            direct->post(&edit,0);
        }
        // All adjustments precede the first transport callback.
        direct->post(&initial,0,1);
        control->post(&initial,0,1);
        direct->reset();control->reset();
        int lost=0,active=0,diff=0;
        for(int i=0;i<64;i++){
            direct->render(i,i,&note,!i,false,110.f,true,1);
            control->render(i,i,&note,!i,false,110.f,true,1);
            lost+=!direct->owns(i);
            for(int j=0;j<48;j++){
                const int k=i*48+j;
                active+=control->at(k,0)!=0||control->at(k,1)!=0;
                if(direct->owns(i))diff+=direct->at(k,0)!=control->at(k,0)||direct->at(k,1)!=control->at(k,1);
            }
        }
        std::printf("edits=%d directUnavailableMs=%d different=%d referenceActive=%d\n",before,lost,diff,active);
        errors+=lost||diff||!active;
    }
    return errors?1:0;
}
