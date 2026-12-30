// SPDX-License-Identifier: AGPL-3.0-only
#include "Meters.h"
#include <algorithm>
#include <cmath>
#include <cstring>
#include <iostream>
#include <random>

using rack::meters::Bank;
template<class T> bool same(const T& a,const T& b){
    return std::memcmp(a.data(),b.data(),a.size()*sizeof(*a.data()))==0;
}
int main(){
    Bank reference,peak,full;
    std::mt19937 random(1427);
    std::uniform_real_distribution<double> volts(-2,2);
    for(int frame=0;frame<10000;frame++){
        for(int i=0;i<48;i++){
            const double a=volts(random),b=volts(random);
            switch(frame%6){
            case 0: reference.mixL[i]=a;reference.mixR[i]=b;break;
            case 1: reference.mixL[i]=reference.mixR[i]=a;break;
            case 2: reference.mixL[i]=reference.mixR[i]=0.;break;
            case 3: reference.mixL[i]=a*1.e-36;reference.mixR[i]=-b*1.e-35; break;
            case 4: reference.mixL[i]=a*1000;reference.mixR[i]=b*500;break;
            case 5: reference.mixL[i]=i==0?1.:0.;reference.mixR[i]=i==47?-1.:0.;break;
            }
            reference.inputL[i]=float(volts(random));
            reference.inputR[i]=float(volts(random));
        }
        peak=full=reference;
        peak.history[3]=1;full.history[3]=2;
        if(!reference.monitor()||!peak.monitor()||!full.monitor())return 2;
        reference.scan();
        for(auto* mode:{&peak,&full}){
            if(!same(reference.left,mode->left)||!same(reference.right,mode->right)||
               !same(reference.levels,mode->levels)||
               std::memcmp(reference.history.data(),mode->history.data(),3*sizeof(double))||
               std::memcmp(reference.stats.data(),mode->stats.data(),(mode==&peak?2:7)*sizeof(double)))return 3;
        }
        reference.history[2]=reference.left[47];
    }
    std::cout<<"Matched every rounded channel, level, history and requested statistic across 10000 blocks."<<std::endl;
}
