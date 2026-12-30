// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_gui_extra/juce_gui_extra.h>
#include <atomic>
#include <functional>
namespace dr {
juce::File resources();
class Screen : public juce::Component {
public:
    explicit Screen(const char* file);
    ~Screen() override;
    void resized() override;
    void send(const char* call,const juce::String& value);
    std::function<void(const juce::String&)> receive;
    struct Impl;
private:
    std::unique_ptr<Impl> impl;
};
juce::AudioProcessorEditor* single(juce::AudioProcessor&,juce::AudioProcessorEditor*,int,std::atomic<float>&,bool);
}
