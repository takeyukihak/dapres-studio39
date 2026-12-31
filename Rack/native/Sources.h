// SPDX-License-Identifier: GPL-3.0-or-later
// The Studio monitor and oscillator laws from web/studio/engine.js.
// Each callback works on exactly one instrument block. There is no
// process-wide state and the JS buffers remain authoritative.
#pragma once
#include <JavaScriptCore/JavaScript.h>
#include <JavaScriptCore/JSTypedArray.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <type_traits>

namespace rack::sources {
template<class T>
constexpr JSTypedArrayType kind(){
    if constexpr(std::is_same_v<T,double>)return kJSTypedArrayTypeFloat64Array;
    if constexpr(std::is_same_v<T,float>)return kJSTypedArrayTypeFloat32Array;
    if constexpr(std::is_same_v<T,int32_t>)return kJSTypedArrayTypeInt32Array;
    if constexpr(std::is_same_v<T,int16_t>)return kJSTypedArrayTypeInt16Array;
    return kJSTypedArrayTypeUint8Array;
}

struct Call {
    JSContextRef ctx;
    const JSValueRef* args;
    JSValueRef result(bool ok)const{return JSValueMakeBoolean(ctx,ok);}
    double number(int i)const{return JSValueIsNumber(ctx,args[i])?JSValueToNumber(ctx,args[i],nullptr):NAN;}
    // Use the root views only. Never keep a JSC backing pointer across
    // another API call, even for the two channels of a stereo buffer.
    template<class T>
    T* buffer(int i,size_t at,size_t n)const{
        if(JSValueGetTypedArrayType(ctx,args[i],nullptr)!=kind<T>())return nullptr;
        auto object=JSValueToObject(ctx,args[i],nullptr);
        if(!object||JSObjectGetTypedArrayByteOffset(ctx,object,nullptr))return nullptr;
        const size_t length=JSObjectGetTypedArrayLength(ctx,object,nullptr);
        if(at>length||n>length-at)return nullptr;
        return static_cast<T*>(JSObjectGetTypedArrayBytesPtr(ctx,object,nullptr));
    }
    template<class T,size_t N>
    bool copy(int i,T (&a)[N],bool write=false,size_t at=0,size_t n=N)const{
        if(n>N)return false;
        auto data=buffer<T>(i,at,n);
        if(!data)return false;
        if(write)std::memcpy(data+at,a,sizeof(T)*n);
        else std::memcpy(a,data+at,sizeof(T)*n);
        return true;
    }
    // Both planes belong to the same root view. Check both bounds
    // before touching either plane and make no API calls between copies.
    template<class T,size_t N>
    bool planes(int i,T (&a)[N],T (&b)[N],bool write,size_t at,size_t other)const{
        auto data=buffer<T>(i,std::max(at,other),N);
        if(!data)return false;
        if(write){
            std::memcpy(data+at,a,sizeof(a));
            std::memcpy(data+other,b,sizeof(b));
        }else{
            std::memcpy(a,data+at,sizeof(a));
            std::memcpy(b,data+other,sizeof(b));
        }
        return true;
    }
    bool feed(int i,double (&a)[48])const{
        float buffer[48];
        if(copy(i,a))return true;
        if(!copy(i,buffer))return false;
        std::copy_n(buffer,48,a);
        return true;
    }
};
inline double wrap(double a){return a>=0&&a<1?a:std::fmod(a,1.);}
inline double sine(double a){return std::sin(6.283185307179586*a);}
using Callback=JSObjectCallAsFunctionCallback;

inline JSValueRef input(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=11&&count!=14)return c.result(false);
    double phase[2],il[48],ir[48];
    const double frames=c.number(3),initial=c.number(4),da=c.number(5),db=c.number(6),
        env=c.number(7),decay=c.number(8),l=c.number(9),r=c.number(10);
    if((frames!=32&&frames!=48&&frames!=96)||!(initial>=0&&initial<=UINT32_MAX)||
       !c.copy(2,phase,false,5))return c.result(false);
    const bool feed=count==14;
    const double gain=feed?c.number(13):0;
    if(feed&&(!c.feed(11,il)||!c.feed(12,ir)))return c.result(false);
    const int n=int(frames);
    uint32_t seed=uint32_t(initial);
    float left[96],right[96];
    for(int i=0;i<n;i++){
        phase[0]=wrap(phase[0]+da);phase[1]=wrap(phase[1]+db);
        seed=1664525u*seed+1013904223u;
        double a,b;
        if(feed){
            const int idx=i*48/n;
            a=il[idx]*gain;b=ir[idx]*gain;
        }else{
            const double v=sine(phase[0]),u=sine(phase[1]),noise=(seed/2147483648.-1)*decay;
            a=(.44*v+.22*u+.14*sine(5*phase[0]))*env+noise*.24;
            b=(.48*u+.26*v)*env+noise*.29;
        }
        left[i]=float(std::clamp(a*l+b*r,-1.,1.));
        right[i]=float(std::clamp(b*l-a*r,-1.,1.));
    }
    if(!c.copy(0,left,true,0,n)||!c.copy(1,right,true,0,n)||!c.copy(2,phase,true,5))return c.result(false);
    return JSValueMakeNumber(ctx,seed);
}

