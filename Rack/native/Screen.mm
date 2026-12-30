// SPDX-License-Identifier: AGPL-3.0-only
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#include <dlfcn.h>
#include "Studio.h"
// Use a runtime class per image. AU and VST clients can load many bundles
// into one Objective-C runtime, each with an independent editor lifetime.
#include <objc/runtime.h>
namespace dr {
using namespace juce;
static int assetAnchor=0;
File resources(){
    Dl_info image{};
    if(dladdr(&assetAnchor,&image)&&image.dli_fname){
        auto file=File(String::fromUTF8(image.dli_fname)).getParentDirectory().getParentDirectory().getChildFile("Resources");
        if(file.getChildFile("studio").isDirectory())return file;
    }
    return File::getSpecialLocation(File::currentExecutableFile).getParentDirectory().getChildFile("Resources");
}
struct Screen::Impl {
    Screen& owner;
    NSViewComponent native;
    WKWebView* view=nil;
    id proxy=nil;
    bool running=false;
    static const void* key(){static char k;return &k;}
    static Impl* instance(id obj){return (Impl*)[objc_getAssociatedObject(obj,key()) pointerValue];}
    static void incoming(id obj,SEL,WKUserContentController*,WKScriptMessage* message) {
        if(auto* p=instance(obj)){
            if(!message.frameInfo.mainFrame||![message.body isKindOfClass:[NSString class]])return;
            NSString* str=(NSString*)message.body;
            if(str.length>4194304)return;
            if(p->owner.receive)p->owner.receive(String::fromUTF8(str.UTF8String));
        }
    }
    static void policy(id,SEL,WKWebView*,WKNavigationAction* action,void (^decision)(WKNavigationActionPolicy)){
        NSURL* url=action.request.URL;
        bool allowed=url.isFileURL&&action.targetFrame.mainFrame;
        decision(allowed?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
    }
    static void restart(id obj,SEL,WKWebView* view){if(instance(obj))[view reload];}
    static Class proxyClass(){
        // Reuse a single ABI-independent Objective-C forwarding object 
        // when a plug-in is unloaded and reloaded at a different address.
        static Class type=[]() -> Class {
            NSString* name=[@"DaprPanel_" stringByAppendingString:[NSUUID.UUID.UUIDString stringByReplacingOccurrencesOfString:@"-" withString:@""]];
            auto c=objc_allocateClassPair([NSObject class],name.UTF8String,0);
            class_addProtocol(c,@protocol(WKScriptMessageHandler));class_addProtocol(c,@protocol(WKNavigationDelegate));
            class_addMethod(c,@selector(userContentController:didReceiveScriptMessage:),(IMP)incoming,"v@:@@");
            class_addMethod(c,@selector(webView:decidePolicyForNavigationAction:decisionHandler:),(IMP)policy,"v@:@@@?");
            class_addMethod(c,@selector(webViewWebContentProcessDidTerminate:),(IMP)restart,"v@:@");
            objc_registerClassPair(c);
            return c;
        }();
        return type;
    }
    Impl(Screen& o,const char* name):owner(o){
        @autoreleasepool {
            auto base=resources();auto entry=base.getChildFile("studio").getChildFile(name);
            auto* root=[NSURL fileURLWithPath:[NSString stringWithUTF8String:base.getFullPathName().toRawUTF8()] isDirectory:YES];
            auto* url=[NSURL fileURLWithPath:[NSString stringWithUTF8String:entry.getFullPathName().toRawUTF8()]];
            auto* config=[[WKWebViewConfiguration alloc] init];
            config.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
            config.preferences.javaScriptCanOpenWindowsAutomatically=NO;
            auto* scripts=config.userContentController;
            proxy=[[proxyClass() alloc] init];
            objc_setAssociatedObject(proxy,key(),[NSValue valueWithPointer:this],OBJC_ASSOCIATION_RETAIN_NONATOMIC);
            [scripts addScriptMessageHandler:proxy name:@"studio"];
            WKUserScript* bridge=[[WKUserScript alloc] initWithSource:@"window.studioPost=function(text){window.webkit.messageHandlers.studio.postMessage(text)};" injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES];
            [scripts addUserScript:bridge];
            view=[[WKWebView alloc] initWithFrame:NSMakeRect(0,0,800,600) configuration:config];
            view.navigationDelegate=proxy;
            native.setView((__bridge void*)view);
            owner.addAndMakeVisible(native);
            [view loadFileURL:url allowingReadAccessToURL:root];
        }
    }
    void send(const char* call,const String& payload){
        @autoreleasepool {
            // Data is passed by argument rather than inserted into script text.
            NSString* script=[NSString stringWithFormat:@"if(typeof window.%s === 'function') window.%s(value)",call,call];
            NSString* text=[NSString stringWithUTF8String:payload.toRawUTF8()];
            [view callAsyncJavaScript:script arguments:@{@"value":text?:@""} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];
        }
    }
    ~Impl(){
        objc_setAssociatedObject(proxy,key(),nil,OBJC_ASSOCIATION_ASSIGN);
        view.navigationDelegate=nil;
        [view.configuration.userContentController removeScriptMessageHandlerForName:@"studio"];
        [view stopLoading];native.setView(nullptr);view=nil;proxy=nil;
    }
};
Screen::Screen(const char* path){impl=std::make_unique<Impl>(*this,path);}
Screen::~Screen(){receive={};impl.reset();}
void Screen::resized(){if(impl)impl->native.setBounds(getLocalBounds());}
void Screen::send(const char* method,const String& text){impl->send(method,text);}
}
