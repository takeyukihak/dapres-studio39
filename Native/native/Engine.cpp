// D’APRÈS 0.5 • Native host adapter. See THIRD_PARTY.md for the upstream DSP.
#include "Engine.h"
#include "Super.h"
#include "Studies.h"
#include "filters/Filters.h"
#include "voices/Voices.h"
#include "matter/Matter.h"
#include "Contact.h"
#undef LUT_BIPOLAR_FOLD
#undef LUT_BIPOLAR_FOLD_SIZE
#undef LUT_XFADE_IN
#undef LUT_XFADE_IN_SIZE
#undef LUT_XFADE_OUT
#undef LUT_XFADE_OUT_SIZE
#undef LUT_SINE_SIZE
#include "Current.h"
#undef LUT_SINE_SIZE
#include "slack/Slack.h"
#include "inflection/Curve.h"
#include "rings/dsp/part.h"
#include "rings/dsp/string_synth_part.h"
#include "clouds/dsp/granular_processor.h"
#include "frost/Memory.h"
#include "stmlib/utils/random.h"
#include <algorithm>
#include <cmath>
#include <cstring>
#include <new>
#include "../host/Direct.h"

namespace dapres {
namespace {
constexpr double tau=6.28318530717958647692;
double wrap(double x) { return x-std::floor(x); }
float clean(float x) { return std::isfinite(x)?std::clamp(x,-16.f,16.f):0.f; }
float unit(float x) {return std::clamp(x,0.f,1.f);}
Stereo gain(Stereo x,float g) {return {x.l*g,x.r*g};}
Stereo sum(Stereo x,Stereo y) {return {x.l+y.l,x.r+y.r};}
// Firmware constructors rely on static zero-initialisation. Keep BSS semantics
// per instance, without memory allocation on reset or in an audio callback.
template<class T> struct Slot {
    alignas(T) unsigned char data[sizeof(T)]{};
    T* q;
    Slot():q(construct()){}
    ~Slot(){q->~T();}
    T* construct(){
        // T has an implicit, non-user-provided default constructor. Value
        // initialisation with parentheses first zeroes the complete object,
        // including firmware subobjects, without a removable pre-lifetime store.
        T* instance=new(data) T();
        instance->init();return instance;
    }
    void clear(){q->~T();q=construct();}
    T* operator->() {return q;}
    Slot(const Slot&)=delete;
};
// 32-tap causal polyphase bridge, 513 fractional positions. Tables are
// prepared only when the host changes rate. Keep history across host blocks.
struct Fir {
    Stereo ring[32]{};
    int w=0;
    float tab[513][32]{};
    void prepare(double ratio) {
        double bandwidth=.945*std::min(1.,ratio);
        for(int ph=0;ph<=512;ph++){
            double z=0;
            for(int j=0;j<32;j++){
                double x=j-15-ph/512., angle=tau*.5*x;
                double window=.42+.50*std::cos(angle/16)+.08*std::cos(2*angle/16);
                double c=window*(x==0?bandwidth:std::sin(angle*bandwidth)/angle);
                z+=c;tab[ph][j]=float(c);
            }
            for(float& c:tab[ph])c=float(c/z);
        }
    }
    void clear(){w=0;for(auto& x:ring)x={};}
    void push(Stereo v){w=(w+1)&31;ring[w]=v;}
    Stereo read(double phase)const{
        const auto* t=tab[std::clamp(int(phase*512+.5),0,512)];
        Stereo y;
        for(int j=0;j<32;++j){const Stereo x=ring[(w-j)&31];y.l+=t[j]*x.l;y.r+=t[j]*x.r;}
        return y;
    }
};
struct Resonator {
    rings::Part part;
    rings::StringSynthPart strings;
    uint16_t mem[32768],fx[32768];
    float l[24]{},r[24]{},note=48,velocity=0;
    int pos=0;
    bool active=false,hit=false;
    void init(){part.Init(mem);part.set_polyphony(1);strings.Init(fx);strings.set_polyphony(1);}
    void process(int model,const rings::Patch& patch,float pitch,bool fire,const float* input,float* a,float* b){
        rings::PerformanceState s{};
        s.strum=fire;s.tonic=std::clamp(pitch,6.f,125.f);s.note=0;
        s.chord=int(patch.structure*10+.5f);
        if(model<6) {
            part.set_model(static_cast<rings::ResonatorModel>(model));
            part.Process(s,patch,input,a,b,24);
        } else {
            strings.set_fx(static_cast<rings::FxType>(model-6));
            strings.Process(s,patch,input,a,b,24);
        }
    }
    Stereo next(const Parameters& p,float bend){
        if(!active)return {};
        if(!pos){
            float in[24]{};
            if(hit)in[0]=.65f*velocity;
            process(p.mode,{p.structure,p.brightness,p.damping,p.position},note+bend,hit,in,l,r);
            hit=false;
        }
        Stereo v={l[pos],r[pos]};
        pos=(pos+1)%24;
        return gain(v,p.mode<6?.78f:.48f*velocity);
    }
};
struct Field {
    Super alt;
    Studies variation;
    clouds::GranularProcessor dsp;
    alignas(16) uint8_t large[118784],small[65408];
    clouds::ShortFrame input[32]{},output[32]{};
    int i=0;
    double sweep=0;
    void init(){
        alt.init();
        dsp.Init(large,sizeof large,small,sizeof small);
        dsp.set_silence(false);
        dsp.set_quality(0);
        dsp.set_playback_mode(clouds::PLAYBACK_MODE_GRANULAR);
        dsp.Prepare();
    }
    Stereo next(Stereo x,const Parameters& p,double bpm,FrostMemory& memory){
        if(p.study>=9){variation.old=0;return alt.next(x,p,bpm);}
        if(p.study>0)return variation.next(x,p,bpm);
        variation.old=0;
        auto q=[](float v){return int16_t(std::clamp(v*32768.f,-32768.f,32767.f));};
        input[i].l=q(x.l);input[i].r=q(x.r);
        Stereo y{output[i].l/32768.f,output[i].r/32768.f};
        if(++i==32){
            i=0;
            dsp.set_playback_mode(static_cast<clouds::PlaybackMode>(p.mode));
            dsp.Prepare();
            memory.before(dsp,p.freeze,p.mode);
            auto* a=dsp.mutable_parameters();
            a->position=unit(p.position+.4f*p.scan*float(std::sin(sweep)));
            sweep+=.00029*bpm/112.;if(sweep>=tau)sweep-=tau;
            a->size=p.size;a->pitch=p.pitch;a->density=p.density;a->texture=p.texture;
            a->dry_wet=1;a->stereo_spread=p.spread;a->feedback=p.feedback;
            a->reverb=p.reverb;a->freeze=p.freeze;a->gate=false;a->trigger=false;
            dsp.Process(input,output,32);
        }
        return y;
    }
};
// One 1 ms control interval drives two consecutive 24-sample Rings blocks.
// External bow, pressure, impulse and stereo monitor follow inflection-voice.js.
struct Bow {
    Curve curve;
    double previous=0,motion=0,strike=0,press=0,low=0,turn=0,left=0,right=0;
    unsigned grain=11037;
    int segment=-1,pos=0;
    Stereo buf[48]{};
    void frame(Resonator& voice,double phase,float transpose,float velocity){
        const int index=curve.segment(phase);
        const double a=curve.at(phase,index);
        const bool edge=index!=segment && curve.fired[index]; segment=index;
        const double slope=135*(a-previous);
        motion+=.14*(slope/(1+std::abs(slope))-motion);
        if(edge)press=strike=curve.accent[index];
        const double speed=std::abs(motion),cut=.14+.13*a+.18*speed;
        const double note=std::clamp(curve.notes[index]+double(transpose),12.,108.);
        const double inc=tau*(440*std::exp2((note-69)/12))/48000;
        const double drive=.0095*std::exp2((48-note)/23)*(1+.009*std::max(0.,48-note));
        const double tap=.68*std::min(1.,4*a+1.4*std::max(0.,motion));
        float in[48],l[48]{},r[48]{};
        rings::Patch p{.31f,float(.49+.2*a+.16*speed),float(.47+.17*a),float(.32-.19*motion+.07*a)};
        for(int i=0;i<48;i++){
            grain=1664525u*grain+1013904223u;
            low+=cut*(grain/2147483648.-1-low);
            const double pressure=previous+(a-previous)*(i+1)/48;
            turn+=inc;if(turn>=tau)turn-=tau;
            in[i]=float((low*(.083+.08*speed)+drive*(1+4*press)*std::sin(turn))*pressure+tap*low*strike);
            strike*=.9982;press*=.99927;
        }
        voice.process(0,p,float(note),edge,in,l,r);
        voice.process(0,p,float(note),false,in+24,l+24,r+24);
        for(int i=0;i<48;i++){
            left+=.36*(l[i]-left);right+=.36*(r[i]-right);
            buf[i]=gain({float(1.77*left+1.45*right),float(1.77*left-1.08*right)},velocity);
        }
        previous=a;
    }
};
struct Repeat {int wait=0,note=0;float velocity=0;};
}
struct Engine::Impl {
    const int kind;
    double sr=48000,native,clock=0,cycle=0,bpm=112;
    bool playing=false,started=false;
    int latency=0,padding=0,wp=0,held=-1,lastMode=-1;
    float bend=0,velocity=1,level=1,mix=.5f,light=0,ramp=.01f,release=0;
    unsigned seed=21,which=0,rep=0;
    Stereo delay[2048]{}, wet[2048]{};
    Fir input,output;
    Parameters p;
    Repeat repeats[16]{};
    std::unique_ptr<Direct> direct,lens,sky;
    Slack slack;
    Motion motion;
    Bow bow;
    std::unique_ptr<Slot<Resonator>[]> voices;
    std::unique_ptr<Slot<Field>> field;
    std::unique_ptr<FrostMemory> frost;
    std::unique_ptr<Slot<Current>> oscillator;
    std::unique_ptr<Matter> matter;
    std::unique_ptr<Slot<Contact>> contact;
    std::unique_ptr<Voices> macro;
    std::unique_ptr<Filters> filter;
    explicit Impl(int k):kind(k),native((k==4||k==3)?32000.:k==6?96000.:48000.) {
        if(k==17||k==4)direct=std::make_unique<Direct>(k==17);
        if(k==4){
            lens=std::make_unique<Direct>(2);sky=std::make_unique<Direct>(3);
            field=std::make_unique<Slot<Field>>();
            frost=std::make_unique<FrostMemory>();
        }
        else if(k==1||k==2)macro=std::make_unique<Voices>(k);
        else if(k==3)matter=std::make_unique<Matter>();
        else if(k==6)contact=std::make_unique<Slot<Contact>>();
        else if(k==16)oscillator=std::make_unique<Slot<Current>>();
        else if(isFilter(k))filter=std::make_unique<Filters>(k);
        else voices=std::make_unique<Slot<Resonator>[]>(k==17?4:1);
    }
    void init(){
        clock=cycle=0;playing=started=false;held=-1;lastMode=-1;wp=0;
        bend=light=release=0;velocity=1;seed=21;which=rep=0;
        for(auto& x:repeats)x={};
        for(auto& x:delay)x={};
        for(auto& x:wet)x={};
        input.clear();output.clear();
        stmlib::Random::Seed(seed);
        if(kind==4){field->clear();frost->reset();}
        else if(matter)matter->reset();
        else if(contact)contact->clear();
        else if(macro)macro->reset();
        else if(filter)filter->reset();
        else if(oscillator)oscillator->clear();
        else for(int i=0;i<(kind==17?4:1);++i)voices[i].clear();
        if(direct)direct->reset();if(lens)lens->reset();if(sky)sky->reset();
        slack.reset();motion={};bow=Bow{};
        seed=stmlib::Random::state();
    }
    void strike(int key,float vel) {
        ++motion.strikes;
        motion.note=float(key);
        if(p.mode>=13){
            int grid=p.study==1?12:p.study==2?7:p.study==3?3:1;
            direct->note=60+int(std::round((key-60.f)/grid))*grid;direct->vol=vel;direct->active=direct->hit=true;
            motion.note=float(direct->note);
        }else if(p.mode==12)slack.noteOn(key,vel);
        else {
            auto* voice=voices[(which++)&3].q;
            const int grid=p.study==1?12:p.study==2?7:p.study==3?3:1;
            voice->note=60.f+grid*std::round((key-60.f)/grid);voice->hit=voice->active=true;voice->pos=0;voice->velocity=vel;
            motion.note=voice->note;
        }
        if(p.mode!=12)light=vel;
    }
    Stereo generate(Stereo x) {
        if(kind==4)return p.study>=27?sky->effect(x,p,bpm):p.study>=23?lens->effect(x,p,bpm):p.study>=17?direct->effect(x,p,bpm):(*field)->next(x,p,bpm,*frost);
        if(macro){Stereo y;macro->tick(y.l,y.r);return y;}
        if(matter){Stereo y;matter->tick(y.l,y.r);return y;}
        if(contact)return (*contact)->next(x,p);
        if(filter){filter->tick(x.l,x.r);return x;}
        if(oscillator)return (*oscillator)->next(p,bend,bpm);
        if(kind==29){
            if(!playing&&held<0){release*=.992f;return gain(bow.buf[(bow.pos+47)%48],release);}
            release=1;
            if(!bow.pos)bow.frame(*voices[0].q,cycle,bend+(held<0?0.f:float(held-60)),held<0?1.f:velocity);
            auto y=bow.buf[bow.pos];bow.pos=(bow.pos+1)%48;
            light=float(bow.previous);
            return y;
        }
        for(auto& event:repeats)if(event.wait>0&&!--event.wait)strike(event.note,event.velocity);
        if(p.mode>=13)return direct->voice(p,held>=0,bend);
        Stereo y;
        if(p.mode==12) {
            auto before=slack.contacts();
            slack.render(y.l,y.r);
            if(before!=slack.contacts())light=1;
            motion.plate=std::max(motion.plate,std::abs(slack.plateSignal()));
            motion.fitting=std::max(motion.fitting,std::abs(slack.fittingSignal()));
            motion.contacts+=slack.contacts()-before;
        }else for(int i=0;i<4;++i)y=sum(y,voices[i]->next(p,bend));
        return y;
    }
    Stereo process(Stereo x,bool bypass){
        x={clean(x.l),clean(x.r)};
        if(kind==17){motion.plate=motion.fitting=0;motion.contacts=0;}
        Stereo dry=x,y;
        delay[wp]=x;dry=delay[(wp+2048-latency)&2047];
        stmlib::Random::Seed(seed);
        if(sr==native)y=generate(x);
        else {
            if(isFx(kind))input.push(x);
            clock+=native;
            while(clock>=sr){
                clock-=sr;
                output.push(generate(isFx(kind)?input.read(clock/native):Stereo{}));
            }
            y=output.read(1-clock/sr);
        }
        seed=stmlib::Random::state();
        wet[wp]=y;y=wet[(wp+2048-padding)&2047];wp=(wp+1)&2047;
        if(kind==29&&(playing||held>=0))cycle=wrap(cycle+bpm/(240.*sr));
        level+=ramp*(p.level-level);mix+=ramp*(p.mix-mix);
        if(kind==4){
            light=std::max(light,std::min(1.f,4*std::max(std::abs(y.l),std::abs(y.r))));
            y=sum(gain(y,mix),gain(dry,1-mix));
        }
        if(seriesTwo(kind)){
            const float depth=p.control[4];
            const float inputLevel=std::max(std::abs(y.l),std::abs(y.r));
            light=std::max(light,depth*unit(8*inputLevel));
        }
        light*=.9998f;
        if(bypass)return isFx(kind)?dry:Stereo{};
        y=gain(y,level);
        if(kind==4)return {clean(y.l),clean(y.r)};
        return {std::clamp(clean(y.l),-1.f,1.f),std::clamp(clean(y.r),-1.f,1.f)};
    }
};
Engine::Engine(int k):p(new Impl(k)){}
Engine::~Engine()=default;
int Engine::prepare(double rate){
    auto& s=*p;
    s.sr=std::isfinite(rate)&&rate>0?std::clamp(rate,8000.,768000.):48000.;
    s.input.prepare(s.native/s.sr);s.output.prepare(s.sr/s.native);
    s.ramp=float(1-std::exp(-1/(.004*s.sr)));
    const int intrinsic=s.sr==s.native?(s.kind==4?32:s.kind==6?96:0):
        int(std::round(s.kind==4?15+48*s.sr/s.native:s.kind==6?15+112*s.sr/s.native:(isFilter(s.kind)?15:0)+16*s.sr/s.native));
    // Use the same reported latency across normal production rates. Some
    // hosts refresh compensation only after the first block at a new rate.
    s.latency=std::max(intrinsic,s.kind==4?160:s.kind==6?128:(isFilter(s.kind)||s.kind==3)?48:32);
    s.padding=s.latency-intrinsic;
    s.init();return s.latency;
}
void Engine::reset() noexcept {p->init();}
std::size_t Engine::frostBytes() noexcept { return FrostMemory::bytes; }
bool Engine::saveFrost(void* dst) const noexcept { return p->frost && p->frost->save(dst); }
bool Engine::restoreFrost(const void* src,std::size_t n) noexcept {
    return p->frost && p->frost->restore(src,n);
}
void Engine::setDX(const unsigned char* data) noexcept {
    if(p->sky)p->sky->setDX(data);
}
void Engine::clearFrost() noexcept { if(p->frost) p->frost->clear(); }
void Engine::block(const Parameters& par,const Transport& tr) noexcept {
    auto& s=*p;
    if(!s.started){s.level=par.level;s.mix=par.mix;s.started=true;}
    if(s.kind==17) {
        if(s.lastMode>=0&&s.lastMode!=par.mode){
            s.direct->reset();s.slack.reset();s.slack.setPitchBend(s.bend);
            for(auto& e:s.repeats)e={};
            for(int i=0;i<4;i++)s.voices[i].clear();
        }
        s.lastMode=par.mode;
        s.slack.set(par.structure,par.brightness,par.damping,par.position);
    }
    if(s.kind==4&&par.study!=s.p.study&&par.study>=17)(par.study>=27?s.sky:par.study>=23?s.lens:s.direct)->reset();
    if(s.filter||s.macro||s.matter){
        auto& c=par.control;
        if(s.filter)s.filter->set(par.mode,c[0],c[1],c[2],c[3],c[4]);
        if(s.matter)s.matter->set(par.mode,c[0],c[1],c[2],c[3],c[4]);
        if(s.macro)s.macro->set(par.mode,c[0],c[1],c[2],c[3],c[4]);
    }
    s.p=par;
    const double host=std::isfinite(tr.bpm)&&tr.bpm>0?std::clamp(tr.bpm,1.,999.):0;
    s.bpm=(s.kind==4||s.kind==16)?(host?host:112.):(par.sync&&host?host:par.tempo);
    if(s.kind==29){
        s.bow.curve.set(par.h,par.t,par.art,s.bpm,par.root,par.span);
        if(tr.playing&&!s.playing){s.cycle=0;s.bow.segment=-1;s.bow.pos=0;}
        if(par.sync&&tr.playing&&tr.hasPpq){
            double next=wrap(tr.ppq*.25);
            double delta=std::abs(s.cycle-next);
            if(std::min(delta,1-delta)>2*s.bpm/(240.*s.sr)){s.bow.segment=-1;s.bow.pos=0;}
            s.cycle=next;
        }
        s.playing=tr.playing;
    }
}
void Engine::midi(unsigned char status,unsigned char a,unsigned char b) noexcept {
    auto& s=*p;
    if(isFx(s.kind))return;
    unsigned code=status&0xf0;
    if(code==0x90&&b){
        if(s.kind!=17){s.motion.note=float(a);++s.motion.strikes;}
        if(s.macro)s.macro->noteOn(a,b/127.f);
        else if(s.matter)s.matter->noteOn(a,b/127.f);
        else if(s.oscillator)(*s.oscillator)->on(a,b/127.f);
        else if(s.kind==17){
            s.held=a;s.strike(a,b/127.f);
            if(s.p.repeat>0)s.repeats[s.rep++&15]={1+48*int(std::round(s.p.repeat*160)),a,b/127.f*.74f};
        }else{
            s.held=a;s.velocity=b/127.f;
            if(!s.playing){s.cycle=0;s.bow.segment=-1;s.bow.pos=0;}
        }
    }else if(code==0x80||code==0x90){
        if(s.matter)s.matter->noteOff(a);
        if(s.macro)s.macro->noteOff(a);
        if(s.oscillator)(*s.oscillator)->off(a);
        if(s.held==a)s.held=-1;
        if(s.kind==17)s.slack.noteOff(a);
    }else if(code==0xe0){
        s.bend=(int(a)+128*int(b)-8192)/4096.f;s.slack.setPitchBend(s.bend);
        if(s.matter)s.matter->bend(s.bend);
        if(s.macro)s.macro->bend(s.bend);
    }else if(code==0xb0&&(a==120||a==123)){
        auto settings=s.p;
        Transport tr{s.playing,true,s.cycle*4,s.bpm};
        reset();block(settings,tr);
    }
}
Stereo Engine::tick(Stereo x,bool bypass) noexcept {return p->process(x,bypass);}
Engine::Motion Engine::motion()const noexcept {
    auto m=p->motion;
    if(p->kind==17&&p->p.mode>=13)m.note=std::clamp(m.note+std::round(p->bend),0.f,120.f);
    else {
        m.note+=p->bend;
        if(p->kind==17&&p->p.mode<12)m.note=std::clamp(m.note,6.f,125.f);
    }
    return m;
}
float Engine::phase()const noexcept {return float(p->cycle);}
float Engine::activity()const noexcept {return p->light;}
}