// These three monitors share phase accumulators and decaying envelopes.
// The metrical state and physical traces must advance even at zero gain.
inline JSValueRef rhythm(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=15&&count!=20)return c.result(false);
    const double f=c.number(6),b=c.number(7),d=c.number(8),x=c.number(9),mode=c.number(10);
    double phase[3],left[48],right[48],pitch[3],finalStep=0;
    float drum[3],cv[3],info[4],state[384],last[3],raw[192];
    uint8_t gates[48];
    int16_t places[3]={-1,-1,-1};
    int32_t positions[4];
    unsigned previous=0,rises=0,hits=0;
    int lanes=0;
    bool grid=mode==0,branches=mode==1,marbles=mode==2,special=false,common=false;
    if(!c.copy(0,phase)||!c.copy(1,drum)||!c.copy(2,cv))return c.result(false);
    if(marbles){
        if(count!=20||!c.copy(11,state,false,0,240)||!c.copy(12,gates)||!c.copy(14,positions))return c.result(false);
        const double p=c.number(13);
        if(!(p>=0&&p<=255))return c.result(false);
        previous=unsigned(p);
        finalStep=c.number(19);
    }else{
        const double at=c.number(12);
        if(!(grid||branches)||count!=15||!(at>=0&&at<=UINT32_MAX)||
           !c.copy(11,state,false,size_t(at),grid?144:384))return c.result(false);
        special=JSValueToBoolean(ctx,args[13]);
        common=JSValueToBoolean(ctx,args[14]);
        if(branches){
            const double bits=c.number(13);
            if(!(bits>=0&&bits<=3))return c.result(false);
            lanes=int(bits);
        }
        finalStep=grid?state[143]:c.number(14);
    }
    for(int i=0;i<48;i++){
        if(grid){
            if(!(state[i]>=0&&state[i]<=255&&state[48+i]>=0&&state[48+i]<=255))return c.result(false);
            const int mask=int(state[i]),flags=int(state[48+i]);
            for(int h=0;h<3;h++){
                cv[h]=float((mask>>h)&1);
                if(cv[h]&&(flags&8))drum[h]=special||(mask&(1<<(3+(common?0:h))))?1.f:.72f;
            }
        }else if(branches){
            for(int h=0;h<2;h++){
                cv[h]=state[i+96*h+(lanes&(1<<h)?0:192)];
                if(state[i+96*h+240])drum[h]=1;
            }
        }else{
            const unsigned bits=gates[i],up=bits&~previous;
            for(int h=0;h<3;h++)if((up&(1u<<h))&&places[h]<0)places[h]=int16_t(i);
            previous=bits;rises|=up;
            if(!(state[i*5]>=0&&state[i*5]<=255))return c.result(false);
            const int mask=int(state[i*5]);
            if(mask&2)hits++;
            for(int h=0;h<4;h++){
                if(mask&(1<<h)){
                    positions[h]=int32_t(uint32_t(positions[h])+1u);
                    if(h<3)drum[h]=1;
                }
                const float v=state[i*5+1+h];
                raw[i*4+h]=v;
                if(h<3){
                    cv[h]=v;
                    if(!i||last[h]!=v){
                        last[h]=v;
                        pitch[h]=f*.6674*std::pow(2.,h+(double(v)-1)*(1-2*x));
                    }
                }
            }
        }
        double l=0,r=0;
        for(int h=0;h<3;h++){
            const double e=drum[h];
            info[h]=marbles?drum[h]:cv[h];
            const double hz=marbles?pitch[h]:branches?f*(h?2+d*2:1+b):(h==0?52+83*e:h==1?183:3770)*f/164.814;
            phase[h]=wrap(phase[h]+std::min(hz,18000.)/48000.);
            const double y=sine(phase[h])*e*.43;
            l+=y*(1-h*.32);r+=y*(.36+h*.32);
            drum[h]=float(e*(h==2&&grid?.996:.99953));
        }
        left[i]=l;right[i]=r;
    }
    info[3]=float(finalStep+hits);
    if(!c.copy(4,left,true)||!c.copy(5,right,true)||!c.copy(3,info,true))return c.result(false);
    if(marbles&&(!c.copy(15,places,true)||!c.copy(16,raw,true)||!c.copy(17,pitch,true)||
                 !c.copy(18,last,true)||!c.copy(14,positions,true)))return c.result(false);
    if(!c.copy(0,phase,true)||!c.copy(1,drum,true)||!c.copy(2,cv,true))return c.result(false);
    return JSValueMakeNumber(ctx,(hits<<16)|(rises<<8)|previous);
}

