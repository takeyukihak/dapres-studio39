// D’APRÈS validation host. One invocation per bundle, no plug-in installation.
#include <juce_audio_processors_headless/juce_audio_processors_headless.h>
#include <cmath>
#include <functional>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <type_traits>

#if JUCE_MAC
 #include <AudioToolbox/AudioToolbox.h>
 #include <CoreFoundation/CoreFoundation.h>
#endif

namespace {
using namespace juce;
constexpr int block = 127;
int rate = 48000;  // Single run per process.
void require (bool ok, const String& reason)
{
    if (! ok)
        throw std::runtime_error (reason.toStdString());
}

#if JUCE_MAC
// AUv2 discovery normally resolves an identifier through the installation
// registry. Load this exact bundle in an isolated process and bind its
// exported factory for this process's lifetime. Reject an older installed
// copy if it shadows the registered component. Nothing is copied to Library.
struct LocalAU
{
    std::unique_ptr<std::remove_pointer_t<CFBundleRef>, decltype (&CFRelease)>
        bundle { nullptr, &CFRelease };
    AudioComponent component = nullptr;

    explicit LocalAU (const String& path)
    {
        const auto* bytes = reinterpret_cast<const UInt8*> (path.toRawUTF8());
        auto url = CFURLCreateFromFileSystemRepresentation (nullptr, bytes,
                             static_cast<CFIndex> (path.getNumBytesAsUTF8()), true);
        require (url != nullptr, "invalid component URL");
        bundle.reset (CFBundleCreate (nullptr, url));
        CFRelease (url);
        require (bundle != nullptr, "cannot open component bundle");

        auto entries = static_cast<CFArrayRef> (
            CFBundleGetValueForInfoDictionaryKey (bundle.get(), CFSTR ("AudioComponents")));
        require (entries && CFGetTypeID (entries) == CFArrayGetTypeID() && CFArrayGetCount (entries) == 1,
                 "expected one AudioComponents entry");
        auto info = static_cast<CFDictionaryRef> (CFArrayGetValueAtIndex (entries, 0));
        require (info && CFGetTypeID (info) == CFDictionaryGetTypeID(), "invalid AU metadata");

        auto field = [info] (CFStringRef key)
        {
            auto value = static_cast<CFStringRef> (CFDictionaryGetValue (info, key));
            require (value && CFGetTypeID (value) == CFStringGetTypeID(), "missing AU metadata field");
            return value;
        };
        auto fourcc = [&field] (CFStringRef key)
        {
            char s[5] {};
            auto value = field (key);
            require (CFStringGetLength (value) == 4 &&
                     CFStringGetCString (value, s, sizeof s, kCFStringEncodingASCII), "invalid AU fourcc");
            return (UInt32 (s[0]) << 24) | (UInt32 (s[1]) << 16) | (UInt32 (s[2]) << 8) | UInt32 (s[3]);
        };
        AudioComponentDescription d {};
        d.componentManufacturer = fourcc (CFSTR ("manufacturer"));
        d.componentType = fourcc (CFSTR ("type"));
        d.componentSubType = fourcc (CFSTR ("subtype"));
        require (d.componentManufacturer == 0x44617072u    // Dapr
                 && (d.componentType == kAudioUnitType_MusicDevice || d.componentType == kAudioUnitType_Effect),
                 "unexpected AU manufacturer or type");
        int version = 0;
        auto value = static_cast<CFNumberRef> (CFDictionaryGetValue (info, CFSTR ("version")));
        require (value && CFGetTypeID (value) == CFNumberGetTypeID()
                 && CFNumberGetValue (value, kCFNumberIntType, &version) && version > 0, "invalid AU version");

        require (CFBundleLoadExecutable (bundle.get()), "cannot load AU executable");
        auto factory = reinterpret_cast<AudioComponentFactoryFunction> (
            CFBundleGetFunctionPointerForName (bundle.get(), field (CFSTR ("factoryFunction"))));
        require (factory != nullptr, "missing exported AU factory");
        component = AudioComponentRegister (&d, field (CFSTR ("name")), static_cast<UInt32> (version), factory);
        require (component != nullptr, "process-local AU registration failed");
        require (AudioComponentFindNext (nullptr, &d) == component, "another AU shadows the staged bundle");
    }

