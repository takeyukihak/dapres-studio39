// SPDX-License-Identifier: AGPL-3.0-only
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#include "Studio.h"
#include "Boundary.h"
#include <iostream>
#include <stdexcept>

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter();

static bool waitFor(std::function<bool()> test,double seconds=9){
    const auto end=juce::Time::getMillisecondCounterHiRes()+seconds*1000;
    while(juce::Time::getMillisecondCounterHiRes()<end){
        [[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.04]];
        if(test())return true;
    }
    return false;
}
static WKWebView* web(juce::Component& c){
    if(auto* native=dynamic_cast<juce::NSViewComponent*>(&c)){
        NSView* v=(__bridge NSView*)native->getView();
        if([v isKindOfClass:[WKWebView class]])return (WKWebView*)v;
    }
    for(int i=0;i<c.getNumChildComponents();i++)
        if(auto* found=web(*c.getChildComponent(i)))return found;
    return nil;
}
static void press(juce::AudioProcessorEditor& editor,const char* caption){
    for(int i=0;i<editor.getNumChildComponents();i++)
        if(auto* button=dynamic_cast<juce::TextButton*>(editor.getChildComponent(i)))
            if(button->getButtonText()==caption){button->onClick();return;}
    throw std::runtime_error("Missing editor switch");
}
static bool js(WKWebView* v,NSString* code){
    auto complete=std::make_shared<int>(0);
    [v evaluateJavaScript:code completionHandler:^(id result,NSError* error){
        if(error)NSLog(@"%@",error);
        *complete=(!error&&[result isKindOfClass:[NSNumber class]]&&[result boolValue])?1:-1;
    }];
    return waitFor([&](){return *complete!=0;},2)&&*complete==1;
}
static void check(bool yes,const char* detail){if(!yes)throw std::runtime_error(detail);}
static int test(){
    juce::ScopedJuceInitialiser_GUI gui;
    auto unit=std::unique_ptr<juce::AudioProcessor>(createPluginFilter());
    const bool rack=unit->getName()=="Studio Rack";
    std::cout<<"Opening "<<unit->getName()<<std::endl;
    unit->setRateAndBufferSizeDetails(48000.,256);
    unit->prepareToPlay(48000.,256);
    auto editor=std::unique_ptr<juce::AudioProcessorEditor>(unit->createEditorIfNeeded());
    check(editor!=nullptr,"No editor");
    editor->addToDesktop(juce::ComponentPeer::windowIsTemporary);
    editor->setVisible(true);
    if(!rack)press(*editor,"Hardware");
    auto* view=web(*editor);
    check(view!=nil,"No WebKit surface");
    auto ready=rack?@"document.querySelectorAll('[data-rack-node]').length>0":@"document.querySelectorAll('[data-param]').length>0";
    check(waitFor([&](){return !view.loading&&js(view,ready);}),"No populated editor");
    if(rack){
        check(js(view,@"document.getElementById('imprint').click(); !!document.querySelector('.ink canvas')"),"No Imprint canvas");
        auto recall=[&](const char* mode){
            juce::MemoryBlock buffer;
            unit->getStateInformation(buffer);
            auto data=juce::JSON::parse(juce::String::fromUTF8((const char*)buffer.getData(),(int)buffer.getSize()));
            return data["view"].toString()==mode;
        };
        check(waitFor([&](){return recall("imprint");}),"Imprint recall");
        check(js(view,@"document.getElementById('hardware').click(); !document.querySelector('.ink canvas')"),"No hardware view");
        check(waitFor([&](){return recall("hardware");}),"Hardware recall");
    }else{
        juce::RangedAudioParameter* level=nullptr;
        for(auto* p:unit->getParameters())if(auto* r=dynamic_cast<juce::RangedAudioParameter*>(p))if(r->paramID=="level")level=r;
        check(level!=nullptr,"No level parameter");
        auto before=level->getValue();
        check(js(view,@"(()=>{const e=document.getElementById('param-level');if(!e)return false;e.value=e.min;e.dispatchEvent(new Event('input'));return true})()"),"No output slider");
        check(waitFor([&](){return level->getValue()!=before;}),"Hardware to processor");
        level->setValueNotifyingHost(before);
        check(waitFor([&](){return js(view,@"(()=>{const e=document.getElementById('param-level');return +e.value>+e.min})()");}),"Processor to hardware");
        press(*editor,"Imprint");
        press(*editor,"Hardware");
        check(js(view,ready),"Second open");
    }
    check(waitFor([&](){return js(view,@"(()=>{if(!window.panelImages)window.panelImages=Array.from(document.querySelectorAll('[style*=svg]')).map(e=>e.style.backgroundImage.split(String.fromCharCode(34))[1]).filter(Boolean).map(u=>{const i=new Image();i.src=u;return i});return window.panelImages.every(i=>i.complete&&i.naturalWidth>0)})()");}),"Missing face artwork");
    editor->setVisible(false);editor->removeFromDesktop();
    unit->editorBeingDeleted(editor.get());editor.reset();
    unit->releaseResources();
    if(rack){
        checkBoundary(*unit);
        for(int commands:{0,1,2})for(bool restart:{false,true}){
            std::unique_ptr<juce::AudioProcessor> probe(createPluginFilter());
            checkIdleRestore(*probe,restart,commands);
        }
    }
    std::cout<<"OK native editor "<<unit->getName()<<std::endl;
    return 0;
}
int main(){
    @autoreleasepool{
        [NSApplication sharedApplication];
        try{return test();}catch(const std::exception& e){std::cerr<<"FAIL "<<e.what()<<std::endl;return 1;}
    }
}
