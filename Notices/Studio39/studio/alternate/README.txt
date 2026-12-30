D’APRÈS / Studio 39   •   Alternate DSP   •   2026-12-30
Original instruments and DSP by Émilie Gillet, Mutable Instruments.
Original copyrights and licences are retained in the source and licence files.
D’APRÈS browser adapters and host changes are distributed under GPL-3.0-or-later.
See ../GPL-3.txt and ../Notices.txt. Twigs portions follow twigs/LICENSE.
These are selected ports for a browser, independent of the original makers.

Build from this directory with Python 3, Zig 0.13.0 on PATH and an empty obj
directory. Run python3 build.py then, from the parent, bash verify-39.sh.
Remove obj before changing headers. No external runtime or audio fetch is
required. Source snapshots are subsets of the following revisions.

https://github.com/mqtthiqs/parasites/tree/32fa66f5acce1bff2f0a7bdd041e29bad3222557
https://github.com/patrickdowling/superparasites/tree/2e9ed7c8c860121baa287ccecfa0de4f4000dd7d
https://github.com/mqtthiqs/stmlib/tree/8ab2aaee77cbacb47b646d46d22ee5d358effe2d
https://github.com/timchurches/Mutated-Mutables/tree/b9b222e26b1f75ffc48111ea06c8d8eb71c884f5
https://github.com/qiemem/eurorack/tree/6057666614b8cb3ca3708a99a332f8784e4822ff
https://github.com/pichenettes/stmlib/tree/d18def816c51d1da0c108236928b2bbd25c17481
https://github.com/Dylan-Bolink/eurorack/tree/fb3622424b671ea8b3b3159bd6a5a8de89963381
https://github.com/arirusso/twigs/tree/724790dd0faa252cdd74731c56bd16148095bb56
https://github.com/andreasjansson/plaits-duo/tree/301657f0d69ed1ea1e390aebde942f527d23b2e9
https://github.com/rcrogers/yarns-loom/tree/7d49fdec18b032513fbb27f37d4664355e11f671
https://github.com/rcrogers/mutable-instruments-stmlib/tree/11a3d3c895a579d9eb1c681eecea3bbed26118c4
https://github.com/insolentconstruct/eurorack/tree/ac11d7f1756dbadb2c52db59fec27eb4c3e8a030
https://github.com/ukyzky/eurorack/tree/36d9f215457a6994af1585aa00b217bb375b2bf5
https://github.com/lylepmills/eurorack/tree/eccf089b3e0017ac93b89790a5d696f600ca45ce

Parasites (Matthias Puech) supplies Clouds, Warps, Tides and the Frames
Euclidean processor. Sheep recompiles Tides with WAVETABLE_HACK.
Superparasites (Patrick Dowling) adds the Julius Kammerl modes. The host
uses 1 ms blocks and adapts rate, controls and memory to the browser.
Clouds quality and freeze are independent of base buffer slots. At 48 kHz
the return uses interpolation from 32 kHz. The algorithm, level and trigger
mapping may differ from the hardware. Reverse applies to granular operation.
Bees and Dead Man’s Catch (Tim Churches) supply oscillator and processor
banks. Bytebeat divisors that could be zero are guarded for WebAssembly.
Stages uses Bryan Head’s envelope with a six-lane Studio stagger.
Freshets and Truchets use Dylan Bolink’s alternate engine and pattern code.
Twigs uses Ari Russo’s control laws and a Studio clock scheduler.
Plaits Duo uses Andreas Jansson’s paired voice and stereo processing.
Loom uses Chris Rogers’ oscillator and envelope with portable fixed-point
multiply and saturation, a host DAC block definition and 45 to 48 kHz
monitor conversion. Drizzlet (Insolent Construct) supplies Abyss and modal
resonance. Resonance uses Lyle Mills’ Mini-Elements and insertion sorting
for note filtering. Marbles uses ukyzky’s RandomSequence, with one volatile
slot and a Studio monitor. Other firmware settings and hardware drivers
are not implied. The two Grids and Marbles map links share one binary.
Diagrams, rack signals, original trace data and visual indicators may still
describe the underlying base patch. No claim of hardware equivalence.

Studio 39 / Palette uses Lyle Mills’ palette_seed3 FwVoice and generated
96-engine table with the bundled Plaits sources. No board-specific loaders.
Frames Poly LFO uses Parasites. Qiemem Advanced runs six single segments at
31.25 kHz with held output, one shared gate and individually adjustable pairs.
The two delay switch states use the same routine. Group editing and calibration
are outside this host. Controls in these builds are mapped to Studio timing.

Studio 39 / Combust's Lenticular (ARS, Stretch, Loop and Voice) and
almogzach's Overcast (four-voice engine, effects and five internal DX banks).
The former disables two test prints, the latter uses insertion sort for
four notes. Both use Studio I/O at 48 kHz with internal processing at 32 kHz.
See each adapter for the parameter mapping. No hardware configurator,
firmware flashing or persistent hardware slot emulation.
Current also includes Freshets' chord table and both attractor pairs.
https://github.com/ErnestG4/Lenticular/tree/02a0b143ce097e32fe387214fdb5b0f10c213c40
https://github.com/almogzach/overcast/tree/08f1f5cd3c42caf99632293b4d2ffc4c7b50d36b