    AudioUnit verify (AudioPluginInstance& instance) const
    {
        struct Visitor final : ExtensionsVisitor
        {
            AudioUnit unit = nullptr;
            void visitAudioUnitClient (const AudioUnitClient& client) override
            {
                unit = client.getAudioUnitHandle();
            }
        } visitor;
        instance.getExtensions (visitor);
        require (visitor.unit && AudioComponentInstanceGetComponent (visitor.unit) == component,
                 "AU instance does not match the staged bundle");
        return visitor.unit;
    }
};
#endif

void probe (AudioPluginInstance& instance, const File& bundle,
            const std::function<void()>& checkRender = {})
{
    const auto basename = bundle.getFileNameWithoutExtension();
    const auto ins = instance.getTotalNumInputChannels();
    const bool instrument = ins == 0;
    require (instance.getName() == basename,
             "product name mismatch, actual " + instance.getName());
    require ((ins == 0 || ins == 2) && instance.getTotalNumOutputChannels() == 2,
             "unexpected audio layout");
    require (instrument == instance.acceptsMidi(), "unexpected MIDI support");

    instance.setRateAndBufferSizeDetails (rate, block);
    instance.prepareToPlay (rate, block);
    juce::AudioBuffer<float> audio (2, block);
    MidiBuffer midi;
    auto render = [&]
    {
        instance.processBlock (audio, midi);
        if (checkRender)
            checkRender();
        midi.clear();
        float peak = 0.f;
        for (int c = 0; c < 2; ++c)
            for (int n = 0; n < block; ++n)
            {
                const auto v = audio.getSample (c, n);
                if (! std::isfinite (v))
                    throw std::runtime_error ("non-finite sample");
                peak = std::max (peak, std::abs (v));
            }
        return peak;
    };

    AudioProcessorParameter* level = nullptr;
    for (auto* parameter : instance.getParameters())
        if (parameter->getName (128) == "Output")
            level = parameter;
    require (level != nullptr, "Output parameter not found");
    audio.clear();
    render();
    const float initial = level->getValue();
    require (std::isfinite (initial) && initial > .4f && initial <= 1.f, "unexpected Output default");
    // Save a non-default value to distinguish a real recall from a reset.
    constexpr float sentinel = .375f;
    level->setValueNotifyingHost (sentinel);
    audio.clear();
    render();
    require (std::abs (level->getValue() - sentinel) < .001f, "Output sentinel failed");
    MemoryBlock saved;
    instance.getStateInformation (saved);
    require (! saved.isEmpty(), "empty plug-in state");
    level->setValueNotifyingHost (.125f);
    audio.clear();
    render();
    require (std::abs (level->getValue() - .125f) < .001f, "Output did not change");
    instance.setStateInformation (saved.getData(), static_cast<int> (saved.getSize()));
    audio.clear();
    render();
    require (std::abs (level->getValue() - sentinel) < .001f, "Output not recalled");
    level->setValueNotifyingHost (initial);
    for (int k = 0; k < 45; ++k)
    {
        audio.clear();
        render();
    }
    require (std::abs (level->getValue() - initial) < .001f, "Output reset failed");

    float peak = 0.f;
    bool changed = false;
    juce::AudioBuffer<float> dry (2, block);
    const int frames = basename == "Map" ? rate * 2 : rate / 2;
    for (int offset = 0; offset < frames; offset += block)
    {
        audio.clear();
        if (instrument)
        {
            if (offset == 0)
                midi.addEvent (MidiMessage::noteOn (1, 52, .88f), 13);
        }
        else
        {
            for (int c = 0; c < 2; ++c)
                for (int n = 0; n < block; ++n)
                    audio.setSample (c, n, .3f * std::sin ((offset + n) * (c + 1) * 1020.0 / rate));
            dry.makeCopyOf (audio, true);
        }
        peak = std::max (peak, render());
        if (! instrument && ! changed)
            for (int c = 0; c < 2; ++c)
                for (int n = 0; n < block; ++n)
                    if (std::abs (audio.getSample (c, n) - dry.getSample (c, n)) > 1.e-6f)
                        changed = true;
    }
    if (instrument)
        midi.addEvent (MidiMessage::noteOff (1, 52), 0);
    audio.clear();
    render();
    require (peak > 0.f, "silent after excitation");
    require (instrument || changed, "effect passed through the entire stimulus unchanged");
    instance.releaseResources();
    std::cout << "OK " << bundle.getFileName() << " " << ins << "->2"
              << " rate=" << rate << " block=" << block << " peak=" << peak
              << " recall=ok stateBytes=" << saved.getSize() << std::endl;
}

void checkBundle (const File& bundle)
{
    require (bundle.isDirectory(), "missing plug-in bundle");
    const auto path = bundle.getFullPathName();
    if (bundle.hasFileExtension ("vst3"))
    {
        VST3PluginFormatHeadless format;
        OwnedArray<PluginDescription> descriptions;
        format.findAllTypesForFile (descriptions, path);
        require (descriptions.size() == 1, "expected one VST3 class");
        String error;
        auto instance = format.createInstanceFromDescription (*descriptions[0], rate, block, error);
        require (instance != nullptr, "VST3 creation failed " + error);
        probe (*instance, bundle);
        return;
    }
   #if JUCE_MAC
    if (bundle.hasFileExtension ("component"))
    {
        LocalAU staged (path);
        AudioUnitPluginFormatHeadless format;
        PluginDescription description;
        description.fileOrIdentifier = path;
        String error;
        auto instance = format.createInstanceFromDescription (description, rate, block, error);
        require (instance != nullptr, "AU creation failed " + error);
        const auto unit = staged.verify (*instance);
        probe (*instance, bundle, [unit]
        {
            // JUCE's headless AU host does not propagate AudioUnitRender errors.
            OSStatus status = noErr;
            UInt32 size = sizeof status;
            const auto query = AudioUnitGetProperty (unit, kAudioUnitProperty_LastRenderError,
                                                     kAudioUnitScope_Global, 0, &status, &size);
            if (query != noErr || size != sizeof status || status != noErr)
                throw std::runtime_error ("AU render status " + std::to_string (status)
                                          + ", query " + std::to_string (query));
        });
        return;
    }
   #endif
    throw std::runtime_error ("unsupported bundle extension");
}
}

int main (int argc, char** argv)
{
    try
    {
        require ((argc == 2 || argc == 3) && juce::File::isAbsolutePath (juce::String::fromUTF8 (argv[1])),
                 "usage: DapresProbe /absolute/path/to/Product.{vst3,component} [44100|48000|96000]");
        if (argc == 3)
        {
            const std::string hz (argv[2]);
            require (hz == "44100" || hz == "48000" || hz == "96000", "unsupported test rate");
            rate = std::stoi (hz);
        }
        juce::ScopedJuceInitialiser_GUI init;
        checkBundle (juce::File (juce::String::fromUTF8 (argv[1])));
        return 0;
    }
    catch (const std::exception& e)
    {
        std::cerr << "FAIL " << (argc > 1 ? argv[1] : "") << " " << e.what() << std::endl;
        return 1;
    }
}