// The four jack voltages are independent of the stereo audition. Keep
// their full precision for cables and update the metering tap separately.
inline JSValueRef frames(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=23)return c.result(false);
    const double offset=c.number(1),x=c.number(11),setting=c.number(12),flags=c.number(13),sockets=c.number(14);
    if(!(offset>=0&&offset<=UINT32_MAX&&flags>=0&&flags<=63&&sockets>=0&&sockets<=15))return c.result(false);
    const unsigned mask=unsigned(flags),taps=unsigned(sockets);
    const bool external=JSValueToBoolean(ctx,args[15]);
    double phase[4],speed[4],left[48],right[48],common[48],inputs[192],outputs[240],wire[5][48];
    float m[336],blend[192],info[4],audio[2][48];
    if(!c.copy(0,m,false,size_t(offset))||!c.copy(5,phase)||!c.copy(6,speed))return c.result(false);
    if(external&&(!c.copy(16,audio[0])||!c.copy(17,audio[1])))return c.result(false);
    for(int h=0;h<5;h++)if((mask&(1u<<h))&&!c.feed(18+h,wire[h]))return c.result(false);
    for(int i=0;i<48;i++){
        common[i]=(mask&1)?wire[0][i]:setting==1?0:setting==2?10:5;
        double l=0,r=0,mix=0;
        for(int h=0;h<4;h++){
            const double gain=m[96*h+i],next=m[96*((h+1)%4)+i];
            const int index=48*h+i;
            const double* lane=(mask&(2u<<h))?wire[h+1]:(mask&1)?wire[0]:nullptr;
            inputs[index]=lane?lane[i]:external?double(audio[h%2][i])*5:common[i];
            outputs[index]=inputs[index]*gain;
            if(!(taps&(1u<<h)))mix+=outputs[index];
            const double k=gain*(1-x)+next*x;
            blend[index]=info[h]=float(k);
            double monitor=0;
            if(lane)monitor=.2*lane[i];
            else if(external)monitor=audio[h%2][i];
            else if(!(mask&31)){
                phase[h]=wrap(phase[h]+speed[h]/48000.);
                monitor=sine(phase[h]);
            }
            const double y=monitor*k*.28,pan=(h/3.-.5)*.72;
            l+=y*(.5-pan);r+=y*(.5+pan);
        }
        outputs[192+i]=setting?mix*.499:mix;
        left[i]=l;right[i]=r;
    }
    return c.result(c.copy(2,left,true)&&c.copy(3,right,true)&&c.copy(4,info,true)&&c.copy(7,common,true)&&
        c.copy(8,inputs,true)&&c.copy(9,outputs,true)&&c.copy(10,blend,true)&&c.copy(5,phase,true));
}

