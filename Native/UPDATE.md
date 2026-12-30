# Studio 39 for Mac 0.7.5 · build 75.2

This candidate is for verification. No release was submitted or approved by Apple here.

## Imprint · 75.2

All 29 editors use the current Imprint drawings. Each processor supplies one millisecond of observations at a time. The editor draws the latest available state on a 24 Hz timer. Slack retains the two mechanical signals and collision marks. Inflection keeps its eight draggable knots. See the Imprint notes for the differences between the browser studies and the stereo plug-ins.

## What changes when playing

- In the shared editors, controls follow the selected signal path. In a stereo insert, controls that feed other jacks are omitted where identified. Parameters and automation IDs are retained. A parameter in the DAW list can be inactive for a particular patch.
- Program families group long menus without moving the original indices. Auto follows the actual starting position. Double-click an alternate control to return to Auto. For tempo-aware modes, the host tempo replaces the local control when the host supplies a valid clock.
- For example, Scatter shows the material controls of Drizzlet. Duet names both lanes according to the selected processor. Quartet distinguishes gain, manual and LFO functions. Four-character firmware mnemonics and general parameters are retained where a more specific assignment has not been established.
- The blue diagrams in the 26 shared editors describe signal paths. The adjoining lamp indicates output activity. It does not measure a difference with the original. Inflection credits the Rings sound engine separately from its original score.
- At the keyboard, the shared instruments return to a held key, respond to sustain and respect channel-specific pitch bend. Accord retains its independent MPE path. Automation sent during performance, overlapping notes, pedal events and envelope timing at different sample rates can produce different audio than 0.7.4.
- In 27 studies Auto returns to the reference settings after an edit. Older projects which depended on a stale value can sound different. New Duet instances handle the Pulse shaper and Turing machine first trigger. Their earlier defaults are retained on recall of unmarked Duet states.
- Frost displays the names in all five factory DX banks. The bank data and numbering from 0.7.4 are unchanged. In DX modes Voice is the existing Density parameter. The 44 changes below refer to the transition from 0.7.3 to 0.7.4.
- Generate display metadata with `node panel-data.mjs` in Native/host and `python3 factory_names.py` in Native/native. The regular build consumes the generated tables.

## Scope

The Mac versions are stereo processors and instruments. Virtual patch cables, CV-only jacks, browser monitoring and alternate firmware front panels need not have direct equivalents in a DAW. A count of menu entries is not a count of independent synthesis engines. The web interface can change independently of the build snapshot. Keep prior projects and renders when comparing versions.

# 0.7.4 • macOS build 74.1

Studio 39 includes 44 newly programmed voices in the Frost Overcast banks.
Slots keep their numbers. Sessions recalling any of the 28 changed Orchestra or 16 changed Electric slots will sound different from 0.7.3. Print those parts before updating and keep a copy of the previous installer. The other 116 factory slots retain the previous voice data.

# Audio engine notes　0.7.3 • build 73.1

## Frost / Clouds

Mode selects four original algorithms when Variation is Original. Variation also offers 8 D’APRÈS studies, 8 Superparasites programs (SP), 6 Parasites programs, 4 Lenticular programs and 9 Overcast programs (OC). Independent studies are not representations of the corresponding upstream firmware. Lenticular Voice uses TD-PSOLA. Overcast starts with external excitation. Position selects chord, Size sets voicing, Density and Texture change tone, Pitch sets the root, Spread sets width, Scan controls chorus, Feedback controls delay, Reverb controls the plate. The browser exposes more individual Overcast controls. For OC DX presets Density and the voice menu are linked. Hardware patch storage is not emulated.

## Resonance / Rings and Inflection

Resonance includes Slack and 6 Mini-Elements models (ME) with mapped structure, brightness, damping, position and MIDI control. Inflection is the original 29th instrument. Check old DAW automation for Variation and Model because the list lengths changed.

## Other 26 instruments

The Program menu includes base modes, selected alternate algorithms, then studies. Alternate controls show Auto at the left endpoint. Double-click to restore the program default. Automation controls are indexed and follow the current program. The 13 MIDI instruments use monophonic note control. The 13 stereo inserts follow the input with a 15-second tail, extended by Freeze. Quartet routes the four Parasites modulation lanes to two stereo VCA pairs. Studio control voltages may be monitored as sound. The host is not a DC interface, firmware loader, MIDI converter or full modular rack.

