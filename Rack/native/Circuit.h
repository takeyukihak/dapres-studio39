// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Meters.h"
#include <cstdint>
#include "CircuitFilters.h"

namespace rack {
namespace circuits {
// Component reductions from mix-models.js and utility-models.js. The rack
// fixes controls for one millisecond but all voltages, poles, normalled
// sources and output loads advance at the original 48 kHz rate.
constexpr double tau=6.283185307179586,dt=1./48000;
inline double rail(double x,double bound=10.5){return x>bound?bound:x < -bound?-bound:x;}
inline double pole(double seconds){return 1-std::exp(-dt/seconds);}
inline double parallel(double r,double s){return r*s/(r+s);}
inline double potLoad(double x){return .1*x*(1-x);}
struct RC {
    double a,b,previous[8]{},y[8]{};
    explicit RC(double us){reset(us*1e-6*48000);}
    void reset(double t){a=std::exp(-1/t);b=t*(1-a);}
    double run(int i,double x,bool ramp){
        y[i]=x+a*(y[i]-(ramp?previous[i]:x))-b*(x-previous[i]);
        previous[i]=x;
        return y[i];
    }
    void fork(){
        for(int i=0;i<4;i++){previous[i+4]=previous[i];y[i+4]=y[i];}
    }
};

struct Bank {
    template<size_t N> using Vec=std::array<double,N>;
    Vec<96> inL{},inR{};
    Vec<48> left{},right{};
    Vec<13*48> jack{};
    Vec<7*48> raw{};
    Vec<13> input{},source{},dc{},trim{},occupied{},connected{};
    Vec<8> peaks{},lampPeaks{};
    Vec<7> out{},patched{};
    Vec<10> volts{};
    Vec<4> info{},moving{},last{{-1,-1,-1,-1}},target{};
    Vec<6> receivers{};
    Vec<5> v{};
    Vec<64> e{};
    // mode, original, extension, increments, monitor L/R, gate, hold,
    // wave increment, complement mask, hit and four model-specific slots.
    Vec<16> control{};
    Vec<4> status{};
    filters::Blades blades;
    filters::Ripples ripples;
    filters::Shelves shelves;
    static constexpr int inputs[]={8,3,8,6,5,1,13,6,13};
    static constexpr int outputs[]={4,3,4,6,7,3,3,4,7};
    const int type,n,m;
    const bool floatInfo;
    double mode=0,extension=0,resistance=0,load=1;
    bool original=false,ramp=false;
    Bank(int id,bool f):type(id),n(inputs[id]),m(outputs[id]),floatInfo(f){
        volts[3]=5;volts[4]=-5;
        if(type==6)blades.table=&filters::Diodes::table();
    }
    double at(int i,double normal=0)const{return connected[i]?input[i]:normal;}
    double loaded(double series)const{return resistance?resistance/(resistance+series):1;}
    RC stage{4.7},sum{66.5*.047};
    double wave=0,bias[4]{};
    void blinds(bool hold){
        wave+=control[9];wave-=std::floor(wave);
        const double theta=wave*tau;
        const double a=extension?std::cos(theta)*5*extension:0;
        const double b=extension?std::sin(theta)*5*extension*(e[5]?-1:1):0;
        double carry=0;
        for(int i=0;i<4;i++){
            const double k=v[i],t=e[i];
            if(!hold)bias[i]=10*k/(1+potLoad(k))-1000./205+at(i+4)*(2*t-1)/(1+potLoad(t));
            const double w=i==0?a:i==1?b:i==2?-a:-b;
            const double u=stage.run(i,rail(bias[i]+w),ramp);
            const double wet=rail(u*std::max(0.,1+at(i,5)/10)*4.30/33.2);
            const double y=sum.run(i,rail(carry+66.5*(wet/4.30-u/33.2)),ramp);
            const double g=u*6.65/33.2;
            info[i]=floatInfo?double(float(g)):g;
            peaks[2*i]=std::max(peaks[2*i],info[i]);
            peaks[2*i+1]=std::max(peaks[2*i+1],-info[i]);
            out[i]=patched[i]?y*load:y;
            carry=patched[i]?0:y*(4.30/4.302);
        }
    }
    RC unloaded{2.2},terminated{2.2};
    double gains[4]{};
    void prepareShades(){
        const double t=2.2e-6*48000;
        unloaded.reset(t);terminated.reset(t/load);
        double total=0;
        int start=0;
        for(int i=0;i<3;i++){
            const double k=v[i],series=!connected[i]&&e[i+3]==1&&!e[6]?2:1;
            const bool positive=e[i]==2||(!e[i]&&mode==1);
            gains[i]=(positive?k:2*k-1)*series/(series+potLoad(k));
            total+=gains[i];
            if(patched[i]||i==2){
                const double correction=(2*v[3]-1-total/(i-start+1))*extension;
                for(int j=start;j<=i;j++)info[j]=gains[j]+=correction;
                total=0;start=i+1;
            }
        }
    }
    void shades(){
        // The op-amp state belongs to the channel, including across load changes.
        double carry=0;
        for(int j=0;j<3;j++){
            const double scale=patched[j]?load:1;
            const double x=rail((carry+gains[j]*at(j,e[j+3]*5))/scale);
            const auto& c=patched[j]?terminated:unloaded;
            double& y=unloaded.y[j];double& previous=unloaded.previous[j];
            y=x+c.a*(y-(ramp?previous:x))-c.b*(x-previous);
            previous=x;out[j]=y*scale;
            carry=patched[j]?0:out[j];
        }
    }
    RC slider{4.99},post{.51};
    Vec<4> offsets{};double factor[4]{},old=-1;
    bool tracking=false,settled=false;
    // JSC uses repeated squaring at integral powers. The slider's maximum
    // response is exactly six, where libm pow can differ by several ulps.
    static double response(double x,double power){
        if(!(power>=1&&power<=21&&power==std::floor(power)))return std::pow(x,power);
        double result=1;
        for(int n=int(power);n;n>>=1){
            if(n&1)result*=x;
            x*=x;
        }
        return result;
    }
    void veils(bool hold,bool first){
        const bool v4=mode==1,refresh=!hold||tracking||!settled;
        if(refresh){
            settled=true;
            const bool enable=!v4&&!original&&e[11]==1&&old==mode;
            if(!enable)tracking=false;
            else if(!tracking&&(last[0]!=e[4]||last[1]!=e[5]||last[2]!=e[6]||last[3]!=e[7])){
                std::copy_n(offsets.begin(),4,moving.begin());slider.fork();post.fork();tracking=true;
            }
            for(int i=0;i<4;i++){
                const double off=v4?0:e[4+i];
                if(last[i]!=off){
                    const double r=50*off*(1-off),t=100e-6*120*r/(120+r);
                    factor[i]=t>0?std::exp(-1/(48000*t)):0;
                    // The JS quadrature, evaluated only on a moving wiper,
                    // supplies the integrated voltage for the first sample.
                    if(tracking&&first)moving[i]=control[12+i];
                    target[i]=10*off/(120+r);last[i]=off;
                }else if(tracking)moving[i]=target[i]+factor[i]*(moving[i]-target[i]);
                if(old!=mode)offsets[i]=target[i];
                offsets[i]=target[i]+factor[i]*(offsets[i]-target[i]);
                if(offsets[i]!=target[i])settled=false;
            }
        }
        auto& pre=v4?stage:slider;
        const int selected=tracking?4:0;
        for(int bank=0;bank<=selected;bank+=4){
            const bool emit=bank==selected;
            int start=0;
            double power=0;
            for(int i=0;i<4;i++){
                if(refresh){
                    const bool paired=(int(control[10])&(1<<i))!=0;
                    const int other=i==0||patched[i-1]?i+1:i-1;
                    const double cv=paired?5-std::clamp(at(4+std::min(3,other)),0.,5.):at(i+4,10);
                    const double k=v[i],normal=v4?24:24.9,pot=v4?10:20,bottom=v4?.51:2;
                    const double current=cv*k/(100+(paired||connected[i+4]?0:normal)+pot*k*(1-k))
                        +(bank?moving[i]:offsets[i])-2.5/20000;
                    const double ratio=std::max(0.,current*49.9/2.5),fraction=(bottom+10*(1-e[i]))/(bottom+10);
                    gains[i]=std::min(31.6227766017,fraction==1?ratio:response(ratio,1/fraction));
                }
                power+=gains[i]*gains[i];
                if(patched[i]||i==3){
                    const double budget=.5+e[8];
                    const double scale=power>budget*budget?1+extension*(budget/std::sqrt(power)-1):1;
                    double carry=0;
                    for(int j=start;j<=i;j++){
                        const double g=gains[j]*scale;
                        if(emit){info[j]=g;peaks[2*j]=std::max(peaks[2*j],g);}
                        const double local=pre.run(j+bank,rail(at(j)*g),ramp);
                        const double y=post.run(j+bank,rail(carry+local),ramp);
                        if(emit)out[j]=patched[j]?y*load:y;
                        carry=y*(5.6/5.61);
                    }
                    start=i+1;power=0;
                }
            }
        }
        old=mode;
    }
    // Fixed pitch routing, after a settled sample in this block. The
    // scaled gains and their peaks already include the group budget.
    // Both RC stages still advance on every sample, in channel order.
    void heldVeils(){
        auto& pre=mode==1?stage:slider;
        double carry=0.;
        for(int j=0;j<4;++j){
            const double local=pre.run(j,rail(at(j)*info[j]),ramp);
            const double y=post.run(j,rail(carry+local),ramp);
            out[j]=patched[j]?y*load:y;
            carry=patched[j]?0.:y*(5.6/5.61);
        }
    }
    static constexpr double linksTau=100e3*10e-12;
    const double linksA=std::exp(-dt/linksTau),linksB=linksTau/dt*(1-linksA);
    double linksState[3]{},linksPrevious[3]{},linkLoad[6]{};
    void prepareLinks(){
        for(int i=0;i<6;i++){
            const double count=e[11]==2?e[3+i]:e[11]==1&&receivers[i]?receivers[i]:patched[i];
            linkLoad[i]=count?loaded(51*count):1;
        }
    }
    void links(){
        out[0]=out[1]=out[2]=rail(at(0)*v[0],11.3);
        const double a=at(1)*v[1],b=at(2)*v[2];
        const double mix=.33*v[3]*(at(3)*e[0]+at(4)*e[1]+at(5)*e[2]);
        const double values[]={rail(a+b,10),rail(a-b,10),rail(mix,10)};
        for(int i=0;i<3;i++){
            const double x=values[i],lastSample=linksPrevious[i];
            double& y=linksState[i];
            if(ramp)y=x+linksA*(y-lastSample)-linksB*(x-lastSample);
            else y+=(1-linksA)*(x-y);
            linksPrevious[i]=x;
        }
        out[3]=linksState[0];out[4]=out[3]+extension*(linksState[1]-out[3]);out[5]=linksState[2];
        if(resistance)for(int i=0;i<6;i++)out[i]*=linkLoad[i];
        info={out[0],out[3],out[4],out[5]};
    }
    static constexpr double triggerRC=(10e3+100e3)*100e-12,comparator=11.7*10/1010;
    const double noiseHP=pole(100e3*100e-9),pulseDecay=1-pole(triggerRC);
    uint32_t seed=0x6b696e6b;
    double noiseDC=0,held=0,trig=0,cap=0,aperture=0,tracked=0,samplePlug=0;
    bool open=false;
    void kinks(){
        const double x=at(0)*v[0],half=std::max(0.,x),a=at(1)*v[1],b=at(2)*v[2];
        out[0]=rail(-x,10);out[1]=rail(half,10);
        out[3]=rail(std::max(a,b),10);out[4]=rail(std::min(a,b),10);
        if(a==0&&b==0){
            if(!std::signbit(b))out[3]=b;
            if(std::signbit(b))out[4]=b;
        }
        double u=0;
        for(int i=0;i<3;i++){
            seed^=seed<<13;seed^=seed>>17;seed^=seed<<5;
            u+=int32_t(seed)/2147483648.;
        }
        const double noise=.11*u;
        noiseDC+=noiseHP*(noise-noiseDC);
        out[5]=rail(-15*(noise-noiseDC)*e[0],11.3);
        const double src=at(3,out[5]),trigger=at(4),edge=std::max(-.55,cap+trigger-trig);
        trig=trigger;cap=edge*pulseDecay;
        const bool on=edge*(100./110)>comparator;
        if(e[1]==2){
            const double sample=src*v[3];
            if(on)held=rail(sample,11.3);
            else if(aperture>0&&samplePlug==connected[3]){
                const double t=std::min(1.,triggerRC/dt*std::log(aperture/comparator));
                held=rail(tracked+(sample-tracked)*t,11.3);
            }
            aperture=on?edge*(100./110):0;
            tracked=sample;samplePlug=connected[3];
        }else{
            aperture=0;
            if(on&&(!open||!e[1]))held=rail(src*v[3],11.3);
        }
        open=on;out[6]=held;
        out[2]=rail(2*half-x,10)*(1+extension*(rail(held/5,1)-1));
        info={out[0],out[3],out[4],out[6]};
    }
    static constexpr double vcc=11.7,high=vcc-1.5,low=.02,diode=.34;
    const double inputHP=pole(4.7e-6*1e6),outHP=pole(4.7e-6*100510),detectorHP=pole(4.7e-6*100e3),
        rectLP=pole(200e3*1e-9),gateLP=pole(200e3*68e-12),slowPole=pole(.06),leak=pole(1e6*1e-6);
    double sensor=0,phase=0,ring=0,dcIn=0,dcOut=0,dcDetector=0,j2Cap=0,rect=0,env=0,gate=low,slow=0,
        multiplier=1,feedback=1,boost=0,attackK=0,attackGain=0,releaseK=0,releaseGain=0,up=0,down=0,j2Pole=0;
    bool j2=false;
    void prepareEars(){
        ring=std::exp(-dt/(.007+.19*e[6]*e[6]));
        const double rf=50e3*v[0];
        multiplier=rf/parallel(10e3,50e3-rf+510);feedback=rf?pole(22e-12*rf):1;
        const double ra=e[0]==0?parallel(100e3,2.7e3):e[0]==1?parallel(100e3,20e3):100e3;
        const double rr=e[2]==0?parallel(430e3,10e3):e[2]==1?parallel(430e3,100e3):430e3;
        const double a=ra*std::pow(2.,4*(v[1]-.5)),r=rr*std::pow(2.,4*(v[2]-.5));
        attackK=pole(parallel(1e6,a)*1e-6);attackGain=1e6/(1e6+a);
        releaseK=pole(parallel(1e6,r)*1e-6);releaseGain=1e6/(1e6+r);
        const double scale=std::pow(2.,2*(v[3]-.5))/(e[1]==0?14:e[1]==1?6:4);
        up=(vcc+high)*scale;down=(vcc+low)*scale;
        j2=resistance&&(!e[10]||patched[0]);
        j2Pole=pole(4.7e-6*(resistance+510));
        if(control[11]){sensor=1;phase=0;}
    }
    void ears(){
        const double src=connected[0]?input[0]:
            e[5]*sensor*(2.15*std::cos(phase)+1.47*std::cos(2.41*phase)+.9*std::cos(4.17*phase));
        sensor*=ring;phase+=tau*417*dt;
        dcIn+=inputHP*(src-dcIn);
        const double signal=src-(e[3]?dcIn:0);
        boost+=feedback*(multiplier*signal-boost);
        const double amp=rail(signal+boost,10.6);
        dcOut+=outHP*(amp-dcOut);
        if(!e[4])j2Cap=0;
        else if(j2)j2Cap+=j2Pole*(amp-j2Cap);
        else if(!resistance)j2Cap=dcOut;
        const double main=amp-(e[4]?(j2?j2Cap:dcOut):0);
        dcDetector+=detectorHP*(amp-dcDetector);
        rect+=rectLP*(std::abs(amp-dcDetector)-rect);
        if(rect>env+diode)env+=attackK*((rect-diode)*attackGain-env);
        else if(rect<env-diode)env+=releaseK*((rect+diode)*releaseGain-env);
        else env*=1-leak;
        open=env>(open?down:up);
        const double drive=open?vcc*2/3-low:low;
        gate+=gateLP*(drive-gate);
        slow+=slowPole*(rect-slow);
        const double edge=std::max(0.,rect-slow),accent=.18+1.82*edge/(rect+.08);
        out[0]=rail(main*(1+extension*(accent-1)),11.3);
        if(j2)out[0]*=load;
        out[1]=env;out[2]=gate;
        info={out[0],out[1],out[2],double(rect>vcc*5/6)};
    }

