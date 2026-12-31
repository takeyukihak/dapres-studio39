// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <algorithm>
#include <cmath>
#include <iostream>
#include <stdexcept>
#include <vector>

// Deliver the same note at three equivalent host boundaries. Empty
// callbacks must neither consume audio time nor lose an event.
static void checkBoundary(juce::AudioProcessor& unit){
    using namespace juce;
    constexpr char patch[]=R"({"version":1,"nodes":[{"key":"n1","p":{"settingsVersion":3,"id":"plaits","v":[0.34,0.46,0.38,0.65,0.45],"mode":12,"vis":"spectrum","note":52,"bpm":112,"freeze":false,"extras":[0.6,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0.5,0.5,1,0.5],"keys":null,"original":false}}],"edges":[],"listen":"n1","midi":"n1","running":false})";
    unit.setNonRealtime(true);
    for(const int rate:{44100,48000,96000}){
        constexpr int n=127;
        unit.setRateAndBufferSizeDetails(rate,n);
        unit.prepareToPlay(rate,n);
        unit.setStateInformation(patch,sizeof(patch)-1);
        enum class At { start,emptyBlock,edge,omit };
        auto render=[&](At on,At off){
            unit.reset();
            AudioBuffer<float> audio(2,n),empty(2,0);
            MidiBuffer midi;
            std::vector<float> pcm;
            for(int block=0;block<128;++block){
                auto deliver=[&](At mode,int start,MidiMessage message){
                    if(mode==At::edge&&block==start-1)midi.addEvent(message,n);
                    if(block!=start)return;
                    if(mode==At::start)midi.addEvent(message,0);
                    if(mode==At::emptyBlock){
                        midi.addEvent(message,0);
                        unit.processBlock(empty,midi);
                        if(!midi.isEmpty())throw std::runtime_error("Unhandled MIDI");
                    }
                };
                deliver(on,1,MidiMessage::noteOn(1,60,.88f));
                deliver(off,9,MidiMessage::noteOff(1,60));
                audio.clear();
                unit.processBlock(audio,midi);
                for(int c=0;c<2;++c)
                    pcm.insert(pcm.end(),audio.getReadPointer(c),audio.getReadPointer(c)+n);
            }
            return pcm;
        };
        const auto reference=render(At::start,At::start);
        if(!std::all_of(reference.begin(),reference.end(),[](float a){return std::isfinite(a);})||
           !std::any_of(reference.begin(),reference.end(),[](float a){return std::abs(a)>1.e-6f;}))
            throw std::runtime_error("Invalid boundary reference");
        if(reference==render(At::start,At::omit))throw std::runtime_error("Release not audible");
        for(auto mode:{At::emptyBlock,At::edge}){
            if(reference!=render(mode,At::start))throw std::runtime_error("Lost boundary note-on");
            if(reference!=render(At::start,mode))throw std::runtime_error("Lost boundary note-off");
        }
        MidiBuffer midi;
        midi.addEvent(MidiMessage::noteOn(1,60,.88f),0);
        AudioBuffer<float> empty(2,0);
        unit.processBlock(empty,midi);
        const auto cleared=render(At::omit,At::omit);
        if(!std::all_of(cleared.begin(),cleared.end(),[](float a){return a==0;}))
            throw std::runtime_error("Pending note survived reset");
        std::cout<<"Boundary MIDI "<<rate<<" Hz: attack, release and reset OK"<<std::endl;
        unit.releaseResources();
    }
}

// A stopped host may probe the fresh instrument before restoring its
// first project. Verify completion on the message thread by reading the
// validated output level, which differs from the pending input value.
static void checkIdleRestore(juce::AudioProcessor& unit,bool restart,int commands=0){
    using namespace juce;
    constexpr int n=1024;
    unit.setNonRealtime(false);
    unit.setRateAndBufferSizeDetails(96000,n);
    unit.prepareToPlay(96000,n);
    AudioBuffer<float> audio(2,n);audio.clear();
    MidiBuffer midi;
    if(commands){
        for(int ch=1;ch<=16;++ch){
            midi.addEvent(MidiMessage::allSoundOff(ch),0);
            midi.addEvent(MidiMessage::allNotesOff(ch),0);
            midi.addEvent(MidiMessage::noteOff(ch,60),0);
            midi.addEvent(MidiMessage::noteOn(ch,60,(uint8)0),0);
        }
        if(commands==2){
            AudioBuffer<float> empty(2,0);
            unit.processBlock(empty,midi);
            if(!midi.isEmpty())throw std::runtime_error("Unhandled initial MIDI");
        }
    }
    unit.processBlock(audio,midi);
    if(!midi.isEmpty())throw std::runtime_error("Unhandled MIDI at preroll");
    if(audio.getMagnitude(0,n)!=0)throw std::runtime_error("Unexpected preroll audio");
    if(restart)unit.reset();
    MemoryBlock saved;
    unit.getStateInformation(saved);
    auto data=JSON::parse(saved.toString());
    if(!data.isObject())throw std::runtime_error("Invalid preroll fixture");
    data.getDynamicObject()->setProperty("volume",2.0);
    const auto pending=JSON::toString(data,true,17);
    unit.setStateInformation(pending.toRawUTF8(),int(pending.getNumBytesAsUTF8()));
    MemoryBlock restored;
    unit.getStateInformation(restored);
    auto checked=JSON::parse(restored.toString());
    if(!checked.isObject()||double(checked["volume"])!=1.0)
        throw std::runtime_error("First project still pending after silent preroll");
    unit.releaseResources();
    std::cout<<"Silent preroll, reset="<<restart<<", commands="<<commands<<": first project validated"<<std::endl;
}
