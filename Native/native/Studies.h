#pragma once
#include "Engine.h"
#include <cmath>
#include <algorithm>
#include <cstdint>
namespace dapres {
// Independent 32 kHz wet processors. Keep the existing 32-sample engine latency.
struct Studies {
    static constexpr int mask=262143;
    Stereo tape[mask+1]{},pipeline[32]{};
    float line[8][8192]{},lp[8]{},env[24]{};
    float peak=0;int hot=0,offset=0;
    int write=0,age=0,start=0,span=0,old=0;
    unsigned tick=0,seed=12;
    double phase=0,osc=0,origin[8]{};
    Stereo read(double pos) const {
        int i=int(std::floor(pos));float f=float(pos-i);
        const auto a=tape[i&mask],b=tape[(i+1)&mask];
        return {a.l+f*(b.l-a.l),a.r+f*(b.r-a.r)};
    }
    Stereo next(Stereo x,const Parameters& p,double bpm){
        int m=p.study;
        if(m!=old){age=span=0;phase=osc=0;old=m;std::fill_n(pipeline,32,Stereo{});}
        const float a=p.position,b=p.size,c=p.density,d=p.texture;
        Stereo y{},u=x;
        if(m<=2){
            int width=int(26*std::exp2(8*b)),n=2+int(6*c);
            double inc=1./width,rate=std::exp2(p.pitch/12.);
            phase+=inc;phase-=std::floor(phase);
            for(int i=0;i<n;i++){
                double ph=phase+i/double(n);ph-=std::floor(ph);
                if(ph<inc||!tick)origin[i]=write-3-a*32000-(m==2?width*rate:0.);
                double peak=.02+.96*d;
                float g=float(2*std::min(ph/peak,(1-ph)/(1-peak))/n);
                auto tap=read(origin[i]+(m==1?-1:1)*ph*width*rate);
                y.l+=tap.l*g;y.r+=tap.r*g;
            }
        }else if(m<=5){
            constexpr double divs[]={.0625,.125,.1875,.25,.375,.5,.75,1,1.5,2,3,4};
            if(age>=span){
                span=std::clamp(int(1920000./bpm*divs[std::clamp(int(a*11+.5),0,11)]),128,128000);
                start=write-span;offset=std::clamp((hot-start)&mask,0,span-1);peak=0;age=0;seed=1664525u*seed+1013904223u;
            }
            int n=m==5?span/(1+int(b*15)):span,j=age++%n;
            if(m==5){
                float power=std::abs(x.l)+std::abs(x.r);
                if(power>peak){peak=power;hot=write;}
                
                if(p.freeze)start=write-span;
            }
            y=read(m==3?write-span:start+(m==5?std::clamp(offset-n/4,0,span-n):0)+((m==4||seed/4294967296.<d)?n-1-j:j));
            if(m!=3){
                float g=std::clamp(std::min(float(j),n*(m==5?.08f+.92f*c:1.f)-j)/std::min(48.f,n*.1f),0.f,1.f);
                y.l*=g;y.r*=g;
            }
            if(m!=5){
                lp[0]+=(y.l-lp[0])*(1-.97f*c);lp[1]+=(y.r-lp[1])*(1-.97f*c);
                u.l+=p.feedback*(lp[0]*(1-d)+lp[1]*d);u.r+=p.feedback*(lp[1]*(1-d)+lp[0]*d);
            }
        }else if(m==6){
            float l=0,r=0;
            for(int k=0;k<12;k++){
                float g=1-std::exp(-.012f*std::exp2(k*(.34f+.32f*c)));
                float mod=b*std::sin(osc*(1+k%4)+k*29);
                env[2*k]+=g*(x.l-env[2*k]);env[2*k+1]+=g*(x.r-env[2*k+1]);
                y.l+=(env[2*k]-l)*(1+mod);y.r+=(env[2*k+1]-r)*(1+mod*(1-2*d));
                l=env[2*k];r=env[2*k+1];
            }
            osc+=.00019635*(.02+5*a*a);
        }else{
            float sum=0;
            constexpr int sizes[]={997,1087,1249,1381,1453,1571,1667,1811};
            for(int k=0;k<8;k++){
                float delay=m==7?32000.f/(110*std::exp2((p.pitch+(k%4)*7*b+(k/4)*a)/12)):
                    sizes[k]*(.4f+1.4f*b)+9*std::sin(osc*(k+1));
                delay=std::clamp(delay,2.f,8190.f);int j=int(delay);float frac=delay-j;
                float tap=line[k][(tick-j)&8191]*(1-frac)+line[k][(tick-j-1)&8191]*frac;
                lp[k]+=(tap-lp[k])*(p.freeze?1:1-.94f*d);sum+=lp[k];
                (k%2?y.r:y.l)+=.25f*lp[k];
            }
            auto pre=read(write-1-a*16000);
            for(int k=0;k<8;k++){
                float drive=m==7?(k<4?x.l:x.r)*.4f:(pre.l+pre.r)*(k%2?.21f:-.21f);
                line[k][tick&8191]=std::tanh((p.freeze?0:drive)+(m==7?lp[k]:sum*.25f-lp[k])*(p.freeze?.99999f:.55f+.4499f*c));
            }
            osc+=.000027;
        }
        if(!p.freeze){tape[write]={std::clamp(u.l,-3.f,3.f),std::clamp(u.r,-3.f,3.f)};write=(write+1)&mask;}
        auto result=pipeline[tick&31];pipeline[tick++&31]=y;return result;
    }
};
}
