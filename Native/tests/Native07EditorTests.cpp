#include <juce_audio_processors/juce_audio_processors.h>
#include <iostream>
#include <memory>
#include <cmath>
#include <chrono>
#include <thread>
using namespace juce;
static void expect(bool ok,String check){if(!ok) throw std::runtime_error(check.toStdString());}
void pump(){ std::this_thread::sleep_for(std::chrono::milliseconds(80)); Timer::callPendingTimersSynchronously(); }
struct Gestures:AudioProcessorParameter::Listener {
    int opened=0,closed=0,changed=0;
    void parameterGestureChanged(int,bool open) override { (open ? opened:closed)++; }
    void parameterValueChanged(int,float)override{changed++;}
};
int main() {
    ScopedJuceInitialiser_GUI gui;
    std::unique_ptr<AudioProcessor> p(createPluginFilter());
    const auto name=p->getName();
    p->setRateAndBufferSizeDetails(48000,64); p->prepareToPlay(48000,64);
    std::unique_ptr<AudioProcessorEditor> ed(p->createEditor());
    expect(ed!=nullptr,"editor");
    pump();
    Component* panel=nullptr; ComboBox* menu=nullptr;ComboBox* added=nullptr;TextButton* rotate=nullptr; Slider* output=nullptr; TextButton* bypass=nullptr; TextButton* special=nullptr;
    int sliders=0;
    for(auto* c:ed->getChildren()) if(c->getNumChildComponents()>2) panel=c;
    expect(panel,"panel");
    for(auto* c:panel->getChildren()){
        if (auto* s=dynamic_cast<Slider*>(c)){++sliders;if(s->getName()=="Level")output=s;}
        if (auto* m=dynamic_cast<ComboBox*>(c)){if(m->getTitle()=="Variation"||m->getTitle()=="Pitch grid")added=m;else menu=m;}
        if (auto* b=dynamic_cast<TextButton*>(c)){
            if(b->getButtonText()=="BYPASS")bypass=b;else if(b->getButtonText()=="Rotate")rotate=b;else special=b;
        }
    }
    auto param=[&](String id)->RangedAudioParameter* {
        for(auto* a:p->getParameters())if(auto* r=dynamic_cast<RangedAudioParameter*>(a);r&&r->paramID==id)return r;
        throw std::runtime_error(id.toStdString());
    };
    auto value=[&](String id){auto* r=param(id);return r->convertFrom0to1(r->getValue());};
    expect(menu&&output&&bypass,"menu, level, bypass visible");
    expect(sliders==(name=="Frost"?11:name=="Resonance"?6:5),"slider count");
    expect(menu->getNumItems()==(name=="Resonance"?13:4),"menu size");
    expect(menu->getSelectedId()==(name=="Resonance"?13:1),"default choice");
    output->setValue(.31,sendNotificationSync);
    expect(std::abs(value("level")-.31)<1.e-5,"UI level");
    param("level")->setValueNotifyingHost(.58);
    expect(std::abs(output->getValue()-.58)<1.e-5,"host level");
    expect(output->getTextFromValue(.58)=="58.0%","UI units");
    bypass->setToggleState(true,sendNotificationSync);
    expect(value("bypass")==1,"bypass");
    bypass->setToggleState(false,sendNotificationSync);
    expect(value("bypass")==0,"bypass off");
    if(name!="Resonance"){
        expect(special,"control not found");
        const String id=name=="Frost"?"freeze":"sync";
        const bool now=value(id)>.5f;special->setToggleState(!now,sendNotificationSync);
        expect(value(id)==float(!now),"toggle");
    }
    if(name=="Inflection"){
        expect(rotate,"rotation control");
        auto lastHeight=value("h7");
        rotate->triggerClick();pump();
        expect(std::abs(value("h0")-lastHeight)<1e-5,"height rotation");
        for(int k=1;k<8;k++){rotate->triggerClick();pump();}
        Gestures gestures;
        for(auto* r:p->getParameters())r->addListener(&gestures);
        for(int id: {2,3,4,1}){
            menu->setSelectedId(id,sendNotificationSync);pump();
            expect(menu->getSelectedId()==id,"preset survives refresh");
            const int ref[]={0,104,68,126,83};
            expect(std::abs(value("tempo")-ref[id])<.001,"score BPM");
        }
        expect(gestures.opened==80&&gestures.closed==80,"80 score edits");
        for(int i=0;i<8;++i){
            auto id=String(i);
            auto xy=Point<float>{44.f+800*value("t"+id),77+53+132*(1-value("h"+id))};
            auto dest=Point<float>{xy.x+8.f,196.f};
            auto ev=[&](bool drag){return MouseEvent(Desktop::getInstance().getMainMouseSource(),drag?dest:xy,
                ModifierKeys::leftButtonModifier,1,0,0,0,0,panel,panel,Time::getCurrentTime(),xy,Time::getCurrentTime(),1,drag);};
            panel->mouseDown(ev(false));panel->mouseDrag(ev(true));panel->mouseUp(ev(true));
            expect(std::abs(value("t"+id)-((i+.5)/8+.01))<.00005,"drag x");
            expect(std::abs(value("h"+id)-.5)<.00005,"drag y");
        }
        expect(gestures.opened==96&&gestures.closed==96,"16 drag gestures");
        expect(menu->getSelectedId()==0,"custom score");
        for(auto* r:p->getParameters())r->removeListener(&gestures);
        std::cout<<"PASS Inflection 4 presets, 8 dragged points, XY to host, 96 balanced parameter gestures"<<std::endl;
    }else{
        expect(added&&added->getNumItems()==(name=="Frost"?36:4),"extra selector");
        for(int i=1;i<=added->getNumItems();++i){
            added->setSelectedId(i,sendNotificationSync);
            expect(value(name=="Frost"?"study":"snap")==i-1,"study choice");
        }
        added->setSelectedId(1,sendNotificationSync);
        const String id=name=="Frost"?"mode":"model";
        for(int i=1;i<=menu->getNumItems();++i){
            menu->setSelectedId(i,sendNotificationSync);
            expect(value(id)==i-1,"selected model");
        }
    }
    MemoryBlock saved;
    p->getStateInformation(saved);
    expect(saved.getSize()>0,"state");
    param("level")->setValueNotifyingHost(.02f);
    p->setStateInformation(saved.getData(),int(saved.getSize()));
    expect(std::abs(output->getValue()-.58)<1.e-5,"level after load");
    const int w=ed->getWidth(),h=ed->getHeight();
    for(float z:{.75f,1.f,2.f}) {
        ed->setSize(int(w*z),int(h*z));
        auto img=ed->createComponentSnapshot(ed->getLocalBounds());
        expect(img.getWidth()==int(w*z)&&img.getHeight()==int(h*z),"sizing");
    }
    ed.reset();p->releaseResources();
    std::cout<<"PASS "<<name<<" editor, menu ("<<(name=="Resonance"?13:4)<<"), "<<sliders<<" dials, output two-way, toggle, bypass, save-load, 75%, 100% and 200% paint"<<std::endl;
}
