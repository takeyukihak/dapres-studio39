# SPDX-License-Identifier: AGPL-3.0-only
"""Add the rack case to the generated JUCE headless host after prepare.py."""
from pathlib import Path
import json
import subprocess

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
MemoryBlock rackState (const MemoryBlock& saved, bool vst, bool change, bool edited,
                       const String& scene = {}, const String& gate = {})
{
    auto inspect = [=] (const void* bytes, size_t count)
    {
        const auto* start = static_cast<const char*> (bytes);
        const auto* end = std::find (start, start + count, '\0');
        auto patch = JSON::parse (String::fromUTF8 (start, int (end - start)));
        auto* root = patch.getDynamicObject();
        require (root && patch["nodes"].isArray() && patch["edges"].isArray(),
                 "rack state missing");
        if (gate.isNotEmpty())
        {
            const auto expected = JSON::parse (gate);
            if (! change)
            {
                require (patch["nodes"].size() == 1 && patch["edges"].size() == 0
                         && patch["nodes"][0]["p"]["id"].toString() == expected["nodes"][0]["p"]["id"].toString()
                         && patch["midi"].toString() == "n1" && ! bool (patch["running"]),
                         "short gate fixture was not recalled");
                return MemoryBlock (bytes, count);
            }
            patch = expected;
        }
        else if (scene.isNotEmpty())
        {
            const bool tail = std::getenv ("RACK_BEADS_TAIL") != nullptr;
            const int modules = tail ? 2 : 29;
            const int cables = modules - 1;
            if (! change)
            {
                std::cout << "Restore " << (vst ? "VST3" : "AU")
                          << (edited ? " live" : " offline") << " nodes=" << patch["nodes"].size()
                          << " edges=" << patch["edges"].size()
                          << " listen=" << patch["listen"].toString()
                          << " view=" << patch["view"].toString()
                          << " running=" << patch["running"].toString()
                          << " midi=" << patch["midi"].toString() << std::endl;
                require (patch["nodes"].size() == modules && patch["edges"].size() == cables
                         && patch["listen"].toString() == (tail ? "n1" : "n29")
                         && patch["view"].toString() == (edited ? "imprint" : "hardware")
                         && bool (patch["running"]) && patch["midi"].toString() == "off",
                         "wide rack did not survive restore");
                const auto expected = JSON::parse (scene);
                for (int i = 0; i < modules; ++i)
                {
                    auto node = patch["nodes"][i], source = expected["nodes"][i];
                    require (node["key"].toString() == source["key"].toString()
                             && node["p"]["id"].toString() == source["p"]["id"].toString(),
                             "restored module mismatch");
                }
                for (int i = 0; i < cables; ++i)
                {
                    auto edge = patch["edges"][i], source = expected["edges"][i];
                    for (auto field : { "id", "from", "out", "to", "input", "amount" })
                        require (edge[field].toString() == source[field].toString(),
                                 "restored wire mismatch");
                }
                return MemoryBlock (bytes, count);
            }
            patch = JSON::parse (scene);
            root = patch.getDynamicObject();
            require (root && patch["nodes"].size() == modules && patch["edges"].size() == cables,
                     "invalid wide playback fixture");
            if (tail)
                require (patch["nodes"][0]["p"]["id"].toString() == "beads"
                         && patch["nodes"][1]["p"]["id"].toString() == "plaits"
                         && patch["edges"][0]["input"].toString() == "pitch"
                         && patch["edges"][0]["from"].toString() == "n2"
                         && patch["edges"][0]["to"].toString() == "n1"
                         && patch["listen"].toString() == "n1", "invalid decay fixture");
            root->setProperty ("view", edited ? "imprint" : "hardware");
            root->setProperty ("midi", "off");
            root->setProperty ("running", true);
        }
        else
        {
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
        }
        const auto text = JSON::toString (patch, true, 17);
        if (scene.isNotEmpty() && edited)
            if (auto* path = std::getenv ("RACK_RECALL_EXPORT"))
                require (File (String::fromUTF8 (path)).replaceWithText (text), "fixture export failed");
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

// Run the complete plug-in twice with the same host events. Use absolute
// deadlines for playback and record both channels without writing files.
void compareRack (AudioPluginInstance& instance, const File& bundle,
                  const std::function<void()>& checkRender)
{
    using Clock = std::chrono::steady_clock;
    String scene;
    if (const auto* path = std::getenv ("RACK_RECALL_PATCH"))
    {
        scene = File (String::fromUTF8 (path)).loadFileAsString();
        require (scene.isNotEmpty(), "missing rack recall fixture");
    }
    const bool wide = scene.isNotEmpty(), vst = bundle.hasFileExtension ("vst3");
    const int hostBlock = wide ? 1024 : block;
    const auto* longFlag = std::getenv ("RACK_LONG_STARTER");
    const bool longStarter = longFlag && std::string (longFlag) == "1";
    // Match the 12-second starter trace through the format wrapper. Only
    // the host transport starts this take, so MIDI cannot mask a lost clock.
    struct StarterHead final : AudioPlayHead
    {
        AudioPluginInstance* owner = nullptr;
        int offset = 0;
        mutable bool queried = false;
        juce::Optional<PositionInfo> getPosition() const override
        {
            queried = true;
            PositionInfo pos;
            const double seconds = double (offset) / rate;
            pos.setIsPlaying (true);
            pos.setTimeInSamples (offset);
            pos.setTimeInSeconds (seconds);
            pos.setBpm (110.0);
            pos.setPpqPosition (seconds * 110.0 / 60.0);
            return pos;
        }
        ~StarterHead() override { if (owner) owner->setPlayHead (nullptr); }
    } head;
    if (longStarter)
    {
        require (! wide && hostBlock == 127 && rate == 48000, "invalid long starter settings");
        head.owner = &instance;
        instance.setPlayHead (&head);
    }
    long long loadMs = 0;
    auto state = [&] {
        MemoryBlock saved;
        instance.getStateInformation (saved);
        require (! saved.isEmpty(), "empty rack state");
        return saved;
    };
    const int blocks = ((longStarter ? 12 : 2) * rate + hostBlock - 1) / hostBlock;
    const int frames = longStarter ? 12 * rate : blocks * hostBlock;
    juce::AudioBuffer<float> audio (2, hostBlock), takes (4, frames);
    takes.clear();
    MidiBuffer midi;
    midi.ensureSize (512);
    int latency[2] {};
    long long late = 0, longest = 0;
    struct Interval
    {
        Clock::time_point due, entry, end;
        int different = 0;
    };
    std::vector<Interval> timing (blocks);
    for (int run = 0; run < 2; ++run)
    {
        // Capture live playback first on a new instance. Rendering an
        // offline pass first would mask the cost of the initial recall.
        const int pass = (wide || longStarter) ? 1 - run : run;
        const bool offline = pass == 0;
        head.offset = 0;
        instance.setNonRealtime (offline);
        instance.setRateAndBufferSizeDetails (rate, hostBlock);
        instance.prepareToPlay (rate, hostBlock);
       #if JUCE_MAC
        if (bundle.hasFileExtension ("component"))
        {
            struct Mode final : ExtensionsVisitor
            {
                UInt32 requested = 0;
                bool applied = false;
                void visitAudioUnitClient (const AudioUnitClient& client) override
                {
                    auto unit = client.getAudioUnitHandle();
                    applied = AudioUnitSetProperty (unit, kAudioUnitProperty_OfflineRender,
                               kAudioUnitScope_Global, 0, &requested, sizeof requested) == noErr;
                }
            } mode;
            mode.requested = offline ? 1u : 0u;
            instance.getExtensions (mode);
            require (mode.applied, "cannot change rack render mode");
        }
       #endif
        instance.reset();
        if (wide)
        {
            const auto saved = rackState (state(), vst, true, ! offline, scene);
            std::cout << "Before load ";
            rackState (saved, vst, false, ! offline, scene);
            const auto when = Clock::now();
            instance.setStateInformation (saved.getData(), int (saved.getSize()));
            if (! offline)
                loadMs = std::chrono::duration_cast<std::chrono::milliseconds> (Clock::now() - when).count();
        }
        latency[pass] = instance.getLatencySamples();
       #if JUCE_MAC
        const bool precise = ! offline && std::getenv ("RACK_HOST_CLOCK") != nullptr;
        const char* priority = std::getenv ("RACK_HOST_PRIORITY");
        const bool interactive = ! offline && (priority ? std::string (priority) == "interactive" : precise);
        if (interactive && pthread_set_qos_class_self_np (QOS_CLASS_USER_INTERACTIVE, 0) != 0)
            throw std::runtime_error ("cannot select test host priority");
        mach_timebase_info_data_t info {};
        mach_timebase_info (&info);
        const auto ticks = [&] (uint64_t ns) { return ns * info.denom / info.numer; };
        const auto origin = mach_absolute_time();
       #endif
        const auto start = Clock::now();
        for (int b = 0; b < blocks; ++b)
        {
            const int offset = b * hostBlock;
            const int count = std::min (hostBlock, frames - offset);
            if (longStarter)
            {
                head.offset = offset;
                head.queried = false;
                // Reuse the buffer for the final 55 frames and the next pass.
                audio.setSize (2, count, false, false, true);
            }
            audio.clear();
            midi.clear();
            for (int j = 0; ! wide && ! longStarter && j < 4; ++j)
            {
                const int at = rate / 16 + j * rate / 2 - offset;
                if (at < 0 || at >= hostBlock) continue;
                const int note = j < 2 ? 52 : 67;
                midi.addEvent (j % 2 == 0 ? MidiMessage::noteOn (1, note, .88f)
                                          : MidiMessage::noteOff (1, note), at);
            }
            const auto due = start + std::chrono::nanoseconds (1000000000LL * offset / rate);
           #if JUCE_MAC
            if (precise)
            {
                // Same absolute deadlines as the ordinary driver. Avoid
                // timer coalescing in this separate test host only.
                const auto goal = origin + ticks (1000000000ULL * offset / rate);
                const auto guard = ticks (400000), chunk = ticks (200000);
                for (;;)
                {
                    const auto now = mach_absolute_time();
                    if (now >= goal) break;
                    if (goal - now > guard)
                        mach_wait_until (std::min<uint64_t> (goal - guard, now + chunk));
                    else std::atomic_signal_fence (std::memory_order_acq_rel);
                }
            }
            else
           #endif
            if (! offline) std::this_thread::sleep_until (due);
            const auto entry = Clock::now();
            instance.processBlock (audio, midi);
            const auto end = Clock::now();
            if (! offline)
            {
                const auto us = [] (Clock::duration d) -> long long
                {
                    return std::chrono::duration_cast<std::chrono::microseconds> (d).count();
                };
                late = std::max (late, us (entry - due));
                longest = std::max (longest, us (end - entry));
                timing[b] = { due, entry, end, 0 };
            }
            if (checkRender) checkRender();
            if (longStarter && ! head.queried)
                throw std::runtime_error ("rack transport was not queried");
            for (int c = 0; c < 2; ++c)
                takes.copyFrom (2 * pass + c, offset, audio, c, 0, count);
        }
        if (wide)
        {
            std::cout << "After rendering, live load " << loadMs << " ms ";
            rackState (state(), vst, false, ! offline, scene);
        }
        instance.releaseResources();
    }
    int first = -1, differences = 0, silent = 0, gap = 0, longestGap = 0;
    // Attribute failures after capture, without changing either host pass.
    int underOne = 0, atLeastOne = 0, uncertain = 0, deferred = 0;
    int longestStart = -1;
    double energy[4] {};
    double sustained[4][9] {};
    for (int i = 0; i < frames; ++i)
    {
        bool equal = true;
        for (int c = 0; c < 4; ++c)
        {
            const float value = takes.getSample (c, i);
            if (! std::isfinite (value) || std::abs (value) > 2.f)
                throw std::runtime_error ("invalid rack comparison sample");
            energy[c] += double (value) * value;
            if (longStarter && i >= 3 * rate)
                sustained[c][i / rate - 3] += double (value) * value;
            if (c < 2 && value != takes.getSample (c + 2, i)) equal = false;
        }
        if (! equal)
        {
            if (first < 0) first = i;
            ++differences;
            ++timing[i / hostBlock].different;
            // Bound the time from submission of the last required source
            // interval to the host reading this sample. Both operations occur
            // inside their calls, so the exact time is not known. One ms is
            // the source interval length, not a CPU budget or a pass criterion.
            if (i < latency[1])
                ++uncertain;
            else
            {
                const auto pos = double (i - latency[1]) * 48000.0 / rate;
                const auto whole = static_cast<long long> (pos);
                const auto tick = (whole + (pos == whole ? 0 : 2)) / 48;
                const auto sent = ((tick + 1) * rate - 1) / 1000 / hostBlock;
                if (sent < 0 || sent > i / hostBlock)
                    ++uncertain;
                else
                {
                    const auto& source = timing[size_t (sent)];
                    const auto& target = timing[size_t (i / hostBlock)];
                    if (target.end - source.entry < std::chrono::milliseconds (1))
                        ++underOne;
                    else if (target.entry - source.end >= std::chrono::milliseconds (1))
                        ++atLeastOne;
                    else
                        ++uncertain;
                    if (target.entry - source.end >= std::chrono::milliseconds (10))
                        ++deferred;
                }
            }
        }
        if (! equal && takes.getSample (2, i) == 0.f && takes.getSample (3, i) == 0.f)
        {
            ++silent;
            if (++gap > longestGap)
            {
                longestGap = gap;
                longestStart = i + 1 - gap;
            }
        }
        else gap = 0;
    }
    // A successful waveform comparison alone says nothing about deadlines.
    // Count a late arrival separately from a call that began within its slot.
    // Measure after both captures. Do not change or re-time any audio.
    int arrivedLate = 0, finishedLate = 0, longCalls = 0;
    int lateEntryFrames = 0, lateExitFrames = 0, timelyFrames = 0;
    int compressed = 0, affected = 0;
    for (int b = 0; b < blocks; ++b)
    {
        const auto& t = timing[b];
        const int until = std::min (frames, (b + 1) * hostBlock);
        const auto deadline = timing[0].due + std::chrono::nanoseconds (1000000000LL * until / rate);
        if (t.entry >= deadline) { ++arrivedLate; lateEntryFrames += t.different; }
        else if (t.end > deadline) { ++finishedLate; lateExitFrames += t.different; }
        else timelyFrames += t.different;
        if (t.end - t.entry > deadline - t.due) ++longCalls;
        if (! t.different) continue;
        ++affected;
        // Lower bound on the available worker time for the last output tap.
        // The callback that submitted its input may have done so before exit.
        const int last = until - 1 - latency[1];
        if (last < 0) continue;
        const auto tick = lastRackSourceTick (last, until - b * hostBlock, rate);
        const auto submitted = ((tick + 1) * rate - 1) / 1000 / hostBlock;
        if (submitted >= 0 && submitted <= b && t.entry - timing[size_t (submitted)].end < std::chrono::milliseconds (1))
            ++compressed;
    }
    require (lateEntryFrames + lateExitFrames + timelyFrames == differences, "comparison timing count mismatch");
    require (underOne + atLeastOne + uncertain == differences, "source window count mismatch");
    std::cout << "Source time bounds frames=" << differences
              << " under_1ms=" << underOne << " at_least_1ms=" << atLeastOne
              << " uncertain=" << uncertain << " at_least_10ms=" << deferred
              << " gap_start=" << longestStart << " gap_frames=" << longestGap << std::endl;
    std::cout << "Host timing blocks=" << blocks << " arrived_late=" << arrivedLate
              << " finished_late=" << finishedLate << " over_budget=" << longCalls
              << " affected=" << affected << " affected_lead_below_1ms=" << compressed
              << " different_on_late_entry=" << lateEntryFrames
              << " different_on_late_exit=" << lateExitFrames
              << " different_on_time=" << timelyFrames << std::endl;
    std::cout << "Rack playback " << bundle.getFileName() << " rate=" << rate
              << " block=" << hostBlock << " load_ms=" << loadMs << " frames=" << frames << " differences=" << differences
              << " silent=" << silent << " longest_gap=" << longestGap
              << " first=" << first << " latency=" << latency[0] << "/" << latency[1]
              << " late_us=" << late << " process_us=" << longest << std::endl;
    for (auto e : energy) require (e > 1.e-10, "silent rack comparison channel");
    require (latency[0] == latency[1], "rack latency changed between playback and bounce");
    require (differences == 0, "rack playback differs from bounce");
    if (longStarter)
    {
        for (const auto& channel : sustained)
            for (auto second : channel)
                require (second > 1.e-10, "silent second after starter warmup");
        std::cout << "Starter transport " << bundle.getFileName()
                  << " bpm=110 midi=off frames=" << frames << " blocks=" << blocks
                  << " last=" << frames - (blocks - 1) * hostBlock
                  << " active_seconds_after_warmup=9" << std::endl;
    }
}

void probeRack (AudioPluginInstance& instance, const File& bundle,
                const std::function<void()>& checkRender)
{
    const bool vst = bundle.hasFileExtension ("vst3");
    require (instance.getTotalNumInputChannels() == 0, "expected rack instrument");
    if (const auto* flag = std::getenv ("RACK_COMPARE_PLAYBACK"))
        if (std::string (flag) == "1")
            return compareRack (instance, bundle, checkRender);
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
    auto render = [&] (int frames, int note, bool tap = false)
    {
        std::array<float, 2> peak {};
        for (int offset = 0; offset < frames; offset += block)
        {
            audio.clear();
            midi.clear();
            if (offset == 0 && note > 0)
                midi.addEvent (MidiMessage::noteOn (1, note, .88f), 13);
            if (offset == 0 && tap)
                midi.addEvent (MidiMessage::noteOff (1, note), 14);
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
    // Check one-sample gates through the actual host wrapper. Clear any
    // queued tail before measuring the attack of the newly restored rack.
    MemoryBlock controlState;
    for (const char* text : { @GATE_PATCHES@ })
    {
        const auto gate = String::fromUTF8 (text);
        const auto updated = rackState (saved, vst, true, false, {}, gate);
        if (gate.contains ("\"id\":\"plaits\"")) controlState = updated;
        instance.setStateInformation (updated.getData(), int (updated.getSize()));
        render (rate / 8, 0);
        silent (render (rate / 32, 0));
        rackState (state(), vst, false, false, {}, gate);
        const auto attack = render (rate / 5, 60, true);
        require (std::max (attack[0], attack[1]) > 1.e-6f, "short MIDI gate was silent");
    }
    std::cout << "Short gates " << bundle.getFileName() << " rate=" << rate << " passed=7" << std::endl;
    // Check the delivered controller messages using the same host and
    // restored instrument as the gate tests. A held wheel must audibly
    // affect its own voice. A pedal reset must release a lifted key.
    require (controlState.getSize() > 0, "missing controller fixture");
    enum class Gesture { dry, foreignWheel, bend, centre, wheelReset, lift, pedalReset, foreignReset, hold };
    for (int channel : { 1, 16 })
    {
        const int other = 17 - channel;
        const auto take = [&] (Gesture gesture)
        {
            // The AU host does not forward AudioProcessor::reset(). Reset
            // the unit itself so every take starts at the same sample phase.
           #if JUCE_MAC
            if (! vst)
            {
                struct ResetUnit final : ExtensionsVisitor
                {
                    bool done = false;
                    void visitAudioUnitClient (const AudioUnitClient& client) override
                    {
                        done = AudioUnitReset (client.getAudioUnitHandle(), kAudioUnitScope_Global, 0) == noErr;
                    }
                } resetUnit;
                instance.getExtensions (resetUnit);
                require (resetUnit.done, "could not reset AU before controller test");
            }
            else
           #endif
                instance.reset();
            instance.setStateInformation (controlState.getData(), int (controlState.getSize()));
            render (rate / 8, 0);
            silent (render (rate / 32, 0));
            const bool pedal = gesture == Gesture::lift || gesture == Gesture::pedalReset
                            || gesture == Gesture::foreignReset || gesture == Gesture::hold;
            const int length = pedal ? (rate * 3 / 2 + block - 1) / block : 128;
            std::vector<float> pcm;
            pcm.reserve (2 * block * length);
            for (int i = 0; i < length; ++i)
            {
                audio.clear();
                midi.clear();
                if (i == 0) midi.addEvent (MidiMessage::noteOn (channel, 60, .88f), 4);
                if (pedal)
                {
                    if (i == 4) midi.addEvent (MidiMessage::controllerEvent (channel, 64, 127), 11);
                    if (i == 7) midi.addEvent (MidiMessage::noteOff (channel, 60), 33);
                    if (i == 10 && gesture != Gesture::hold)
                        midi.addEvent (MidiMessage::controllerEvent (gesture == Gesture::foreignReset ? other : channel,
                                                                    gesture == Gesture::lift ? 64 : 121, 0), 6);
                }
                else
                {
                    if (i == 6 && gesture != Gesture::dry)
                        midi.addEvent (MidiMessage::pitchWheel (gesture == Gesture::foreignWheel ? other : channel, 12288), 11);
                    if (i == 9 && gesture == Gesture::centre) midi.addEvent (MidiMessage::pitchWheel (channel, 8192), 1);
                    if (i == 9 && gesture == Gesture::wheelReset) midi.addEvent (MidiMessage::controllerEvent (channel, 121, 0), 1);
                }
                instance.processBlock (audio, midi);
                if (checkRender) checkRender();
                for (int c = 0; c < 2; ++c)
                    pcm.insert (pcm.end(), audio.getReadPointer (c), audio.getReadPointer (c) + block);
            }
            require (std::all_of (pcm.begin(), pcm.end(), [] (float x) { return std::isfinite (x); }),
                     "invalid controller test audio");
            return pcm;
        };
        const auto dry = take (Gesture::dry);
        require (dry == take (Gesture::dry), "controller baseline not repeatable after reset");
        const auto bent = take (Gesture::bend), centre = take (Gesture::centre);
        require (dry != bent && bent != centre, "inaudible pitch bend or centring");
        require (dry == take (Gesture::foreignWheel), "wheel moved another channel");
        require (centre == take (Gesture::wheelReset), "reset did not centre wheel");
        const auto sustained = take (Gesture::hold), lifted = take (Gesture::lift);
        const auto sounding = [] (const std::vector<float>& pcm)
        {
            return std::any_of (pcm.end() - 8 * block, pcm.end(), [] (float x) { return std::abs (x) > 1.e-6f; });
        };
        require (sounding (sustained) && ! sounding (lifted), "pedal fixture did not hold and release");
        require (sustained == take (Gesture::foreignReset), "reset released another channel");
        require (lifted == take (Gesture::pedalReset), "reset left a sustained voice");
        std::cout << "Rack controllers " << bundle.getFileName() << " rate=" << rate
                  << " channel=" << channel << " wheel=ok pedal=ok" << std::endl;
    }
    instance.releaseResources();
    std::cout << "OK " << bundle.getFileName() << " 0->2 rate=" << rate << " block=" << block
              << " peak=" << std::max (peak[0], peak[1]) << " midi=ok release=ok mute=ok"
              << " recall=ok stateBytes=" << saved.getSize() << std::endl;
}

'''
fixtures = subprocess.check_output(["node", "Derived/Rack/tests/fixtures.mjs"], text=True)
gates = []
for line in fixtures.splitlines():
    name, raw = line.split("\t", 1)
    if name in {"plaits", "braids", "edges", "elements", "tides", "tides2", "inflection"}:
        patch = json.loads(raw)
        patch.update(nodes=patch["nodes"][:1], running=False, midi="n1")
        gates.append(json.dumps(json.dumps(patch, separators=(",", ":"))))
if len(gates) != 7:
    raise RuntimeError("Missing short MIDI gate fixtures")
extra = extra.replace("@GATE_PATCHES@", ",\n".join(gates))
source = source.replace(anchor, extra + anchor)
source = source.replace(layout, layout + '''
    if (basename == "Studio Rack")
        return probeRack (instance, bundle, checkRender);''')
path.write_text('#include "../../Rack/tests/SourceTiming.h"\n'
                "#include <array>\n#include <algorithm>\n#include <chrono>\n#include <cstdlib>\n#include <thread>\n#include <vector>\n#include <atomic>\n#if defined(__APPLE__)\n#include <mach/mach_time.h>\n#include <pthread/qos.h>\n#endif\n" + source)
