// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Pair.h"
#include "Elements.h"
#include "Grains.h"
#include "Inflection.h"
#include "Rhythm.h"
#include "ControlVoices.h"
#include "Twin.h"
#include "Analog.h"
namespace rack::direct {
struct NetworkPlan {
    // Slots identify source types. The wire order is the graph's
    // source-key order, independent of the order of the panels.
    // A single monitor uses its node's source slot. A many-source
    // pitch bus uses slot 5 for the destination.
    // A second Plaits needs its own identity across rewiring and edits.
    static constexpr unsigned secondLead=29,multiSlot=14;
    bool multiMidi=false;
    std::array<unsigned,30> keys{};
    std::array<unsigned,28> order{};
    std::array<double,29> amount{};
    std::array<std::array<double,5>,29> dial{};
    unsigned count=0;
    static constexpr unsigned plaits=0,braids=1,inflection=5,rings=17,marbles=18,analogStart=19,reference=28,noPanel=29;
    unsigned panel=noPanel;
    double panelNote=52.,driverNote=52.;
    bool enabled() const noexcept {return count||panel<noPanel;}
};
// The monitor follows the panel oscillator. The physical voltage output
// stays on the fixed rail handled by AnalogBank.
struct ReferenceMonitor {
    double phase=0.,dc=0.,ms=0.;
    void play(const std::array<double,5>& v,double note,double bpm,float* output) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        const auto time=bpm/112.*ms;
        const auto slow=sources::sine(time*.00029+.25);
        const auto depth=.05*v[4]+v[1]*.45;
        const auto offset=5.*v[0]+depth*sources::sine(time*(.0001+v[2]*.002))+v[4]*.015*slow;
        const auto pitch=440.*octaveRatio((note-69.)/12.);
        const auto step=pitch*octaveRatio(offset-2.5)/48000.;
        for(int i=0;i<48;i++){
            phase=sources::wrap(phase+step);
            const auto sample=lead::monitor(sources::sine(phase)*v[3],dc);
            output[2*i]=output[2*i+1]=sample;
        }
        ++ms;
    }
};
struct Network {
    LeadA a,second;
    LeadB b;
    BodyVoice body;
    GrainVoice frost;
    ScatterVoice scatter;
    CurveVoice curve;
    WarpVoice warp;
    PeakVoice peak;
    GridVoice grid;
    BranchVoice branch;
    EdgeVoice edge;
    StageVoice stage;
    FrameVoice frame;
    StreamVoice stream;
    MultiVoice multi;
    TideVoice tide;
    SlopeVoice slope;
    Twin pair;
    AnalogBank circuits;
    ReferenceMonitor reference;
    unsigned dirty=0;
    double gain=0.;
    bool good() const noexcept {
        return a.good()&&second.good()&&b.good()&&body.good()&&frost.good()&&scatter.good()&&curve.good()&&
            warp.good()&&peak.good()&&grid.good()&&branch.good()&&edge.good()&&
            stage.good()&&frame.good()&&stream.good()&&multi.good()&&tide.good()&&slope.good()&&
            pair.good()&&circuits.good();
    }
    void reset() noexcept {
        // A routine panel restore must not overwrite the memory of
        // unrelated instruments. Each bit is set before the first use.
        if(dirty&1u)a.reset();
        if(dirty&(1u<<NetworkPlan::secondLead))second.reset();
        if(dirty&(1u<<1))b.reset();
        if(dirty&(1u<<2))body.reset();
        if(dirty&(1u<<3))frost.reset();
        if(dirty&(1u<<4))scatter.reset();
        if(dirty&(1u<<5))curve.reset();
        if(dirty&(1u<<6))warp.reset();
        if(dirty&(1u<<7))peak.reset();
        if(dirty&(1u<<8))grid.reset();
        if(dirty&(1u<<9))branch.reset();
        if(dirty&(1u<<10))edge.reset();
        if(dirty&(1u<<11))stage.reset();
        if(dirty&(1u<<12))frame.reset();
        if(dirty&(1u<<13))stream.reset();
        if(dirty&(1u<<NetworkPlan::multiSlot))multi.reset();
        else multi.resetInput();
        if(dirty&(1u<<15))tide.reset();
        if(dirty&(1u<<16))slope.reset();
        if(dirty&(3u<<17))pair.reset();
        if(dirty>>19)circuits.reset();
        reference={};
        dirty=0;
        gain=0.;
    }
    template<class T> static double output(T& voice,const NetworkPlan& p,unsigned k,double bpm) noexcept {
        voice.v=p.dial[k];return voice.pitch(bpm);
    }
    bool render(const NetworkPlan& p,float* out,bool running,double tempo,double level) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        if(!running){gain=0.;std::fill_n(out,96,0.f);return good();}
        const double rate=tempo>0?tempo:112.;
        if(p.panel<NetworkPlan::noPanel){
            if(p.count)return false;
            if(p.panel!=NetworkPlan::reference)dirty|=1u<<p.panel;
            double note=p.panelNote;
            const bool dual=p.panel==NetworkPlan::plaits&&p.keys[NetworkPlan::secondLead];
            if(p.keys[0]&&(p.panel!=NetworkPlan::plaits||dual)){
                dirty|=1u;
                a.v=p.dial[1];a.render(rate,float(p.driverNote));
                if(!a.good())return false;
                if(p.panel!=NetworkPlan::rings)
                    note=std::clamp(note+a.volts[47]*p.amount[0]*12.,12.,105.);
            }
            auto listen=[&](auto& voice){
                voice.v=p.dial[0];
                voice.listen(rate,note,out);
            };
            switch(p.panel){
                case NetworkPlan::plaits:{
                    if(dual)dirty|=1u<<NetworkPlan::secondLead;
                    auto& lead=dual?second:a;
                    lead.v=p.dial[0];lead.render(rate,float(note),out);break;
                }
                case NetworkPlan::braids:b.v=p.dial[0];b.render(rate,float(note),out);break;
                case 2:listen(body);break;
                case 3:listen(frost);break;
                case 4:listen(scatter);break;
                case NetworkPlan::inflection:
                    curve.v=p.dial[0];curve.listen(tempo,note,out);break;
                case 6:listen(warp);break;
                case 7:listen(peak);break;
                case 8:listen(grid);break;
                case 9:listen(branch);break;
                case 10:listen(edge);break;
                case 11:listen(stage);break;
                case 12:listen(frame);break;
                case 13:listen(stream);break;
                case 14:listen(multi);break;
                case 15:listen(tide);break;
                case 16:listen(slope);break;
                case NetworkPlan::rings:
                    pair.v=p.dial[0];
                    if(!pair.render(rate,out,note,p.keys[0]?a.volts.data():nullptr,p.amount[0]))return false;
                    break;
                case NetworkPlan::marbles:listen(pair);break;
                case NetworkPlan::reference:reference.play(p.dial[0],note,rate,out);break;
                default:
                    return circuits.listen(p.panel-NetworkPlan::analogStart,p.dial[0],rate,level,gain,out,note);
            }
            if(!good())return false;
            for(int i=0;i<48;i++){
                gain+=.003*(level-gain);
                if(!std::isfinite(out[2*i])||!std::isfinite(out[2*i+1]))return false;
                out[2*i]=float(std::clamp(gain*out[2*i],-1.,1.));
                out[2*i+1]=float(std::clamp(gain*out[2*i+1],-1.,1.));
            }
            return true;
        }
        if(p.count>p.order.size())return false;
        bool paired=false,analog=false;
        double bus=0.;
        for(unsigned j=0;j<p.count;j++){
            const auto k=p.order[j];
            if(k>=p.amount.size())return false;
            dirty|=1u<<k;
            double volts=0.;
            switch(k){
                case 0:volts=output(a,p,k,rate);break;
                case 1:volts=output(b,p,k,rate);break;
                case 2:volts=output(body,p,k,rate);break;
                case 3:volts=output(frost,p,k,rate);break;
                case 4:volts=output(scatter,p,k,rate);break;
                case 6:volts=output(warp,p,k,rate);break;
                // The pitch bus samples the last voltage of each 48-frame
                // interval. Each processor still advances the full block.
                case 7:volts=output(peak,p,k,rate);break;
                case 8:volts=output(grid,p,k,rate);break;
                case 9:volts=output(branch,p,k,rate);break;
                case 10:volts=output(edge,p,k,rate);break;
                case 11:volts=output(stage,p,k,rate);break;
                case 12:volts=output(frame,p,k,rate);break;
                case 13:volts=output(stream,p,k,rate);break;
                case 14:volts=output(multi,p,k,rate);break;
                case 15:volts=output(tide,p,k,rate);break;
                case 16:volts=output(slope,p,k,rate);break;
                case 17:case 18:
                    if(!paired){
                        if(p.keys[NetworkPlan::rings])pair.v=p.dial[NetworkPlan::rings];
                        if(p.keys[NetworkPlan::marbles])pair.marbles.v=p.dial[NetworkPlan::marbles];
                        // The first of these independent sources may be the
                        // only one patched. Zero gain still advances its state.
                        const auto end=p.order.begin()+p.count;
                        const auto other=k==NetworkPlan::rings?NetworkPlan::marbles:NetworkPlan::rings;
                        const bool both=std::find(p.order.begin()+j+1,end,other)!=end;
                        if(both){
                            if(!pair.render<true>(rate))return false;
                        }else if(k==NetworkPlan::rings){
                            if(!pair.render<true,false>(rate))return false;
                        }else if(!pair.clockPitch(rate))return false;
                    }
                    paired=true;volts=pair.volts[k-17][47];break;
                default:
                    if(k<19)return false;
                    if(!analog){
                        // Reordering or changing the amount keeps each source
                        // alive. An added or removed source requires a restore.
                        unsigned mask=0;
                        for(unsigned i=j;i<p.count;++i){
                            const unsigned source=p.order[i]-NetworkPlan::analogStart;
                            if(source<9){mask|=1u<<source;circuits.setKnobs(source,p.dial[p.order[i]]);}
                        }
                        if(mask&&!circuits.render(rate,9,0.,mask))return false;
                        analog=true;
                    }
                    volts=circuits.volts[k-19][47];break;
            }
            bus+=volts*p.amount[k];
        }
        if(!std::isfinite(bus)||!good())return false;
        dirty|=1u<<NetworkPlan::inflection;
        curve.v=p.dial[NetworkPlan::inflection];
        curve.render(tempo,bus);
        if(!curve.good())return false;
        for(int i=0;i<48;i++){
            gain+=.003*(level-gain);
            if(!std::isfinite(curve.left[i]+curve.right[i]))return false;
            out[2*i]=float(std::clamp(gain*curve.left[i],-1.,1.));
            out[2*i+1]=float(std::clamp(gain*curve.right[i],-1.,1.));
        }
        return true;
    }
};
}
