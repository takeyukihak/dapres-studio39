// D’APRÈS / Imprint · GPL-3.0-or-later.
#include "Field.h"
#include "Canvas.h"
#include <cstdio>

namespace dapres {
namespace {
#include "Art.inc"
constexpr int stride=64, capacity=512, controls=stride*capacity;
constexpr auto blue=0xff0048bdu, yellow=0xfff5ed59u;
}
struct Field::Print {
    Meter& meter;
    const int id;
    std::array<float,controls+22> data{};
    std::array<std::atomic<float>*,20> params{};
    std::atomic<float>* model=nullptr;
    Canvas canvas;
    JSRuntime* runtime=nullptr;
    JSContext* context=nullptr;
    JSValue draw=JS_UNDEFINED;
    juce::Image sheet;
    int state=0, lastMode=-1;
    bool force=true;
    unsigned emptyFrames=0;
    Print(Meter& m,int number,juce::AudioProcessorValueTreeState& tree) : meter(m),id(number) {
        if(id==17)model=tree.getRawParameterValue("model");
        if(id==29){
            for(int i=0;i<8;i++){
                params[i]=tree.getRawParameterValue("h"+juce::String(i));
                params[i+8]=tree.getRawParameterValue("t"+juce::String(i));
            }
            params[16]=tree.getRawParameterValue("art");params[17]=tree.getRawParameterValue("tempo");
            params[18]=tree.getRawParameterValue("root");params[19]=tree.getRawParameterValue("span");
        }
        runtime=JS_NewRuntime();
        if(!runtime){state=-1;return;}
        JS_SetMaxStackSize(runtime,512*1024);
        context=JS_NewContext(runtime);
        if(!context){state=-1;return;}
        canvas.install(context);
        auto global=JS_GetGlobalObject(context);
        auto input=JS_NewArrayBuffer(context,reinterpret_cast<uint8_t*>(data.data()),data.size()*sizeof(float),nullptr,nullptr,0);
        JS_SetPropertyStr(context,global,"input",input);
        JS_SetPropertyStr(context,global,"kind",JS_NewInt32(context,id));
        auto r=JS_Eval(context,drawing,sizeof(drawing)-1,"Imprint",JS_EVAL_TYPE_GLOBAL);
        if(JS_IsException(r))failure();
        JS_FreeValue(context,r);
        draw=JS_GetPropertyStr(context,global,"expose");
        JS_FreeValue(context,global);
        if(!JS_IsFunction(context,draw)) state=-1;
        if(state>=0){
            // Ignore observations left unread when a previous editor closed.
            while(meter.pop(data.data())){}
            meter.active.store(true,std::memory_order_release);
        }
    }
    ~Print(){
        meter.active.store(false,std::memory_order_release);
        if(context){JS_FreeValue(context,draw);JS_FreeContext(context);}
        if(runtime)JS_FreeRuntime(runtime);
    }
    void failure(){
        state=-1;
        auto e=JS_GetException(context);
        auto stack=JS_GetPropertyStr(context,e,"stack");
        const char* what=JS_ToCString(context,e);
        const char* trace=JS_ToCString(context,stack);
        std::fprintf(stderr,"Imprint %02d: %s\n%s\n",id,what?what:"",trace?trace:"");
        JS_FreeCString(context,what);JS_FreeCString(context,trace);
        JS_FreeValue(context,stack);JS_FreeValue(context,e);
    }
    bool update(int w,int h){
        if(w<=0||h<=0||state<0)return false;
        int count=0;
        while(count<capacity){
            auto* q=data.data()+count*stride;
            if(!meter.pop(q,id==17?q+32:nullptr))break;
            ++count;
        }
        int mode=model?int(model->load()):0;
        if(mode!=lastMode){force=true;lastMode=mode;}
        if(id==29)for(int i=0;i<20;i++){
            if(!params[i])continue;
            float v=params[i]->load();
            if(v!=data[controls+i]){data[controls+i]=v;force=true;}
        }
        if(sheet.getWidth()!=w||sheet.getHeight()!=h){
            sheet=juce::Image(juce::Image::RGB,w,h,true);
            force=true;
        }
        if(count)emptyFrames=0;
        if(!force&&!count){
            if(state==1&&++emptyFrames==4){state=2;return true;}
            return false;
        }
        juce::Graphics g(sheet);
        const int px=id==29?0:10,py=id==29?0:4;
        if(force)g.fillAll(juce::Colour(blue));
        g.setOrigin(px,py);
        canvas.begin(g);
        JSValue args[]={JS_NewInt32(context,count),JS_NewInt32(context,w-2*px),JS_NewInt32(context,h-2*py),JS_NewInt32(context,mode),JS_NewBool(context,force)};
        JS_UpdateStackTop(runtime);
        auto r=JS_Call(context,draw,JS_UNDEFINED,5,args);
        canvas.end();
        for(auto v:args)JS_FreeValue(context,v);
        int32_t value=0;
        if(JS_IsException(r)||JS_ToInt32(context,&value,r)<0)failure();
        else state=value&3;
        JS_FreeValue(context,r);
        force=false;
        return value<4;
    }
};
Field::Field(Meter& m,int id,juce::AudioProcessorValueTreeState& tree):print(new Print(m,id,tree)){
    setComponentID("imprint");
    setName("Imprint");
    setInterceptsMouseClicks(false,false);
    setOpaque(true);
    startTimerHz(24);
}
Field::~Field(){stopTimer();}
void Field::resized(){refresh();}
void Field::timerCallback(){refresh();}
bool Field::refresh(){
    if(print->update(getWidth(),getHeight()))repaint();
    return status()>=0;
}
int Field::status()const{return print->state;}
void Field::paint(juce::Graphics& g){
    const int mode=status();
    const int w=getWidth(),h=getHeight();
    if(mode>=0&&print->sheet.isValid())g.drawImageAt(print->sheet,0,0);
    else g.fillAll(juce::Colour(blue));
    if(print->id==29&&mode==1){
        const float x=print->data[controls+20],y=print->data[controls+21];
        g.setColour(juce::Colour(0xfffe021eu));
        g.fillRect(x-1.f,float(h)*.09f,2.f,float(h)*.8f);
        g.fillEllipse(x-5,y-5,10,10);
    }
    if(mode==1||(print->id==29&&mode==0))return;
    if(mode==3)g.fillAll(juce::Colour(blue).withAlpha(.74f));
    const juce::String tag=mode==0?"Preview":mode==2?"Hold":mode==3?"Bypass":"Unavailable";
    const int tw=mode<0?98:72;
    g.setColour(juce::Colour(blue));g.fillRect((w-tw)/2,4,tw,20);
    g.setColour(juce::Colour(yellow));g.setFont(juce::FontOptions(12.f,juce::Font::bold));
    g.drawText(tag,0,4,w,20,juce::Justification::centred);
}
}
extern "C" bool dapresRefreshImprint(juce::Component* c){
    if(auto* p=dynamic_cast<dapres::Field*>(c))return p->refresh();
    return false;
}
extern "C" int dapresImprintState(juce::Component* c){
    if(auto* p=dynamic_cast<dapres::Field*>(c))return p->status();
    return -1;
}