    // One voltage scan per local channel, using the load already selected
    // by this board. The JS packet retains its own 48-block history.
    void mixerLamps(){
        const int count=type==1||type==3?3:4;
        constexpr int linksChannels[]={0,3,5};
        for(int j=0;j<count;j++){
            const int k=type==3?linksChannels[j]:j;
            const double inverse=type==3?1/linkLoad[k]:(type!=1&&patched[k]?1/load:1);
            double pos=0,neg=0;
            for(int i=0;i<48;i++){
                const double x=raw[48*k+i]*inverse;
                if(x>pos)pos=x;
                if(-x>neg)neg=-x;
            }
            lampPeaks[2*j]=pos;lampPeaks[2*j+1]=neg;
        }
    }
    uint32_t random=73331;
    double osc=0,lfo=0;
    bool process(){return processBlock<-1>(nullptr,nullptr);}
    // A fixed routing still advances every circuit sample and validates
    // every jack. Its only consumer is the first voltage output.
    template<int fixed,bool fixedInputs=false,class Feed>
    bool processBlock(Feed feed,Vec<48>* pitch,bool prepared=false){
        constexpr bool routed=fixed>=0;
        static_assert(!fixedInputs||routed);
        const int model=routed?fixed:type;
        if(model!=type)return false;
        const auto& c=control;
        if(!(c[5]>=0&&c[5]<m&&c[6]>=0&&c[6]<m&&c[10]>=0&&c[10]<16))return false;
        const int ml=int(c[5]),mr=int(c[6]);
        mode=c[0];original=c[1]!=0;extension=c[2];ramp=e[10]!=0;
        resistance=original?0:e[9]==1?100000:e[9]==2?25000:e[9]==3?10000:0;
        load=loaded(type==0?402:type==1?1000:510);
        peaks.fill(0);volts[5]=c[7]?5:0;
        bool sine=false,lowFrequency=false;
        int channels[13];
        if constexpr(!fixedInputs){
            for(int k=0;k<n;k++){
                if(!(source[k]>=0&&source[k]<=9))return false;
                channels[k]=int(source[k]);
                if(!occupied[k]){sine|=source[k]==8;lowFrequency|=source[k]==6;}
            }
        }
        // The direct bank supplies checked sources and fixed component
        // values. A beat can still excite the pickup after preparation.
        const bool reuse=fixedInputs&&prepared;
        if(!reuse){
            if(model==1)prepareShades();
            if(model==3)prepareLinks();
            if(model==5)prepareEars();
        }else if(model==5&&control[11]){
            sensor=1.;phase=0.;
        }
        for(int i=0;i<48;i++){
            if constexpr(!fixedInputs){
                random=1664525u*random+1013904223u;
                if constexpr(!routed){
                    volts[1]=inL[i]*5;volts[2]=inR[i]*5;volts[7]=5*(random/2147483648.-1);
                }
                if(lowFrequency||i==47)volts[6]=5*std::sin(tau*lfo);
                if(sine||i==47)volts[8]=5*std::sin(tau*osc);
                lfo+=c[4];osc+=c[3];
                if(lfo>=1||lfo<0)lfo=std::fmod(lfo,1.);
                if(osc>=1||osc<0)osc=std::fmod(osc,1.);
            }
            if constexpr(routed)feed(i);
            else for(int j=0;j<n;j++){
                const double y=occupied[j]?jack[48*j+i]:channels[j]==9?dc[j]:volts[channels[j]];
                input[j]=rail(y*trim[j],12);
            }
            switch(model){
                case 0:blinds(c[8]&&i);break;
                case 1:shades();break;
                case 2:
                    if constexpr(fixedInputs){
                        if(i&&c[8]&&!tracking&&settled){heldVeils();break;}
                    }
                    veils(c[8]&&i,!i);break;
                case 3:links();break;
                case 4:kinks();break;
                case 5:ears();break;
                case 6:blades.tick(*this,c[8]&&i);break;
                case 7:ripples.tick(*this,c[8]&&(i||reuse));break;
                case 8:shelves.tick(*this,c[8]&&(i||reuse),i);break;
                default:return false;
            }
            const int count=routed?outputs[model]:m;
            for(int k=0;k<count;k++){
                if(!std::isfinite(out[k]))return false;
                if constexpr(!routed)raw[k*48+i]=out[k];
            }
            if constexpr(routed)(*pitch)[i]=out[0];
            else{left[i]=out[ml]*.2;right[i]=out[mr]*.2;}
        }
        if(!routed&&type<=3)mixerLamps();
        status={osc,lfo,double(random),double(tracking)};
        return true;
    }
};

// Shared, per-node backing stores: buffers and render closure stay valid
// independently. No JS array pointer is retained after a JSC call.
using Owner=std::shared_ptr<Bank>;
inline void release(void*,void* ptr){delete static_cast<Owner*>(ptr);}
inline void finalize(JSObjectRef o){delete static_cast<Owner*>(JSObjectGetPrivate(o));}
inline JSValueRef run(JSContextRef ctx,JSObjectRef fn,JSObjectRef,size_t,const JSValueRef[],JSValueRef*){
    const auto* owner=static_cast<Owner*>(JSObjectGetPrivate(fn));
    return JSValueMakeBoolean(ctx,owner&&(*owner)->process());
}
inline JSValueRef make(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef* exception){
    if(count!=2||!JSValueIsNumber(ctx,args[0]))return JSValueMakeNull(ctx);
    const double id=JSValueToNumber(ctx,args[0],nullptr);
    if(!(id>=0&&id<=8&&std::floor(id)==id))return JSValueMakeNull(ctx);
    JSValueRef error=nullptr;
    auto err=exception?exception:&error;
    try {
        const auto b=std::make_shared<Bank>(int(id),JSValueToBoolean(ctx,args[1]));
        const auto obj=JSObjectMake(ctx,nullptr,nullptr);
        if(!obj)return JSValueMakeNull(ctx);
        auto expose=[&](const char* name,auto& field){
            if(*err)return;
            auto a=JSObjectMakeTypedArrayWithBytesNoCopy(ctx,kJSTypedArrayTypeFloat64Array,field.data(),
                field.size()*sizeof(double),release,new Owner(b),err);
            meters::set(ctx,obj,name,a,err);
        };
        expose("inL",b->inL);expose("inR",b->inR);expose("left",b->left);expose("right",b->right);
        expose("jack",b->jack);expose("raw",b->raw);expose("input",b->input);expose("out",b->out);
        expose("source",b->source);expose("trim",b->trim);expose("dc",b->dc);expose("occupied",b->occupied);
        expose("connected",b->connected);expose("patched",b->patched);expose("peaks",b->peaks);
        expose("info",b->info);expose("volts",b->volts);expose("receivers",b->receivers);
        expose("v",b->v);expose("e",b->e);expose("control",b->control);expose("status",b->status);
        if(b->type<=3)expose("lampPeaks",b->lampPeaks);
        if(b->type==8){
            expose("freq",b->shelves.freq);expose("db",b->shelves.db);expose("q",b->shelves.q);
            expose("detector",b->shelves.detector.history);
        }
        if(b->type==2){
            expose("last",b->last);expose("offsets",b->offsets);expose("target",b->target);expose("moving",b->moving);
        }
        if(*err)return JSValueMakeNull(ctx);
        JSClassDefinition def=kJSClassDefinitionEmpty;
        def.attributes=kJSClassAttributeNoAutomaticPrototype;def.finalize=finalize;def.callAsFunction=run;
        auto cls=JSClassCreate(&def);
        auto render=JSObjectMake(ctx,cls,new Owner(b));
        JSClassRelease(cls);
        if(!meters::set(ctx,obj,"render",render,err))return JSValueMakeNull(ctx);
        return obj;
    }catch(...){return JSValueMakeNull(ctx);}
}
inline void install(JSGlobalContextRef ctx){
    auto name=JSStringCreateWithUTF8CString("nativeCircuitBank");
    auto makeBank=JSObjectMakeFunctionWithCallback(ctx,name,make);
    JSObjectSetProperty(ctx,JSContextGetGlobalObject(ctx),name,makeBank,kJSPropertyAttributeReadOnly,nullptr);
    JSStringRelease(name);
}
}
}
