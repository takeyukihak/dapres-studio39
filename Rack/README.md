# D’APRÈS / Studio Rack

**Studio Rack 0.8.3 · 83.23 / Mac development build**

The root README and checksums describe the 0.7.5 release. The Rack directory and its build workflow extend that snapshot. The original sources, plug-in IDs and parameter IDs stay in place.

## One instrument track

Open **Studio Rack** as a stereo software instrument. The starter patch uses Map to articulate and pitch Resonance. The two outputs from Resonance go to Frost. **Listen** marks the module feeding the host with a red dot. **Play** runs the patch while the host transport is stopped. **Sync** follows the host tempo. **MIDI** selects a note destination.

Use **+ Module** or **Duplicate**. Drag a title to place a module. Drag from one socket to another, or click both ends. **Cables** also gives access to the socket list and the amount and polarity of each connection. Hold Option to reach a control under a cable. Double-click a title to focus a module. Click the zoom percentage to fit the patch.

**Hardware** and **Imprint** share the same signal graph. The session stores positions, connections, parameters, the listening point and the view. Switching views preserves the running instruments. Reopening a session restarts transient audio buffers and oscillator histories.

The patch can hold up to 32 instances and 128 connections, including repeated instruments. Those limits describe the patch format. Live capacity depends on the instruments, the machine and the buffer. The engine processes 48 samples at 48 kHz per step and reports latency to the host. Host MIDI events are collected within a step. A press and release within the same step can still sound a one-step attack. Loading a patch clears pending MIDI from the previous patch, including sustain and note events. Studio Rack has a stereo output and no host audio input. Use the individual effects to process audio tracks.

In live patches with more than eight modules, and in smaller patches after a missed audio deadline, a module without a signal path to **Listen** may show **Idle**. The fixed +5 V output of Reference is independent of its monitor controls. A branch feeding only those controls can pause until the monitor is selected. Its clock pauses. Connect it to the monitored path or choose it with **Listen** to resume. Feedback, control signals, rear connections and DIN are included in the active path. An overrun warning means some live audio was missed. If part of an interval is late, playback resumes at the first sample still available at its original position. The queue holds up to 512 one-millisecond requests. Its capacity does not change the reported latency. The worker advances envelope, clock and feedback state through missed intervals while it can catch up. If the backlog keeps growing or the queue approaches capacity, the worker can discard intervals the host has already reported missing. A severe overload can therefore change the subsequent sound. Pending MIDI messages survive a full audio queue in their original order. Exhausting the 64-event MIDI buffer triggers an emergency release. Offline rendering processes the full graph in order.

During main-thread playback setup, the host can wait up to one second for the previous audio history to clear. Silent pre-roll on a cleared, stopped patch leaves its voices ready for the first note. Transport resets and live audio callbacks do not wait.

When a project is restored on the main thread before the first render, the host can spend up to five seconds waiting for the patch to be ready. Large patches take longer to open. When the host is waiting, independent voices can warm up in groups of up to eight intervals. The last second of the wait is reserved for clearing this temporary history before live playback. A later recall can replace a pending one at the same audio boundary. A mute, level change or recall leaves earlier queued audio intact. A display error during preparation is reported separately and leaves the accepted patch in place. Edits during playback and the live audio callback never wait for this preparation.

The live worker wakes on input. It measures the post-envelope signal once per block and defers display updates during bursts. The processing lead is fixed at preparation time. It reserves 16 ms plus four maximum host blocks, capped at 34 ms per block. Intel hosts reserve one additional block capped at 20 ms. For unusually large buffers it reserves at least 16 ms plus one host block, with the latter capped at 200 ms. At 48 kHz and block sizes 127, 512 and 1,024, the reported delay is 1,276, 2,816 and 4,864 samples on Apple silicon, or 1,403, 3,328 and 5,824 samples on Intel. This affects live MIDI response. It does not change the patch clock.

