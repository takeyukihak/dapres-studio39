#pragma once
#include <juce_audio_processors/juce_audio_processors.h>
#include "Engine.h"
#include "../imprint/Meter.h"
#if DAPRES_KIND == 4
#include "frost/DXBank.h"
#endif
class DapresProcessor final : public juce::AudioProcessor
#if DAPRES_KIND == 4
    , private juce::AudioProcessorValueTreeState::Listener
#endif
{
public:
    DapresProcessor();
    dapres::Meter meter;
    const juce::String getName() const override { return JucePlugin_Name; }
    void prepareToPlay(double, int) override;
    void reset() override { engine.reset(); meter.reset(); written=strikes=0; }
    void releaseResources() override { meter.reset(); written=0; }
    bool isBusesLayoutSupported(const BusesLayout&) const override;
    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    void processBlockBypassed(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    bool hasEditor() const override { return true; }
    juce::AudioProcessorEditor* createEditor() override;
    bool acceptsMidi() const override { return !dapres::isFx(DAPRES_KIND); }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return DAPRES_KIND==4 ? 30.0 : 12.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return "Init"; }
    void changeProgramName(int, const juce::String&) override {}
    void getStateInformation(juce::MemoryBlock&) override;
#if DAPRES_KIND == 4
    struct Banks {
        std::array<juce::MemoryBlock,3> slots;
        int selected=0;
        bool valid() const {
            if(selected<0||selected>3)return false;
            for(const auto& slot:slots)if(slot.getSize()&&!check(slot))return false;
            return !selected||slots[selected-1].getSize()==4104;
        }
        static bool check(const juce::MemoryBlock& m){
            dapres::DXBank parsed;
            return parsed.assign(m.getData(),m.getSize());
        }
    };
    ~DapresProcessor() override {state.removeParameterListener("study",this);}
    Banks getDX() const {
        juce::SpinLock::ScopedLockType lock(dxLock);
        auto copy=banks;
        copy.selected=dxSlot.load();
        return copy;
    }
    void applyDX(Banks b,bool notify=true){
        if(!b.valid())return;
        {juce::SpinLock::ScopedLockType lock(dxLock);banks=std::move(b);dxSlot.store(banks.selected);++dxRevision;}
        if(notify)updateHostDisplay(juce::AudioProcessorListener::ChangeDetails{}.withNonParameterStateChanged(true));
    }
    std::atomic<int> dxSlot{0};
    std::atomic<unsigned> dxRevision{0};
    enum FrostOption : unsigned { scan112=1u, oliverb03=2u, stretch06=4u };
    bool frostOption(FrostOption bit) const noexcept {
        return (frostOptions.load(std::memory_order_relaxed)&bit)!=0;
    }
    void editFrostOption(FrostOption bit,bool enabled) {
        const auto prior=enabled?frostOptions.fetch_or(unsigned(bit)):frostOptions.fetch_and(~unsigned(bit));
        if(((prior&bit)!=0)!=enabled)
            updateHostDisplay(juce::AudioProcessorListener::ChangeDetails{}.withNonParameterStateChanged(true));
    }
#endif
    void setStateInformation(const void*, int) override;
    juce::AudioProcessorParameter* getBypassParameter() const override {return bypassParam;}
    juce::AudioProcessorValueTreeState state;
    std::array<std::atomic<float>,256> scope{};
    std::atomic<unsigned> cursor{0};
    std::atomic<float> activity{0},phase{0};
private:
    void render(juce::AudioBuffer<float>&,juce::MidiBuffer&,bool);
    dapres::Engine engine{DAPRES_KIND};
    juce::AudioProcessorParameter* bypassParam=nullptr;
    std::array<std::atomic<float>*,32> raw{};
    unsigned skip=0;
    struct Observation {
        dapres::Stereo input;
        dapres::Engine::Motion motion;
        float phase=0;
        bool hit=false;
        int mode=0;
    };
    std::array<Observation,2048> readings{};
    std::uint64_t written=0;
    unsigned strikes=0;
#if DAPRES_KIND == 4
    mutable juce::SpinLock dxLock;
    Banks banks;
    unsigned appliedDXRevision=0;
    // A change of Variation falls back to its factory voices. Imported
    // banks remain available. No lock or heap operation on this callback.
    void parameterChanged(const juce::String&,float) override {
        dxSlot.store(0);
        ++dxRevision;
    }
    // Preset metadata, not host parameters. IDs, ordering and automation stay intact.
    std::atomic<unsigned> frostOptions{oliverb03|stretch06};
#endif
};
