# D’APRÈS Studio 39 for Windows

This branch builds the 29 individual instruments and effects as x64 VST3 plug-ins. It keeps the plug-in identifiers and the program layout of Studio 39 for Mac 0.7.5. Studio Rack is developed separately.

## Build

Start in a clean checkout on x64 Windows with Visual Studio 2022 C++ tools, the Windows SDK, LLVM with clang-cl, Ninja, CMake 3.22 or newer and Python 3.11 or newer. The JUCE sources are included. Use a short path with no special characters. From the repository root in Command Prompt, run

```bat
call Native\windows\build.cmd
python Native\windows\package.py
```

The first command applies the Windows compatibility edits to the checked-out source before building. Use a separate checkout for other platforms. The Windows scripts and build settings are the source of these edits. The original Mac checksums in the repository describe the original Mac source, before applying the Windows edits.

The second command stages the 29 bundles, runs an independent JUCE host on each one at 44.1, 48 and 96 kHz and prepares a ZIP upon success. The host checks stereo buses, MIDI where applicable, output, and parameter recall at a buffer size of 127 frames. The native host tests do not cover every DAW, user interface or real-time playback configuration.

The generated release archive contains all 29 individual VST3 bundles and notices. Copy the Dapres folder into C:\Program Files\Common Files\VST3 and ask your host to rescan. Leave each bundle intact. No account or activation is required. These Windows builds have no Authenticode signature.

See DISTRIBUTION.md and Native/THIRD_PARTY.md for the licences that apply to the source and components. The Apple signing and notarization notes in the parent project apply to the Mac release only.
