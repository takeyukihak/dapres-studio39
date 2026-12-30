# D’APRÈS / Studio Rack

**Mac development build 0.8.0 · 80.1**

The root README and checksums describe the 0.7.5 release. The Rack directory and its build workflow extend that snapshot. The original sources, plug-in IDs and parameter IDs stay in place.

## One instrument track

Open **Studio Rack** as a stereo software instrument. The starter patch uses Map to articulate and pitch Resonance. The two outputs from Resonance go to Frost. **Listen** marks the module feeding the host with a red dot. **Play** runs the patch while the host transport is stopped. **Sync** follows the host tempo. **MIDI** selects a note destination.

Use **+ Module** or **Duplicate**. Drag a title to place a module. Drag from one socket to another, or click both ends. **Cables** also gives access to the socket list and the amount and polarity of each connection. Hold Option to reach a control under a cable. Double-click a title to focus a module. Click the zoom percentage to fit the patch.

**Hardware** and **Imprint** share the same signal graph. The session stores positions, connections, parameters, the listening point and the view. Switching views preserves the running instruments. Reopening a session restarts transient audio buffers and oscillator histories.

The patch can hold up to 32 instances and 128 connections, including repeated instruments. Those limits describe the patch format. Live capacity depends on the instruments, the machine and the buffer. The engine processes 48 samples at 48 kHz per step and reports latency to the host. Host MIDI events are collected within a step. Studio Rack has a stereo output and no host audio input. Use the individual effects to process audio tracks.

If the processor falls behind during live playback, a module without a path to **Listen** may show **Idle**. Its clock pauses. Connect it to the monitored path or choose it with **Listen** to resume. Feedback, control signals, rear connections and DIN are included in the active path. An overrun warning means some live audio was missed. Offline rendering processes the full graph in order.

## Individual plug-ins

Each of the 29 existing instruments and effects has **Imprint** and **Hardware** tabs. Both write to the same host parameters. The Hardware tab includes the active panel controls and a parameter list for the selected program. Faded controls have no corresponding parameter in the current program. Individual plug-in jacks are reference marks. Cables are local to a Studio Rack instance.

## Build and verification

Use a clean checkout on macOS with Xcode command-line tools, CMake 3.22 or newer, Python 3.12 or newer, Node 22 or newer and npm. Run from the repository root. The scripts use a fresh Derived directory. The first step obtains esbuild 0.28.2. JUCE 8.0.12 and the Studio snapshot are included.

```sh
bash Rack/kit/setup.sh
bash Rack/kit/test-mac.sh
bash Rack/kit/validate.sh rack
bash Rack/kit/stress.sh
bash Rack/kit/singles.sh
bash Rack/kit/validate.sh singles
python3 Rack/kit/installer.py singles
```

The builds target Apple silicon and Intel, macOS 12 or later. The local packages use ad hoc signatures for the plug-in bundles and unsigned installer containers. Developer ID distribution and Apple notarization are separate release steps. The workflow exercises auval only on the disposable macOS runner. No signing keys are included. The installer for the individual plug-ins targets their existing system paths and can replace earlier installations. Studio Rack has a separate identifier and its own installer.

## Sources and licensing

The installed rack uses compiled DSP modules from the bundled firmware. The generated Clouds translation in kit/clouds.c.xz.b64 comes from studio/clouds.wasm in the included archive using WABT 1.0.36. The generation steps are recorded in kit/bindings.py. The graphical editor uses local files from the installed bundles. Audio continues with the editor closed. The panel artwork and hardware layouts retain CC BY-SA 3.0. See the panel notice in the embedded Studio snapshot and the installed studio/faces/README.txt. Existing components keep their licences. New original code without a separate designation uses AGPL-3.0-only. See LICENSE, DISTRIBUTION.md, Credits.txt, Notices.txt, Native/THIRD_PARTY.md and Native/licenses.
