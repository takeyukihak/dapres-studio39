#include "Glyphs.h"
struct Surface {
 const char* group;
 bool raw,tempo,note,freeze;
 const char* main[5];
 const char* label[21];
 double prior[21],current[21];
 int limits[21];
};
static Surface describe(int kind,int index){
 switch(kind){
 #include "PanelData.inc"
 }
 return {};
}
// The host uses a negative sentinel. On the panel the handle should start
// where the sound actually is, even before the player's first movement.
class AudibleSlider final:public Slider {
 public:
 double inherited=-1;
 int divisions=0;
 double effective(double v)const{
  if(v<0&&inherited>=0)return inherited;
  if(divisions&&v>=0)return std::round(double(float(v))*divisions)/divisions;
  return v;
 }
 double valueToProportionOfLength(double v)override{
  return inherited>=0?jlimit(0.,1.,effective(v)/getMaximum()):Slider::valueToProportionOfLength(v);
 }
 double proportionOfLengthToValue(double p)override{
  return inherited>=0?jlimit(0.,1.,p)*getMaximum():Slider::proportionOfLengthToValue(p);
 }
 void mouseWheelMove(const MouseEvent& e,const MouseWheelDetails& w)override{
  if(inherited>=0&&getValue()<0&&(w.deltaY||w.deltaX)){
   double d=w.deltaY!=0?w.deltaY:-w.deltaX;
   const auto step=divisions?1./divisions:jmax(.01,getInterval());
   setValue(jlimit(0.,getMaximum(),inherited+((d>0)!=w.isReversed?step:-step)),sendNotificationSync);
  }else Slider::mouseWheelMove(e,w);
 }
};
class StudioEditor final:public AudioProcessorEditor, private Timer {
 Unit& u;
 dapres::Field imprint{u.meter,DAPRES_KIND,u.state};
 int printHeight=182;
 Colour black{0xff141414},yellow{0xfff5ed59},blue{0xff0048bd},paper{0xffe1e1e1};
 ComboBox program;
 std::unique_ptr<Params::ComboBoxAttachment> modeAttach;
 std::array<Label,40> captions;
 std::array<AudibleSlider,40> values;
 std::array<std::unique_ptr<Params::SliderAttachment>,40> links;
 ToggleButton sync,freeze,bypass;
 std::unique_ptr<Params::ButtonAttachment> syncLink,freezeLink,bypassLink;
 static constexpr int dubSlot=8+21;
 int shown=-1,mainCount=0,extras=0,bottom=0,division=0;
 Surface route{};
 int place[40]{};
 bool duetNew=false,carrier=false;
 float tempoDisplay=-1;
 Label actualTempo;
 void menuItems(){
  const int n=int(spec.modes.size());
  auto label=[](int i){return String::fromUTF8(spec.modes[i].name);};
  auto name=[](int i){
   String group=String::fromUTF8(describe(DAPRES_KIND,i).group);
   if(hasPad()&&i>=legacyFacet&&i<dubFirst){
    const char* bank[]={"Original","Alt","Techno"};
    group+="  /  "+String(bank[(i-legacyFacet)/32]);
   }
   return group;
  };
  for(int i=0;i<n;){
   int end=i+1;
   while(end<n&&name(end)==name(i))++end;
   if(n<=16||end==i+1){
    for(;i<end;++i)program.addItem(label(i),i+1);
   }else{
    const String title=name(i);
    PopupMenu group;
    while(i<end){
     PopupMenu section;const int begin=i,stop=jmin(end,i+24);
     for(;i<stop;++i)section.addItem(i+1,label(i));
     if(begin==0&&end<=24)group=section;
     else if(i==end&&group.getNumItems()==0)group=section;
     else group.addSubMenu(label(begin).fromLastOccurrenceOf(" / ",false,false)
                      + String::fromUTF8("   …   ")+label(stop-1).fromLastOccurrenceOf(" / ",false,false),section);
    }
    program.getRootMenu()->addSubMenu(title,group);
   }
  }
 }
 void control(int i,String id,String title){
  auto& s=values[i];auto& l=captions[i];
  l.setText(title,dontSendNotification);l.setColour(Label::textColourId,black);
  s.setName(title);s.setSliderStyle(Slider::LinearHorizontal);
  s.setTextBoxStyle(Slider::TextBoxRight,false,58,22);
  s.setColour(Slider::textBoxTextColourId,black);s.setColour(Slider::textBoxOutlineColourId,Colours::transparentBlack);
  s.setColour(Slider::trackColourId,i>=8?blue:black);s.setColour(Slider::backgroundColourId,Colour(0xffb8bab6));
  s.setColour(Slider::thumbColourId,i>=8?blue:Colour(0xfffe021e));
  links[i]=std::make_unique<Params::SliderAttachment>(u.state,id,s);
  s.setNumDecimalPlacesToDisplay(i==5||i==6?0:2);
  if(i<8){
   s.textFromValueFunction=[i](double v){return String(v,i==5?0:i==6?1:3);};
   s.updateText();
  }
  if(i>=8&&!(DAPRES_KIND==14&&i>=16)){
   const int limit=i>=dubSlot?dubLimit(i-dubSlot):padLimit(i-8);
   s.textFromValueFunction=[limit](double v){return v<0?String("Auto"):(limit?String(roundToInt(v)):String(v,2));};
   s.setDoubleClickReturnValue(true,limit?-1.:-.01);
   if(limit){
    s.setNumDecimalPlacesToDisplay(0);
    s.valueFromTextFunction=[](const String& t){return t.trim().equalsIgnoreCase("Auto")?-1.:t.getDoubleValue();};
   }
   s.updateText();
  }
  addAndMakeVisible(l);addAndMakeVisible(s);
 }
 void toggle(ToggleButton& b,const String& id,const String& name,std::unique_ptr<Params::ButtonAttachment>& link){
  b.setButtonText(name);b.setColour(ToggleButton::tickDisabledColourId,black.withAlpha(.68f));b.setColour(ToggleButton::textColourId,black);b.setColour(ToggleButton::tickColourId,blue);
  link=std::make_unique<Params::ButtonAttachment>(u.state,id,b);addAndMakeVisible(b);
 }
 void timerCallback()override{
  const int ix=u.program();
  const bool activeCarrier=DAPRES_KIND==6&&values[12].getValue()>=1./6.;
  if(shown!=ix||duetNew!=u.freshDuet()||carrier!=activeCarrier){
   shown=ix;duetNew=u.freshDuet();carrier=activeCarrier;
   if(hasPad())program.setSelectedId(shown+1,dontSendNotification);
   route=describe(DAPRES_KIND,shown);
   if(DAPRES_KIND==6&&shown!=23&&!carrier)route.note=false;
   for(int j=0;j<40;j++){values[j].setVisible(false);captions[j].setVisible(false);}
   auto show=[this](int slot,String label){
    captions[slot].setVisible(true);values[slot].setVisible(true);
    captions[slot].setText(label,dontSendNotification);values[slot].setName(label);
   };
   mainCount=extras=0;
   for(int j=0;j<5;j++)if(*route.main[j]){
    show(j,String::fromUTF8(route.main[j]));place[mainCount++]=j;
   }
   if(route.note){show(5,"Pitch (MIDI)");place[mainCount++]=5;}
   const auto& ext=spec.modes[shown].controls;
   const bool dub=hasPad()&&shown>=dubFirst;
   for(int j=0;j<int(ext.size());j++){
    if(route.label[j]&&String(route.label[j])=="-")continue;
    const int slot=(dub?dubSlot:8)+j;
    show(slot,String::fromUTF8(route.label[j]&&*route.label[j]?route.label[j]:ext[j]));
    auto& v=values[slot];const int bins=route.limits[j];
    v.inherited=(duetNew?route.current[j]:route.prior[j])*v.getMaximum()/(bins?bins:1.);
    v.divisions=bins&&v.getMaximum()==1.?bins:0;
    if(v.getMaximum()==1.&&v.getMinimum()>-.5){
     v.textFromValueFunction=[bins](double n){return n<0?String("Auto"):bins?String(roundToInt(double(float(n))*bins)):String(n,2);};
     v.valueFromTextFunction=[bins](const String& t){return t.trim().equalsIgnoreCase("Auto")?-.01:t.getDoubleValue()/(bins?bins:1.);};
    }
    v.updateText();v.repaint();
    place[mainCount+extras++]=slot;
   }
   if(DAPRES_KIND==14&&shown<6)for(int j=16;j<22;j++){values[j].setVisible(true);captions[j].setVisible(true);place[mainCount+extras++]=j;}
   if(route.tempo)show(6,"Tempo (BPM)");
   sync.setVisible(route.tempo);freeze.setVisible(route.freeze);show(7,"Output");
   printHeight=extras>10?140:182;
   division=139+printHeight+((mainCount+1)/2)*38;
   bottom=division+(extras?41+((extras+1)/2)*36:0);
   tempoDisplay=-1;
   setSize(800,bottom+103);resized();repaint();
  }
  const float now=route.tempo?u.hostTempo.load():0;
  if(tempoDisplay!=now){
   tempoDisplay=now;
   actualTempo.setVisible(now>0);values[6].setVisible(route.tempo&&now<=0);
   if(now>0)actualTempo.setText(String(now,1),dontSendNotification);
  }
  repaint(722,10,56,48);
 }
 public:
 explicit StudioEditor(Unit& processor):AudioProcessorEditor(processor),u(processor){
  addAndMakeVisible(imprint);
  menuItems();
  program.setName("Program");program.setColour(ComboBox::backgroundColourId,yellow);program.setColour(ComboBox::textColourId,black);
  program.setColour(ComboBox::arrowColourId,black);program.setColour(ComboBox::outlineColourId,Colours::transparentBlack);
  if(hasPad()){
   program.onChange=[this]{
    const int ix=program.getSelectedId()-1;
    if(ix<0||ix>=dubFirst+dubCount)return;
    auto set=[this](const char* id,int value){
     if(auto* p=u.state.getParameter(id)){
      const auto normalized=p->convertTo0to1(float(value));
      if(p->getValue()!=normalized){
       p->beginChangeGesture();p->setValueNotifyingHost(normalized);p->endChangeGesture();
      }
     }
    };
    if(ix<legacyFacet)set("mode",ix);
    if(ix>=dubFirst){
     set("dubProgram",ix-dubFirst+1);
     set("padProgram",0);
    }else{
     set("padProgram",ix<legacyFacet?0:ix-legacyFacet+1);
     set("dubProgram",0);
    }
   };
  }else if(spec.modes.size()==1){
   program.setSelectedId(1,dontSendNotification);
   program.setEnabled(false);
  }else modeAttach=std::make_unique<Params::ComboBoxAttachment>(u.state,"mode",program);
  addAndMakeVisible(program);
  for(int i=0;i<5;i++)control(i,"main"+String(i),String::fromUTF8(spec.labels[i]));
  control(5,"note","Base note");control(6,"bpm","Tempo (BPM)");control(7,"level","Output");
  toggle(sync,"sync","Host tempo",syncLink);toggle(bypass,"bypass","Bypass",bypassLink);
  if(DAPRES_KIND==5)toggle(freeze,"freeze","Freeze",freezeLink);
  for(int j=0;j<spec.count;j++)control(8+j,"alt"+String(j),"Alternate");
  if(hasPad())for(int j=0;j<dubControls;++j)control(dubSlot+j,"dub"+String(j),"DUB");
  if(DAPRES_KIND==14){
   const char* ids[]={"mpe","mpeBR","mpeMB","mpeHR","mpeNP","mpePO"};
   const char* names[]={"MPE 1M","Member bend","Master bend","Release hold","Note priority","Glide ms"};
   for(int i=0;i<6;i++){
    int j=16+i;control(j,ids[i],names[i]);
    values[j].textFromValueFunction=[i](double v){
     const char* states[]={"Off","On","Slide","None","Pressure","Both","Last","Low","High"};
     int n=roundToInt(v);
     if(!i||i==3||i==4)return String(states[(i==3?2:i==4?6:0)+jlimit(0,i==3?3:i==4?2:1,n)]);
     return String(n);
    };
    const int init[]={0,48,2,0,0,0};values[j].setDoubleClickReturnValue(true,init[i]);values[j].updateText();
   }
  }
  addChildComponent(actualTempo);actualTempo.setColour(Label::textColourId,blue);
  actualTempo.setJustificationType(Justification::centredRight);
  timerCallback();startTimerHz(24);
 }
 void resized()override{
  program.setBounds(22,83,475,37);
  imprint.setBounds(22,129,754,printHeight-6);
  sync.setBounds(508,86,110,31);freeze.setBounds(618,86,78,31);bypass.setBounds(696,86,90,31);
  auto position=[this](int slot,int x,int y){
   captions[slot].setBounds(x,y,144,31);values[slot].setBounds(x+144,y,231,31);
  };
  for(int i=0;i<mainCount;i++)position(place[i],18+(i%2)*386,136+printHeight+(i/2)*38);
  for(int i=0;i<extras;i++)position(place[mainCount+i],18+(i%2)*386,division+36+(i/2)*36);
  position(6,18,bottom+9);actualTempo.setBounds(values[6].getBounds());
  position(7,404,bottom+9);
 }
 void paint(Graphics& g)override{
  g.fillAll(paper);g.setColour(black);g.fillRect(0,0,800,67);
  g.setColour(yellow);g.setFont(17.f);g.drawText(String::fromUTF8("D’APRÈS"),22,0,108,67,Justification::centredLeft);
  g.setColour(paper);g.setFont(32.f);g.drawText(spec.title,146,0,252,67,Justification::centredLeft);
  g.setFont(15.f);g.drawText(spec.desc,412,0,238,67,Justification::centredLeft);
  if(u.failed.load()){g.setColour(yellow);g.drawText("DSP error",670,0,105,67,Justification::centred);}
  else{
   g.setColour(paper);g.fillRect(667,8,51,51);
   g.setColour(blue);drawExtension(g,DAPRES_KIND,670,11,45);
   g.setColour(paper);g.drawEllipse(741.f,24.f,18.f,18.f,1.f);
   if(u.activity.load()>.0001f&&!bypass.getToggleState()){
    g.setColour(yellow.withAlpha(jlimit(.12f,1.f,3.f*std::sqrt(u.activity.load()))));
    g.fillEllipse(743.f,26.f,14.f,14.f);
   }
  }
  if(extras){
   g.setColour(blue);g.drawHorizontalLine(division,22,776);
   auto desc=DAPRES_KIND==14&&shown<6?String::fromUTF8("MPE   /   Lower zone    1 master    2–16 notes    CC74 pan    Pressure level"):
     String::fromUTF8(route.group)+"    /    Double-click to return to Auto";
   g.drawText(desc,22,division+4,754,27,Justification::centredLeft);
  }
  g.setColour(black);g.drawHorizontalLine(bottom,22,776);
  if(!route.tempo){
   const char* path=!spec.fx?"MIDI input":DAPRES_KIND==20||DAPRES_KIND==27?"Left input    /    Dual mono":DAPRES_KIND==25?"Left input    /    Invert + full wave":DAPRES_KIND==26?"Stereo input    /    Sum 1 + 2":"Stereo input";
   g.drawText(path,22,bottom+9,359,31,Justification::centredLeft);
  }
  g.drawHorizontalLine(bottom+52,22,776);g.setFont(13.f);
  g.drawText(String::fromUTF8("After Émilie Gillet   /   Mutable Instruments"),22,bottom+63,522,25,Justification::centredLeft);
  g.drawText(String(DAPRES_KIND).paddedLeft('0',2)+"    /    29",650,bottom+63,125,25,Justification::centredRight);
 }
};
AudioProcessorEditor* Unit::createEditor(){return new StudioEditor(*this);}
