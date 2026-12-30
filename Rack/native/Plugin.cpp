// SPDX-License-Identifier: AGPL-3.0-only
#include "Studio.h"
#include "Stream.h"
namespace dr {
using namespace juce;
class Instrument final:public AudioProcessor {
    std::atomic<bool> rendered{false};
public:
    rack::Stream engine;
    Instrument():AudioProcessor(BusesProperties().withOutput("Output",AudioChannelSet::stereo(),true)),
        engine(resources().getFullPathName().toStdString()){}
    const String getName()const override{return "Studio Rack";}
    void prepareToPlay(double sr,int n)override {
        rendered=false;
        auto* messages=MessageManager::getInstanceWithoutCreating();
        setLatencySamples(engine.prepare(sr,n,messages&&messages->isThisTheMessageThread()));
    }
    void releaseResources()override{}
    void reset()override{engine.reset();}
    bool isBusesLayoutSupported(const BusesLayout& b)const override{
        return b.getMainOutputChannelSet()==AudioChannelSet::stereo();
    }
    bool acceptsMidi()const override{return true;}
    bool producesMidi()const override{return false;}
    bool isMidiEffect()const override{return false;}
    bool hasEditor()const override{return true;}
    AudioProcessorEditor* createEditor()override;
    double getTailLengthSeconds()const override{return 12.0;}
    int getNumPrograms()override{return 1;}
    int getCurrentProgram()override{return 0;}
    void setCurrentProgram(int)override{}
    const String getProgramName(int)override{return "Studio";}
    void changeProgramName(int,const String&)override{}
    void processBlock(AudioBuffer<float>& channels,MidiBuffer& midi)override{
        ScopedNoDenormals quiet;
        if(!rendered.load(std::memory_order_relaxed))rendered.store(true);
        bool play=false;
        float bpm=0;
        if(auto* ph=getPlayHead())if(auto pos=ph->getPosition()){
            play=pos->getIsPlaying();if(auto tempo=pos->getBpm())bpm=(float)*tempo;
        }
        if(channels.getNumChannels()<2){channels.clear();midi.clear();return;}
        auto* l=channels.getWritePointer(0);auto* r=channels.getWritePointer(1);
        auto it=midi.begin();const auto end=midi.end();auto bounce=isNonRealtime();
        for(int i=0;i<channels.getNumSamples();++i){
            while(it!=end&&(*it).samplePosition<=i){
                auto ev=*it;++it;
                if(ev.numBytes>=2&&ev.numBytes<=3)
                    engine.event(ev.data[0],ev.data[1],ev.numBytes==3?ev.data[2]:0);
            }
            engine.sample(l[i],r[i],bpm,play,bounce);
        }
        if(bounce)engine.finishOfflineBlock();
        midi.clear();
    }
    void getStateInformation(MemoryBlock& b)override{
        auto p=engine.patch();b.replaceAll(p.data(),p.size());
    }
    void apply(const String& text,bool recall){
        if(text.getNumBytesAsUTF8()>4194304)return;
        auto data=JSON::parse(text);
        auto* object=data.getDynamicObject();
        if(!object||!data["nodes"].isArray()||!data["edges"].isArray())return;
        const bool command=object->hasProperty("actions");
        object->removeProperty("actions");
        auto state=JSON::toString(data,true,17).toStdString();
        std::string key;
        if(!command&&!recall){
            // Compare the complete remaining state on the editor thread.
            // Keep the original message for validation and the saved patch.
            object->removeProperty("volume");
            object->removeProperty("view");
            key=JSON::toString(data,true,17).toStdString();
        }
        bool loading=false;
        if(recall&&!rendered.load()){
            if(auto* messages=MessageManager::getInstanceWithoutCreating())
                loading=messages->isThisTheMessageThread();
        }
        engine.apply(text.toStdString(),state,recall,std::move(key),loading);
        if(!recall)updateHostDisplay(ChangeDetails{}.withNonParameterStateChanged(true));
    }
    void setStateInformation(const void* d,int n)override{
        if(n>0&&n<=4194304&&d&&CharPointer_UTF8::isValidString((const char*)d,n))
            apply(String::fromUTF8((const char*)d,n),true);
    }
};
class RackEditor final:public AudioProcessorEditor, private Timer {
    Instrument& unit;
    Screen surface{"index.html"};
    bool ready=false;
    unsigned version=0;
    String previous;
    void reload(){
        version=unit.engine.version();
        const auto p=unit.engine.patch();
        if(!p.empty())surface.send("studioRestore",String::fromUTF8(p.c_str()));
    }
    void timerCallback()override{
        if(!ready||!isShowing())return;
        if(version!=unit.engine.version())reload();
        auto frame=unit.engine.snapshot();
        if(!frame.empty())surface.send("studioFrame",String::fromUTF8(frame.c_str()));
        String state=String::fromUTF8(unit.engine.status().c_str());
        if(state!=previous){surface.send("studioStatus",state);previous=state;}
    }
public:
    explicit RackEditor(Instrument& u):AudioProcessorEditor(u),unit(u){
        surface.receive=[this](const String& t){
            if(t=="ready"){ready=true;reload();}
            else if(ready)unit.apply(t,false);
        };
        addAndMakeVisible(surface);setResizable(true,true);setResizeLimits(760,560,4096,2560);
        setSize(1180,760);startTimerHz(24);
    }
    ~RackEditor()override{stopTimer();surface.receive={};}
    void resized()override{surface.setBounds(getLocalBounds());}
    void paint(Graphics& g)override{g.fillAll(Colour(0xffe1e1e1));}
};
AudioProcessorEditor* Instrument::createEditor(){return new RackEditor(*this);}
}
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter(){return new dr::Instrument;}
