#include <juce_audio_processors/juce_audio_processors.h>
#if DAPRES_KIND == 4
#include "../native/Processor.h"
#endif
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
    Component* panel=nullptr; ComboBox* menu=nullptr; ComboBox* added=nullptr; TextButton* rotate=nullptr; Slider* output=nullptr; TextButton* bypass=nullptr; TextButton* special=nullptr;
    ComboBox* dxVoice=nullptr; TextButton* dxMenu=nullptr;
    ComboBox* scanClock=nullptr;
    ComboBox* verbVersion=nullptr;
    ComboBox* stretchVersion=nullptr;
    int sliders=0;
    for(auto* c:ed->getChildren()) if(c->getNumChildComponents()>2) panel=c;
    expect(panel,"panel");
    for(auto* c:panel->getChildren()){
        if (auto* s=dynamic_cast<Slider*>(c)){++sliders;if(s->getName()=="Level")output=s;}
        if (auto* m=dynamic_cast<ComboBox*>(c)){
            if(m->getTitle()=="Variation"||m->getTitle()=="Pitch grid")added=m;
            else if(m->getTitle()=="Scan clock")scanClock=m;
            else if(m->getTitle()=="Oliverb version")verbVersion=m;
            else if(m->getTitle()=="Stretch version")stretchVersion=m;
            else if(m->getTitle()=="DX7 voice")dxVoice=m;
            else menu=m;
        }
        if (auto* b=dynamic_cast<TextButton*>(c)){
            if(b->getButtonText()=="BYPASS")bypass=b;
            else if(b->getButtonText()=="Rotate")rotate=b;
            else if(b->getTitle()=="DX7 banks")dxMenu=b;
            else special=b;
        }
    }
    auto param=[&](String id)->RangedAudioParameter* {
        for(auto* a:p->getParameters())if(auto* r=dynamic_cast<RangedAudioParameter*>(a);r&&r->paramID==id)return r;
        throw std::runtime_error(id.toStdString());
    };
    auto value=[&](String id){auto* r=param(id);return r->convertFrom0to1(r->getValue());};
    expect(menu&&output&&bypass,"menu, level, bypass visible");
    expect(sliders==(name=="Frost"?11:name=="Inflection"?5:6),"slider count");
    const int n=name=="Resonance"?19:name=="Facet"?24:name=="Alloy"?48:name=="Contact"?8:name=="Divide"?2:name=="Liquid"?3:name=="Strata"?1:4;
    expect(menu->getNumItems()==n,"menu size");
    expect(menu->getSelectedId()==(name=="Resonance"||name=="Facet"?13:name=="Alloy"?15:1),"default choice");
    output->setValue(.31,sendNotificationSync);
    expect(std::abs(value("level")-.31)<1.e-5,"UI level");
    param("level")->setValueNotifyingHost(.58);
    expect(std::abs(output->getValue()-.58)<1.e-5,"host level");
    expect(output->getTextFromValue(.58)=="58.0%","UI units");
    bypass->setToggleState(true,sendNotificationSync);
    expect(value("bypass")==1,"bypass");
    bypass->setToggleState(false,sendNotificationSync);
    expect(value("bypass")==0,"bypass off");
    if(name=="Inflection"||name=="Frost"){
        expect(special,"control not found");
        const String id=name=="Frost"?"freeze":"sync";
        const bool now=value(id)>.5f;special->setToggleState(!now,sendNotificationSync);
        expect(value(id)==float(!now),"toggle");
    }
    if(name=="Inflection"){
        expect(rotate&&bool(rotate->onClick),"rotation control");
        // The off-screen test doesn't run a platform event loop. Use the
        // button's synchronous action and check all eight positions.
        float h[8],t[8];
        for(int i=0;i<8;++i){h[i]=value("h"+String(i));t[i]=value("t"+String(i));}
        for(int turn=1;turn<=8;++turn){
            rotate->onClick();
            for(int i=0;i<8;++i){
                expect(std::abs(value("h"+String(i))-h[(i+8-turn)%8])<1.e-5,"height rotation");
                expect(std::abs(value("t"+String(i))-t[i])<1.e-5,"rotation preserves timing");
            }
        }
        pump();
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
            auto xy=Point<float>{24.f+840.f*(.023f+.954f*value("t"+id)),
                                 77.f+34.f+170.f*(.888f-.77f*value("h"+id))};
            auto dest=Point<float>{xy.x+840.f*.954f*.01f,77.f+34.f+170.f*(.888f-.77f*.5f)};
            auto ev=[&](bool drag){return MouseEvent(Desktop::getInstance().getMainMouseSource(),drag?dest:xy,
                ModifierKeys::leftButtonModifier,1,0,0,0,0,panel,panel,Time::getCurrentTime(),xy,Time::getCurrentTime(),1,drag);};
            panel->mouseDown(ev(false));panel->mouseDrag(ev(true));panel->mouseUp(ev(true));
            expect(std::abs(value("t"+id)-((i+.5)/8+.01))<.00005,"drag x");
            expect(std::abs(value("h"+id)-.5)<.00005,"drag y");
        }
        expect(gestures.opened==96&&gestures.closed==96,"16 drag gestures");
        expect(menu->getSelectedId()==0,"custom score");
        for(auto* r:p->getParameters())r->removeListener(&gestures);
        std::cout<<"PASS Inflection 8 height rotations, 4 presets, 8 dragged points, XY to host, 96 balanced parameter gestures"<<std::endl;
    }else if(name!="Strata"){
        if(name=="Frost"||name=="Resonance"){
            const String extraId=name=="Frost"?"study":"snap";
            const int count=name=="Frost"?36:4;
            expect(added&&added->getNumItems()==count,"extra selector");
            expect(added->getSelectedId()==1,"extra default");
            for(int i=1;i<=count;++i){
                added->setSelectedId(i,sendNotificationSync);
                expect(value(extraId)==i-1,"extra choice");
            }
            added->setSelectedId(1,sendNotificationSync);
            std::cout<<"PASS "<<name<<" "<<count<<" entries for "<<added->getTitle()<<std::endl;
        }
        const String id=name=="Frost"?"mode":"model";
        for(int i=1;i<=menu->getNumItems();++i){
            menu->setSelectedId(i,sendNotificationSync);
            expect(value(id)==i-1,"selected model");
        }
    }
    if(name=="Frost"){
        pump();
#if DAPRES_KIND == 4
        expect(dxVoice&&dxMenu&&!dxVoice->isVisible()&&!dxMenu->isVisible(),"DX controls gated");
        auto* unit=dynamic_cast<DapresProcessor*>(p.get());
        expect(unit!=nullptr,"Frost processor");
        const auto oldDensity=value("density");
        added->setSelectedId(32,sendNotificationSync);pump();
        expect(dxVoice->isVisible()&&dxMenu->isVisible()&&dxVoice->getNumItems()==32,"32 DX voices");
        const char* first[]={"SOLID BASS","E.PIANO 1","CLICK 124","BOIS MAT","E.PIANO 1"};
        for(int j=0;j<5;j++){
            added->setSelectedId(32+j,sendNotificationSync);pump();
            expect(dxVoice->getItemText(0)==String("01  ")+first[j],"factory DX labels");
        }
        added->setSelectedId(32,sendNotificationSync);pump();
        dxVoice->setSelectedId(32,sendNotificationSync);pump();
        expect(std::abs(value("density")-.984375f)<.00002f,"DX voice to Density");
        param("density")->setValueNotifyingHost(0.f);pump();
        expect(dxVoice->getSelectedId()==1,"Density to DX voice");
        auto banks=unit->getDX();
        for(int slot=0;slot<3;++slot){
            unsigned char data[4104]={240,67,0,9,32,0};
            data[2]=static_cast<unsigned char>(slot);
            data[124]='A'+slot;data[4102]=128-data[124];data[4103]=247;
            banks.slots[slot]=MemoryBlock(data,sizeof(data));
        }
        banks.selected=2;unit->applyDX(banks);pump();
        expect(dxVoice->getItemText(0)=="01  B"&&dxMenu->getButtonText()=="DX7 / User 2","named DX voice");
        MemoryBlock recalled;unit->getStateInformation(recalled);
        added->setSelectedId(35,sendNotificationSync);pump();
        expect(unit->getDX().selected==0&&unit->getDX().slots[1]==banks.slots[1],"DX Factory fallback and user slots retained");
        unit->setStateInformation(recalled.getData(),int(recalled.getSize()));pump();
        expect(unit->getDX().selected==2&&dxVoice->getItemText(0)=="01  B","DX state recall");
        added->setSelectedId(1,sendNotificationSync);pump();
        expect(!dxVoice->isVisible()&&!dxMenu->isVisible(),"DX selectors hidden");
        unit->applyDX({});param("density")->setValueNotifyingHost(oldDensity);pump();
        std::cout<<"PASS Frost DX7 32 voices, Density both ways, User labels, Factory after mode change, 3 bank recall"<<std::endl;
#endif
        expect(scanClock && verbVersion && scanClock->isVisible() && !verbVersion->isVisible(),"Original footer");
        expect(scanClock->getSelectedId()==1,"fresh Scan uses host");
        scanClock->setSelectedId(2,sendNotificationSync);
        added->setSelectedId(14,sendNotificationSync);pump();
        expect(!scanClock->isVisible() && verbVersion->isVisible() && verbVersion->getSelectedId()==2,"fresh 06 Oliverb");
        verbVersion->setSelectedId(2,sendNotificationSync);
        MemoryBlock prior;
        p->getStateInformation(prior);
        verbVersion->setSelectedId(1,sendNotificationSync);
        added->setSelectedId(1,sendNotificationSync);pump();
        scanClock->setSelectedId(1,sendNotificationSync);
        MemoryBlock modern;
        p->getStateInformation(modern);
        p->setStateInformation(prior.getData(),int(prior.getSize()));pump();
        expect(verbVersion->isVisible() && verbVersion->getSelectedId()==2,"recall Oliverb 03-04");
        added->setSelectedId(11,sendNotificationSync);pump();
        expect(!scanClock->isVisible() && !verbVersion->isVisible() && stretchVersion && stretchVersion->isVisible() && stretchVersion->getSelectedId()==2,"SP Stretch independent");
        added->setSelectedId(1,sendNotificationSync);pump();
        expect(scanClock->isVisible() && scanClock->getSelectedId()==2,"recall fixed 112");
        p->setStateInformation(modern.getData(),int(modern.getSize()));pump();
        expect(scanClock->isVisible() && scanClock->getSelectedId()==1,"recall host Scan");
        added->setSelectedId(14,sendNotificationSync);pump();
        expect(verbVersion->isVisible() && verbVersion->getSelectedId()==1,"recall Oliverb 05");
        added->setSelectedId(1,sendNotificationSync);pump();
        std::cout<<"PASS Frost Scan 112/Host, Oliverb 03-04/05, SP Stretch isolation and two saved states"<<std::endl;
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
    std::cout<<"PASS "<<name<<" editor, menu ("<<n<<"), "<<sliders<<" dials, output two-way, toggle, bypass, save-load, 75%, 100% and 200% paint"<<std::endl;
}
