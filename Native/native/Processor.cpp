// D’APRÈS • native development build, 0.5
#include "Processor.h"
#include "inflection/Curve.h"
namespace {
using Layout = juce::AudioProcessorValueTreeState::ParameterLayout;
Layout layout() {
    Layout l;
    auto n=[&](const juce::String& id,const juce::String& name,float value,float min=0,float max=1,float interval=0) {
        l.add(std::make_unique<juce::AudioParameterFloat>(juce::ParameterID{id,1},name,juce::NormalisableRange<float>{min,max,interval},value));
    };
    auto b=[&](const char* id,const char* name,bool val) {
        l.add(std::make_unique<juce::AudioParameterBool>(juce::ParameterID{id,1},name,val));
    };
    auto choice=[&](const char* id,const char* name,const juce::StringArray& items,int initial) {
        l.add(std::make_unique<juce::AudioParameterChoice>(juce::ParameterID{id,1},name,items,initial));
    };
    // Parameter order is stable for both plug-in formats. Append new parameters only.
    b("bypass","Bypass",false);
    n("level","Output",dapres::isFx(DAPRES_KIND) ? 1.f : .8f);
#if DAPRES_KIND == 17
    choice("model","Model",{"Modal","Sympathetic","String","FM","Chord","Reverb","String / Formant","String / Chorus","String / Reverb","String / Formant II","String / Ensemble","String / Reverb II","Slack","ME Bow","ME Blow","ME Strike","ME Bow + exciter","ME Blow + exciter","ME Strike + exciter"},12);
    n("structure","Structure",.31f); n("brightness","Brightness",.66f);
    n("damping","Decay",.62f); n("position","Position",.30f); n("repeat","Double strike",0);
    choice("snap","Pitch grid",{"Free","Octaves","Fifths","Minor thirds"},0);
#elif DAPRES_KIND == 4
    choice("mode","Mode",{"Grains","Stretch","Loop delay","Spectral"},0);
    b("freeze","Freeze",false); n("position","Position",.17f); n("size","Size",.45f);
    n("density","Density",.74f); n("texture","Texture",.68f); n("pitch","Pitch (st)",0,-24,24);
    n("spread","Stereo spread",.75f); n("feedback","Feedback",.16f); n("reverb","Reverb",.15f);
    n("scan","Scan",.18f); n("mix","Mix",.5f);
    choice("study","Variation",{"Original","Reverse grains","Asymmetric grains","Ping pong","Reverse loop","Beat repeat","Filter bank","Eight strings","Modulated room","SP Grains","SP Stretch","SP Loop","SP Spectral","SP Oliverb","SP Resonestor","SP Beat repeat","SP Spectral clouds","Parasites Grains","Parasites Stretch","Parasites Loop","Parasites Spectral","Parasites Oliverb","Parasites Resonestor","Lenticular ARS","Lenticular Stretch","Lenticular Loop","Lenticular Voice","OC Ensemble","OC Organ","OC Choir","OC FM","OC DX Bass","OC DX Keys","OC DX Pads","OC DX Orchestra","OC DX Electric"},0);
#elif DAPRES_KIND!=29
    constexpr auto& m=dapres::getModule(DAPRES_KIND);
    if constexpr(m.count>1)choice("model","Model",juce::StringArray::fromTokens(juce::String::fromUTF8(m.names),"|",""),m.initial);
    for(int i=0;i<5;++i)n(dapres::keys[i],m.control[i],m.defaults[i]);
#else
    b("sync","Host sync",true); n("art","Articulation",.5f); n("tempo","Tempo",104,30,240,.1f);
    n("root","Root",43,30,54,1); n("span","Range",12,0,24,1);
    const dapres::Curve c;
    for(int i=0;i<8;++i) n("h"+juce::String(i),"Height "+juce::String(i+1),float(c.h[i]));
    for(int i=0;i<8;++i) n("t"+juce::String(i),"Time "+juce::String(i+1),float(c.t[i]),.024f,.976f);
#endif
    return l;
}
}
DapresProcessor::DapresProcessor() :
    juce::AudioProcessor(BusesProperties()
#if DAPRES_KIND==4 || DAPRES_KIND==6 || (DAPRES_KIND>=19 && DAPRES_KIND<=21)
    .withInput("Input",juce::AudioChannelSet::stereo(),true)
#endif
    .withOutput("Output",juce::AudioChannelSet::stereo(),true)),
    state(*this,nullptr,juce::Identifier("Dapres"+juce::String(DAPRES_KIND)),layout()) {
    int i=0;
    for(auto* parameter:getParameters()) {
        auto* item=dynamic_cast<juce::AudioProcessorParameterWithID*>(parameter);
        jassert(item!=nullptr && i<int(raw.size()));
        raw[size_t(i++)]=state.getRawParameterValue(item->paramID);
    }
    bypassParam=state.getParameter("bypass");
#if DAPRES_KIND == 4
    state.addParameterListener("study",this);
#endif
    setLatencySamples(DAPRES_KIND==4?160:DAPRES_KIND==6?128:(dapres::isFilter(DAPRES_KIND)||DAPRES_KIND==3)?48:32);
    for(auto& s:scope)s.store(0);
}
bool DapresProcessor::isBusesLayoutSupported(const BusesLayout& l) const {
    const auto out=l.getMainOutputChannelSet();
    if(out!=juce::AudioChannelSet::stereo() && out!=juce::AudioChannelSet::mono())return false;
    return !dapres::isFx(DAPRES_KIND) || l.getMainInputChannelSet()==out;
}
void DapresProcessor::prepareToPlay(double sr,int) {
    setLatencySamples(engine.prepare(sr)); skip=0;
    meter.prepare(sr);written=strikes=0;
}
void DapresProcessor::processBlock(juce::AudioBuffer<float>& a,juce::MidiBuffer& m){render(a,m,raw[0]->load()>=.5f);}
void DapresProcessor::processBlockBypassed(juce::AudioBuffer<float>& a,juce::MidiBuffer& m){render(a,m,true);}
void DapresProcessor::render(juce::AudioBuffer<float>& audio,juce::MidiBuffer& midi,bool bypass){
    juce::ScopedNoDenormals noDenormals;
    dapres::Parameters p;
    auto v=[&](int idx){float f=raw[size_t(idx)]->load(std::memory_order_relaxed);return std::isfinite(f)?f:0.f;};
    p.level=v(1);
    dapres::Transport tr;
#if DAPRES_KIND==17
    p.mode=int(v(2));p.structure=v(3);p.brightness=v(4);p.damping=v(5);p.position=v(6);p.repeat=v(7);p.study=std::clamp(int(v(8)),0,3);
#elif DAPRES_KIND==4
    if(appliedDXRevision!=dxRevision.load()){
        juce::SpinLock::ScopedTryLockType lock(dxLock);
        if(lock.isLocked()){
            const unsigned revision=dxRevision.load();
            const int slot=dxSlot.load();
            engine.setDX(slot?static_cast<const unsigned char*>(banks.slots[slot-1].getData())+6:nullptr);
            appliedDXRevision=revision;
        }
    }
    p.mode=int(v(2));p.freeze=v(3)>.5f;p.position=v(4);p.size=v(5);p.density=v(6);p.texture=v(7);p.pitch=v(8);
    p.spread=v(9);p.feedback=v(10);p.reverb=v(11);p.scan=v(12);p.mix=v(13);p.study=std::clamp(int(v(14)),0,35);
#elif DAPRES_KIND!=29
    constexpr auto& m=dapres::getModule(DAPRES_KIND);
    if constexpr(m.count>1)p.mode=int(v(2));
    for(int i=0;i<5;++i)p.control[i]=v(i+(m.count>1?3:2));
#else
    p.sync=v(2)>.5f;p.art=v(3);p.tempo=v(4);p.root=int(v(5));p.span=int(v(6));
    for(int i=0;i<8;++i){p.h[i]=v(7+i);p.t[i]=v(15+i);}
    if(auto* ph=getPlayHead())if(auto pos=ph->getPosition()){
        tr.playing=pos->getIsPlaying();
        if(auto bpm=pos->getBpm())tr.bpm=*bpm;
        if(auto ppq=pos->getPpqPosition()){tr.hasPpq=std::isfinite(*ppq);tr.ppq=*ppq;}
    }
#endif
#if DAPRES_KIND==16 || DAPRES_KIND==4
    if(auto* ph=getPlayHead())if(auto pos=ph->getPosition())
        if(auto bpm=pos->getBpm())tr.bpm=*bpm;
#endif
#if DAPRES_KIND==4
    const auto options=frostOptions.load(std::memory_order_relaxed);
    // Native 01 used the Engine's 112 BPM fallback for the Original Scan.
    // Variations, including tempo-based effects, keep the live host clock.
    if(p.study==0 && (options&scan112)) tr.bpm=112.;
    p.legacyStretch=(options&stretch06)!=0;
    p.legacyOliverb=(options&oliverb03)!=0;
#endif
    engine.block(p,tr);
    const int channels=audio.getNumChannels();
    if(!channels){midi.clear();return;}
    for(int i=2;i<channels;i++)audio.clear(i,0,audio.getNumSamples());
    auto* l=audio.getWritePointer(0);auto* r=channels>1?audio.getWritePointer(1):nullptr;
    auto it=midi.begin();auto end=midi.end();
    auto head=cursor.load(std::memory_order_relaxed);
    const bool observing=meter.beginBlock();
    const unsigned delay=unsigned(getLatencySamples())&2047u;
    dapres::Meter::State view;
    if(!observing)written=0;
    else {
        if(!written)strikes=engine.motion().strikes;
        view.mode=float(p.mode);
        const auto host=std::isfinite(tr.bpm)&&tr.bpm>0?float(std::clamp(tr.bpm,1.,999.)):0.f;
        view.bpm=host?host:112.f;
#if DAPRES_KIND==4
        view.p[0]=p.position;view.p[1]=p.size;view.p[2]=p.density;view.p[3]=p.texture;view.p[4]=p.scan;
        view.info[0]=float(p.study);view.info[1]=p.freeze?1.f:0.f;view.info[2]=p.pitch;view.info[3]=p.mix;
#elif DAPRES_KIND==17
        view.p[0]=p.structure;view.p[1]=p.brightness;view.p[2]=p.damping;view.p[3]=p.position;view.p[4]=p.repeat;
#elif DAPRES_KIND==29
        view.p[0]=p.art;
        view.bpm=p.sync&&host?host:p.tempo;
#else
        std::copy_n(p.control.data(),5,view.p);
#endif
    }
    for(int i=0;i<audio.getNumSamples();i++){
        while(it!=end&&(*it).samplePosition<=i) {
            const auto e=*it;
            if(e.numBytes==3 && e.data[0]<0xf0)engine.midi(e.data[0],e.data[1]&127,e.data[2]&127);
            ++it;
        }
        dapres::Stereo input{};
        if constexpr(dapres::isFx(DAPRES_KIND))input={l[i],r?r[i]:l[i]};
        auto out=engine.tick(input,bypass);
        float centre=.5f*(out.l+out.r);
        l[i]=r?out.l:centre;if(r)r[i]=out.r;
        if(observing){
            const auto now=engine.motion();
            const auto at=unsigned(written&2047u);
            readings[at]={input,now,engine.phase(),now.strikes>strikes,p.mode};
            strikes=now.strikes;
            const auto tap=written<delay?Observation{}:readings[(at+2048-delay)&2047u];
            ++written;
            view.note=tap.motion.note;
            view.phase=tap.phase;
            if constexpr(DAPRES_KIND==17)view.mode=float(written<=delay?p.mode:tap.mode);
            const bool slack=DAPRES_KIND==17&&view.mode==12;
            if(slack){
                view.info[0]=tap.motion.plate;
                view.info[1]=tap.motion.fitting;
                view.info[2]=float(tap.motion.contacts);
            }
            meter.sample(l[i],r?r[i]:l[i],tap.input.l,tap.input.r,view,tap.hit,bypass,slack,DAPRES_KIND==17);
        }
        if(++skip==8){skip=0;scope[(head++)%256].store(centre,std::memory_order_relaxed);}
    }
    midi.clear();
    cursor.store(head);phase.store(engine.phase());activity.store(engine.activity());
}
#if DAPRES_KIND == 4
namespace {
bool frozenPcm(const juce::ValueTree& tree) {
    const float mode=tree.getChildWithProperty("id","mode")["value"];
    const float freeze=tree.getChildWithProperty("id","freeze")["value"];
    const float study=tree.getChildWithProperty("id","study")["value"];
    return study==0.f && freeze==1.f && (mode==0.f || mode==1.f || mode==2.f);
}
bool restoreFrostPcm(dapres::Engine& engine,const juce::String& encoded) {
    // FRZ1 has a fixed length, two padding characters and little-endian
    // channel length 65408. Check the entire encoded form before allocating
    // a decode buffer. Never use an input-supplied length for allocation.
    const std::size_t bytes=dapres::Engine::frostBytes();
    const std::size_t n=4*((bytes+2)/3);
    if(encoded.getNumBytesAsUTF8()!=n || !encoded.startsWith("RlJaMYD/AA")) return false;
    const auto* s=encoded.toRawUTF8();
    if(s[n-2]!='=' || s[n-1]!='=' ||
       !(s[n-3]=='A'||s[n-3]=='Q'||s[n-3]=='g'||s[n-3]=='w')) return false;
    for(std::size_t i=0;i<n-2;++i){
        const char c=s[i];
        if(!((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c=='+'||c=='/')) return false;
    }
    juce::MemoryBlock data(bytes);
    juce::MemoryOutputStream stream(data.getData(),bytes);
    return juce::Base64::convertFromBase64(stream,encoded) &&
           stream.getDataSize()==bytes && engine.restoreFrost(data.getData(),bytes);
}
}
#endif
void DapresProcessor::getStateInformation(juce::MemoryBlock& dst) {
    auto tree=state.copyState();tree.setProperty("schema",1,nullptr);
    if(auto xml=tree.createXml()){
#if DAPRES_KIND == 4
        const auto options=frostOptions.load(std::memory_order_relaxed);
        const auto b=getDX();
        if(b.selected)xml->setAttribute("dxSlot",b.selected);
        for(int i=0;i<3;++i)if(b.slots[i].getSize())
            xml->setAttribute("dxBank"+juce::String(i),juce::Base64::toBase64(b.slots[i].getData(),4104));
        xml->setAttribute("frostScan", (options&scan112) ? "112" : "host");
        xml->setAttribute("frostStretch", (options&stretch06) ? "06" : "05");
        xml->setAttribute("frostOliverb", (options&oliverb03) ? "03-04" : "05");
        if(frozenPcm(tree)){
            juce::MemoryBlock data(dapres::Engine::frostBytes());
            if(engine.saveFrost(data.getData()))
                xml->setAttribute("frostPCM",juce::Base64::toBase64(data.getData(),data.getSize()));
        }
#endif
        copyXmlToBinary(*xml,dst);
    }
}
void DapresProcessor::setStateInformation(const void* data,int size) {
    if(!data||size<=0||size>1024*1024)return;
    auto xml=getXmlFromBinary(data,size);
    if(!xml||!xml->hasTagName(state.state.getType().toString())||xml->getIntAttribute("schema")!=1)return;
    auto tree=juce::ValueTree::fromXml(*xml);
#if DAPRES_KIND == 4
    const bool from01=!tree.getChildWithProperty("id","study").isValid();
#endif
#if DAPRES_KIND == 4 || DAPRES_KIND == 17
    // Only the first generation omitted this single appended choice.
    constexpr auto added=DAPRES_KIND==4 ? "study":"snap";
    if(tree.getNumChildren()+1==getParameters().size()&&!tree.getChildWithProperty("id",added).isValid()){
        juce::ValueTree choice("PARAM");
        choice.setProperty("id",added,nullptr);
        choice.setProperty("value",0.f,nullptr);
        tree.addChild(choice,-1,nullptr);
    }
#endif
    if(tree.getNumChildren()!=getParameters().size())return;
    for(auto* param:getParameters()){
        auto* r=static_cast<juce::RangedAudioParameter*>(param);
        auto entry=tree.getChildWithProperty("id",r->paramID);
        if(!entry.isValid()||!entry.hasProperty("value"))return;
        float val=entry["value"];auto range=r->getNormalisableRange();
        if(!std::isfinite(val)||val<range.start||val>range.end)return;
    }
#if DAPRES_KIND == 4
    Banks restored;
    const auto slotText=xml->getStringAttribute("dxSlot","0");
    if(slotText.length()!=1||!slotText.containsOnly("0123"))return;
    restored.selected=slotText.getIntValue();
    tree.removeProperty("dxSlot",nullptr);
    for(int i=0;i<3;++i){
        auto key="dxBank"+juce::String(i);
        if(!xml->hasAttribute(key))continue;
        auto encoded=xml->getStringAttribute(key);
        juce::MemoryOutputStream out;
        if(encoded.length()!=5472||!juce::Base64::convertFromBase64(out,encoded)||out.getDataSize()!=4104)return;
        restored.slots[i]=out.getMemoryBlock();
        tree.removeProperty(juce::Identifier(key),nullptr);
    }
    if(!restored.valid())return;
    // Retain slots even in presets saved outside DX mode on early builds.
    if(int(tree.getChildWithProperty("id","study")["value"])<31)restored.selected=0;
    unsigned options=0;
    if(xml->hasAttribute("frostScan") || xml->hasAttribute("frostOliverb") || xml->hasAttribute("frostStretch")){
        const auto scan=xml->getStringAttribute("frostScan");
        const auto oliverb=xml->getStringAttribute("frostOliverb");
        if((scan!="112" && scan!="host") || (oliverb!="03-04" && oliverb!="05"))return;
        // 0.5.1 wrote Scan and Oliverb explicitly and always used 05 Stretch.
        const auto stretch=xml->getStringAttribute("frostStretch","05");
        if(stretch!="05" && stretch!="06")return;
        if(stretch=="06")options|=stretch06;
        tree.removeProperty("frostStretch",nullptr);
        if(scan=="112")options|=scan112;
        if(oliverb=="03-04")options|=oliverb03;
        tree.removeProperty("frostScan",nullptr);
        tree.removeProperty("frostOliverb",nullptr);
    } else {
        // Untagged SP presets are indistinguishable across several versions.
        // Keep the measured 03/04/06 behaviour. The footer also offers 05.
        options=oliverb03|stretch06;
        if(from01)options|=scan112;
    }
    if(xml->hasAttribute("frostPCM")){
        if(!frozenPcm(tree) || !restoreFrostPcm(engine,xml->getStringAttribute("frostPCM"))) return;
        tree.removeProperty("frostPCM",nullptr);
    } else {
        // A legacy preset has no audio. Drop the previous preset's recording.
        engine.clearFrost();
    }
    frostOptions.store(options,std::memory_order_relaxed);
#endif
    state.replaceState(tree);
#if DAPRES_KIND == 4
    // replaceState may dispatch a Variation change. Apply the explicitly
    // recalled slot afterwards so a saved User selection survives that reset.
    applyDX(std::move(restored),false);
#endif
}
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter(){return new DapresProcessor();}

#if defined(DAPRES_IMPRINT_TEST)
extern "C" dapres::Meter* dapresImprintMeter(juce::AudioProcessor* processor) noexcept {
    return &static_cast<DapresProcessor*>(processor)->meter;
}
#endif
