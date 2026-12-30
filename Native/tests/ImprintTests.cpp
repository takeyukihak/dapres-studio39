// D’APRÈS / Imprint. Test the actual processor, meter and editor at a
// controlled sample clock. This is independent of display refresh timing.
#include <juce_audio_processors/juce_audio_processors.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <typeinfo>
using namespace juce;

extern "C" bool dapresRefreshImprint(juce::Component*);
extern "C" int dapresImprintState(juce::Component*);

namespace {
constexpr int blockSize=127;
void check(bool ok,const char* why){if(!ok)throw std::runtime_error(why);}
Component* field(Component& c){
    if(c.getComponentID()=="imprint")return &c;
    for(auto* child:c.getChildren())if(auto* path=field(*child))return path;
    return nullptr;
}
void save(Image image,const String& label){
    const char* path=std::getenv("DAPRES_IMPRINT_PNG");
    if(!path||!*path)return;
    check(File::isAbsolutePath(String::fromUTF8(path)),"absolute PNG directory required");
    File dir(String::fromUTF8(path));
    check(dir.createDirectory().wasOk(),"cannot create PNG directory");
    MemoryOutputStream bytes;
    check(PNGImageFormat().writeImageToStream(image,bytes),"encode PNG");
    check(dir.getChildFile(label+".png").replaceWithData(bytes.getData(),bytes.getDataSize()),"save PNG");
}
int changes(const Image& lhs,const Image& rhs){
    const int w=lhs.getWidth(),h=lhs.getHeight();
    check(w==rhs.getWidth()&&h==rhs.getHeight()&&w>=100&&h>=60,"print size");
    Image::BitmapData a(lhs,Image::BitmapData::readOnly),b(rhs,Image::BitmapData::readOnly);
    int count=0;
    // The legends, status and housing are excluded. Ignore antialiasing noise.
    for(int y=25;y<h-24;++y)for(int x=7;x<w-7;++x){
        auto v=a.getPixelColour(x,y),u=b.getPixelColour(x,y);
        count+=std::max({std::abs(v.getRed()-u.getRed()),std::abs(v.getGreen()-u.getGreen()),
                         std::abs(v.getBlue()-u.getBlue())})>16;
    }
    return count;
}
struct Run {
    String name,model="default";
    int rate=0,first=-1,started=-1,startPixels=0,motion=0,moving=0,live=0;
    bool effect=false;
    int compared=0,differences=0,firstDifference=-1;
    double maxDifference=0;
    float peak=0,tail=0,bypassError=0,resetPeak=0;
    void report(const char* status) const {
        std::cout<<name<<'\t'<<model<<'\t'<<rate<<'\t'<<blockSize<<'\t'<<(effect?"FX":"MIDI")
            <<'\t'<<first<<'\t'<<started<<'\t'<<peak<<'\t'<<startPixels<<'\t'<<motion
            <<'\t'<<moving<<'\t'<<live<<'\t'<<tail<<'\t'<<bypassError<<'\t'<<resetPeak
            <<'\t'<<compared<<'\t'<<differences<<'\t'<<firstDifference<<'\t'<<maxDifference<<'\t'<<status<<std::endl;
    }
    void prepare(AudioProcessor& processor){
        check(processor.getTotalNumOutputChannels()==2,"stereo output");
        if(name=="Resonance"){
            bool found=false;
            for(auto* a:processor.getParameters())
                if(auto* p=dynamic_cast<RangedAudioParameter*>(a);p&&p->paramID=="model"){
                    p->setValueNotifyingHost(p->convertTo0to1(model=="Slack"?12.f:0.f));
                    found=true;
                }
            check(found,"resonator parameter");
        }
        processor.setRateAndBufferSizeDetails(rate,blockSize);
        processor.prepareToPlay(rate,blockSize);
    }
    void test(AudioProcessor& processor){
        effect=processor.getTotalNumInputChannels()!=0;
        std::unique_ptr<AudioProcessor> reference(createPluginFilter());
        check(reference!=nullptr&&reference.get()!=&processor,"reference processor");
        auto& other=*reference;
        check(typeid(other)==typeid(processor)&&other.getName()==name
              &&other.getBusesLayout()==processor.getBusesLayout(),"reference type or buses");
        prepare(processor);
        prepare(other);
        check(other.getLatencySamples()==processor.getLatencySamples(),"reference latency");
        std::unique_ptr<AudioProcessorEditor> editor(processor.createEditor());
        check(editor!=nullptr,"no editor");
        Component* print=field(*editor);
        check(print&&print->isVisible()&&!print->getLocalBounds().isEmpty(),"print missing");
        auto refresh=[&]{
            check(dapresRefreshImprint(print),"drawing failed");
            int state=dapresImprintState(print);
            check(state>=0&&state<=3,"invalid drawing state");
            return state;
        };
        auto capture=[&]{return print->createComponentSnapshot(print->getLocalBounds(),true,1.f);};
        const String prefix=name+(model=="default"?String{}:"-"+model);
        const bool png=rate==48000&&std::getenv("DAPRES_IMPRINT_PNG");
        AudioBuffer<float> out(2,blockSize),referenceOut(2,blockSize);
        MidiBuffer midi,referenceMidi;
        auto blank=[&]{midi.clear();out.clear();};
        // Copy before either plug-in can consume MIDI or overwrite the input.
        // Include warm-up, the release, both bypass paths and reset. Count
        // individual L/R floats, preserving distinctions such as -0 and +0.
        auto process=[&](bool hostBypass=false){
            referenceOut.makeCopyOf(out,true);
            referenceMidi=midi;
            if(hostBypass){
                processor.processBlockBypassed(out,midi);
                other.processBlockBypassed(referenceOut,referenceMidi);
            }else{
                processor.processBlock(out,midi);
                other.processBlock(referenceOut,referenceMidi);
            }
            for(int i=0;i<blockSize;++i)for(int j=0;j<2;++j){
                const float* a=out.getReadPointer(j,i);
                const float* b=referenceOut.getReadPointer(j,i);
                check(std::isfinite(*b),"non-finite reference");
                if(std::memcmp(a,b,sizeof(float))!=0){
                    if(!differences)firstDifference=compared;
                    ++differences;
                    maxDifference=std::max(maxDifference,std::abs(double(*a)-double(*b)));
                }
                ++compared;
            }
        };
        auto measure=[&](int where){
            float level=0;
            for(int i=0;i<blockSize;++i)for(int j=0;j<2;++j){
                float v=out.getSample(j,i);
                check(std::isfinite(v),"non-finite output");
                level=std::max(level,std::abs(v));
                if(where>=0&&first<0&&std::abs(v)>1.e-6f)first=where+i;
            }
            return level;
        };
        check(refresh()!=1,"live before warm-up");
        for(int i=0;i*blockSize<rate/20;++i){
            blank();process();check(measure(-1)<1.e-7f,"input-free onset");
        }
        const int initialState=refresh();
        check(initialState==0||initialState==2,"false visual onset");
        auto initial=capture();
        check(initial.isValid(),"empty preview");
        if(png)save(initial,prefix+"-opening");
        Image previous,best;
        bool paused=false,resumed=false;
        int elapsed=0,nextPoll=0;
        const bool slow=name=="Map";
        const int duration=slow?2100:680;
        const int second=rate*31/100;
        int checkAt=0;
        std::array<int,8> stamps{{27,78,152,249,342,408,554,670}};
        if(slow)stamps={{40,185,462,724,1029,1342,1650,2090}};
        for(;elapsed*1000<rate*duration;elapsed+=blockSize){
            blank();
            if(effect){
                // Independent test carriers with one stepped change of level,
                // frequency and stereo balance. No sound device is opened.
                for(int i=0;i<blockSize;++i){
                    const int index=elapsed+i;
                    if(index<13)continue;
                    const double t=(index-13)/double(rate);
                    const bool after=index>=second;
                    const double phase=(after?2660.:1020.)*t;
                    const double level=after?.43:.24;
                    out.setSample(0,i,float(level*std::sin(phase)+.04*std::cos(233*t)));
                    out.setSample(1,i,float((after?.15:.29)*std::cos(phase*2.03)));
                }
            }else{
                if(elapsed==0)midi.addEvent(MidiMessage::noteOn(1,52,.94f),13);
                if(second>=elapsed&&second<elapsed+blockSize){
                    midi.addEvent(MidiMessage::noteOff(1,52),second-elapsed);
                    midi.addEvent(MidiMessage::noteOn(1,64,.69f),second-elapsed);
                }
            }
            process();
            peak=std::max(peak,measure(elapsed));
            const int ms=(elapsed+blockSize)*1000/rate;
            bool inspect=checkAt<int(stamps.size())&&ms>=stamps[checkAt];
            if(ms>=nextPoll||inspect){
                const int state=refresh();
                if(state==1&&started<0){
                    started=ms;
                    check(first>=0&&elapsed+blockSize>first,"live before first sample");
                    // Audio time is known to the sample. The TSV poll time is floored to ms.
                    check((elapsed+blockSize-first)*1000<=rate*43,"onset exceeds 42 ms plus rounding");
                }
                nextPoll=ms+(started<0?15:95);
                if(inspect){
                    ++checkAt;
                    if(state==1&&first>=0){
                        Image current=capture();
                        ++live;
                        startPixels=std::max(startPixels,changes(initial,current));
                        if(previous.isValid()){
                            const int diff=changes(previous,current);
                            motion=std::max(diff,motion);
                            if(diff>=12){
                                ++moving;
                                if(paused)resumed=true;
                            }
                        }
                        previous=current;
                        if(!best.isValid()||live<=5)best=current;
                        if(!paused){
                            // Six UI ticks without any new host samples. The playhead
                            // on the editable score disappears when Hold begins.
                            Image held;
                            for(int tick=1;tick<=6;++tick){
                                const bool hold=tick>=4;
                                check(refresh()==(hold?2:1),"unexpected stopped state");
                                auto still=capture();
                                if(tick==4)held=still;
                                const auto& baseline=hold&&name=="Inflection"?held:current;
                                check(changes(baseline,still)==0,"movement with stopped audio");
                            }
                            paused=true;
                        }
                    }
                }
            }
        }
        if(png&&best.isValid()){
            save(best,prefix+"-live");
            save(editor->createComponentSnapshot(editor->getLocalBounds()),prefix+"-editor");
        }
        for(int i=0;i*blockSize<rate/15;++i){
            blank();
            if(!i&&!effect)midi.addEvent(MidiMessage::noteOff(1,64),11);
            process();
            tail=std::max(tail,measure(-1));
        }
        refresh();
        auto* bypass=processor.getBypassParameter();
        auto* otherBypass=other.getBypassParameter();
        check(bypass&&otherBypass,"missing bypass");
        const int latency=processor.getLatencySamples();
        for(bool host:{true,false}){
            processor.reset();other.reset();
            if(!host){bypass->setValueNotifyingHost(1.f);otherBypass->setValueNotifyingHost(1.f);}
            for(int k=0;k*blockSize<latency+rate/50;++k){
                blank();
                if(effect&&k==0){out.setSample(0,13,.25f);out.setSample(1,13,-.5f);}
                process(host);
                measure(-1);
                for(int i=0;i<blockSize;++i){
                    const bool impulse=effect&&k*blockSize+i==latency+13;
                    bypassError=std::max({bypassError,std::abs(out.getSample(0,i)-(impulse?.25f:0.f)),
                                          std::abs(out.getSample(1,i)+(impulse?.5f:0.f))});
                }
            }
            check(refresh()==3,"bypass state");
            if(!host){bypass->setValueNotifyingHost(0.f);otherBypass->setValueNotifyingHost(0.f);}
        }
        processor.reset();other.reset();
        for(int k=0;k*blockSize<rate/25;++k){
            blank();process();
            resetPeak=std::max(resetPeak,measure(-1));
        }
        const int resetState=refresh();
        editor.reset();
        processor.releaseResources();
        other.releaseResources();
        check(compared>0&&differences==0,"editor and reference audio differ");
        check(first>=0&&peak>1.e-6f,"silent while driven");
        check(started>=0&&live>=2,"missing live frames");
        check(startPixels>=12,"no transition from preview");
        check(moving>0,"static active image");
        check(paused&&resumed,"no motion after host resumed");
        check(bypassError<1.e-6f,"bypass audio");
        check(resetPeak<1.e-7f,"reset audio");
        check(resetState==0||resetState==2||name=="Inflection","reset state");
    }
};
}
int main(){
    ScopedJuceInitialiser_GUI gui;
    bool failed=false;
    for(int rate:{44100,48000,96000}){
        for(int variant=0;variant<2;++variant){
            Run result;
            result.rate=rate;
            try{
                std::unique_ptr<AudioProcessor> processor(createPluginFilter());
                check(processor!=nullptr,"processor");
                result.name=processor->getName();
                if(result.name=="Resonance")result.model=variant?"Slack":"Modal";
                result.test(*processor);
                result.report("PASS");
            }catch(const std::exception& e){
                result.report(e.what());failed=true;
            }
            if(result.name!="Resonance")break;
        }
    }
    return failed?1:0;
}
