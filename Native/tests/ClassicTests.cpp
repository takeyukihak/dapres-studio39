// Isolated test signals only. No sound files are produced.
#include "Engine.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <limits>
#include <vector>
using namespace dapres;
static void check(bool ok, const char* why){if(!ok){std::fprintf(stderr,"FAIL %s\n",why);std::exit(1);}}
static double peak(Stereo x){check(std::isfinite(x.l)&&std::isfinite(x.r),"finite audio");return std::max(std::abs(x.l),std::abs(x.r));}
int main(){
    const int sizes[]={1,32,64,127,128,256,511,512,1024,2048};
    int trials=0;
    for(int rate:{44100,48000,88200,96000}){
        for(int kind:{17,4,29,1,2,3,6,16,19,20,21}){
            int count=kind==17?13:kind==4?20:kind==29?1:getModule(kind).count;
            Engine a(kind),b(kind);
            const int latency=a.prepare(rate);b.prepare(rate);
            for(int mode=0;mode<count;mode++){
                Parameters p;p.level=1;p.mix=1;
                // Frost cases 0..3 cover Original. Cases 4..19 cover the
                // sixteen variations, including all eight Superparasites modes.
                p.mode=kind==4?mode%4:mode;
                if(kind==4&&mode>=4)p.study=mode-3;
                if(seriesTwo(kind))p.control=getModule(kind).defaults;
                a.reset();b.reset();
                a.block(p,{});b.block(p,{});
                for(int i=0;i<1024;i++)check(peak(a.tick({}))==0,"idle silence");
                a.reset();a.block(p,{});
                if(!isFx(kind)){a.midi(0x90,52,105);b.midi(0x90,52,105);}
                double max=0,tail=0,diff=0;
                const int samples=rate;
                for(int i=0,j=0,until=0;i<samples;++i){
                    if(i==until){a.block(p,{});until+=sizes[j++%10];}
                    if(!(i%128))b.block(p,{});
                    const int end=kind==4&&mode>=12?rate*4/5:rate/10+1024;
                    float v=isFx(kind)&&i>=rate/10&&i<end?float(.5*std::sin(i*.118)):0;
                    auto x=a.tick({v,v}), y=b.tick({v,v});
                    max=std::max(max,peak(x));
                    if(i>rate/5)tail=std::max(tail,peak(x));
                    diff=std::max(diff,peak({x.l-y.l,x.r-y.r}));
                }
                std::printf("%d Hz | %02d | mode %02d | latency %d | peak %.6f | tail %.6f | diff %.3g\n",rate,kind,mode,latency,max,tail,diff);
                check(max>1e-6 && max<=1.0001,"peak / sustained silence");
                check(diff<1e-6,"instance isolation / irregular block split");
                if(kind==4&&mode==0)check(tail>1e-7,"grains tail");
                if(kind==17||kind==1||kind==2||kind==3||kind==16){a.midi(0xb0,120,0);for(int i=0;i<2048;i++)check(peak(a.tick({}))==0,"all sound off");}
                trials++;
            }
            if(kind==17){
                // 65 maps to 60, 67 and 66 for grids 12, 7 and 3. A free
                // reference at the target pitch should give the same samples.
                const unsigned char reference[]={65,60,67,66};
                for(int grid=0;grid<4;++grid){
                    Parameters p;p.mode=0;p.study=grid;
                    a.reset();b.reset();a.block(p,{});p.study=0;b.block(p,{});
                    a.midi(0x90,65,105);b.midi(0x90,reference[grid],105);
                    double volume=0;
                    for(int i=0;i<4096;++i){
                        const auto x=a.tick({}), y=b.tick({});
                        check(peak({x.l-y.l,x.r-y.r})<1.e-6,"pitch grid / nearest note");
                        volume=std::max(volume,peak(x));
                    }
                    check(volume>1.e-6,"pitch grid / silence");
                }
                std::printf("PASS %d Hz | Resonance pitch grid: Free, Octaves, Fifths, Minor thirds\n",rate);
            }
            if(isFilter(kind)||kind==6){
                Parameters p;p.control=getModule(kind).defaults;
                a.reset();a.block(p,{});
                for(int i=0;i<2048;++i){
                    const float v=i==7?.5f:0;
                    auto dry=a.tick({v,-v},true);
                    check(dry.l==(i==7+latency?.5f:0.f)&&dry.r==-dry.l,"filter bypass timing");
                }
            }
            if(kind==4){
                Parameters p;p.level=1;p.mix=0;
                for(bool bypass:{false,true}) {
                    if(bypass)p.mix=1;
                    a.reset();a.block(p,{});
                    for(int i=0;i<2048;++i){
                        const float v=i==7?.5f:0;
                        auto dry=a.tick({v,-v},bypass);
                        check(dry.l==(i==7+latency?.5f:0.f)&&dry.r==-dry.l,"dry path/pdc");
                    }
                }
                p.mix=1;
                for(int i=0;i<rate*2;++i){
                    if(i%127==0){p.mode=(i/4096)%4;p.freeze=(i%6191)<2400;p.pitch=i%49-24;p.feedback=1;p.density=(i%100)*.01f;a.block(p,{});}
                    const float v=i%1000==0?std::numeric_limits<float>::quiet_NaN():.4f;
                    check(peak(a.tick({v,-v}))<2,"automation / finite output");
                }
            }
            if(kind==29){
                for(int bpm:{90,120}){
                    a.reset();Parameters p;
                    int n=std::lround(rate*240./bpm);
                    for(int start=0;start<n;start+=127){
                        a.block(p,{true,true,start*double(bpm)/(60.*rate),double(bpm)});
                        for(int i=0;i<std::min(127,n-start);i++)peak(a.tick({}));
                    }
                    check(std::min(a.phase(),1.f-a.phase())<1.1f/n,"4-beat cycle");
                    a.block(p,{true,true,6.,double(bpm)});check(std::abs(a.phase()-.5f)<1e-6f,"seek");
                    a.block(p,{true,true,-1.,double(bpm)});check(std::abs(a.phase()-.75f)<1e-6f,"pickup");
                    a.block(p,{true,true,0,double(bpm)});check(a.phase()==0,"loop");
                    a.block(p,{false,true,0,double(bpm)});
                    for(int i=0;i<rate/2;i++)a.tick({});
                    check(peak(a.tick({}))<1e-7,"stop");
                }
            }
        }
    }
    std::printf("PASS %d rate/model pairs, stereo dry/bypass timing, changing modes, transport, no-input silence, instance isolation\n",trials);
}
