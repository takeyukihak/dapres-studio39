#include <juce_audio_processors/juce_audio_processors.h>
#include "host.h"
#include "../imprint/Meter.h"
#include "../imprint/Field.h"
#include "AccordMPE.h"
#include "MonoKeys.h"
#include <array>
#include <cmath>
namespace {
using namespace juce;
struct Patch {const char* name;std::vector<const char*> controls;};
struct Definition {
 const char* title;const char* desc;bool fx;int mode,note;std::array<const char*,5> labels;std::array<float,5> values;int count;std::vector<Patch> modes;
};
static Definition buildDef(int id){
 switch(id){
 #include "catalogue.inc"
 default:std::abort();
 }
}
#ifdef DAPRES_PROBE
static Definition spec;
#else
static const Definition spec=buildDef(DAPRES_KIND);
#endif
using Params=AudioProcessorValueTreeState;
// Keep the original 137-choice range and normalized automation intact.
constexpr int legacyFacet=137, padCount=96, dubFirst=legacyFacet+padCount, dubCount=8, dubControls=11;
static bool hasPad(){return DAPRES_KIND==1 && int(spec.modes.size())==dubFirst+dubCount && spec.count==21;}
static int padLimit(int index){
 static constexpr int top[]={2,7,16,15,7,0,255,0,0,5,0,0,1,1};
 return hasPad()&&index>=7&&index<21?top[index-7]:0;
}
static int dubLimit(int index){
 static constexpr int top[dubControls]={0,0,0,0,0,15,15,7,4,1,100};
 return index>=0&&index<dubControls?top[index]:0;
}
// The host still sees the original Program ID for single-program devices.
// JUCE's choice parameter divides by (count-1), which is zero in that case.
class FixedProgram final : public RangedAudioParameter {
 const String title;
 const NormalisableRange<float> limits{0.f,1.f,
   [](float,float,float){return 0.f;},[](float,float,float){return 0.f;},
   [](float,float,float){return 0.f;}};
public:
 explicit FixedProgram(const String& label)
  :RangedAudioParameter(ParameterID{"mode",1},"Program",AudioProcessorParameterWithIDAttributes{}), title(label){}
 const NormalisableRange<float>& getNormalisableRange()const override{return limits;}
 float getValue()const override{return 0.f;}
 void setValue(float)override{}
 float getDefaultValue()const override{return 0.f;}
 int getNumSteps()const override{return 1;}
 bool isDiscrete()const override{return true;}
 bool isAutomatable()const override{return false;}
 String getText(float,int len)const override{return len>0?title.substring(0,len):title;}
 float getValueForText(const String&)const override{return 0.f;}
};
Params::ParameterLayout layout(){
 Params::ParameterLayout l;
 auto f=[&](String id,String label,float v,float lo=0,float hi=1,float step=0){
  l.add(std::make_unique<AudioParameterFloat>(ParameterID{id,1},label,NormalisableRange<float>(lo,hi,step),v));
 };
 StringArray modes;
 for(int i=0;i<(hasPad()?legacyFacet:int(spec.modes.size()));i++)modes.add(String::fromUTF8(spec.modes[i].name));
 if(modes.size()==1)l.add(std::make_unique<FixedProgram>(modes[0]));
 else l.add(std::make_unique<AudioParameterChoice>(ParameterID{"mode",1},"Program",modes,spec.mode));
 for(int i=0;i<5;i++)f("main"+String(i),String::fromUTF8(spec.labels[i]),spec.values[i]);
 f("note","Base note",spec.note,12,108,1);
 f("bpm","Clock",112,30,280,.1f);
 l.add(std::make_unique<AudioParameterBool>(ParameterID{"freeze",1},"Freeze",false));
 f("level","Output",.8f);
 l.add(std::make_unique<AudioParameterBool>(ParameterID{"bypass",1},"Bypass",false));
 l.add(std::make_unique<AudioParameterBool>(ParameterID{"sync",1},"Follow tempo",true));
 for(int i=0;i<spec.count;i++){
  if(hasPad()&&i>=7){
   const int limit=padLimit(i);
   const float lo=limit?-1.f:-.01f;
   l.add(std::make_unique<AudioParameterFloat>(ParameterID{"alt"+String(i),2},
       String::fromUTF8(spec.modes[legacyFacet].controls[i]),
       NormalisableRange<float>(lo,limit?float(limit):1.f,-lo),lo));
  }else f("alt"+String(i),"Alternate "+String(i+1),-.01f,-.01f,1,.01f);
 }
 if(hasPad()){
  StringArray pads;
  pads.add("Off");
  for(int i=legacyFacet;i<legacyFacet+padCount;i++)
   pads.add(String::fromUTF8(spec.modes[i].name).fromLastOccurrenceOf(" / ",false,false));
  l.add(std::make_unique<AudioParameterChoice>(ParameterID{"padProgram",2},"Padbangers",pads,0));
 }

 if(hasPad()){
  // DUB has its own automation, independent of the Padbangers controls.
  StringArray dub; dub.add("Off");
  for(int i=dubFirst;i<dubFirst+dubCount;++i)
   dub.add(String::fromUTF8(spec.modes[i].name).fromLastOccurrenceOf(" / ",false,false));
  l.add(std::make_unique<AudioParameterChoice>(ParameterID{"dubProgram",3},"DUB STAB",dub,0));
  for(int i=0;i<dubControls;++i){
   const int limit=dubLimit(i);
   const float lo=limit?-1.f:-.01f;
   l.add(std::make_unique<AudioParameterFloat>(ParameterID{"dub"+String(i),3},
        "DUB "+String::fromUTF8(spec.modes[dubFirst].controls[i]),
        NormalisableRange<float>(lo,limit?float(limit):1.f,-lo),lo));
  }
 }
 if(DAPRES_KIND==14){
  auto mpeParam=[&](String id,String label,float v,float lo,float hi,float step){
   l.add(std::make_unique<AudioParameterFloat>(ParameterID{id,2},label,NormalisableRange<float>(lo,hi,step),v));
  };
  mpeParam("mpe","MPE 1M",0,0,1,1);mpeParam("mpeBR","Member bend",48,0,48,1);
  mpeParam("mpeMB","Master bend",2,0,24,1);mpeParam("mpeHR","Release hold",0,0,3,1);
  mpeParam("mpeNP","Note priority",0,0,2,1);mpeParam("mpePO","Glide ms",0,0,500,1);
 }
 return l;
}
class Unit final:public AudioProcessor {
 static BusesProperties buses(){
  BusesProperties b;
  if(spec.fx)b=b.withInput("Input",AudioChannelSet::stereo(),true);
  b=b.withOutput("Output",AudioChannelSet::stereo(),true);
  return b;
 }
 std::array<std::atomic<float>*,48> raw{};
 float read(int i)const{float x=raw[i]->load(std::memory_order_relaxed);return std::isfinite(x)?x:0;}
 Host* host=nullptr;
 float buf[256]{},wet[2][256]{},dry[2][2048]{},prev[2]{};
 int64_t time=0,internal=0,tail=0;
 int latency=0,note=-1;
 double sr=48000;
 float velocity=0,gain=0,attack=.018f,release=.0012f;
 MonoKeys keys;
 bool gate=false,strike=false;
 AccordMPE mpe;
 bool expressive=false;
 float expression=1.f,colour=0.f;
 // Old Duet presets lack this marker and retain their original Auto values.
 std::atomic<bool> duetAuto{true};
 struct Observation {
  dapres::Meter::State values{};
  int64_t stamp=-1;
  bool hit=false;
 };
 std::array<Observation,8> readings{};
 int64_t viewed=-1;
 void send(float bpm,bool observing){
  float*c=buf+192;
  for(int i=0;i<9;i++)c[i]=read(i);
  c[0]=float(program());
  if(note>=0)c[6]=!expressive&&keys.down()?keys.pitch():float(note);
  // Keep the legacy parameter ID, but only Scatter implements Freeze.
  if(DAPRES_KIND!=5||(c[0]>=5&&c[0]<=12))c[8]=0;
  if(DAPRES_KIND==7)c[61]=duetAuto.load(std::memory_order_relaxed)?1.f:0.f;
  c[7]=bpm;c[9]=!spec.fx&&note>=0;c[10]=gate;c[11]=strike;strike=false;
  const bool dub=hasPad()&&c[0]>=dubFirst;
  for(int i=0;i<(dub?dubControls:spec.count);i++){
   const float v=read((dub?14+spec.count:12)+i);
   const int limit=dub?dubLimit(i):padLimit(i);
   c[12+i]=limit&&v>=0?v/float(limit):v;
  }
  if(DAPRES_KIND==14){
   c[60]=expressive?1.f:0.f;
   if(expressive&&(mpe.active||mpe.releaseChannel)){
    c[6]=mpe.advance(read(17+spec.count));
    expression=.64f+.36f*mpe.pressure()/127.f;
    colour=(mpe.slide()-64.f)/128.f;
   }
  }
  c[47]=observing?1.f:0.f;
  if(!renderHost(host))failed.store(true);
  if(observing){
   const auto stamp=internal/48-1;
   auto& o=readings[size_t(stamp)&7];
   o.stamp=stamp;o.hit=!spec.fx&&c[11]>.5f;
   auto& q=o.values;
   q.note=c[6];q.mode=c[0];q.bpm=c[7];
   std::copy_n(c+1,5,q.p);std::copy_n(c+40,4,q.info);std::copy_n(c+44,3,q.voltages);
  }
  for(int j=0;j<2;j++)for(int i=0;i<48;i++){
   float x=buf[96+j*48+i];
   if(expressive)x*=expression*(1.f+(j?colour:-colour));
   wet[j][(internal-48+i)&255]=std::isfinite(x)&&!failed.load()?x:0;
  }
 }
 void run(AudioBuffer<float>& a,MidiBuffer& midi,bool bypassed){
  ScopedNoDenormals silence;
  if(!host||failed.load()||a.getNumChannels()<2){a.clear();midi.clear();return;}
  float bpm=read(7),follow=0;
  if(auto* play=getPlayHead();play&&read(11)>.5f)
    if(auto pos=play->getPosition())if(auto b=pos->getBpm())if(std::isfinite(*b))bpm=follow=jlimit(30.f,280.f,float(*b));
  hostTempo.store(follow,std::memory_order_relaxed);
  if(DAPRES_KIND==14){
   int k=12+spec.count;
   bool next=read(k)>.5f&&program()<6;
   if(next!=expressive){mpe={};keys.reset();gate=strike=false;note=-1;velocity=gain=0;expressive=next;}
   if(next){
    mpe.configure(roundToInt(read(k+1)),roundToInt(read(k+2)),roundToInt(read(k+3)),roundToInt(read(k+4)));
    if(mpe.active){note=mpe.channels[mpe.active].key;velocity=mpe.velocity;strike|=mpe.strike;mpe.strike=false;}
   }
  }
  const bool observing=meter.beginBlock();
  dapres::Meter::State first;
  if(observing){
   first.note=read(6);first.mode=float(program());first.bpm=bpm;
   for(int j=0;j<5;++j)first.p[j]=read(1+j);
   if(DAPRES_KIND==8)first.info[1]=first.info[3]=-1;
  }
  auto it=midi.cbegin();float peak=0;
  for(int i=0;i<a.getNumSamples();i++,time++){
   while(it!=midi.cend()&&(*it).samplePosition<=i){
    auto ev=*it;++it;
    if(expressive){
     if(ev.numBytes<2||((ev.data[0]&240)!=208&&ev.numBytes<3))continue;
     mpe.midi(ev.data[0],ev.data[1],ev.numBytes>2?ev.data[2]:0);
     gate=mpe.active!=0;
     if(gate){note=mpe.channels[mpe.active].key;velocity=mpe.velocity;}
     strike|=mpe.strike;mpe.strike=false;continue;
    }
    if(ev.numBytes<3||spec.fx)continue;
    const auto change=keys.midi(ev.data[0],ev.data[1],ev.data[2]);
    if(change.mute){gain=0;strike=false;}
    gate=keys.down();
    if(gate){note=keys.note();velocity=keys.velocity();}
    strike|=change.trigger;
   }
   float in[2]={0,0};
   for(int j=0;j<2;j++){
    const float v=spec.fx?a.getSample(j,i):0;
    dry[j][time&2047]=in[j]=std::isfinite(v)?jlimit(-8.f,8.f,v):0;
   }
   while(internal*sr<=time*48000.){
    double f=std::clamp(internal*sr/48000.-time+1.,0.,1.);
    for(int j=0;j<2;j++)buf[j*48+internal%48]=float(prev[j]+f*(in[j]-prev[j]));
    if(++internal%48==0)send(bpm,observing);
   }
   const double pos=(time-latency)*48000./sr;
   auto k=int64_t(std::floor(pos));float frac=float(pos-k);
   // Some alternate programs contain autonomous carriers and noise.
   // Wait for actual input at the latency-compensated output, then preserve tails.
   if(spec.fx&&time>=latency){
    const auto at=(time-latency)&2047;
    if(std::max(std::abs(dry[0][at]),std::abs(dry[1][at]))>1e-9f)tail=int64_t(sr*15.);
    else if(tail>0&&!(DAPRES_KIND==5&&buf[200]>.5f))--tail;
   }
   float envelope=spec.fx?float(std::min(1.,tail/(.05*sr))):gate?velocity:0.f;
   if(spec.fx&&!tail)gain=0;
   const float target=read(9)*envelope;
   gain+=(target-gain)*(target>gain?attack:release);
   for(int j=0;j<2;j++){
    prev[j]=in[j];float value=0;
    if(time>=latency)value=bypassed?dry[j][(time-latency)&2047]:gain*(wet[j][k&255]*(1-frac)+wet[j][(k+1)&255]*frac);
    peak=std::max(peak,std::abs(value));a.setSample(j,i,value);
   }
   if(observing){
    // Read the same internal frame as the latency-compensated output.
    const auto stamp=k<0?int64_t(-1):k/48;
    const auto& o=readings[size_t(stamp)&7];
    const bool valid=stamp>=0&&stamp==o.stamp;
    const bool hit=valid&&stamp!=viewed&&o.hit;
    viewed=stamp;
    const auto at=(time-latency+2048)&2047;
    meter.sample(a.getSample(0,i),a.getSample(1,i),dry[0][at],dry[1][at],valid?o.values:first,hit,bypassed);
   }
  }
  midi.clear();activity.store(std::max(peak,.84f*activity.load()));
 }
public:
 dapres::Meter meter;
 Params state;
 std::atomic<float> activity{0},hostTempo{0};
 std::atomic<bool> failed{false};
 Unit():AudioProcessor(buses()),state(*this,nullptr,Identifier("Dapres"+String(DAPRES_KIND)),layout()){
  int i=0;
  for(auto* param:getParameters())raw[i++]=state.getRawParameterValue(dynamic_cast<AudioProcessorParameterWithID*>(param)->paramID);
 }
 ~Unit()override{destroyHost(host);}
 bool freshDuet()const{return duetAuto.load(std::memory_order_relaxed);}
 int program()const{
  if(hasPad()){
   // Simultaneous host automation resolves DUB > Padbangers > legacy.
   const int dub=jlimit(0,dubCount,roundToInt(read(13+spec.count)));
   if(dub>0)return dubFirst+dub-1;
   const int pad=jlimit(0,padCount,roundToInt(read(12+spec.count)));
   if(pad>0)return legacyFacet+pad-1;
  }
  return jlimit(0,hasPad()?legacyFacet-1:int(spec.modes.size())-1,roundToInt(read(0)));
 }
 void prepareToPlay(double rate,int)override{
  sr=std::isfinite(rate)&&rate>0?std::clamp(rate,8000.,768000.):48000.;
  attack=gainCoefficient(.018f,sr);
  release=gainCoefficient(.0012f,sr);
  latency=int(std::ceil(sr*49./48000.));setLatencySamples(latency);reset();
 }
 void reset()override{
  meter.prepare(sr);viewed=-1;for(auto& v:readings)v.stamp=-1;
  destroyHost(host);host=nullptr;
  std::memset(buf,0,sizeof buf);std::memset(wet,0,sizeof wet);std::memset(dry,0,sizeof dry);std::memset(prev,0,sizeof prev);
  mpe={};keys.reset();expressive=false;expression=1;colour=0;
  time=internal=tail=0;velocity=gain=0;gate=false;note=-1;strike=spec.fx;
  host=createHost(DAPRES_KIND,buf);failed.store(*hostError(host)!=0);
 }
 void releaseResources()override{meter.reset();destroyHost(host);host=nullptr;}
 bool isBusesLayoutSupported(const BusesLayout& b)const override{return b.getMainOutputChannelSet()==AudioChannelSet::stereo()&&(!spec.fx||b.getMainInputChannelSet()==AudioChannelSet::stereo());}
 void processBlock(AudioBuffer<float>& a,MidiBuffer&m)override{run(a,m,read(10)>.5f);}
 void processBlockBypassed(AudioBuffer<float>& a,MidiBuffer&m)override{run(a,m,true);}
 AudioProcessorParameter*getBypassParameter()const override{return state.getParameter("bypass");}
 const String getName()const override{return spec.title;}
 bool hasEditor()const override{return true;}
 AudioProcessorEditor*createEditor()override;
 bool supportsMPE()const override{return DAPRES_KIND==14;}
 bool acceptsMidi()const override{return !spec.fx;}
 bool producesMidi()const override{return false;}
 double getTailLengthSeconds()const override{return 15;}
 int getNumPrograms()override{return 1;}
 int getCurrentProgram()override{return 0;}
 void setCurrentProgram(int)override{}
 const String getProgramName(int)override{return "Init";}
 void changeProgramName(int,const String&)override{}
 void getStateInformation(MemoryBlock& data)override{
  if(auto xml=state.copyState().createXml()){
   if(DAPRES_KIND==7)xml->setAttribute("duetAuto",duetAuto.load(std::memory_order_relaxed)?1:0);
   copyXmlToBinary(*xml,data);
  }
 }
 void setStateInformation(const void*d,int len)override{if(auto x=getXmlFromBinary(d,len))if(x->hasTagName(state.state.getType())){
  auto tree=ValueTree::fromXml(*x);
  // Supply missing parameters so a prior session cannot leak into an older recall.
  auto fill=[&](const String& id,float value){
   if(!tree.getChildWithProperty("id",id).isValid()){
    ValueTree child("PARAM");
    child.setProperty("id",id,nullptr);
    child.setProperty("value",value,nullptr);
    tree.appendChild(child,nullptr);
   }
  };
  if(hasPad()){
   // Some standalone previews stored all 233/241 selections in "mode" and
   // normalized alt7..20 to 0..1. Split those saved values into stable banks.
   // This does not rewrite host automation lanes, which are stored externally.
   if(!tree.getChildWithProperty("id","padProgram").isValid()
      &&!tree.getChildWithProperty("id","dubProgram").isValid()
      &&tree.getChildWithProperty("id","alt20").isValid()){
    auto mode=tree.getChildWithProperty("id","mode");
    const double ix=double(mode["value"]);
    if(!mode.isValid()||!std::isfinite(ix)||ix<0||ix>=dubFirst+dubCount||ix!=std::floor(ix))return;
    const int n=int(ix);
    if(n>=legacyFacet){
     mode.setProperty("value",spec.mode,nullptr);
     if(n>=dubFirst)fill("dubProgram",float(1+n-dubFirst));
     else fill("padProgram",float(1+n-legacyFacet));
    }
    for(int i=0;i<spec.count;++i){
     auto alt=tree.getChildWithProperty("id","alt"+String(i));
     if(!alt.isValid())continue;
     const float v=float(alt["value"]);
     if(!std::isfinite(v)||v<-.011f||v>1.001f)return;
     auto expand=[v](int limit){
      if(!limit)return v;
      // Exact JS Math.round on the old float promoted to double.
      return v<0?-1.f:float(std::floor(double(v)*limit+.5));
     };
     if(i<dubControls)fill("dub"+String(i),expand(dubLimit(i)));
     if(i>=7)alt.setProperty("value",expand(padLimit(i)),nullptr);
    }
   }
   for(int i=7;i<spec.count;++i)fill("alt"+String(i),padLimit(i)?-1.f:-.01f);
   fill("padProgram",0);fill("dubProgram",0);
   for(int i=0;i<dubControls;++i)fill("dub"+String(i),dubLimit(i)?-1.f:-.01f);
  }
  if(DAPRES_KIND==14){
   fill("mpe",0);fill("mpeBR",48);fill("mpeMB",2);fill("mpeHR",0);fill("mpeNP",0);fill("mpePO",0);
  }
  if(DAPRES_KIND==7)duetAuto.store(x->getIntAttribute("duetAuto",0)==1,std::memory_order_relaxed);
  state.replaceState(tree);
 }}
};
#include "Panel.h"
}
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter(){return new Unit();}
#if defined(DAPRES_IMPRINT_TEST)
extern "C" dapres::Meter* dapresImprintMeter(juce::AudioProcessor* processor) noexcept {
 return &static_cast<Unit*>(processor)->meter;
}
#endif
