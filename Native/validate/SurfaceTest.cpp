// Build like StudioWrapperTests, including host/ in the include path.
// Optional argument: an existing directory for selected off-screen PNGs.
// This exercises the editor directly, without a DAW or window server.
#define DAPRES_PROBE 1
#undef DAPRES_KIND
static int productNumber;
#define DAPRES_KIND productNumber
#include "Plugin.cpp"
#include <iostream>
#include <stdexcept>
#include <thread>
#include <chrono>
#include <set>
using namespace juce;
namespace {
int programs=0,automatic=0,recalls=0,errors=0,snapshots=0,studies=0;
String where;
void expect(bool ok,String text){
 if(!ok){if(++errors<=45)std::cerr<<"FAIL "<<where<<" "<<text<<"\n";}
}
void refresh(){
 // StudioEditor's 24 Hz UI timer runs on the JUCE message thread.
 std::this_thread::sleep_for(std::chrono::milliseconds(50));
 Timer::callPendingTimersSynchronously();
}
bool near(double a,double b){return std::abs(a-b)<1.e-5;}
bool tempoFor(int n,int m){
 switch(n){
  case 1:return m==136;
  case 2:return m==91;
  case 5:return m!=4;
  case 7:return m<4||m>=30;
  case 8:return m>=2;
  case 9:return m==8;
  case 10:return m==6;
  case 11:return (m>=5&&m<=14)||m==33;
  case 12:return m==0||m==2||m>=5;
  case 13:return (m>=4&&m<=7)||(m>=14&&m<=17);
  case 14:return m==48;
  case 15:return m==8||m==10;
  case 16:return m<4||m==15;
  case 18:return m<4||m>=9;
  default:return n==22||n==25||n==28;
 }
}
int mainMask(int n,int m,bool raw){
 // The least significant bit is main0. Alternate engines replace the main
 // processor, except for Contact's input exchange before the effect.
 if(raw)return n==6?16:0;
 if(n==3&&m==4)return 18;
 if(n==8&&m==9)return 28;
 if(n==12)return m==1?17:m==2?16:m==4?31:23;
 if(n==20)return m==2?19:23;
 if(n==25)return 25;
 if(n==26)return 22;
 if(n==27)return 17;
 return 31;
}
struct Probe {
 int n;
 Unit unit;
 std::unique_ptr<AudioProcessorEditor> editor;
 ComboBox* menu=nullptr;
 std::vector<Slider*> sliders;
 std::vector<Label*> titles;
 String output;
 Probe(int kind,String directory):n(kind),output(directory){
  unit.setRateAndBufferSizeDetails(48000,127);unit.prepareToPlay(48000,127);
  if(unit.failed.load())throw std::runtime_error("engine creation");
  editor.reset(unit.createEditor());
  if(!editor)throw std::runtime_error("editor creation");
  for(auto* c:editor->getChildren()){
   if(auto* m=dynamic_cast<ComboBox*>(c))if(m->getName()=="Program")menu=m;
   if(auto* s=dynamic_cast<Slider*>(c))sliders.push_back(s);
   if(auto* t=dynamic_cast<Label*>(c))titles.push_back(t);
  }
  if(!menu||menu->getNumItems()!=int(spec.modes.size()))throw std::runtime_error("program menu count");
  const int count=8+spec.count+(n==1?11:n==14?6:0);
  if(int(sliders.size())!=count||titles.size()<sliders.size())throw std::runtime_error("control count");
  std::set<int> unique;
  for(int i=0;i<menu->getNumItems();i++){
   expect(menu->getItemId(i)==i+1&&unique.insert(menu->getItemId(i)).second,"menu ID "+String(i));
   expect(menu->getItemText(i)==String::fromUTF8(spec.modes[i].name),"menu label "+String(i));
  }
 }
 ~Probe(){editor.reset();unit.releaseResources();}
 void select(int mode){
  where=String(spec.title)+" #"+String(mode);
  menu->setSelectedId(mode+1,sendNotificationSync);refresh();
 }
 void set(const String& id,float value){
  auto* p=unit.state.getParameter(id);
  if(!p)throw std::runtime_error("missing parameter "+id.toStdString());
  p->setValueNotifyingHost(p->convertTo0to1(value));
 }
 void layout(){
  std::vector<Component*> seen;
  for(auto* c:editor->getChildren())if(c->isVisible()){
   const auto r=c->getBounds();
   expect(!r.isEmpty()&&editor->getLocalBounds().contains(r),"outside editor: "+c->getName()+" "+r.toString());
   for(auto* other:seen)expect(!r.intersects(other->getBounds()),"overlap "+r.toString()+" / "+other->getBounds().toString());
   seen.push_back(c);
  }
 }
 void knob(int slot,bool on,String name={}){
  auto* s=sliders.at(slot);auto* l=titles.at(slot);
  expect(s->isVisible()==on&&l->isVisible()==on,"visibility "+String(slot)+" "+name);
  if(on){
   expect(s->getName().isNotEmpty()&&l->getText()==s->getName(),"caption "+String(slot));
   if(name.isNotEmpty())expect(s->getName()==name,"name "+String(slot)+" expected "+name+" got "+s->getName());
  }
 }
 void checkAuto(int slot,double value,int bins,bool count){
  auto& s=*sliders.at(slot);
  const double at=s.getValue(),ratio=value/(bins?bins:1.);
  expect(at<0&&near(at,s.getMinimum())&&s.getTextFromValue(at)=="Auto","Auto text "+s.getName());
  expect(near(s.getValueFromText("Auto"),at)&&near(s.getDoubleClickReturnValue(),at),"Auto reset "+s.getName());
  expect(near(s.valueToProportionOfLength(at),ratio)&&near(s.proportionOfLengthToValue(ratio),ratio*s.getMaximum()),"Auto position "+s.getName());
  expect(near(s.proportionOfLengthToValue(0),0)&&near(s.proportionOfLengthToValue(1),s.getMaximum()),"manual slider endpoints");
  if(count)++automatic;
 }
 void checkMode(int m,bool carrier=false,bool count=false){
  const auto& patch=spec.modes[m];const auto& ext=patch.controls;
  const String title=String::fromUTF8(patch.name);
  const bool study=title.startsWith("Study / "),raw=!study&&!ext.empty();
  const auto route=describe(n,m);
  const auto group=study?String("Studies"):raw?title.upToFirstOccurrenceOf(" / ",false,false):String(spec.title);
  expect(route.raw==raw&&route.group&&String::fromUTF8(route.group)==group,"engine group "+group);
  expect(unit.program()==m&&menu->getSelectedId()==m+1&&menu->getText()==title,"menu selection");
  const int mask=mainMask(n,m,raw);
  for(int i=0;i<5;++i){
   expect(route.main[i]&&bool(*route.main[i])==bool(mask&(1<<i)),"panel map "+String(i));
   knob(i,mask&(1<<i),String::fromUTF8(route.main[i]));
  }
  const bool pitch=n==5?(m<4||(m>=5&&m<=13)):n==6?(m==23||(carrier&&(m==9||m==10||m==12||m==13||m==14||m==16))):n==12&&m>=7;
  const bool tempo=tempoFor(n,m),freeze=n==5&&(m<5||m>=13);
  knob(5,pitch,"Pitch (MIDI)");knob(6,tempo,"Tempo (BPM)");knob(7,true,"Output");
  std::set<std::string> buttons;
  for(auto*c:editor->getChildren())if(auto*b=dynamic_cast<ToggleButton*>(c))if(b->isVisible())buttons.insert(b->getButtonText().toStdString());
  expect(buttons.count("Bypass")&&bool(buttons.count("Freeze"))==freeze&&bool(buttons.count("Host tempo"))==tempo,"toggle visibility");
  const bool dub=n==1&&m>=233;
  for(int i=0;i<spec.count+(n==1?11:0);++i){
   const int j=i-(dub?spec.count:0);
   const bool visible=j>=0&&j<int(ext.size())&&!(n==5&&m>=5&&m<=12&&j>=3&&j<=6)&&!(n==11&&(m==34||m==35)&&j==12);
   if(!visible){knob(8+i,false);continue;}
   auto* name=route.label[j];
   knob(8+i,true,String::fromUTF8(name&&*name?name:ext[j]));
   if(carrier&&j==4)continue;
   const double value=unit.freshDuet()?route.current[j]:route.prior[j];
   checkAuto(8+i,value,route.limits[j],count);
   if(n==7&&(m==11||m==23)){
    const double original[]={.76,.17,.34,.72,.69,.1,.3,.42},pulse[]={.2,.5,.34,.72,.25,.31,.3,.42};
    const double correct=!unit.freshDuet()?original[j]:m==11?pulse[j]:j%4==3?0:original[j];
    expect(near(value,correct),"Duet Auto revision");
   }
  }
  if(n==14)for(int i=0;i<6;++i)knob(8+spec.count+i,m<6);
  layout();
  if(count){++programs;if(study)++studies;}
 }
 void snapshot(int m){
  Image im(Image::ARGB,editor->getWidth(),editor->getHeight(),true);
  Graphics g(im);editor->paintEntireComponent(g,true);
  expect(im.getPixelAt(4,4).getAlpha()==255,"header paint");
  if(output.isEmpty())return;
  const auto path=File(output).getChildFile(String(spec.title)+"-"+String(m)+".png");
  MemoryOutputStream stream;PNGImageFormat png;
  expect(png.writeImageToStream(im,stream)&&path.replaceWithData(stream.getData(),stream.getDataSize()),"PNG write");
  ++snapshots;
 }
 void recall(int m){
  MemoryBlock data;unit.getStateInformation(data);
  if(n==7){
   auto xml=AudioProcessor::getXmlFromBinary(data.getData(),int(data.getSize()));
   if(!xml)throw std::runtime_error("Duet XML");
   xml->removeAttribute("duetAuto");
   MemoryBlock old;AudioProcessor::copyXmlToBinary(*xml,old);
   unit.setStateInformation(old.getData(),int(old.getSize()));refresh();
   expect(!unit.freshDuet(),"legacy marker");checkMode(m);
  }
  set("level",.13f);
  if(!spec.modes[m].controls.empty())set(n==1&&m>=233?"dub0":"alt0",.61f);
  select(0);
  unit.setStateInformation(data.getData(),int(data.getSize()));refresh();
  where=String(spec.title)+" recall #"+String(m);
  expect(near(sliders[7]->getValue(),.8),"level recall");
  if(n==7)expect(unit.freshDuet(),"new marker");
  checkMode(m);++recalls;
 }
 void run(){
  for(int m=0;m<menu->getNumItems();++m){
   select(m);checkMode(m,false,true);
   if(m==spec.mode||(n==1&&(m==136||m==137||m==233))||(n==5&&m==5)||(n==7&&m==23)||(n==11&&m==34)||(n==12&&m==2))snapshot(m);
   if(n==6&&m>=8&&m<=16){set("alt4",.34f);refresh();checkMode(m,true);set("alt4",-.01f);refresh();checkMode(m);}
   if((n==1&&(m==136||m==137||m==240))||(n==7&&(m==11||m==23))||(n==14&&m==48)||(n==5&&m==15))recall(m);
  }
  std::cout<<spec.title<<" "<<spec.modes.size()<<" selections, cumulative errors "<<errors<<std::endl;
 }
};
}
int main(int argc,char**argv){
 try{
  ScopedJuceInitialiser_GUI gui;
  String directory;
  if(argc>1){
   auto folder=File::getCurrentWorkingDirectory().getChildFile(String::fromUTF8(argv[1]));
   if(!folder.isDirectory())throw std::runtime_error("expected PNG directory");
   directory=folder.getFullPathName();
  }
  int products=0;
  for(int n=1;n<=28;n++)if(n!=4&&n!=17){
   productNumber=n;spec=buildDef(n);where=spec.title;
   Probe probe(n,directory);probe.run();++products;
  }
  expect(products==26&&programs==674&&studies==27&&recalls==7,"coverage totals");
  std::cout<<(errors?"FAIL  ":"PASS  ")<<products<<" editors, "<<programs<<" selections, "<<studies<<" studies, "<<automatic
           <<" Auto positions, "<<recalls<<" recalls, "<<snapshots<<" snapshots, "<<errors<<" errors. JUCE off-screen only.\n";
  return errors?1:0;
 }catch(const std::exception& ex){std::cerr<<"FAIL "<<where<<" "<<ex.what()<<"\n";return 1;}
}
