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
    // Slot 5 owns the destination. All other slots are pitch sources.
    std::array<unsigned,29> keys{};
    std::array<unsigned,28> order{};
    std::array<double,29> amount{};
    std::array<std::array<double,5>,5> dial{};
    unsigned count=0;
};
struct Network {
    LeadA a;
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
    unsigned dirty=0;
    double gain=0.;
    bool good() const noexcept {
        return a.good()&&b.good()&&body.good()&&frost.good()&&scatter.good()&&curve.good()&&
            warp.good()&&peak.good()&&grid.good()&&branch.good()&&edge.good()&&
            stage.good()&&frame.good()&&stream.good()&&multi.good()&&tide.good()&&slope.good()&&
            pair.good()&&circuits.good();
    }
    void reset() noexcept {
        a.reset();b.reset();body.reset();frost.reset();scatter.reset();curve.reset();
        if(dirty&(1u<<6))warp.reset();
        if(dirty&(1u<<7))peak.reset();
        if(dirty&(1u<<8))grid.reset();
        if(dirty&(1u<<9))branch.reset();
        if(dirty&(1u<<10))edge.reset();
        if(dirty&(1u<<11))stage.reset();
        if(dirty&(1u<<12))frame.reset();
        if(dirty&(1u<<13))stream.reset();
        if(dirty&(1u<<14))multi.reset();
        if(dirty&(1u<<15))tide.reset();
        if(dirty&(1u<<16))slope.reset();
        if(dirty&(3u<<17))pair.reset();
        if(dirty>>19)circuits.reset();
        dirty=0;
        gain=0.;
    }
    template<class T> static double output(T& voice,const NetworkPlan& p,unsigned k,double bpm) noexcept {
        voice.v=p.dial[k];voice.render(bpm);
        return voice.volts[47];
    }
    template<class T> static double terminal(T& voice,double bpm) noexcept {
        voice.render(bpm);
        return voice.volts[47];
    }
    bool render(const NetworkPlan& p,float* out,bool running,double tempo,double level) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        if(!running){gain=0.;std::fill_n(out,96,0.f);return good();}
        const double rate=tempo>0?tempo:112.;
        if(p.count>p.order.size())return false;
        bool paired=false,analog=false;
        double bus=0.;
        for(unsigned j=0;j<p.count;j++){
            const auto k=p.order[j];
            if(k>=p.keys.size())return false;
            dirty|=1u<<k;
            double volts=0.;
            switch(k){
                case 0:volts=output(a,p,k,rate);break;
                case 1:volts=output(b,p,k,rate);break;
                case 2:volts=output(body,p,k,rate);break;
                case 3:volts=output(frost,p,k,rate);break;
                case 4:volts=output(scatter,p,k,rate);break;
                case 6:volts=terminal(warp,rate);break;
                case 7:volts=terminal(peak,rate);break;
                case 8:volts=terminal(grid,rate);break;
                case 9:volts=terminal(branch,rate);break;
                case 10:volts=terminal(edge,rate);break;
                case 11:volts=terminal(stage,rate);break;
                case 12:volts=terminal(frame,rate);break;
                case 13:volts=terminal(stream,rate);break;
                case 14:volts=terminal(multi,rate);break;
                case 15:volts=terminal(tide,rate);break;
                case 16:volts=terminal(slope,rate);break;
                case 17:case 18:
                    if(!paired&&!pair.render(rate))return false;
                    paired=true;volts=pair.volts[k-17][47];break;
                default:
                    if(k<19)return false;
                    if(!analog&&!circuits.render(rate))return false;
                    analog=true;volts=circuits.volts[k-19][47];break;
            }
            bus+=volts*p.amount[k];
        }
        if(!std::isfinite(bus)||!good())return false;
        curve.render(tempo,bus);
        if(!good())return false;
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
