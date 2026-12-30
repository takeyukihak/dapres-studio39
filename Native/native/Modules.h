#pragma once
#include <array>
namespace dapres {
inline constexpr bool isFilter(int k){return k>=19&&k<=21;}
inline constexpr bool isFx(int k){return k==4||k==6||isFilter(k);}
inline constexpr bool seriesTwo(int k){return k==1||k==2||k==3||k==6||k==16||isFilter(k);}
struct Module {
    int id;
    const char *name,*number,*reference,*names;
    int count,initial;
    const char* control[5];
    std::array<float,5> defaults;
};
inline constexpr const char* keys[5]={"control_a","control_b","control_c","control_d","extension"};
inline constexpr Module modules[]={
    {1,"Facet","01","Plaits","VCF|Phase distortion|FM bank 1|FM bank 2|FM bank 3|Terrain|Strings|Chip|Virtual analog|Shaper|FM|Grain|Additive|Wavetable|Chord|Speech|Swarm|Noise|Particle|String|Modal|Kick|Snare|Hat",24,12,{"Harmonics","Timbre","Morph","Decay","Aux width"},{.34f,.46f,.38f,.65f,.45f}},
    {2,"Alloy","02","Braids","CSAW|Morph|Saw square|Sine triangle|Buzz|Square sub|Saw sub|Square sync|Saw sync|Triple saw|Triple square|Triple triangle|Triple sine|Triple ring|Swarm|Comb|Toy|Low pass|Peak|Band pass|High pass|VOSIM|Vowel|FOF|Harmonics|FM|Feedback FM|Chaos FM|Pluck|Bow|Blow|Flute|Bell|Drum|Kick|Cymbal|Snare|Wavetables|Wave map|Wave line|Poly wave|Filtered noise|Twin peaks|Clocked noise|Granular|Particles|Digital|Question mark",48,14,{"Timbre","Colour","FM depth","Rate","Mirror"},{.43f,.51f,.55f,.24f,.25f}},
    {3,"Matter","03","Elements","Strike|Bow|Blow|Combined",4,0,{"Geometry","Exciter","Brightness","Damping","Alternation"},{.33f,.48f,.71f,.55f,.27f}},
    {6,"Contact","06","Warps","External|Sine / Saw|Triangle / Pulse|Saw / Noise|Shift / External|Shift / Sine|Shift / Harmonics|Shift / Buzzy",8,0,{"Algorithm","Timbre","Drive A","Drive B","Exchange"},{.47f,.62f,.72f,.53f,.25f}},
    {16,"Current","16","Tides 2018","Phases|Frequency|Gates|Amplitude",4,0,{"Shape","Shift","Pair","Blend","Rotation"},{.4f,.68f,.31f,.5f,.2f}},
    {19,"Divide","19","Blades","Independent|Coupled",2,0,{"Cutoff I","Resonance I","Cutoff II","Resonance II","Cross FM"},{.54f,.42f,.63f,.46f,.14f}},
    {20,"Liquid","20","Ripples","2020 / 4-pole|2020 / 2-pole|Original / v4",3,0,{"Cutoff","Resonance","In I gain","FM depth","Pole blend"},{.55f,.47f,.24f,.50f,.18f}},
    {21,"Strata","21","Shelves","Equalizer",1,0,{"Low shelf","Peak I","Peak II","High shelf","Tilt"},{.63f,.34f,.74f,.57f,.13f}},
};
constexpr const Module& getModule(int k){
    for(auto& m:modules)if(m.id==k)return m;
    return modules[0];
}
}
