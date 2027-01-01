# D’APRÈS / Studio Rack

**Studio Rack 0.8.3 · 83.88 / Mac development source**

> **Preview · Known audio dropouts**
>
> Audio can cut out even with the three-module starter patch. The risk also depends on the sample rate, host buffer and timing. An offline bounce can sound different from what you heard while playing.
>
> Test in a copy of your project. If you hear a dropout, try a simpler patch or increase the audio buffer. A larger buffer adds latency and may still leave gaps. Listen back to each export. Avoid using this build on stage or in a recording session where a missed note would matter.
>
> Mac host testing of 83.88, distribution signing and notarization are pending.

### Dial edits on a fixed pitch bus

Build 83.88 is a development candidate. With a fixed set of sources feeding the pitch input of Inflection, moving the five main dials on any of the 29 panels now keeps the direct renderer running. Previously, an edit on 24 of the panels could transfer playback to the graph worker. If that worker was late, restoring the dial did not recover direct playback.

The regression tests check the dial destination and compare both channels with an independent bounce while deliberately holding back the worker. A separate timed run changes the dials every half second. It reports missing output frames, worker misses and callback time separately. An unchanged voltage or a closed gate may leave the monitored sound unchanged. These checks do not establish glitch-free playback on other routings or in a DAW.

### Playback and timing

The starter patch reads pitch at each of the two points where Resonance uses it. Trigger edges are still detected at every sample. Fixed circuit connections can share identical clock calculations. Each circuit keeps its own filter history and advances every sample. The host reads both channels together, including when a live performance crosses into a bounce.

At 48 kHz the output follows the internal sample index directly. At other rates the four interpolation samples share a lookup when they fall inside the same block. Positions crossing a block boundary still resolve each sample separately. On the fixed pitch bus, the additional control sources still advance the full block and transfer only the final value the destination reads.

### Recovery after a missed deadline

When you change a connection or start a bounce, the graph needs the timing of every note and control change. Rapid pitch bends and tempo changes used to fill the history even when each step carried just one event. Playback could still sound right while the next bounce started out of step.

Direct playback now stores the timing of each millisecond separately from the MIDI events it carries. A change of tempo takes no MIDI space. Notes, bends and releases keep their order. An interval is accepted in full or reported as an overrun.

The history holds up to 8,192 internal milliseconds and 131,072 event slots. Ordinary and offline requests reserve a full packet of 128 slots each. Dense input can reach the limit earlier. These limits do not guarantee uninterrupted playback. The graph must still process the history. The host buffer and reported latency are unchanged.

Independent voices can continue advancing through a temporary backlog. This preserves their position for the next audible block and an immediate bounce. It cannot restore sound that the host has already missed. Under sustained load this can delay recovery. The normal limit is twelve windows of 64 internal ticks. If a batch reduces both the number of overdue intervals and the queue depth by its full length, that progress can extend recovery within the remaining queue headroom. A rising backlog cancels the extension. A long interruption can still leave the voices out of step.

### When playback dropped out

In a short playback and offline bounce comparison on macOS 15.8.3 (arm64), **build 83.26** produced the following results. Each time is the longest continuous gap in playback while the bounce contained audio. “Matched” means the two renders agreed in that run.

| Patch | Sample rate | Host block | AU | VST3 |
| --- | ---: | ---: | ---: | ---: |
| Starter, 3 modules | 44.1 kHz | 127 frames | Matched | Matched |
| Starter, 3 modules | 48 kHz | 127 frames | Matched | Matched |
| Starter, 3 modules | 96 kHz | 127 frames | Matched | 4.4 ms |
| 29 active modules, just after loading | 48 kHz | 1,024 frames | Matched | 48.3 ms |
| 29 active modules, just after loading | 96 kHz | 1,024 frames | 61.6 ms | 27.6 ms |

The 127-frame block is a test condition. No buffer size or module count guarantees uninterrupted playback. A separate **83.28** development test on Linux also found gaps with the starter patch at 48 kHz and 128 frames. The Mac results above apply to 83.26 only.

The root README and checksums describe the 0.7.5 release. The Rack directory and its build workflow extend that snapshot. The original sources, plug-in IDs and parameter IDs stay in place.

## Direct playback and recall

The default Marbles, Rings and Clouds patch can render directly on the host audio thread. The same firmware runs in the graph worker for panel state, patch edits and offline comparison. This uses extra memory and processing time. Output agreement alone does not establish that a host met its audio deadlines.

The direct path also keeps the starter voices running with MIDI reception off. Switching the destination clears held notes, pedal and bend state. The direct path follows changes to the fifteen main dials, page, mute, level, Play and tempo sync. It supports listening to Rings or Clouds. Marbles can feed the pitch and strum inputs on Rings. The seven outputs from Marbles and the Odd and Even outputs from Rings can feed the audio inputs on Clouds. A single input can sum several cables in either polarity. The strum and left audio jacks must stay connected. With the right input free, the left signal reaches both channels.