BRIBESTAGES v1.1 by Bribery, based on Qiemem. See bribe/LICENSE and
https://github.com/thisisbribery/bribestages . The adapter processes
8-sample blocks at 31.25 kHz. Six Sync LFOs share one clock. Follow uses
alternating left/right input and Freeze holds all six envelopes. Linked
ramps use a five-bit split mask for the 32 possible contiguous partitions.
Each head carries the envelope. Other outputs indicate active segments.
These are three separate patches. Arbitrary mixed segment types across
chained physical modules, hardware calibration and flash storage are absent.

Studio 39 / Additional engines and panel behaviour
Superstage by Will Axelsson, MIT. The hardware-independent voice runs at
31.25 kHz in blocks of eight. Six outputs are mapped to the stage monitor.
Stereo uses outputs 5 and 6. Selected controls include three waves, the
chord knob, two filters, five chorus positions, two reverbs and drift.
There is no VCV Rack runtime, calibration or physical button state storage.
Restrung uses the upstream slice sequencer, clock, slicer and stereo
16-bit delay line. The maximum is 1,572,856 samples at 48 kHz. The Studio
tempo supplies sixteenths. Hardware memory formats, front-end gain, echo,
sample import and storage are separate from this port. See restrung/LICENSE.
Braids Renaissance by Tom Burns uses 57 macro oscillator selections,
including the two SAM banks in this revision. Studio controls expose
timbre, colour and the first seven scale positions. Sources retain their
original notices. Hardware settings and sample bank editors are not included.
Rings Live by Tom Burns supplies the model-switch behaviour mapped in
../ring-live.js. Tap for model, hold 600 ms for bank. The browser monitor
uses the existing Rings engine. Triggering clears the current alternative.
https://github.com/13i313/superstage/releases/tag/v2026.12.01
https://github.com/iikku/beads-restrung
https://github.com/boourns/eurorack/releases/tag/renaissance-0.4
https://github.com/boourns/eurorack/releases/tag/rings_live_v1.0
restrung  46276b069b0025956cc36ae3c25f7950bfa674bc
renaissance  071fd20c7798ba881090b0dfa4409e2ce6e7215e
superstage  410955a21a206037c7451c28fa8aa868af7b719b
rings-live  071fd20c7798ba881090b0dfa4409e2ce6e7215e

Studio 39 / Padbangers Plaits 2.0, MIT
https://github.com/padbangers/padbangers-plaits/tree/047f50a5a610dedce9f4484a614a3af3f310a94c
https://github.com/lylepmills/eurorack/tree/83f86ae77f4078740c6cf64cbee397eeae5931cd
The three 32-slot recipes share engines. StepSequencer, TuringMachine,
ScaleQuantizer and OutputFilter come from the upstream patch. Chords
Supersaw comes from its pinned Palette base, with the macro field renamed
twist. The other models use the Studio Palette build and gain table.
The panel maps the two sequencers, seed, scales, trigger input and filters.
Filter modes replace the LPG and may sustain after a note ends. Use the
LPG for gated playback. Turing length is capped at eight. Calibration,
CV normalisation, full button menus, author gain trims and flash storage
are not reproduced. See padbangers/CREDITS-LICENSES.txt and LICENSE.

Studio 39 / DUB STAB PLAITS, MIT
https://github.com/Narti-Live/dub-base-Plaits/tree/2f4b677cf73ec25c7b89a024ef8d052c20970287
https://github.com/pichenettes/eurorack/tree/f4cfa7697095a28d292bff758beb51deb49b5a86
Eight models, 101 patterns. Use the clock or trigger input. The upstream
patch uses insertion sort here and omits an unused header. The audio
output feeds both channels. The hardware AUX pitch voltage is omitted.
See dub/LICENSE and dub.cpp.

Accord / Yarns MPE, MIT
https://github.com/efstajas/yarns-mpe/tree/ad4665b40a4cd8ce0a2992a5268f1287a9590ed8
See ../Yarns-MPE.txt. Studio implements the 1M layout in yarns.cc.
Channel 1 is the master and 2–16 are members. MIDI/CV → Expression →
MPE 1M. Lanes 1–4 carry pitch, velocity, slide (CC74) and pressure.
Save the setup to a program. Other MPE layouts and hardware outputs
are outside this port.

Studio 39 / Frost · Overcast user DX banks
Choose a DX7 mode, select a destination and import a local 4,104-byte
32-voice Yamaha DX7 SysEx bulk file. The last data byte is checked against
the sum of the 4,096 patch bytes. A rejected file leaves the current bank
unchanged. Factory restores the selected mode's built-in voices. Changing
mode keeps imported banks but switches playback to Factory. Save setting
stores all three user slots in this browser. Export .syx returns the
selected user bank, including its original header. No MIDI hardware write.
User voices use the engine's 0 dB trim. This feature applies to Studio
in a browser. This 0.7.4 revision replaces 28 voices in factory bank 4
and 16 voices in factory bank 5. Settings that use those voices will
sound different. See overcast/poly4/dsp/dx/banks/README.md for the map.
