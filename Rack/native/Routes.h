// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Meters.h"
#include <cstdint>

namespace rack::routes {
// Each view holds its bank independently. No temporary JSC pointer is
// retained across calls. The JS fallback uses the same double accumulators.
struct Bus {
    std::array<double,48> x{},y{},u{},v{},a{},b{};
    std::array<double,16> p{};
    std::array<float,288> cv{};
    void process(int mode){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        switch(mode){
        case 0: // listening path
            for(int i=0;i<48;i++){
                p[0]+=.003*(p[1]-p[0]);
                const double l=x[i]*p[0],r=y[i]*p[0];
                a[i]=std::clamp(l,-1.,1.);b[i]=std::clamp(r,-1.,1.);
                p[2]=std::max({p[2],std::abs(l),std::abs(r)});
            }
            break;
        case 1: // Inflection, independent phase pairs
            for(int i=0;i<48;i++){
                const double l=.75*x[i]+.25*y[i],r=.75*v[i]+.25*u[i];
                p[0]+=.0013*(l-p[0]);p[1]+=.0013*(r-p[1]);
                const double target=p[3]+(p[4]-p[3])*(i+1)/48;
                p[2]+=.024*(target-p[2]);
                a[i]=.066*p[2]*(l-p[0]);b[i]=.066*p[2]*(r-p[1]);
            }
            break;
        case 2: // odd and even banks
            for(int i=0;i<48;i++){
                p[0]+=.36*(x[i]-p[0]);p[1]+=.36*(y[i]-p[1]);
                a[i]=1.77*p[0]+1.45*p[1];b[i]=1.77*p[0]-1.08*p[1];
            }
            break;
        case 3: // the two voice outputs are rounded before the voltage taps
            for(int i=0;i<48;i++){
                p[0]+=.0018*(p[1]-p[0]);p[2]+=.003*(p[3]-p[2]);
                const double ga=(1-p[0])*p[2],gb=p[0]*p[2];
                const double l=x[i]*ga+u[i]*gb,r=y[i]*ga+v[i]*gb;
                const double mid=(l+r)*.5,side=(l-r)*.5*p[4];
                auto limit=[](double z){
                    double h=std::abs(z);
                    if(!std::isfinite(h))return 0.;
                    return h<=.8?z:std::copysign(.8+.175*std::tanh((h-.8)/.175),z);
                };
                a[i]=float(limit(mid+side));b[i]=float(limit(mid-side));
                cv[i]=a[i]*5;cv[i+48]=b[i]*5;
                cv[i+96]=5*(p[5]+(p[6]-p[5])*i/48);
                cv[i+144]=p[7];cv[i+192]=p[8];cv[i+240]=p[9];
            }
            break;
        case 4: // continuously excited contact
            for(int i=0;i<48;i++){
                const auto seed=1664525u*(p[0]>=0&&p[0]<=UINT32_MAX?uint32_t(p[0]):0u)+1013904223u;
                p[0]=seed;
                p[1]+=p[5]*(seed/2147483648.-1-p[1]);
                const double pressure=p[6]+(p[7]-p[6])*(i+1)/48;
                p[2]+=p[8];if(p[2]>=p[9])p[2]-=p[9];
                a[i]=(p[1]*p[10]+p[11]*(1+4*p[3])*std::sin(p[2]))*pressure+p[12]*p[1]*p[4];
                p[4]*=.9982;p[3]*=.99927;
            }
            break;
        case 5:
            for(int i=0;i<48;i++){
                const double z=x[i]*p[0];
                a[i]=std::isfinite(z)?z:0.;
            }
            break;
        }
    }
};
using Owner=std::shared_ptr<Bus>;
inline void release(void*,void* data){delete static_cast<Owner*>(data);}
inline void dispose(JSObjectRef obj){delete static_cast<Owner*>(JSObjectGetPrivate(obj));}
inline JSValueRef process(JSContextRef ctx,JSObjectRef fn,JSObjectRef,size_t n,const JSValueRef args[],JSValueRef*){
    auto owner=static_cast<Owner*>(JSObjectGetPrivate(fn));
    if(n==1&&owner&&JSValueIsNumber(ctx,args[0])){
        auto op=JSValueToNumber(ctx,args[0],nullptr);
        if(op>=0&&op<=5)(*owner)->process(int(op));
    }
    return JSValueMakeUndefined(ctx);
}
inline JSValueRef create(JSContextRef c,JSObjectRef,JSObjectRef,size_t,const JSValueRef[],JSValueRef* ex){
    JSValueRef error=nullptr;if(!ex)ex=&error;
    try{
        auto m=std::make_shared<Bus>();
        auto obj=JSObjectMake(c,nullptr,nullptr);
        auto add=[&](const char* name,auto& data){
            auto type=sizeof(data[0])==8?kJSTypedArrayTypeFloat64Array:kJSTypedArrayTypeFloat32Array;
            auto arr=JSObjectMakeTypedArrayWithBytesNoCopy(c,type,data.data(),sizeof(data[0])*data.size(),release,new Owner(m),ex);
            return meters::set(c,obj,name,arr,ex);
        };
        if(!obj||!add("x",m->x)||!add("y",m->y)||!add("u",m->u)||!add("v",m->v)||
            !add("a",m->a)||!add("b",m->b)||!add("p",m->p)||!add("cv",m->cv))return JSValueMakeNull(c);
        JSClassDefinition def=kJSClassDefinitionEmpty;
        def.callAsFunction=process;def.finalize=dispose;
        auto owner=std::make_unique<Owner>(m);
        auto cls=JSClassCreate(&def);
        auto fn=JSObjectMake(c,cls,owner.release());JSClassRelease(cls);
        if(meters::set(c,obj,"run",fn,ex))return obj;
    }catch(...){}
    return JSValueMakeNull(c);
}
inline void install(JSGlobalContextRef c){
    JSValueRef e=nullptr;
    meters::set(c,JSContextGetGlobalObject(c),"rackBus",JSObjectMakeFunctionWithCallback(c,nullptr,create),&e);
}
}