With MIDI off, each of the 29 instruments can play its default program directly on the host audio thread. Listen to one panel on its own or patch Plaits output 0 to the pitch input of any one panel, including a second Plaits. The five main dials, whole MIDI note numbers from 12 to 105 and the cable amount can change during playback.

Other connections, panel actions and unsupported settings use the existing graph worker. After a change to another signal path, a full restore of a supported patch is required to restart direct processing. A page or dial edit alone never restarts it. The full rack still requires real-time testing.

A host can start an offline bounce during playback without resetting the rack. At that boundary the worker finishes queued input that is still available, including intervals still in the latency buffer and those whose output deadlines have passed. This preserves the state of the voices for the export. It cannot replace audio already missed during playback or recover input discarded before the switch. The host may wait for that work during the export.

## Playback after editing while the host is idle

Changing the view leaves the playback queue free for sound changes. Each page still reaches the editor and the saved state. The idle test switches views 256 times before resuming, holds the graph for 250 ms and compares the first notes and the subsequent bounce with a separate render. Both the starter and the 29-module patch include a volume-change control.

## Development checks for pitch modulation

Inflection samples the pitch bus once per millisecond. Each connected instrument still runs its complete synthesis and filtering cycle. For this route only, the monitor can omit output conversions between successive readings. A cable with its amount at zero still advances its source. The nine fixed circuits share their audition source and the reference output stays at five volts. The panel and stereo monitor use the full output path.


Up to 28 sources can modulate the pitch input of Inflection directly during playback. Each source can appear once. Output 0 from each source connects to Pitch with its own amount and polarity. This path requires the default programs and Listen on Inflection. MIDI can be Off. With Multi in the patch, Auto or an explicit selection of that Multi also works. The five main dials on Plaits, Braids, Elements, Clouds and Beads can vary. The other instruments keep their default settings. Changes outside these conditions use the graph worker.

The default Multi allocates notes across four voices. When only its first pitch output is patched, a new note assigned to another voice can leave that cable unchanged. Changing from Off to a MIDI receiver during playback returns the patch to the graph worker until a full restore.

A long stream of pitch bend or modulation while stopped used to fill the receiver queue and discard an attack. Under pressure, the receiver keeps the last simultaneous pitch bend and modulation value per channel between other MIDI messages. Other dense message streams can still exhaust the queue. The 29-instrument playback test covers this particular patch. Other patches can put a different load on the host. A rendered waveform can match an offline bounce even if the audio driver receives it late.

A full restore starts with the saved contour, including when the previous patch used a different contour or mode under the same key. Switching panel views preserves the sound. Changing which voices are present returns playback to the graph worker until a supported patch is restored. The plug-in prepares the additional voices at construction to handle project loads on a host background thread. This increases memory use even when the voices are idle.

## One instrument track

Open **Studio Rack** as a stereo software instrument. The starter patch uses Map to articulate and pitch Resonance. The two outputs from Resonance go to Frost. **Listen** marks the module feeding the host with a red dot. **Play** runs the patch while the host transport is stopped. **Sync** follows the host tempo. **MIDI** selects a note destination.

Use **+ Module** or **Duplicate**. Drag a title to place a module. Drag from one socket to another, or click both ends. **Cables** also gives access to the socket list and the amount and polarity of each connection. Hold Option to reach a control under a cable. Double-click a title to focus a module. Click the zoom percentage to fit the patch.

The rack updates the lights on visible panels and redraws visible Imprint canvases. Scrolling a panel out of view leaves its sound and connections intact. A cable can cross the view even when both sockets are outside it.

**Hardware** and **Imprint** share the same signal graph. The session stores positions, connections, parameters, the listening point and the view. Switching views preserves the running instruments. Reopening a session restarts transient audio buffers and oscillator histories.

The patch can hold up to 32 instances and 128 connections, including repeated instruments. Those limits describe the patch format. Live capacity depends on the instruments, the machine and the buffer. The engine processes 48 samples at 48 kHz per step and reports latency to the host. Host MIDI events are collected within a step. A press and release within the same step can still sound a one-step attack. Loading a patch clears pending MIDI from the previous patch, including sustain and note events. Studio Rack has a stereo output and no host audio input. Use the individual effects to process audio tracks.

When the rack directs MIDI to a single voice, pitch bend and the sustain pedal follow the note’s MIDI channel. Reset All Controllers (CC 121) centres pitch bend and lifts the pedal on that channel. Keys still held down continue to sound. When you change the MIDI destination, a note waiting for the previous instrument cannot trigger the new one. Switching views or selecting the same receiver explicitly keeps pending notes in order.

When opening a large patch, the first project restore may take longer. On the main thread, the rack can prepare the voices before playback even if the host has already sent a silent test block. Once playback begins, the audio callback does not wait for this preparation.

