#include <juce_audio_processors/juce_audio_processors.h>
#include <iostream>
#include <memory>
#include <cmath>
#include <chrono>
#include <thread>
using namespace juce;
void snap(Component& c,String name,float zoom=2) {
    auto im=c.createComponentSnapshot(c.getLocalBounds(),true,zoom);
    File file=File::getCurrentWorkingDirectory().getChildFile(name+".png");
    FileOutputStream stream(file);
    stream.setPosition(0);stream.truncate();
    if(!PNGImageFormat().writeImageToStream(im,stream)) throw std::runtime_error("image");
    std::cout<<file.getFullPathName()<<" "<<im.getWidth()<<" x "<<im.getHeight()<<std::endl;
}
void pump(){ std::this_thread::sleep_for(std::chrono::milliseconds(80)); Timer::callPendingTimersSynchronously(); }
int main() {
    ScopedJuceInitialiser_GUI gui;
    std::unique_ptr<AudioProcessor> p(createPluginFilter());
    auto name=p->getName();
    p->setRateAndBufferSizeDetails(48000,64); p->prepareToPlay(48000,64);
    AudioBuffer<float> block(2,64);MidiBuffer notes;
    const int count=name=="Inflection"?634:name=="Frost"?1500:42;
    for(int i=0;i<count;++i) {
        notes.clear();block.clear();
        if(name=="Resonance"&&i==12)notes.addEvent(MidiMessage::noteOn(1,52,.98f),0);
        if(name=="Inflection"&&i==0)notes.addEvent(MidiMessage::noteOn(1,60,.89f),0);
        if(name=="Frost")for(int j=0;j<64;++j){
            const double t=(i*64+j)/48000.;
            const double tone=.57*std::sin(680*t+72*std::sin(11*t))+.26*std::sin(1120*t+34*std::sin(4*t));
            block.setSample(0,j,tone);block.setSample(1,j,tone);
        }
        p->processBlock(block,notes);
    }
    std::unique_ptr<AudioProcessorEditor> ed(p->createEditor());
    if(!ed) return 1;
    pump();snap(*ed,name);
    ed->setSize(ed->getWidth()*3/4,ed->getHeight()*3/4);
    pump();snap(*ed,name+"-small",1);
    ed.reset();
    p->releaseResources();
}
