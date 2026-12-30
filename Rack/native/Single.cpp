// SPDX-License-Identifier: AGPL-3.0-only
#include "Studio.h"
#include <set>
namespace dr {
using namespace juce;
namespace {
class DualEditor final:public AudioProcessorEditor,private Timer {
    std::unique_ptr<AudioProcessorEditor> front;
    std::unique_ptr<Screen> panel;
    TextButton a{"Imprint"},b{"Hardware"};
    std::atomic<float>& signal;
    int kind;
    bool fresh=false,ready=false,setting=false;
    std::vector<RangedAudioParameter*> controls;
    std::set<RangedAudioParameter*> gestures;
    String last;
    static constexpr int bar=34;
    void finish(){for(auto* p:gestures)p->endChangeGesture();gestures.clear();}
    void send(bool first){
        if(!ready||!panel||!panel->isVisible())return;
        auto* object=new DynamicObject();var data(object);
        Array<var> params,values,texts;
        if(first){object->setProperty("kind",kind);object->setProperty("freshDuet",fresh);}
        for(auto* p:controls){
            float v=p->getValue();
            auto value=p->convertFrom0to1(v);
            auto text=p->getText(v,96);
            if(first){
                auto* o=new DynamicObject();var entry(o);
                auto r=p->getNormalisableRange();
                o->setProperty("id",p->paramID);o->setProperty("name",p->getName(100));
                o->setProperty("value",value);o->setProperty("min",r.start);o->setProperty("max",r.end);
                o->setProperty("step",r.interval);o->setProperty("text",text);
                o->setProperty("initial",p->convertFrom0to1(p->getDefaultValue()));
                Array<var> choices;
                if(auto* c=dynamic_cast<AudioParameterChoice*>(p))for(auto& s:c->choices)choices.add(s);
                if(dynamic_cast<AudioParameterBool*>(p)){choices.add("Off");choices.add("On");}
                o->setProperty("choices",choices);params.add(entry);
            }else{values.add(value);texts.add(text);}
        }
        object->setProperty("activity",int(std::clamp(std::abs(signal.load()),0.f,1.f)*255.f)/255.);
        if(first)object->setProperty("params",params);
        else {object->setProperty("values",values);object->setProperty("texts",texts);}
        auto msg=JSON::toString(data,true,8);
        if(first||msg!=last){panel->send(first?"studioRestore":"studioFrame",msg);last=msg;}
    }
    void input(const String& message){
        if(message=="ready"){finish();ready=true;send(true);return;}
        if(!ready||!b.getToggleState()||message.length()>4096)return;
        const auto m=JSON::parse(message);
        auto id=m["id"].toString(),g=m["gesture"].toString();
        for(auto* p:controls)if(p->paramID==id){
            // A local move changes the WebKit control immediately. A host
            // restore can return it to the old value before the next poll.
            // Invalidate the sent frame even when the numbers compare equal.
            last.clear();
            if(!gestures.count(p)){p->beginChangeGesture();gestures.insert(p);}
            auto v=m["value"];
            if(v.isInt()||v.isInt64()||v.isDouble()||v.isBool()){
                float x=float(v);
                if(std::isfinite(x)){
                    float n=p->convertTo0to1(p->getNormalisableRange().snapToLegalValue(x));
                    if(p->getValue()!=n)p->setValueNotifyingHost(n);
                }
            }
            if(g!="begin"&&g!="change"){p->endChangeGesture();gestures.erase(p);}
            return;
        }
    }
    void showHardware(bool hw){
        finish();
        if(hw&&!panel){
            panel=std::make_unique<Screen>("single.html");
            panel->receive=[this](const String& s){input(s);};addChildComponent(*panel);
        }
        if(panel)panel->setVisible(hw);
        a.setToggleState(!hw,dontSendNotification);b.setToggleState(hw,dontSendNotification);
        front->setVisible(!hw);resized();if(hw)send(true);
    }
    void timerCallback()override{if(ready&&b.getToggleState())send(false);}
public:
    DualEditor(AudioProcessor& p,AudioProcessorEditor* f,int k,std::atomic<float>& sig,bool d):
       AudioProcessorEditor(p),front(f),signal(sig),kind(k),fresh(d){
        for(auto* v:p.getParameters())if(auto* r=dynamic_cast<RangedAudioParameter*>(v))controls.push_back(r);
        addAndMakeVisible(*front);
        for(auto* button:{&a,&b}){
            addAndMakeVisible(*button);
            button->setColour(TextButton::buttonColourId,Colour(0xff0048bd));
            button->setColour(TextButton::buttonOnColourId,Colour(0xfff5ed59));
            button->setColour(TextButton::textColourOnId,Colour(0xff141414));
            button->setColour(TextButton::textColourOffId,Colours::white);
            button->setConnectedEdges(Button::ConnectedOnLeft|Button::ConnectedOnRight|Button::ConnectedOnTop|Button::ConnectedOnBottom);
        }
        a.onClick=[this]{showHardware(false);};b.onClick=[this]{showHardware(true);};
        setResizable(true,true);setResizeLimits(660,494,2240,1800);
        setSize(jmax(800,f->getWidth()),jmax(600,f->getHeight()+bar));showHardware(false);startTimerHz(24);
    }
    ~DualEditor()override{stopTimer();finish();if(panel)panel->receive={};}
    void childBoundsChanged(Component* child)override{
        if(front&&child==front.get()&&!setting){resized();}
    }
    void resized()override{
        if(setting)return;ScopedValueSetter<bool> guard(setting,true);
        auto bounds=getLocalBounds();auto tools=bounds.removeFromTop(bar);
        b.setBounds(tools.removeFromRight(122));a.setBounds(tools.removeFromRight(102));
        if(panel)panel->setBounds(bounds);
        if(front){
            if(kind==4||kind==17||kind==29)front->setBounds(bounds);
            else{
                auto w=(float)jmax(1,front->getWidth()),h=(float)jmax(1,front->getHeight());
                auto zoom=jmin(bounds.getWidth()/w,bounds.getHeight()/h);
                front->setTransform(AffineTransform::scale(zoom).translated((getWidth()-w*zoom)*.5f,bar+(bounds.getHeight()-h*zoom)*.5f));
            }
        }
    }
    void paint(Graphics& g)override{
        g.fillAll(Colour(0xffe1e1e1));g.setColour(Colour(0xff0048bd));g.fillRect(0,0,getWidth(),bar);
        g.setColour(Colours::white);g.setFont(FontOptions(14.f,Font::bold));
        g.drawText("Studio    /    "+String(kind).paddedLeft('0',2),18,0,getWidth()-255,bar,Justification::centredLeft);
    }
};
}
AudioProcessorEditor* single(AudioProcessor& p,AudioProcessorEditor* f,int k,std::atomic<float>& signal,bool fresh){
    return new DualEditor(p,f,k,signal,fresh);
}
}
