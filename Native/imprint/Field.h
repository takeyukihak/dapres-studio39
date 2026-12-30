#pragma once
#include <juce_audio_processors/juce_audio_processors.h>
#include "Meter.h"

namespace dapres {
class Field final : public juce::Component, private juce::Timer {
public:
    Field(Meter&, int, juce::AudioProcessorValueTreeState&);
    ~Field() override;
    void resized() override;
    void paint(juce::Graphics&) override;
    bool refresh();
    int status() const;
private:
    struct Print;
    std::unique_ptr<Print> print;
    void timerCallback() override;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(Field)
};
}
