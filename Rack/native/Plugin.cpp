// SPDX-License-Identifier: AGPL-3.0-only
#include "Studio.h"
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#include "direct/Select.h"
#if JUCE_USE_SSE_INTRINSICS
#include <xmmintrin.h>
#endif
namespace dr {
using namespace juce;
class Instrument final:public AudioProcessor {
    std::atomic<bool> rendered{false};
    // Before any patch, editor gesture or note, a stopped starter
    // rack is silent. Some hosts probe it before restoring a project.
    std::atomic<bool> touched{false};
public:
    // The graph thread inherits its floating-point mode at construction.
    // Preserve that mode in the monitor too, including quiet decay tails.
   #if JUCE_USE_SSE_INTRINSICS
    const unsigned tinyMode=_mm_getcsr()&0x8040u;
   #else
    const bool flushTiny=FloatVectorOperations::areDenormalsDisabled();
   #endif
    rack::Stream engine;
    rack::direct::Select routes;
    Instrument():AudioProcessor(BusesProperties().withOutput("Output",AudioChannelSet::stereo(),true)),
        engine(resources().getFullPathName().toStdString()),routes(engine.patch()){}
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
        // Restore the host's incoming mode on every return.
        ScopedNoDenormals restore;
       #if JUCE_USE_SSE_INTRINSICS
        _mm_setcsr((_mm_getcsr()&~0x8040u)|tinyMode);
       #else
        if(!flushTiny)FloatVectorOperations::disableDenormalisedNumberSupport(false);
       #endif
        const int frames=channels.getNumSamples();
        auto it=midi.begin();const auto end=midi.end();
        auto sendThrough=[&](int i){
            while(it!=end&&(*it).samplePosition<=i){
                auto ev=*it;++it;
                if(ev.numBytes>=2&&ev.numBytes<=3){
                    // Initial controller resets and note-offs cannot play
                    // the stopped starter. Still deliver them in order.
                    if(ev.numBytes==3&&(ev.data[0]&0xf0)==0x90&&ev.data[2]&&
                       !touched.load(std::memory_order_relaxed)){
                        touched.store(true);
                        if(frames)rendered.store(true);
                    }
                    engine.event(ev.data[0],ev.data[1],ev.numBytes==3?ev.data[2]:0);
                }
            }
        };
        // An empty callback can still carry MIDI. Do not advance the
        // clock or end the initial restore window until audio starts.
        if(!frames){
            sendThrough(0);midi.clear();return;
        }
        if(channels.getNumChannels()<2){channels.clear();midi.clear();return;}
        bool play=false;
        float bpm=0;
        if(auto* ph=getPlayHead())if(auto pos=ph->getPosition()){
            play=pos->getIsPlaying();if(auto tempo=pos->getBpm())bpm=(float)*tempo;
        }
        // Do not spend the first idle restore on a silent probe.
        // Once playback starts, a reset never reopens this window.
        if(!rendered.load(std::memory_order_relaxed)&&
           (play||touched.load(std::memory_order_relaxed)))rendered.store(true);
        auto* l=channels.getWritePointer(0);auto* r=channels.getWritePointer(1);
        const auto bounce=isNonRealtime();
        for(int i=0;i<frames;++i){
            sendThrough(i);
            engine.sample(l[i],r[i],bpm,play,bounce);
        }
        // An event exactly at the right edge belongs to the next sample.
        sendThrough(frames);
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
        rack::direct::Profile plan;
        const bool native=routes.compile(data,plan);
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
        touched.store(true);
        if(recall&&!rendered.load()){
            if(auto* messages=MessageManager::getInstanceWithoutCreating())
                loading=messages->isThisTheMessageThread();
        }
        engine.apply(text.toStdString(),state,recall,std::move(key),loading,native?&plan:nullptr);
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
