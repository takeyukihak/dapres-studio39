// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <limits>
namespace rack {
namespace circuits {
namespace filters {
// Models and component values follow filter-models.js, shelves-model.js
// and shelves-detector.js. Preserve both implicit substeps and the sample
// history of each model, including feedback and meter taps.
constexpr double pi=3.141592653589793,fs=48000,dt=1/fs;
inline double mix(double a,double b,double f){return a+f*(b-a);}
inline double unit(double x){return std::clamp(x,0.,1.);}
inline double hz(double low,double high,double knob,double cv){
    return std::clamp(low*std::pow(2.,knob*std::log2(high/low)+cv),2.,21000.);
}
inline double limit(double x,double start=8,double span=2.5){
    return x>start?start+span*std::tanh((x-start)/span):
        x < -start?-start+span*std::tanh((x+start)/span):x;
}
inline double lp(double r,double c){return 1-std::exp(-1/(fs*r*c));}
inline constexpr double par(double a,double b){return a*b/(a+b);}
struct Diodes {
    std::array<double,4097> curve{};
    Diodes(){
        for(int i=1;i<=4096;i++){
            const double u=i/512.;
            double a=0,b=std::min(.8,u);
            for(int n=0;n<30;n++){
                const double v=(a+b)*.5;
                if(v+.000504*std::sinh(v/.0453)>u)b=v;
                else a=v;
            }
            curve[i]=(a+b)*.5;
        }
    }
    double pair(double x)const{
        if(!std::isfinite(x))return x;
        const double u=std::min(std::abs(x)*512,4095.99999);
        const int k=int(u);
        return std::copysign(mix(curve[k],curve[k+1],u-k),x);
    }
    double fold(double x)const{
        const double y=1.3*pair(x)-.3*x;
        return 2*pair(y)-y;
    }
    static const Diodes& table(){static const Diodes data;return data;}
};
struct Blade {
    const double freqSmooth=lp(31000,220e-12),resoSmooth=lp(20000,220e-12),blendSmooth=lp(62000,220e-12);
    static constexpr double driveScale=1/((.4*100/62+2./5-.01)*(120./62)*(200./62)*(par(10,62)/(30+par(10,62))));
    double bp=0,lo=0,freq=0,k=0,g=0,drive=0,den=1,dry=0,wet=0,r=0,response=0,logHz=0;
    bool settled=false,shapeSettled=false;
    void control(bool hold,double cutoff,double res,double input,double taper,double shape){
        const double target=std::log2(cutoff);
        if(!freq){logHz=target;r=res;response=shape;}
        const double prev=logHz,priorR=r,priorM=response;
        logHz+=freqSmooth*(target-logHz);
        if(hold&&shapeSettled){
            settled=prev==logHz;
            if(settled)return;
        }else{
            r+=resoSmooth*(res-r);response+=blendSmooth*(shape-response);
            shapeSettled=priorR==r&&priorM==response;
            settled=prev==logHz&&shapeSettled;
            k=2*std::exp(-(std::log(10.)/(20*.033))*r)-.1;
            drive=std::max(0.,input)*driveScale;
            const double s=par(10*(1-taper),62),f=par(10*taper,5.1);
            dry=(200./62)*s/(30+s);wet=(200/5.1)*f/(5.1+f);
        }
        freq=std::pow(2.,logHz);
        g=std::tan(pi*freq/(fs*2));den=1+g*(g+k);
    }
    double sample(double input,const Diodes& table){
        const double u=limit(drive*input,4.5,1.2);
        const double x=limit(dry*u+(wet?wet*table.fold(u):0));
        double b=(bp+g*(x-lo))/den;
        if(std::abs(b)>5.5)b=std::copysign(5.5+(std::abs(b)-5.5)*den/(den+g*28),b);
        const double l=lo+g*b;
        bp=std::clamp(2*b-bp,-32.,32.);lo=std::clamp(2*l-lo,-32.,32.);
        const double high=x-l+.1*b,m=response*2;
        return limit((120./62)*(m<1?mix(l,b,m):mix(b,high,m-1)));
    }
};
struct Blades {
    Blade a,b;
    const Diodes* table=nullptr;
    double lastA=0,lastB=0,oldA=0,oldB=0;
    template<class Bank> void tick(Bank& s,bool hold){
        const auto& v=s.v;const auto& e=s.e;
        const double x=s.extension,inA=s.at(0),inB=s.at(1);
        const double route=unit(e[6]+e[11]*s.at(12)/5),series=unit(2*route-1);
        if(!hold||x||!a.settled||!b.settled){
            const double cvA=s.at(2)+e[7]*s.at(4)+x*lastB*.32;
            const double cvB=s.at(3)+e[8]*s.at(5)-x*lastA*.32;
            const double freqA=hz(8,18000,v[0],cvA);
            const double freqB=s.mode==1?hz(8,18000,v[0]+v[2]-.5,cvA+cvB):hz(8,18000,v[2],cvB);
            a.control(hold,freqA,std::clamp(v[1]+e[9]*s.at(6)*.2,0.,1.3),e[0]*100/62+s.at(8,2)*.2-.01,
                s.control[12],unit(e[4]+s.at(10)*.2));
            b.control(hold,freqB,std::clamp(v[3]+e[10]*s.at(7)*.2,0.,1.3),e[1]*100/62+s.at(9,2)*.2-.01,
                s.control[13],unit(e[5]+s.at(11)*.2));
        }
        if(a.k<0&&std::abs(a.bp)+std::abs(a.lo)<1e-12)a.bp=1e-5;
        if(b.k<0&&std::abs(b.bp)+std::abs(b.lo)<1e-12)b.bp=1e-5;
        const double halfA=(oldA+inA)*.5;
        const double midA=a.sample(halfA,*table),midB=b.sample(s.connected[1]?(oldB+inB)*.5:mix(halfA,midA,series),*table);
        const double endA=a.sample(inA,*table),endB=b.sample(s.connected[1]?inB:mix(inA,endA,series),*table);
        const double outA=(lastA+2*midA+endA)*.25,outB=(lastB+2*midB+endB)*.25;
        lastA=endA;lastB=endB;oldA=inA;oldB=inB;
        s.out[0]=mix(outA,outB,route);s.out[1]=outA;s.out[2]=outB;
        s.info={a.freq,b.freq,route,series};
    }
};

struct Ripples {
    const double smooth=lp(18000,560e-12),oldSense=lp(301000,220e-9),newSense=lp(34700,4.7e-6),
        oldAC=lp(101000,4.7e-6),newAC=lp(101500,4.7e-6);
    double a=0,b=0,c=0,d=0,old=0,priorSense=0,dcSense=0,dcAmp=0;
    double freq=0,logHz=0,q=0,gain=0,scale=0,G=0,P=1,G2=0,G3=0,G4=0,kt=0,qk=0,qt=0,knee=0;
    bool settled=false;
    struct Taps {double hp=0,bp=0,lp=0,four=0;} prev;
    Taps run(double x,double ac,bool legacy,double poles){
        const double A=P*a,B=P*b+G*A,C=P*c+G*B,D=P*d+G*C;
        const double delta=(legacy?23/(301*.33):1)*ac-D-G4*x;
        double feedback=0;
        if(q>0){
            double lo=-qk,hi=qk;
            feedback=qk*std::tanh(delta/kt);
            for(int i=0;i<6;i++){
                const double y=std::tanh((delta-G4*feedback)/knee),err=feedback-qk*y;
                if(std::abs(err)<1e-11)break;
                if(err>0)hi=feedback;
                else lo=feedback;
                const double next=feedback-err/(1+qt*(1-y*y));
                feedback=next>lo&&next<hi?next:.5*(lo+hi);
            }
        }
        const double u=A+G*(x+feedback),v=B+G2*(x+feedback),w=C+G3*(x+feedback),z=D+G4*(x+feedback);
        a=2*u-a;b=2*v-b;c=2*w-c;d=2*z-d;
        const double two=legacy?-33./39*v:v,four=legacy?-z:z;
        const double bp2=legacy?33./39*(u-v):-(100/33.2)*(u-v);
        const double bp4=(100/16.2)*(v-2*w+z);
        return {limit(legacy?two:51/33.2*(x-2*u+v)),limit(legacy?bp2:mix(bp2,bp4,poles)),
                mix(two,four,poles),legacy?limit(four):0};
    }
    template<class Bank> static double transfer(const Bank& s,bool legacy){
        const auto& e=s.e;
        const double law=s.control[12],u=s.at(5,s.control[13]),onset=legacy?0:10.*39/10000;
        if(law<=1){
            const double x=law?u-onset:u;
            return x<=0?0:x<=5?x/5:1+.4*std::tanh((x-5)*.5);
        }
        if(u<=onset)return 0;
        const int i=legacy?17:14;
        const double p=e[i],r=e[i+1],t=e[i+2];
        return (u<=5?p*(u-onset)/(5-onset):u<=7?p+(r-p)*(u-5)/2:u<10?r+(t-r)*(u-7)/3:t)/1000;
    }
    template<class Bank> void tick(Bank& s,bool hold){
        const auto& v=s.v;
        const bool legacy=s.mode==2;
        if(!hold||!settled){
            const double cv=s.at(2)+(2*v[3]-1)*s.at(3);
            const double target=std::log2(legacy?hz(18,18000,v[0],cv):hz(20,20000,v[0],cv));
            const double res=std::max(0.,v[1]*(legacy?5:4/.75)+s.at(4));
            const double r=res<=5?res:5+.75*std::tanh((res-5)/.75);
            const double t=transfer(s,legacy);
            scale=legacy?(s.control[12]?.0517*101:.0517*101/.33):.0517*101.5/1.5;
            if(!freq){logHz=target;q=r;gain=t;}
            const double prior=logHz,priorQ=q,priorGain=gain;
            logHz+=smooth*(target-logHz);freq=std::pow(2.,logHz);
            q+=(legacy?.547:.518)*(r-q);gain+=(legacy?.55:.615)*(t-gain);
            const double g=std::tan(pi*freq/(fs*2));
            G=g/(1+g);P=1-G;G2=G*G;G3=G2*G;G4=G3*G;
            knee=legacy?.0517*23/.33:.0517*34.7/1.5;
            qk=q*knee;qt=q*G4;kt=knee*(1+qt);
            settled=prior==logHz&&priorQ==q&&priorGain==gain;
        }
        if(q>4&&std::abs(a)+std::abs(b)+std::abs(c)+std::abs(d)<1e-12)a=1e-5;
        const double x=legacy?s.at(0):limit(limit(5*v[2]*s.at(0),2.9,1.05)+s.at(1));
        dcSense+=(legacy?oldSense:newSense)*(x-dcSense);
        const double sense=x-dcSense,poles=s.mode==1?s.extension:1-s.extension;
        const Taps mid=run((old+x)*.5,(priorSense+sense)*.5,legacy,poles);
        const Taps end=run(x,sense,legacy,poles);
        old=x;priorSense=sense;
        const double l=(prev.lp+2*mid.lp+end.lp)*.25;
        dcAmp+=(legacy?oldAC:newAC)*(l-dcAmp);
        s.out[0]=limit(gain*scale*std::tanh((l-dcAmp)/scale));
        s.out[1]=(prev.bp+2*mid.bp+end.bp)*.25;
        s.out[2]=(prev.hp+2*mid.hp+end.hp)*.25;
        s.out[3]=(prev.four+2*mid.four+end.four)*.25;
        prev=end;s.info={freq,q,gain,poles};
    }
};
struct Detector {
    static constexpr double senseRC=(100e3+50e3)*100e-9,threshold=30*(.5-100./(100+220+100));
    static constexpr double base=.65,drive=10.5-.6,knee=base*122/22;
    static constexpr double lowOff=122e3*100e-9,highOff=100e3*100e-9;
    static constexpr double lowOn=1/(1/12e3+1/122e3)*100e-9,highOn=1/(1/12e3+1/100e3)*100e-9;
    static constexpr double goLow=drive*122/134,goHigh=(drive*100+base*12)/112;
    const double fall=std::exp(-dt/senseRC);
    const double lowAttack=std::exp(-dt/lowOn),highAttack=std::exp(-dt/highOn);
    const double lowRelease=std::exp(-dt/lowOff),highRelease=std::exp(-dt/highOff);
    double bias=0,reservoir=0,peak=0;
    std::array<double,4*48> history{};
    double charge(double x,double t)const{
        if(x<knee){
            const double y=goLow+(x-goLow)*(t==dt?lowAttack:std::exp(-t/lowOn));
            if(y<=knee)return y;
            t-=lowOn*std::log((goLow-x)/(goLow-knee));x=knee;
        }
        return goHigh+(x-goHigh)*(t==dt?highAttack:std::exp(-t/highOn));
    }
    double discharge(double x,double t)const{
        if(x>knee){
            const double y=base+(x-base)*(t==dt?highRelease:std::exp(-t/highOff));
            if(y>=knee)return y;
            t-=highOff*std::log((x-base)/(knee-base));x=knee;
        }
        return x*(t==dt?lowRelease:std::exp(-t/lowOff));
    }
    void tick(double volts,int i){
        const double ac=volts-bias,amp=std::abs(ac);
        bias+=ac*(1-fall);
        const double duration=amp<=threshold?0:amp*fall>=threshold?dt:senseRC*std::log(amp/threshold);
        const double high=duration?charge(reservoir,duration):reservoir;
        const double power=high>knee?std::min(1.,(high-knee)/(goHigh-knee)):0;
        reservoir=duration<dt?discharge(high,dt-duration):high;
        peak=i?std::max(peak,power):power;
        history[i*4]=ac;history[i*4+1]=reservoir;history[i*4+2]=power;history[i*4+3]=duration*fs;
    }
};
struct Shelves {
    static double clip(double x){return std::clamp(x,-10.5,10.5);}
    static double position(double hz){return std::log(hz/20)/std::log(1000.);}
    static double pole(double r){return std::exp(-1/(fs*r*560e-12));}
    static double smooth(double x,double y,double a){return std::abs(x-y)<1e-13?y:y+a*(x-y);}
    const double pitchPole=pole(18000),gainPole=pole(12000),qPole=pole(22000);
    const double octaves=std::log2(1000.),lowPos=position(1),highPos=position(21400);
    struct Pole {
        double z=0;
        double step(double x,double g){
            const double v=(x-z)*g/(1+g),y=z+v;
            z=clip(y+v);return clip(y);
        }
    } lo,hi;
    struct Variable {
        double z1=0,z2=0,low=0,high=0,band=0;
        double step(double x,double g,double d){
            const double b=(z1+g*(x-z2))/(1+g*(g+d)),l=z2+g*b;
            z1=clip(2*b-z1);z2=clip(2*l-z2);
            low=clip(l);band=clip(b);high=clip(x-l-d*b);
            return band*d;
        }
    } a,b;
    std::array<double,4> pitch{},cvDb{},coeff{},gain{},freq{},db{};
    std::array<double,2> q{},cvQ{},damp{};
    Detector detector;
    bool active=false;
    Shelves(){db.fill(std::numeric_limits<double>::quiet_NaN());}
    template<class Bank> void tick(Bank& s,bool hold,int sample){
        const auto& e=s.e;const auto& x=s.input;
        const bool wide=e[7]==1,on=e[8]==1,warm=freq[0]>0;
        const double u=clip(x[0]*(e[6]?.25:.5));
        if(on||!hold){
            for(int i=0;i<4;i++){
                const double shift=x[1]+x[3+2*i],tilt=(i==0?-1:i==3?1:0)*s.extension*9;
                const double panel=(s.v[i]-.5)*30;
                double f,g=std::clamp(panel+3*(x[2]+x[4+2*i])+tilt,-40.,15.);
                if(on){
                    if(!active){
                        pitch[i]=warm?position(freq[i]):e[i];
                        cvDb[i]=warm?db[i]:std::clamp(panel+tilt,-40.,15.);
                    }
                    const double goal=std::clamp(e[i]+shift/octaves,lowPos,highPos);
                    pitch[i]=smooth(pitch[i],goal,pitchPole);
                    f=std::clamp(20*std::pow(1000.,pitch[i]),1.,21400.);
                    g=cvDb[i]=smooth(cvDb[i],g,gainPole);
                }else f=std::clamp(20*std::pow(1000.,e[i])*std::pow(2.,shift),1.,21400.);
                if(f!=freq[i]){freq[i]=f;coeff[i]=std::tan((pi/fs)*f);}
                if(g!=db[i]){db[i]=g;gain[i]=std::pow(10.,g/20)-1;}
                s.info[i]=g;
            }
            for(int i=0;i<2;i++){
                if(on){
                    const double span=wide?std::log2(40.)*e[4+i]-1:std::log2(10.)*e[4+i];
                    if(!active)cvQ[i]=warm?std::log2(q[i]):span;
                    cvQ[i]=smooth(cvQ[i],std::clamp(span+x[11+i]*.75,-2.,octaves),qPole);
                    q[i]=std::clamp(std::pow(2.,cvQ[i]),.25,1000.);
                }else{
                    const double base=wide?.5*std::pow(40.,e[4+i]):std::pow(10.,e[4+i]);
                    q[i]=std::clamp(base*std::pow(2.,x[11+i]*.75),.25,1000.);
                }
                damp[i]=1/q[i];
            }
        }
        active=on;
        const double l=lo.step(u,coeff[0]),h=u-hi.step(u,coeff[3]);
        const double b1=a.step(u,coeff[1],damp[0]),b2=b.step(u,coeff[2],damp[1]);
        s.out[0]=clip(2*(u+gain[0]*l+gain[1]*b1+gain[2]*b2+gain[3]*h));
        detector.tick(s.out[0],sample);
        s.out[1]=-a.high;s.out[2]=a.band;s.out[3]=-a.low;
        s.out[4]=-b.high;s.out[5]=b.band;s.out[6]=-b.low;
        if(sample==47){s.control[12]=detector.peak;s.control[13]=detector.reservoir;s.control[14]=detector.bias;}
    }
};
}
}
}
