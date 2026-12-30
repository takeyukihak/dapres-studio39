#include "Engine.h"
#include "Super.h"
#include "supercell/dsp/granular_processor.h"
#include <new>
namespace dapres {
static float unit(float x){return std::clamp(x,0.f,1.f);}
// Superparasites, isolated from the original Clouds processor.
struct ProcessorSP {
    spclouds::GranularProcessor fx;
    alignas(16) uint8_t large[118784],small[65408];
    spclouds::ShortFrame input[32],output[32];
    int i=0;
    double beat=1;bool received=false;
    unsigned seed=21;
    void init(){
        spmlib::Random::Seed(seed);
        fx.Init(large,sizeof large,small,sizeof small);
        fx.set_silence(false);fx.set_mute_in(false);fx.set_mute_out(false);
        fx.set_bypass(false);fx.set_quality(0);
        seed=spmlib::Random::state();
    }
    Stereo next(Stereo x,const Parameters& p,double bpm){
        auto q=[](float v){return int16_t(std::clamp(v*32767.f,-32767.f,32767.f));};
        if(x.l!=0||x.r!=0)received=true;
        if(!received)return {};
        input[i]={q(x.l),q(x.r)};
        Stereo y{output[i].l/32768.f,output[i].r/32768.f};
        if(++i==32){
            i=0;spmlib::Random::Seed(seed);
            const auto mode=spclouds::PlaybackMode(std::clamp(p.study-9,0,7));
            fx.set_playback_mode(mode);
            fx.set_legacy_alignment((p.legacyOliverb && mode==spclouds::PLAYBACK_MODE_OLIVERB) ||
                                    (p.legacyStretch && mode==spclouds::PLAYBACK_MODE_STRETCH));
            fx.Prepare();
            auto& a=*fx.mutable_parameters();
            a.position=p.position;a.size=p.size;a.pitch=p.pitch;a.density=p.density;a.texture=p.texture;
            a.dry_wet=1;a.stereo_spread=p.spread;a.feedback=p.feedback;
            a.reverb=p.reverb;a.freeze=p.freeze;a.capture=beat>=1;
            if(a.capture)beat-=1;
            a.gate=beat<.2;beat+=std::clamp(bpm,20.,400.)/60000.;
            a.granular.reverse=p.scan>.5f;
            auto& k=a.kammerl;k.slice_selection=p.position;k.slice_modulation=p.texture;
            k.size_modulation=p.density;k.probability=p.scan;k.clock_divider=p.spread;
            k.pitch_mode=p.feedback;k.distortion=p.reverb;k.pitch=unit(.5f+p.pitch/48.f);
            fx.Process(input,output,32);seed=spmlib::Random::state();
        }
        return y;
    }
};
void Super::init(){static_assert(sizeof(ProcessorSP)<=sizeof(data));auto* ptr=new(data) ProcessorSP();ptr->init();}
Super::~Super(){std::launder(reinterpret_cast<ProcessorSP*>(data))->~ProcessorSP();}
Stereo Super::next(Stereo x,const Parameters& p,double bpm){return std::launder(reinterpret_cast<ProcessorSP*>(data))->next(x,p,bpm);}
}