If the editor reports that the edit queue is full, the last change was not applied. Wait for the queued changes to finish and check the patch before saving. A transport reset clears pending strikes from the preceding pass.

In live patches with more than eight modules, and in smaller patches after a missed audio deadline, a module without a signal path to **Listen** may show **Idle**. The fixed +5 V output of Reference is independent of its monitor controls. A branch feeding only those controls can pause until the monitor is selected. Its clock pauses. Connect it to the monitored path or choose it with **Listen** to resume. Feedback, control signals, rear connections and DIN are included in the active path. An overrun warning means some live audio was missed. If part of an interval is late, playback resumes at the first sample still available at its original position. The queue holds up to 512 one-millisecond requests. Its capacity does not change the reported latency. The worker advances envelope, clock and feedback state through missed intervals while it can catch up. If the backlog keeps growing or the queue approaches capacity, the worker can discard intervals the host has already reported missing. A severe overload can therefore change the subsequent sound. Each one-millisecond interval accepts up to 64 MIDI events. During recovery, up to 128 events from multiple intervals keep their order. More than 64 in one interval triggers an emergency release. If the combined backlog exceeds 128, earlier notes may be released before the newest interval plays. Offline rendering processes the full graph in order.

During main-thread playback setup, the host can wait up to one second for the previous audio history to clear. Silent pre-roll on a cleared, stopped patch leaves its voices ready for the first note. Transport resets and live audio callbacks do not wait.

A stopped host can send controller resets or note releases before opening a project. On a fresh instrument these messages keep the first idle restore available. When a project is restored on the main thread before playback, the host can spend up to five seconds waiting for the patch to be ready. Large patches take longer to open. When the host is waiting, independent voices can warm up in groups of up to eight intervals. The last second of the wait is reserved for clearing this temporary history before live playback. A later recall can replace a pending one at the same audio boundary. A mute, level change or recall leaves earlier queued audio intact. A display error during preparation is reported separately and leaves the accepted patch in place. Edits during playback and the live audio callback never wait for this preparation.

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

The paced check exercises the starter, 29 independent modules, 29 and 32 modules in feedback rings, MIDI with 48 view changes, 8,192-frame callbacks at 44.1 kHz, and 29 simultaneously active modules feeding one output at both 48 and 96 kHz. A ring through a fixed rail needs fewer running processors than its panel count. The check captures twelve seconds per patch and compares every stereo frame with a fresh full-graph render. An overrun, a nonfinite sample, a silent test or a single differing frame fails the check. A separate check switches straight from an offline bounce to live playback at 256 frames per callback. It repeats after a host reset without reloading the patch and compares all 61,952 stereo frames. A controlled worker pause tests the first 4,800 stereo frames after 85 missed intervals. Two successive interruptions check the next 9,600 stereo frames. A third test compares 9,600 frames after three separate delays of 65, 64 and 64 ms. The worker clears each expired interval before the next delay. A separate overflow test switches directly into a bounce with a gap in the live input queue. These forced interruptions are separate from the zero-miss paced checks. The Mac workflow also installs the package on a temporary runner and compares its installed files with the staged bundles. The host probe and auval do not exercise Logic Pro.

The builds target Apple silicon and Intel, macOS 12 or later. The local packages use ad hoc signatures for the plug-in bundles and unsigned installer containers. Developer ID distribution and Apple notarization are separate release steps. The workflow exercises auval only on the disposable macOS runner. No signing keys are included. The installer for the individual plug-ins targets their existing system paths and can replace earlier installations. Studio Rack has a separate identifier and its own installer.

On the signing Mac, `bash Rack/kit/distribute.sh check` verifies access to the existing Developer ID pair and notary profile. After validation, `bash Rack/kit/distribute.sh release rack` signs a fresh copy and checks the signed installer. Both formats are extracted and tested for playback and recall before submission. The test host and the 29-module patch from validation must be present. The accepted ticket is stapled and the extracted files are compared with the tested payload. Run the same command to resume an interrupted request. `bash Rack/kit/distribute.sh verify rack` checks the resulting installer and checksum, then repeats the audio checks on the extracted plug-ins. The script keeps the original bundles intact and never publishes a download.

## Sources and licensing

The installed rack uses compiled DSP modules from the bundled firmware. The generated Clouds translation in kit/clouds.c.xz.b64 comes from studio/clouds.wasm in the included archive using WABT 1.0.36. The generation steps are recorded in kit/bindings.py. The graphical editor uses local files from the installed bundles. Audio continues with the editor closed. The panel artwork and hardware layouts retain CC BY-SA 3.0. See the panel notice in the embedded Studio snapshot and the installed studio/faces/README.txt. Existing components keep their licences. New original code without a separate designation uses AGPL-3.0-only. See LICENSE, DISTRIBUTION.md, Credits.txt, Notices.txt, Native/THIRD_PARTY.md and Native/licenses.