inline JSValueRef slopes(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=15)return c.result(false);
    const double offset=c.number(1),balance=c.number(7),width=c.number(8),turn=c.number(9),freq=c.number(10),
        soloL=c.number(11),soloR=c.number(12);
    const bool legacy=JSValueToBoolean(ctx,args[13]),control=JSValueToBoolean(ctx,args[14]);
    double phase[4],left[48],right[48],pan[4];
    float m[336],info[4],outputs[192];
    if(!(offset>=0&&offset<=UINT32_MAX)||!c.copy(0,m,false,size_t(offset))||!c.copy(5,phase))return c.result(false);
    for(int h=0;h<4;h++)pan[h]=.5+.5*sine(h/4.+turn);
    for(int i=0;i<48;i++){
        double l=0,r=0,sl=0,sr=0;
        for(int h=0;h<4;h++){
            const double raw=m[96*h+i],y=raw*.15;
            outputs[48*h+i]=float(legacy?5*y:raw);
            info[h]=float(legacy?y:raw*.2);
            double carrier=1;
            if(control){
                phase[h]=wrap(phase[h]+freq*(1+h*.5)/48000.);
                carrier=sine(phase[h]);
            }
            const double gain=(h%2?balance:1-balance)*.8*carrier;
            l+=y*gain*(1-width*pan[h]);r+=y*gain*(1-width+width*pan[h]);
            if(soloL==h+1)sl=y*carrier;
            if(soloR==h+1)sr=y*carrier;
        }
        left[i]=soloL?sl:l;right[i]=soloR?sr:r;
    }
    return c.result(c.copy(2,left,true)&&c.copy(3,right,true)&&c.copy(4,info,true)&&
        c.copy(6,outputs,true)&&c.copy(5,phase,true));
}

// Each Rings invocation overwrites the same 24-frame area. Transfer its
// two physical outputs before asking the firmware for the next half.
inline JSValueRef plate(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
    Call c{ctx,args};
    if(count!=6)return c.result(false);
    const double offset=c.number(1),index=c.number(5);
    float m[48],odd[24],even[24];
    double l[24],r[24];
    if(!(offset>=0&&offset<=UINT32_MAX&&(index==0||index==24))||!c.copy(0,m,false,size_t(offset)))return c.result(false);
    for(int i=0;i<24;i++){
        l[i]=m[i];r[i]=m[24+i];
        odd[i]=float(l[i]*5);even[i]=float(r[i]*5);
    }
    const size_t at=size_t(index);
    return c.result(c.copy(2,l,true,at)&&c.copy(3,r,true,at)&&c.planes(4,odd,even,true,at,at+48));
}