The bridge uses 1 ms blocks at 48 kHz, linear rate conversion, a fixed QuickJS program and ahead-of-time C translations of the DSP modules. The audio callback can allocate and collect memory. Dropouts at low buffers, long-session stability, cross-architecture results, GUI rendering and DAW state recall are unverified. Passing the signal tests does not demonstrate hardware parity. See licenses/Studio.txt for algorithm-specific limitations.

## Build inputs

From host/ run these only when regenerating the checked-in sources. For regeneration, extract Source/Studio39.tar.xz into another directory. The compact kit contains all generated sources needed for normal builds. Use WABT 1.0.42, Node with ES modules, esbuild 0.28.2 and Python 3.

    python3 generate.py /absolute/path/to/Studio39 /absolute/path/to/wasm2c
    python3 dispatch.py
    node catalogue.mjs
    python3 bundle.py /absolute/path/to/esbuild

For Studio-07.txt, rows with -01 exercise startup. For Input-07.txt each row gives product, program, raw engine peak without input and largest difference with a test input. The raw host precedes the JUCE silence gate. Wrapper-07.txt includes the gate and reports product, sample rate, latency and peak. DSP-07.txt covers the three direct engines. Mock files are simulations.

## 07 integration

Added BRIBESTAGES (3), Superstage (3), Restrung (5) and Renaissance (57) to the Studio catalogue. The two SAM banks supplied by Renaissance are exposed. Rings Live gestures remain browser-only. See START.html for gaps by product. The 512 classic cases overlap with the direct engine suite.

Frost restores legacy Original Scan timing and SP Oliverb correlation behavior for legacy sessions. Tests in Migration-01/03/04.json compare Linux rebuilds of prior processors with the common wrapper. They do not establish Mac binary compatibility. Freeze-07.json tests PCM recall for three Original modes, Spectral exclusion and corrupt data rejection. Frozen audio can be embedded in presets and projects.

For Linux regression checks run tests/run-dsp.sh with a configured Release build directory. Build DapresAll, then run python3 validate/all_products.py BUILD_DIR with Pedalboard 0.9.26 and NumPy 2.3.5. Host-07.txt records the default builds. Mock files simulate Apple commands only. No notarization tickets are included.

## Studio 37 compatibility in Studio 39 Integrated

Facet retains Padbangers Plaits (96 slots in Original, Alt Sounds and Techno).
Control 8 selects Manual, Step or Turing. Set the pattern number to reseed.
Length counts from zero (0 = one step). Scale 0 disables quantization.
Filter 0 is the low-pass gate. Other filters replace it and may sustain
until the engine is reset. Full firmware menus, author gain calibration
and models' individual hardware settings are outside this adaptation.
Current results are in docs/Mac-073. Older tests are retained for reference. The Padbangers changes concern Facet and the common DSP library.

## Compatibility with 0.7.2

On Apple Clang, C++ now uses the C11 runtime’s direct TLS declarations. The jump buffer and counters remain thread-local. The Facet Program and Padbangers parameters retain their original ranges. The new DUB selector and its 11 parameters are independent. The engine gives DUB priority over Padbangers. When loading older presets, missing DUB and MPE fields are reset.

Facet programs 233–240 add DUB STAB PLAITS with 101 patterns and audio on both channels. Pitch CV is omitted.
Accord programs 0–5 optionally accept 1M lower-zone MPE. Pressure controls gain and CC74 controls pan. No external CV is sent. See tests/Accord-MPE.txt and tests/Accord-Host.txt.

## 0.7.3 Integrated • macOS build 73.1

The Studio 39 Overcast engine has two staging pages, preserving the factory tables and replacing the current patch even when the voice index stays unchanged. Frost keeps three complete DX7 bulk dumps in preset state. The 32-entry voice menu maps to the existing Density parameter. A Variation change activates Factory without deleting imported banks. Restoring a saved session restores its selection. Import and recall validate length, device, data range, framing and checksum. Export writes a temporary file, verifies its bytes and then replaces the destination. No MIDI hardware writes.

Older Facet presets using a single Program index and 21 Alternate controls are recognized by their stored identifiers. Indices 137–232 map to Padbangers and 233–240 to DUB. Existing host automation lanes are external to the preset and are not rewritten. Six single-program products retain the original mode ID and use a fixed normalized value of zero. Mac build and signing checks run in Release.command. The signed installer output has no web publishing action.
