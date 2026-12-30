#define DAPRES_PROBE 1
#undef DAPRES_KIND
static int productNumber;
#define DAPRES_KIND productNumber
#include "Plugin.cpp"
#include <cstdio>
int main(){
 juce::ScopedJuceInitialiser_GUI gui;
 int problems=0;
 for(int n=1;n<=28;n++){
  if(n==4||n==17)continue;
  productNumber=n;spec=buildDef(n);
  for(int rate:{44100,48000,96000}){
   Unit p;
   if(p.getTotalNumOutputChannels()!=2||p.getTotalNumInputChannels()!=(spec.fx?2:0))return 1;
   MemoryBlock m;
   p.getStateInformation(m);auto*param=p.state.getParameter("main0");const float old=param->getValue();
   param->setValueNotifyingHost(.121f);p.setStateInformation(m.getData(),int(m.getSize()));
   if(std::abs(param->getValue()-old)>.0001f)return 2;
   p.setRateAndBufferSizeDetails(rate,127);p.prepareToPlay(rate,127);
   float peak=0;int samples=0;MidiBuffer b;AudioBuffer<float> a(2,127);
   for(int k=0;k<45;k++){
    a.clear();p.processBlock(a,b);
    if(p.failed||a.getMagnitude(0,127)!=0)return 7;
   }
   while(samples<rate*(n==18?2.:.41)){
    a.clear();b.clear();if(samples==0&&!spec.fx)b.addEvent(MidiMessage::noteOn(1,52,.88f),13);
    if(spec.fx)for(int i=0;i<127;i++)for(int j=0;j<2;j++)a.setSample(j,i,.3f*std::sin((samples+i)*(j+1)*1020./rate));
    p.processBlock(a,b);
    if(p.failed)return 3;
    for(int i=0;i<127;i++)for(int j=0;j<2;j++){
     float v=a.getSample(j,i);if(!std::isfinite(v))return 4;
     peak=std::max(peak,std::abs(v));
    }
    samples+=127;
   }
   p.reset();int delay=p.getLatencySamples();
   for(int k=0;k<3;k++){
    a.clear();if(!k&&spec.fx)a.setSample(0,0,.5f);
    p.processBlockBypassed(a,b);
    for(int i=0;i<127;i++)if(a.getSample(0,i)!=(spec.fx&&k*127+i==delay?.5f:0.f))return 5;
   }
   printf("%d %s %d %d %.8f\n",n,spec.title,rate,delay,peak);
   if(!peak)++problems;fflush(stdout);p.releaseResources();
  }
 }
 printf("78 cases / initial silence verified / %d silent with input\n",problems);
 return problems?6:0;
}