// Convert the firmware's 96-word planes into the 48-frame monitor. The
// codec pair average, stereo law and jack scaling are model-specific.
enum class Mix { stereo, plaits, peaks, streams, yarns, braids, warps, elements, stages, edges };
template<Mix mode>
inline JSValueRef pair(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count<4)return c.result(false);
    const double offset=c.number(1);
    float m[384],info[4],u[48],v[48],pins[96];
    double l[48],r[48],phase[1],x=0,hz=0;
    int start=0;
    bool original=false,full=false;
    if(!(offset>=0&&offset<=UINT32_MAX)||!c.copy(0,m,false,size_t(offset)))return c.result(false);
    if constexpr(mode==Mix::streams){
        if(count!=8||!c.copy(6,u)||!c.copy(7,v))return c.result(false);
    }else if constexpr(mode==Mix::stages){
        if(count!=9||!c.copy(6,phase))return c.result(false);
        full=c.number(8)==48;
        hz=c.number(7);
    }else if constexpr(mode==Mix::edges){
        if(count!=10)return c.result(false);
        const double cursor=c.number(8);
        if(!(cursor>=0&&cursor<=511))return c.result(false);
        start=int(cursor);original=JSValueToBoolean(ctx,args[9]);
    }else if constexpr(mode==Mix::braids||mode==Mix::warps){
        if(count!=(mode==Mix::warps?9:7))return c.result(false);
        const double state=c.number(6);
        if(!(state>=0&&state<=UINT32_MAX)||!c.copy(0,info,false,size_t(state)+12*47))return c.result(false);
    }else if constexpr(mode==Mix::plaits||mode==Mix::yarns){
        if(count!=6)return c.result(false);
    }
    if constexpr(mode==Mix::plaits||mode==Mix::streams||mode==Mix::yarns||mode==Mix::stages||mode==Mix::edges)x=c.number(5);
    bool swapL=false,swapR=false;
    if constexpr(mode==Mix::warps){
        swapL=JSValueToBoolean(ctx,args[7]);swapR=JSValueToBoolean(ctx,args[8]);
    }
    for(int i=0;i<48;i++){
        const double a=m[i],b=m[96+i];
        if constexpr(mode==Mix::stereo){
            l[i]=a;r[i]=b;
        }else if constexpr(mode==Mix::plaits){
            const double mid=(a+b)*.5,side=(a-b)*x;
            l[i]=mid+side;r[i]=mid-side;
        }else if constexpr(mode==Mix::peaks){
            l[i]=a+.22*b;r[i]=b+.22*a;
        }else if constexpr(mode==Mix::streams){
            l[i]=a*(1-x)+u[i]*x;r[i]=b*(1-x)+v[i]*x;
            info[0]=m[240+i];info[1]=m[336+i];info[2]=m[192+i];info[3]=m[288+i];
        }else if constexpr(mode==Mix::yarns){
            double left=0,right=0;
            for(int h=0;h<4;h++){
                const double y=m[96*h+i]*.24,pan=.5+x*(h/3.-.5);
                info[h]=m[96*h+48+i];
                left+=y*(1-pan);right+=y*pan;
            }
            l[i]=left;r[i]=right;
        }else if constexpr(mode==Mix::braids||mode==Mix::warps){
            const int k=i*2;
            const double main=(double(m[k])+m[k+1])*.5;
            pins[i]=float(main*5);
            if constexpr(mode==Mix::warps){
                const double aux=(double(m[k+96])+m[k+97])*.5;
                pins[i+48]=float(aux*5);
                l[i]=swapL?aux:main;r[i]=swapR?aux:main;
            }else l[i]=r[i]=main;
        }else if constexpr(mode==Mix::elements||mode==Mix::stages){
            const int j=full?i:i*2/3;
            double left=m[j],right=m[j+96];
            if(!full&&j<31){
                const double ratio=i*2./3.-j;
                left+=(m[j+1]-left)*ratio;right+=(m[j+97]-right)*ratio;
            }
            if constexpr(mode==Mix::stages){
                info[0]=float(left);info[1]=float(right);info[2]=m[j+192];info[3]=m[j+288];
                if(info[3])l[i]=r[i]=left*.75;
                else{
                    phase[0]=wrap(phase[0]+hz*std::pow(2.,x*left)/48000.);
                    l[i]=r[i]=sine(phase[0])*left*.58;
                }
            }else{l[i]=left;r[i]=right;}
        }else if constexpr(mode==Mix::edges){
            double sum=0;
            for(int h=0;h<4;h++){
                info[h]=m[i+96*h];sum+=info[h];
            }
            const double y=sum*.25*x,base=std::floor(y);
            // Math.round ties toward +infinity and preserves negative zero.
            const double rounded=std::copysign(y-base<.5?base:base+1,y);
            l[i]=r[i]=original?sum/4:rounded/x;
            u[i]=float(l[i]);
        }
    }
    if(!c.copy(2,l,true)||!c.copy(3,r,true))return c.result(false);
    if constexpr(mode==Mix::streams||mode==Mix::yarns||mode==Mix::stages||mode==Mix::edges||mode==Mix::braids||mode==Mix::warps)
        if(!c.copy(4,info,true))return c.result(false);
    if constexpr(mode==Mix::braids||mode==Mix::warps)
        return c.result(c.copy(5,pins,true,0,mode==Mix::braids?48:96));
    if constexpr(mode==Mix::stages)return c.result(c.copy(6,phase,true));
    if constexpr(mode==Mix::edges){
        float track[2048];
        if(!c.copy(7,track))return c.result(false);
        for(int h=0;h<4;h++)for(int i=0;i<48;i++)track[512*h+((start+i)&511)]=m[h*96+i];
        return c.result(c.copy(6,u,true)&&c.copy(7,track,true));
    }
    return c.result(true);
}

