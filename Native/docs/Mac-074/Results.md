# D’APRÈS Studio 39 · 0.7.4 · Build 74.1

## What changes in an existing session

Frost replaces 44 factory sounds. Before upgrading, export affected tracks as audio if you need their previous sound. The slot numbers stay the same.

| Bank | New sound | Retained sound |
| --- | --- | --- |
| OC DX Orchestra | 1–11, 13–25, 27–29, 31 | 12, 26, 30, 32 |
| OC DX Electric | 17–32 | 1–16 |

For all 64 slots in these two banks, the [Linux VST3 comparison](Frost64.tsv) found the expected 44 changed and 20 unchanged renders. It used 48 kHz, 127-frame blocks, 100% wet mix, a reset between slots and identical synthetic stereo input. All 64 candidate renders had distinct SHA-256 digests. This measures the output of one fixture per slot.

At the [Overcast engine level](Overcast.txt), 640 renders covering 160 factory slots at four pitches matched byte for byte between WebAssembly and the native C translation. The 116 retained slots matched their prior fingerprints. These results cover the reconstructed 0.7.4 candidate identified by the SHA-256 digests in that report. Its new voices differ from an earlier unpublished draft.

The 20,480 factory program bytes and 160 trim bytes were present together in each Linux binary. The [binary scan](FactoryScan.tsv) found zero replaced 118-byte program records and zero complete old banks across all 29 plug-ins. The individual program scan excludes the last ten name bytes. Shared columns count retained Plaits records. These checks cover exact byte matches only.

## Completed checks on Linux x86_64

The candidate used Release VST3 builds with DAPRES_CLASSIC disabled. The comparison build was 0.7.3. Each link opens the recorded results for that check.

| Check | Result |
| --- | --- |
| [Steinberg VST3 validator](LinuxValidator.json) | 29 plug-ins passed 47 tests each, for 1,363 passes and zero failures. All 58 processor and controller class IDs matched the previous release. |
| [DapresProbe](LinuxProbe.txt) | All 87 load, output and state-recall cases passed at 44.1, 48 and 96 kHz with 127-frame blocks. |
| [Pedalboard](Pedalboard.txt) | All 29 products passed at 44.1 kHz / 32 frames, 48 kHz / 127 frames and 96 kHz / 512 frames, followed by a state reload for each product. |
| [Upgrade](Upgrade.json) | All 29 initial-state renders matched exactly at 48 kHz / 127 frames. Edited output settings survived migration, saving and reloading. The factory slot changes above still apply. |
| [Studio](StudioTests.txt), [wrapper](StudioWrapperTests.txt), [input](InputTests.txt) | No silent cases across 26 starts and 674 programs. All 78 wrapper cases passed. The input suite exercised 87 cases across 13 inserts. |
| [Engine](EngineTests.txt) and [Classic](ClassicTests.txt) | 236 and 512 rate/model pairs passed timing, bypass, mode changes, transport, no-input and instance isolation checks. These suites overlap. |
| [Duet](duet.txt) and [Facet preview](FacetPreview.json) | All 15 Duet MIDI tests passed. All 241 simulated legacy Facet selections reproduced the reference audio. |
| [Frost user banks](dx.txt), [Freeze](Freeze.json), [transfer](FreezeTransfer.json) | Three user banks recalled correctly. A bad checksum was rejected. Frozen data and playback matched across versions for Grains, Stretch and Loop delay. Spectral saved no audio payload. |
| [Frost](Frost_EditorTests.txt), [Resonance](Resonance_EditorTests.txt), [Inflection](Inflection_EditorTests.txt) | Editor tests covered controls, saved state and painting at 75%, 100% and 200%. |

Offline simulations exercised [build setup](buildsim.txt), [packaging](pkgsim.txt), [release and recovery](relsim.txt) and [validation](validsim.txt). A blocked command in these logs is an expected response to a test condition.

## Release workflow revision R2

The plug-in, its identifiers and the sound banks remain unchanged from the 74.1 kit. The updated release workflow checks existing local receipts before submitting any new package. A single history query checks names across the batch, including the collection when launched through the owner kit. The per-package checks still run before each individual upload. The release simulation uses synthetic records and offline stand-ins for Apple services.

## What still requires a Mac

This evidence covers Linux VST3, component tests and simulations. Apple SDK builds, Universal AUv2 and VST3 execution, Developer ID signing, notarization, Gatekeeper, installed plug-in checks and real DAW projects require separate verification on macOS. Render comparisons do not establish perceptual quality or performance in a live session.
