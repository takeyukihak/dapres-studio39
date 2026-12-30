// Linux, JUCE 8.0.12, C++17. Use the same build definitions and target
// libraries as StudioWrapperTests, with host/ on the include path.
// Follow host/Verify.cpp to test separate product instances in one binary.
#define DAPRES_PROBE 1
#undef DAPRES_KIND
static int productNumber;
#define DAPRES_KIND productNumber
#include "Plugin.cpp"
#include <iostream>
#include <thread>
#include <chrono>
#include <stdexcept>
#include <set>
using namespace juce;
static void check(bool ok,const String& text){if(!ok)throw std::runtime_error(text.toStdString());}
static void pump(){std::this_thread::sleep_for(std::chrono::milliseconds(72));Timer::callPendingTimersSynchronously();}
struct Test {
 Unit p;
 std::unique_ptr<AudioProcessorEditor> editor;
 ComboBox* menu=nullptr;
 Test(){
  p.setRateAndBufferSizeDetails(48000,127);p.prepareToPlay(48000,127);
  check(!p.failed, "engine creation");
  editor.reset(p.createEditor()); check(editor!=nullptr,"editor creation");
  pump();
  for(auto*c:editor->getChildren())if(auto*m=dynamic_cast<ComboBox*>(c))if(m->getName()=="Program")menu=m;
  check(menu!=nullptr,"menu not found");
  check(menu->getNumItems()==int(spec.modes.size()),"menu count");
  for(int i=0;i<menu->getNumItems();++i) {
   check(menu->getItemText(i)==String::fromUTF8(spec.modes[i].name)&&menu->getItemId(i)==i+1,"label/index");
  }
 }
 ~Test(){editor.reset();p.releaseResources();}
 float readParam(const String& id){auto*x=p.state.getRawParameterValue(id);check(x!=nullptr,"parameter "+id);return x->load();}
 void setParam(const String& id,float v){auto*x=p.state.getParameter(id);check(x!=nullptr,"parameter "+id);x->setValueNotifyingHost(x->convertTo0to1(v));}
 Slider* visibleSlider(const String& label){
  Slider* result=nullptr;
  for(auto*c:editor->getChildren())if(auto*s=dynamic_cast<Slider*>(c))if(s->isVisible()&&s->getName()==label){
   check(result==nullptr,"duplicate slider "+label); result=s;
  }
  return result;
 }
 void pick(int id){
  menu->setSelectedId(id,sendNotificationSync);pump();
  check(menu->getSelectedId()==id && p.program()==id-1, "selector mapping ID "+String(id));
  check(menu->getText()==String::fromUTF8(spec.modes[id-1].name),"selected title");
  const int mode=id-1;
  const bool study=(productNumber==1&&mode==136)||(productNumber==14&&mode==48);
  const bool base=mode<(productNumber==1?24:6);
  const bool mpe=productNumber==14&&base;
  const auto& labels=spec.modes[mode].controls;
  std::set<std::string> names;
  int sliders=0;
  for(auto*c:editor->getChildren())if(auto*s=dynamic_cast<Slider*>(c))if(s->isVisible()){
   ++sliders;
   const auto name=s->getName();
   check(name.isNotEmpty()&&names.insert(name.toStdString()).second,"duplicate or missing name "+name);
   check(editor->getLocalBounds().contains(s->getBounds())&&!s->getBounds().isEmpty(),"slider bounds "+name);
  }
  const int expected=1+((base||study)?5:0)+(study?1:0)+int(labels.size())+(mpe?6:0);
  check(sliders==expected,"visible slider count ID "+String(id)+" expected "+String(expected)+" got "+String(sliders));
  check(!visibleSlider("Base note")&&visibleSlider("Output"),"instrument note/output ID "+String(id));
  const auto* tempo=visibleSlider("Tempo (BPM)");
  check((tempo!=nullptr)==study,"tempo visibility ID "+String(id));
  if(tempo)check(tempo->getMinimum()==30.&&tempo->getMaximum()==280.,"tempo range");
  if(base||study)for(auto name:spec.labels)check(visibleSlider(String::fromUTF8(name))!=nullptr,"main "+String::fromUTF8(name));
  for(auto label:labels)check(visibleSlider(String::fromUTF8(label))!=nullptr,"control "+String::fromUTF8(label));
  Image im(Image::ARGB,editor->getWidth(),editor->getHeight(),true);
  Graphics g(im);editor->paintEntireComponent(g,true);check(im.getPixelAt(4,4).getAlpha()>0,"editor paint");
 }
 void sweep(const String& slider,const String& id,int top){
  auto*s=visibleSlider(slider);check(s!=nullptr,"missing slider "+slider);
  check(s->getMinimum()==-1 && s->getMaximum()==top && s->getInterval()==1,"range "+id);
  check(s->getTextFromValue(s->getValue())=="Auto","default "+id);
  for(int i=0;i<=top;i++){
   s->setValue(i,sendNotificationSync);
   check(readParam(id)==float(i),"integer parameter "+id);
   check(s->getTextFromValue(s->getValue())==String(i),"display "+id);
   check(s->getValueFromText(String(i))==double(i),"text entry "+id);
  }
  check(s->getDoubleClickReturnValue()==-1 && s->getValueFromText("Auto")==-1,"Auto reset "+id);
  s->setValue(-1,sendNotificationSync);
  check(s->getTextFromValue(s->getValue())=="Auto"&&readParam(id)==-1.f,"Auto display "+id);
  s->setValue(top,sendNotificationSync);
 }
 MemoryBlock save(){MemoryBlock b;p.getStateInformation(b);return b;}
 MemoryBlock without(const String& prefix){
  auto tree=p.state.copyState();
  for(int i=tree.getNumChildren();i-->0;)if(tree.getChild(i)["id"].toString().startsWith(prefix))tree.removeChild(i,nullptr);
  MemoryBlock b;AudioProcessor::copyXmlToBinary(*tree.createXml(),b);return b;
 }
 void restore(const MemoryBlock& b){p.setStateInformation(b.getData(),int(b.getSize()));pump();}
};
static void facet(){
 productNumber=1;spec=buildDef(1);Test t;
 check(t.menu->getNumItems()==241,"Facet count");
 std::set<std::string> names;
 for(int i=137;i<241;i++)names.insert(t.menu->getItemText(i).toStdString());
 check(names.size()==104,"unique new labels");
 t.pick(1);t.pick(24);t.pick(25);t.pick(41);
 t.pick(137);check(t.readParam("mode")==136.f,"legacy mode index");
 t.pick(138);check(t.readParam("padProgram")==1.f,"first pad");
 t.sweep("Pattern","alt13",255);
 auto padState=t.save(), legacy=t.without("dub");
 t.pick(233);check(t.readParam("padProgram")==96.f,"last pad");
 std::cout<<"PASS  Facet 241 labels/IDs, 104 unique additions. Menu IDs 137, 138, 233 mapped to DSP indices 136, 137, 232.\n";
 std::cout<<"PASS  Padbangers Pattern display, input, parameter values 0..255 and Auto.\n";
 for(int id=234;id<=241;id++){
  t.pick(id);check(t.readParam("dubProgram")==float(id-233)&&t.readParam("padProgram")==0.f,"DUB selection");
 }
 for(int i=0;i<5;i++) {
  auto* slider=t.visibleSlider(String::fromUTF8(spec.modes.back().controls[i]));
  check(slider&&slider->getTextFromValue(slider->getValue())=="Auto","DUB continuous default");
  slider->setValue(.36,sendNotificationSync);
  check(std::abs(t.readParam("dub"+String(i))-.36f)<1.e-5f,"DUB continuous value");
 }
 int limits[]={15,15,7,4,1,100};
 for(int i=5;i<11;++i)t.sweep(String::fromUTF8(spec.modes.back().controls[i]),"dub"+String(i),limits[i-5]);
 check(t.readParam("alt13")==255.f,"DUB overwrote Padbangers");
 auto dubState=t.save();
 t.setParam("padProgram",42);pump();check(t.p.program()==240,"DUB priority");
 t.pick(137);check(t.readParam("dubProgram")==0.f&&t.readParam("padProgram")==0.f,"legacy return");
 t.restore(padState);check(t.menu->getSelectedId()==138&&t.readParam("alt13")==255.f,"Padbangers recall");
 t.restore(dubState);check(t.menu->getSelectedId()==241&&t.visibleSlider("Pattern")->getValue()==100.,"DUB recall");
 t.restore(legacy);check(t.menu->getSelectedId()==138&&t.readParam("dubProgram")==0,"legacy recall");
 for(int i=0;i<11;++i)check(std::abs(t.readParam("dub"+String(i))-(i<5?-.01f:-1.f))<1.e-6,"new parameter reset");
 std::cout<<"PASS  All 8 DUB menu IDs 234..241, DSP indices 233..240. 11 controls, full integer ranges (Pattern 0..100 and Auto).\n";
 std::cout<<"PASS  DUB automation priority, return to legacy, independent Padbangers and DUB state recall, missing DUB fields defaulted on simulated legacy load.\n";
}
static void accord(){
 productNumber=14;spec=buildDef(14);Test t;
 const char* ids[]={"mpe","mpeBR","mpeMB","mpeHR","mpeNP","mpePO"};
 const char* labels[]={"MPE 1M","Member bend","Master bend","Release hold","Note priority","Glide ms"};
 int def[]={0,48,2,0,0,0}, test[]={1,12,7,3,2,151};
 auto legacy=t.without("mpe");
 for(int i=1;i<=6;i++){t.pick(i);for(auto label:labels)check(t.visibleSlider(label)!=nullptr,"MPE visible");}
 for(int i=0;i<6;++i){
  auto* s=t.visibleSlider(labels[i]);check(s->getValue()==def[i],"MPE default");
  s->setValue(test[i],sendNotificationSync);check(t.readParam(ids[i])==test[i],"MPE control");
 }
 auto saved=t.save();t.pick(7);
 for(auto label:labels)check(!t.visibleSlider(label),"MPE hidden");
 t.pick(49);
 for(auto label:labels)check(!t.visibleSlider(label),"MPE hidden in study");
 t.restore(legacy);for(int i=0;i<6;i++)check(t.readParam(ids[i])==def[i],"MPE legacy reset");
 t.restore(saved);check(t.menu->getSelectedId()==6,"MPE restored menu");
 for(int i=0;i<6;i++)check(t.visibleSlider(labels[i])&&t.visibleSlider(labels[i])->getValue()==test[i],"MPE restored controls");
 std::cout<<"PASS  Accord MPE 6 controls visible on modes 0..5, hidden on mode 6. Parameter changes, save/restore and defaults on simulated legacy load.\n";
}
int main(){
 try{ScopedJuceInitialiser_GUI gui;std::cout<<"Linux x86_64, JUCE off-screen editor rendering, direct processor test. No DAW or Apple runtime.\n";facet();accord();return 0;}
 catch(const std::exception& e){std::cerr<<"FAIL  "<<e.what()<<"\n";return 1;}
}