// Codec and normalled jack routing. The controls have already been
// interpreted in JS, including calibration and legacy mode selection.
inline JSValueRef cloudBus(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=11)return c.result(false);
    float bus[480],input[2][48];
    double e[30];
    const double flags=c.number(2),offset=c.number(3),carry=c.number(4),step=c.number(8);
    const bool hit=JSValueToBoolean(ctx,args[5]),gate=JSValueToBoolean(ctx,args[6]),fir=JSValueToBoolean(ctx,args[7]);
    if(!(flags>=0&&flags<=1023)||!c.copy(0,bus)||!c.copy(1,e)||!(e[28]>=0&&e[28]<=UINT32_MAX)||
       !c.copy(9,input[0])||!c.copy(10,input[1]))return c.result(false);
    uint32_t seed=uint32_t(e[28]);
    const int mask=int(flags);
    int connected=mask;
    for(int j=0;j<10;j++){
        if(mask&(1<<j))continue;
        const double src=e[8+j];
        const bool normalR=j==7&&(src==1||(!src&&((mask&64)||e[14])));
        if(src>=2||(!src&&(j==1||j==6||(j==7&&!normalR))))connected|=1<<j;
        // The selector stays fixed for all 48 samples. Keep patched
        // rows intact and reset every other row, including unplugged CV.
        float* out=bus+j*48;
        if(normalR)std::copy_n(bus+288,48,out);
        else if(src==2)std::fill_n(out,48,float(e[18+j]*.001));
        else if(src==3||src==4||(!src&&(j==6||j==7))){
            const auto* from=input[!src?j-6:src==3?0:1];
            for(int i=0;i<48;i++)out[i]=float(5.*from[fir?i:i*2/3]);
        }else if(src==5)std::fill_n(out,48,gate?5.f:0.f);
        else if(src==6||(!src&&j==1)){
            for(int i=0;i<48;i++)out[i]=i<carry||(hit&&i>=offset)?5.f:0.f;
        }else if(src==7){
            for(int i=0;i<48;i++)out[i]=float(5*sine(e[29]+i*step));
        }else if(src==8){
            for(int i=0;i<48;i++){
                seed=seed*1664525u+1013904223u;
                out[i]=float(5*(seed/2147483648.-1));
            }
        }else std::fill_n(out,48,0.f);
    }
    e[28]=seed;
    if(!c.copy(0,bus,true)||!c.copy(1,e,true))return c.result(false);
    return JSValueMakeNumber(ctx,connected);
}

// Linear half-sample pickup for patched jacks. The 32 kHz direct
// source already has the native rate and skips the interpolation.
inline JSValueRef cloudWrite(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=8)return c.result(false);
    float in[96],out[2][32];
    const double offset=c.number(1),gain=c.number(5);
    if(!(offset>=0&&offset<=UINT32_MAX)||!c.copy(2,in,false,288))return c.result(false);
    for(int ch=0;ch<2;ch++){
        const bool interpolate=JSValueToBoolean(ctx,args[6+ch]);
        for(int k=0;k<32;k++){
            const int j=48*ch+k*3/2;
            const double v=(k&1)&&interpolate?(double(in[j])+in[j+1])*.5:in[j+(k&1)];
            const double y=v*gain;
            out[ch][k]=float(y>1?1:y< -1?-1:y!=0&&!std::isnan(y)?y:0);
        }
    }
    return c.result(c.planes(0,out[0],out[1],true,size_t(offset),size_t(offset)+96)&&
        c.copy(3,out[0],true)&&c.copy(4,out[1],true));
}

inline JSValueRef cloudRead(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=7)return c.result(false);
    float source[2][129],target[4][48];
    const double output=c.number(1),input=c.number(2);
    if(!(output>=0&&output<=UINT32_MAX&&input>=0&&input<=UINT32_MAX)||
       !c.planes(0,source[0],source[1],false,size_t(output),size_t(input)))return c.result(false);
    for(int ch=0;ch<4;ch++){
        const auto from=source[ch/2]+(ch%2)*96;
        for(int i=0;i<48;i++){
            const int j=i*2/3;
            const double ratio=j==31?0:i*2./3-j,v=from[j];
            target[ch][i]=float(v+(from[j+1]-v)*ratio);
        }
    }
    return c.result(c.copy(3,target[0],true)&&c.copy(4,target[1],true)&&c.copy(5,target[2],true)&&c.copy(6,target[3],true));
}

