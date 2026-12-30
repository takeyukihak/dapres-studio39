// Build as a standalone test with the same definitions and libraries as
// StudioWrapperTests. Tests the JUCE processor before the AU / VST adapters.
#define DAPRES_PROBE 1
#undef DAPRES_KIND
static int productNumber;
#define DAPRES_KIND productNumber
#include "../host/Plugin.cpp"
#include <cstdio>
#include <cstdlib>
#define CHECK(cond) do { if(!(cond)){std::fprintf(stderr,"FAIL line %d: %s\n",__LINE__,#cond);std::exit(1);} } while(false)
static void selectProduct(int id){productNumber=id;spec=buildDef(id);}
static void setValue(Unit& p,const char* id,float v){
    auto* param=p.state.getParameter(id);CHECK(param);
    param->setValueNotifyingHost(param->convertTo0to1(v));
}
static float duet(Unit& p,int rate){
    p.prepareToPlay(rate,127);
    float peak=0;
    for(int i=0;i<rate/2;i+=127){
        AudioBuffer<float> buffer(2,127);buffer.clear();
        MidiBuffer midi;
        if(i==0)midi.addEvent(MidiMessage::noteOn(1,52,.88f),13);
        p.processBlock(buffer,midi);
        CHECK(!p.failed.load());
        peak=std::max(peak,buffer.getMagnitude(0,127));
    }
    return peak;
}
static void duetChecks(int rate,int mode){
    selectProduct(7);
    Unit p,q; setValue(p,"mode",float(mode));CHECK(p.program()==mode);
    MemoryBlock state; p.getStateInformation(state);
    auto xml=AudioProcessor::getXmlFromBinary(state.getData(),int(state.getSize()));
    CHECK(xml!=nullptr && xml->getIntAttribute("duetAuto")==1);
    const float modern=duet(p,rate);CHECK(modern>1.e-5);
    q.setStateInformation(state.getData(),int(state.getSize()));
    CHECK(duet(q,rate)==modern);
    xml->removeAttribute("duetAuto");
    MemoryBlock legacy;AudioProcessor::copyXmlToBinary(*xml,legacy);
    p.setStateInformation(legacy.getData(),int(legacy.getSize()));
    CHECK(duet(p,rate)==0);
    p.getStateInformation(legacy);
    q.setStateInformation(legacy.getData(),int(legacy.getSize()));
    CHECK(duet(q,rate)==0);
    p.setStateInformation(state.getData(),int(state.getSize()));
    CHECK(duet(p,rate)==modern);
    std::printf("Duet %d at %d Hz: legacy 0, modern %.8f, both states recalled\n",mode,rate,modern);
}
static void performanceChecks(int rate){
    selectProduct(28); Unit p;
    setValue(p,"main1",0);setValue(p,"main4",0);
    p.prepareToPlay(rate,127);
    AudioBuffer<float> buffer(2,127);
    auto play=[&](int status,int a,int b,double expected){
        float peak=0,prev=0;int rises=0;
        for(int offset=0;offset<rate*.36;offset+=127){
            buffer.clear();MidiBuffer midi;
            if(!offset)midi.addEvent(MidiMessage(status,a,b),0);
            p.processBlock(buffer,midi);CHECK(!p.failed.load());
            for(int j=0;j<127;++j){
                if(offset+j<.16*rate||offset+j>=.36*rate)continue;
                const float v=buffer.getSample(0,j); CHECK(std::isfinite(v));
                peak=std::max(peak,std::abs(v));
                if(v>0&&prev<=0)++rises;
                prev=v;
            }
        }
        if(expected==0)CHECK(peak<.0001f);
        else {CHECK(peak>.001f);CHECK(std::abs(rises*5.-expected)<7.);}
    };
    play(144,57,99,220);play(145,69,109,440);
    play(129,69,0,220);play(224,127,127,246.94);
    play(176,64,127,246.94);play(144,57,0,246.94);
    play(176,64,0,0);play(176,121,0,0);
    play(144,57,99,220);play(176,120,0,0);
    std::printf("Reference at %d Hz: note return, bend, sustain and reset passed\n",rate);
}
int main(){
    ScopedJuceInitialiser_GUI gui;
    for(int rate:{44100,48000,96000}){
        duetChecks(rate,11);duetChecks(rate,23);
        performanceChecks(rate);
    }
}