When a patch loads with at least twelve modules and ten independent sources upstream of Listen, three workers can process it in parallel. They use separate execution contexts so the host cannot serialize them on one shared lock. They exchange voltage buffers in dependency order. Independent sources can process up to eight already queued 1 ms intervals in one dispatch. Every interval keeps its own MIDI events, transport and voltage buffers. The worker responsible for Listen delivers each stereo interval as soon as it is ready. Later intervals cannot hold it back. Feedback paths retain one dispatch per interval. Feedback connections keep their one-block delay. Each instrument stays on its original worker when a cable moves. A smaller rack expanded during playback stays on its current processor until the next cold load. During an idle preset recall, the three contexts can warm up before playback. Incoming host audio requests interrupt this preparation. The warm-up data is discarded and the graph starts again from the saved settings. Edits and resets run concurrently on the three workers, between spans. A host reset keeps the loaded patch and clears all worker histories. Each restart begins with an empty input queue, even while the worker is finishing the previous buffer. Loading a project after reset also discards edits pending on the previous timeline. A second prepare before the first render can reuse the cleared state. A strike made after preparation survives a pending host reset. Switching between two already validated pages reuses the saved state until the next patch edit. Offline and live playback share the same voice assignments. The test harness separately renders the full graph on a single worker for comparison.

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

The plug-in checks compare live output with an offline pass at 44.1, 48 and 96 kHz. A separate 29-module check starts with live playback immediately after restoring the patch on a fresh instance at 48 and 96 kHz. It compares Imprint with Hardware, checks all 28 connections and reports the load time separately. A single differing stereo frame fails either comparison. For a failed playback comparison after installation, the test host also compares playback on a higher-priority clock. That measurement cannot turn a failure into a pass.

The paced check exercises the starter, 29 independent modules, 29 and 32 modules in feedback rings, MIDI with 48 view changes, 8,192-frame callbacks at 44.1 kHz, and 29 simultaneously active modules feeding one output at both 48 and 96 kHz. A ring through a fixed rail needs fewer running processors than its panel count. The check captures twelve seconds per patch and compares every stereo frame with a fresh full-graph render. An overrun, a nonfinite sample, a silent test or a single differing frame fails the check. A separate check switches straight from an offline bounce to live playback at 256 frames per callback. It repeats after a host reset without reloading the patch and compares all 61,952 stereo frames. A controlled worker pause tests the first 4,800 stereo frames after 85 missed intervals. Two successive interruptions check the next 9,600 stereo frames. A separate overflow test switches directly into a bounce with a gap in the live input queue. These forced interruptions are separate from the zero-miss paced checks. The Mac workflow also installs the package on a temporary runner and compares its installed files with the staged bundles. The host probe and auval do not exercise Logic Pro.

The builds target Apple silicon and Intel, macOS 12 or later. The local packages use ad hoc signatures for the plug-in bundles and unsigned installer containers. Developer ID distribution and Apple notarization are separate release steps. The workflow exercises auval only on the disposable macOS runner. No signing keys are included. The installer for the individual plug-ins targets their existing system paths and can replace earlier installations. Studio Rack has a separate identifier and its own installer.

On the signing Mac, `bash Rack/kit/distribute.sh check` verifies access to the existing Developer ID pair and notary profile. After validation, `bash Rack/kit/distribute.sh release rack` signs a fresh copy, builds and checks the installer, submits it once, and staples the accepted ticket. Run the same command to resume an interrupted request. `bash Rack/kit/distribute.sh verify rack` checks the resulting installer and checksum. The script keeps the original bundles intact and never publishes a download.

## Sources and licensing

The installed rack uses compiled DSP modules from the bundled firmware. The generated Clouds translation in kit/clouds.c.xz.b64 comes from studio/clouds.wasm in the included archive using WABT 1.0.36. The generation steps are recorded in kit/bindings.py. The graphical editor uses local files from the installed bundles. Audio continues with the editor closed. The panel artwork and hardware layouts retain CC BY-SA 3.0. See the panel notice in the embedded Studio snapshot and the installed studio/faces/README.txt. Existing components keep their licences. New original code without a separate designation uses AGPL-3.0-only. See LICENSE, DISTRIBUTION.md, Credits.txt, Notices.txt, Native/THIRD_PARTY.md and Native/licenses.