inline JSValueRef braidsPins(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=13)return c.result(false);
    float pins[288],left[96],right[96];
    double e[33];
    const double ptr=c.number(1),flags=c.number(2),gate=JSValueToBoolean(ctx,args[7])?5:0,
        offset=c.number(9),inc=c.number(10),x=c.number(11),timbre=c.number(12);
    const bool external=JSValueToBoolean(ctx,args[4]),hit=JSValueToBoolean(ctx,args[8]);
    if(!(ptr>=0&&ptr<=UINT32_MAX&&flags>=0&&flags<=31)||!c.copy(0,pins,false,size_t(ptr))||!c.copy(3,e)||
        (external&&(!c.copy(5,left)||!c.copy(6,right))))return c.result(false);
    const int mask=int(flags);
    double phase=e[30],strikes=e[32];
    bool high=e[31]!=0;
    for(int i=0;i<48;i++){
        const double l=external?left[2*i]*5.:0,r=external?right[2*i]*5.:0,lfo=5*sine(phase);
        phase+=inc;if(phase>=1)phase-=1;
        if(!(mask&1))pins[i]=float(e[21]==0?(hit&&i==offset?5:0):e[21]==2?gate:e[21]==3?l:e[21]==4?r:0);
        for(int j=1;j<5;j++)if(!(mask&(1<<j))){
            const double src=e[21+j];
            pins[j*48+i]=float(src==1?l:src==2?r:src==3?gate:src==4?lfo:src==5?e[25+j]/10:0);
        }
        const bool on=pins[i]>=(high?.5:1.);
        if(on&&!high)strikes++;
        high=on;
        pins[240+i]=float(strikes&&std::fmod(strikes,2.)==0?x*(1-2*timbre):0);
    }
    e[30]=phase;e[31]=high?1:0;e[32]=strikes;
    return c.result(c.copy(0,pins,true,size_t(ptr))&&c.copy(3,e,true));
}

inline JSValueRef warpsPins(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=12)return c.result(false);
    float pins[288],left[96],right[96],codec[192];
    double e[17];
    const double ptr=c.number(1),flags=c.number(2),gate=JSValueToBoolean(ctx,args[6])?5:0,
        co=c.number(7),si=c.number(8),ms=c.number(9),bpm=c.number(10),q=c.number(11);
    if(!(ptr>=0&&ptr<=UINT32_MAX&&q>=0&&q<=UINT32_MAX&&flags>=0&&flags<=63)||
       !c.copy(0,pins,false,size_t(ptr))||!c.copy(3,e)||!c.copy(4,left)||!c.copy(5,right))return c.result(false);
    const int mask=int(flags);
    for(int k=0;k<48;k++){
        for(int j=0;j<4;j++)if(!(mask&(1<<j))){
            const double src=e[3+j];
            pins[j*48+k]=float(src==1?5.*left[2*k+1]:src==2?5.*right[2*k+1]:src==3?gate:
                src==4?5*std::sin(6.283185307179586*(ms*48+k)*bpm/2880000):src==5?e[j+9]/10:0);
        }
        for(int i=2*k;i<2*k+2;i++){
            const double a=(mask&16)?pins[192+k]:e[7]==1?5.*left[i]:e[7]==2?5.*right[i]:0;
            const double b=(mask&32)?pins[240+k]:e[8]==1?5.*left[i]:e[8]==2?5.*right[i]:0;
            codec[i]=float((a*co+b*si)/8);codec[96+i]=float((b*co-a*si)/8);
        }
    }
    return c.result(c.copy(0,pins,true,size_t(ptr))&&c.copy(0,codec,true,size_t(q)));
}

