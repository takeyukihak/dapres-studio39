# SPDX-License-Identifier: AGPL-3.0-only
"""Add the rack case to the generated JUCE headless host after prepare.py."""
from pathlib import Path

path = Path("Derived/Native/mac/PluginProbe.cpp")
source = path.read_text()
anchor = "void probe (AudioPluginInstance& instance, const File& bundle,"
layout = '    require (instrument == instance.acceptsMidi(), "unexpected MIDI support");'
if "void probeRack (" in source:
    raise SystemExit(0)
if source.count(anchor) != 1 or source.count(layout) != 1:
    raise RuntimeError("Unexpected PluginProbe.cpp layout")

extra = r'''// Studio Rack stores a patch rather than an Output parameter. Edit only
// the JSON in a host-owned copy, keeping any trailing private state intact.
MemoryBlock rackState (const MemoryBlock& saved, bool vst, bool change, bool edited)
{
    auto inspect = [=] (const void* bytes, size_t count)
    {
        const auto* start = static_cast<const char*> (bytes);
        const auto* end = std::find (start, start + count, '\0');
        auto patch = JSON::parse (String::fromUTF8 (start, int (end - start)));
        auto* root = patch.getDynamicObject();
        require (root && patch["nodes"].isArray() && patch["edges"].isArray(),
                 "rack state missing");
        require (patch["nodes"].size() == 3 && patch["edges"].size() == 4,
                 "unexpected starter graph");
        require (patch["view"].toString() == (edited ? "imprint" : "hardware")
                 && patch["muted"].isBool() && bool (patch["muted"]) == edited,
                 "rack view or mute not recalled");
        if (! change)
            return MemoryBlock (bytes, count);
        root->setProperty ("view", "imprint");
        root->setProperty ("muted", true);
        root->setProperty ("running", true);
        const auto text = JSON::toString (patch, true, 17);
        MemoryBlock result (text.toRawUTF8(), text.getNumBytesAsUTF8());
        if (end != start + count)
            result.append (end, size_t (start + count - end));
        return result;
    };
    if (vst)
    {
        auto xml = AudioProcessor::getXmlFromBinary (saved.getData(), int (saved.getSize()));
        auto* component = xml ? xml->getChildByName ("IComponent") : nullptr;
        MemoryBlock raw;
        require (component && raw.fromBase64Encoding (component->getAllSubText()) && ! raw.isEmpty(),
                 "missing VST3 component state");
        const auto updated = inspect (raw.getData(), raw.getSize());
        component->deleteAllChildElements();
        component->addTextElement (updated.toBase64Encoding());
        MemoryBlock result;
        AudioProcessor::copyXmlToBinary (*xml, result);
        return result;
    }
   #if JUCE_MAC
    using Data = std::unique_ptr<std::remove_pointer_t<CFDataRef>, decltype (&CFRelease)>;
    using Dictionary = std::unique_ptr<std::remove_pointer_t<CFMutableDictionaryRef>, decltype (&CFRelease)>;
    Data binary (CFDataCreate (nullptr, static_cast<const UInt8*> (saved.getData()),
                              CFIndex (saved.getSize())), &CFRelease);
    require (binary != nullptr, "missing AU state");
    auto decoded = CFPropertyListCreateWithData (nullptr, binary.get(), kCFPropertyListMutableContainers,
                                                 nullptr, nullptr);
    require (decoded && CFGetTypeID (decoded) == CFDictionaryGetTypeID(), "invalid AU state");
    Dictionary dictionary (static_cast<CFMutableDictionaryRef> (const_cast<void*> (decoded)), &CFRelease);
    auto key = CFSTR ("jucePluginState");
    auto raw = static_cast<CFDataRef> (CFDictionaryGetValue (dictionary.get(), key));
    require (raw && CFGetTypeID (raw) == CFDataGetTypeID() && CFDataGetLength (raw) > 0,
             "missing AU component state");
    const auto updated = inspect (CFDataGetBytePtr (raw), size_t (CFDataGetLength (raw)));
    Data replacement (CFDataCreate (nullptr, static_cast<const UInt8*> (updated.getData()),
                                    CFIndex (updated.getSize())), &CFRelease);
    require (replacement != nullptr, "cannot create AU patch");
    CFDictionarySetValue (dictionary.get(), key, replacement.get());
    Data packed (CFPropertyListCreateData (nullptr, dictionary.get(), kCFPropertyListBinaryFormat_v1_0,
                                           0, nullptr), &CFRelease);
    require (packed != nullptr, "cannot encode AU state");
    return MemoryBlock (CFDataGetBytePtr (packed.get()), size_t (CFDataGetLength (packed.get())));
   #else
    throw std::runtime_error ("unsupported rack format");
   #endif
}

void probeRack (AudioPluginInstance& instance, const File& bundle,
                const std::function<void()>& checkRender)
{
    const bool vst = bundle.hasFileExtension ("vst3");
    require (instance.getTotalNumInputChannels() == 0, "expected rack instrument");
    instance.setNonRealtime (true);
    instance.setRateAndBufferSizeDetails (rate, block);
    instance.prepareToPlay (rate, block);
   #if JUCE_MAC
    if (! vst)
    {
        struct Offline final : ExtensionsVisitor
        {
            bool enabled = false;
            void visitAudioUnitClient (const AudioUnitClient& client) override
            {
                UInt32 value = 1;
                enabled = AudioUnitSetProperty (client.getAudioUnitHandle(), kAudioUnitProperty_OfflineRender,
                                                kAudioUnitScope_Global, 0, &value, sizeof value) == noErr;
            }
        } offline;
        instance.getExtensions (offline);
        require (offline.enabled, "could not select offline AU rendering");
    }
   #endif
    juce::AudioBuffer<float> audio (2, block);
    MidiBuffer midi;
    auto render = [&] (int frames, int note)
    {
        std::array<float, 2> peak {};
        for (int offset = 0; offset < frames; offset += block)
        {
            audio.clear();
            midi.clear();
            if (offset == 0 && note > 0)
                midi.addEvent (MidiMessage::noteOn (1, note, .88f), 13);
            if (offset == 0 && note < 0)
                midi.addEvent (MidiMessage::noteOff (1, -note), 13);
            instance.processBlock (audio, midi);
            if (checkRender)
                checkRender();
            for (int c = 0; c < 2; ++c)
                for (int i = 0; i < block; ++i)
                {
                    const float v = audio.getSample (c, i);
                    if (! std::isfinite (v) || std::abs (v) > 2.f)
                        throw std::runtime_error ("invalid rack sample");
                    peak[c] = std::max (peak[c], std::abs (v));
                }
        }
        return peak;
    };
    auto state = [&]
    {
        MemoryBlock saved;
        instance.getStateInformation (saved);
        require (! saved.isEmpty(), "empty rack state");
        return saved;
    };
    auto audible = [] (const std::array<float, 2>& p)
    {
        require (std::min (p[0], p[1]) > 1.e-6f, "silent rack channel after MIDI input");
    };
    auto silent = [] (const std::array<float, 2>& p)
    {
        require (std::max (p[0], p[1]) < 1.e-6f, "expected silent rack");
    };
    const auto saved = state();
    const auto edited = rackState (saved, vst, true, false);
    silent (render (rate / 8, 0));
    const auto peak = render (rate / 2, 52);
    audible (peak);
    render (rate * 3 / 2, -52);
    silent (render (rate / 8, 0));
    instance.setStateInformation (edited.getData(), int (edited.getSize()));
    render (rate / 4, 0);
    silent (render (rate / 2, 60));
    render (rate / 8, -60);
    rackState (state(), vst, false, true);
    instance.setStateInformation (saved.getData(), int (saved.getSize()));
    render (rate / 4, 0);
    rackState (state(), vst, false, false);
    audible (render (rate / 2, 67));
    render (rate / 8, -67);
    instance.releaseResources();
    std::cout << "OK " << bundle.getFileName() << " 0->2 rate=" << rate << " block=" << block
              << " peak=" << std::max (peak[0], peak[1]) << " midi=ok release=ok mute=ok"
              << " recall=ok stateBytes=" << saved.getSize() << std::endl;
}

'''
source = source.replace(anchor, extra + anchor)
source = source.replace(layout, layout + '''
    if (basename == "Studio Rack")
        return probeRack (instance, bundle, checkRender);''')
path.write_text("#include <array>\n#include <algorithm>\n" + source)