// Preserve the first Schmitt edge in each of the two firmware calls.
inline JSValueRef strum(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
    Call c{ctx,args};
    double jack[48];
    if(count!=2||!c.feed(0,jack))return c.result(false);
    bool high=JSValueToBoolean(ctx,args[1]);
    int first[2]={0,0};
    for(int i=0;i<48;i++){
        const bool on=jack[i]>=(high?.5:1.);
        if(on&&!high&&!first[i/24])first[i/24]=1+i%24;
        high=on;
    }
    return JSValueMakeNumber(ctx,first[0]|(first[1]<<5)|(int(high)<<10));
}
inline JSValueRef grains(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
    Call c{ctx,args};
    if(count!=4)return c.result(false);
    float a[64];
    const double offset=c.number(1),n=c.number(3);
    if(!(offset>=0&&offset<=UINT32_MAX&&(n==32||n==64))||!c.copy(0,a,false,size_t(offset),size_t(n)))
        return c.result(false);
    int active=0;
    for(int i=0;i<int(n);i++)if(a[i]>=0)active++;
    if(!c.copy(2,a,true,0,size_t(n)))return c.result(false);
    return JSValueMakeNumber(ctx,active);
}
// The route summing buffer carries doubles. Apply depth before rounding
// each cable contribution into its destination's float32 jack.
inline JSValueRef addJack(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    Call c{ctx,args};
    if(count!=4)return c.result(false);
    const double offset=c.number(1),depth=c.number(3);
    double bus[48],last=0;
    float jack[48];
    if(!(offset>=0&&offset<=UINT32_MAX)||!c.copy(0,jack,false,size_t(offset))||!c.feed(2,bus))return c.result(false);
    for(int i=0;i<48;i++){
        last=std::isfinite(bus[i])?depth*bus[i]:0;
        jack[i]=float(jack[i]+last);
    }
    if(!c.copy(0,jack,true,size_t(offset)))return c.result(false);
    return JSValueMakeNumber(ctx,last);
}
inline JSValueRef stageJack(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
    Call c{ctx,args};
    if(count!=4)return c.result(false);
    const double offset=c.number(1);
    float m[48],monitor[48];
    if(!(offset>=0&&offset<=UINT32_MAX)||!c.copy(0,m,false,size_t(offset)))return c.result(false);
    const bool full=c.number(3)==48;
    for(int i=0;i<48;i++)monitor[i]=full?m[i]*8:m[i*2/3]*5;
    return c.result(c.copy(2,monitor,true));
}
inline JSValueRef beadPair(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
    Call c{ctx,args};
    if(count!=4)return c.result(false);
    const double offset=c.number(1);
    float l[48],r[48];
    if(!(offset>=0&&offset<=UINT32_MAX)||!c.copy(0,l,false,size_t(offset))||
       !c.copy(0,r,false,size_t(offset)+48))return c.result(false);
    for(int i=0;i<48;i++){
        l[i]=float(l[i]*.2);r[i]=float(r[i]*.2);
    }
    return c.result(c.copy(2,l,true)&&c.copy(3,r,true));
}

inline void install(JSGlobalContextRef ctx){
    auto bind=[&](const char* key,Callback fn){
        auto name=JSStringCreateWithUTF8CString(key);
        JSObjectSetProperty(ctx,JSContextGetGlobalObject(ctx),name,JSObjectMakeFunctionWithCallback(ctx,name,fn),
                            kJSPropertyAttributeReadOnly,nullptr);
        JSStringRelease(name);
    };
    bind("nativeSource",input);
    bind("nativeRhythm",rhythm);
    bind("nativeFrames",frames);
    bind("nativeSlopes",slopes);
    bind("nativePlate",plate);
    auto mix=JSObjectMake(ctx,nullptr,nullptr);
    auto route=[&](const char* key,Callback fn){
        auto name=JSStringCreateWithUTF8CString(key);
        JSObjectSetProperty(ctx,mix,name,JSObjectMakeFunctionWithCallback(ctx,name,fn),kJSPropertyAttributeReadOnly,nullptr);
        JSStringRelease(name);
    };
    route("strum",strum);
    route("grains",grains);
    route("addJack",addJack);
    route("stageJack",stageJack);
    route("beadPair",beadPair);
    route("cloudBus",cloudBus);
    route("cloudWrite",cloudWrite);
    route("cloudRead",cloudRead);
    route("braidsPins",braidsPins);
    route("warpsPins",warpsPins);
    route("stereo",pair<Mix::stereo>);
    route("plaits",pair<Mix::plaits>);
    route("peaks",pair<Mix::peaks>);
    route("streams",pair<Mix::streams>);
    route("yarns",pair<Mix::yarns>);
    route("braids",pair<Mix::braids>);
    route("warps",pair<Mix::warps>);
    route("elements",pair<Mix::elements>);
    route("stages",pair<Mix::stages>);
    route("edges",pair<Mix::edges>);
    auto name=JSStringCreateWithUTF8CString("nativeMix");
    JSObjectSetProperty(ctx,JSContextGetGlobalObject(ctx),name,mix,kJSPropertyAttributeReadOnly,nullptr);
    JSStringRelease(name);
}
}
