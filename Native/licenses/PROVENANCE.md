# Source provenance and rebuild notes

D’APRÈS / Studio 39 for Mac / 0.7.5 / Build 75.2  
Source preparation on 2026-12-30

Paths refer to `Native/` in `Dapres-Mac-0.7.5-Source.zip`. In an installed plug-in the licence documents are collected in `Contents/Resources/Notices/`. The root source manifest covers the original and generated files. The main Mac build uses the checked-in C translations and JavaScript bundle. It extracts JUCE during configuration.

## Source inputs

| Archive | Contents | SHA-256 |
| --- | --- | --- |
| `Source/Studio39.tar.xz` | Studio 39, browser adapters, alternate firmware, build scripts, 45 WebAssembly files and the Studio manifest | `b4361c94ca708beb65d13a8f5a7f840437d7a18f931b53dfdfad64e17a068c20` |
| `Source/Upstream.tar.xz` | Stock firmware build inputs including the stmlib subset, source notes and a manifest | `97a758cb1fc0c03a78f5dfb3d25db62750208d22ff413a56cabe8c02feefd768` |
| `third_party/JUCE-8.0.12.tar.gz` | Original JUCE 8.0.12 archive | `dec1a8baee5aaec4502b717a421b850e257ab7e9c2efd03766185ec1957cf102` |

The stock build subset comes from these two revisions by Émilie Gillet and contributors.

- https://github.com/pichenettes/eurorack/tree/f4cfa7697095a28d292bff758beb51deb49b5a86
- https://github.com/pichenettes/stmlib/tree/e3bd7c9cc00e4364166f9905c0509b6ffd0535ec

Of 494 selected upstream inputs, 493 match the original files byte for byte. In `yarns/multi.cc`, D’APRÈS removed the hardware demonstration and its player. The stub preserves the marker used by `studio/build.py`. The script produces the same compilation unit from this subset as from the pinned revision. See `SOURCE-NOTES.txt` in the subset. Board drawings and the full upstream test suite are separate from these build inputs.

## Signal processing and port history

- The standard configuration uses native C++ for Resonance, Frost and Inflection. The other 26 plug-ins use `host/Plugin.cpp`, the QuickJS host and the translated DSP units. Eight earlier direct ports remain available via the separate `DAPRES_CLASSIC` configuration.
- The initial native ports on 2026-12-29 used Takeyuki Hakozaki’s Studio 30 sources, SHA-256 `188d1cbe3a28f10f648d6f2133c877605f7111771066d44696f0754130a19e54`. The original browser release was at https://dapres-audio.com/play/imprint30/Studio30.zip. The native reference files for Slack, Inflection and the filters remain beside their implementations.
- D’APRÈS isolated random state, adapted hardware callbacks, guarded integer divisions, bounded table reads and changed the Clouds overlap search and fade boundaries. Superparasites uses separate namespaces and per-instance processing. The native Warps port guards modulation boundaries. The Tides 2018 port uses per-instance dispatch. The earlier port notes in `native/` document the individual changes and tests.
- On 2026-12-30 the Studio 39 host incorporated the Overcast factory-bank revision. In bank 4, slots 12, 26, 30 and 32 retain Plaits data. In bank 5, slots 1–16 retain Plaits data. The other 44 slots in these banks use new D’APRÈS parameters. The five SysEx files, generator, per-slot trims and attribution map are in `studio/alternate/overcast/poly4/dsp/dx/banks/`. The C and WebAssembly tables carry the same factory data. The individual test scope is recorded in `docs/Mac-074/Overcast.txt`.
- Version 0.7.5 changes the host handling of automatic defaults, including Duet. The editable host sources in `host/` take precedence over the historical Studio browser copy when rebuilding the Mac plug-ins.

The Studio archive records alternate firmware revisions and host changes in `studio/alternate/README.txt`. It contains the selected sources, individual licence files and ordered compilation list. Further references are in `licenses/Studio.txt` and `Credits.txt` at the root of the source package.

| Contribution | Recorded source |
| --- | --- |
| Superparasites | https://github.com/patrickdowling/superparasites/tree/2e9ed7c8c860121baa287ccecfa0de4f4000dd7d |
| Companion stmlib | https://github.com/mqtthiqs/stmlib/tree/8ab2aaee77cbacb47b646d46d22ee5d358effe2d |
| Twigs | https://github.com/arirusso/twigs/tree/724790dd0faa252cdd74731c56bd16148095bb56 |
| Overcast | https://github.com/almogzach/overcast/tree/08f1f5cd3c42caf99632293b4d2ffc4c7b50d36b |
| Padbangers Plaits | https://github.com/padbangers/padbangers-plaits/tree/047f50a5a610dedce9f4484a614a3af3f310a94c |
| Plaits Palette | https://github.com/lylepmills/eurorack/tree/83f86ae77f4078740c6cf64cbee397eeae5931cd |
| DUB STAB PLAITS | https://github.com/Narti-Live/dub-base-Plaits/tree/2f4b677cf73ec25c7b89a024ef8d052c20970287 |
| Yarns MPE | https://github.com/efstajas/yarns-mpe/tree/ad4665b40a4cd8ce0a2992a5268f1287a9590ed8 |
| BRIBESTAGES | https://github.com/thisisbribery/bribestages/releases/tag/v1.1 |

## Framework and runtime changes

- JUCE 8.0.12 comes from https://github.com/juce-framework/JUCE/tree/8.0.12. On 2026-12-29 D’APRÈS added a patch in `CMakeLists.txt` to preserve the UTF-16 vendor spelling in VST3 component and controller metadata. Apply it by configuring the project with an empty build directory. The original framework archive is unchanged. Relative paths in `licenses/JUCE.md` refer to that extracted framework.
- QuickJS 2025-09-13 sources are in `host/qjs/`. See https://bellard.org/quickjs/. The bundled host evaluates a fixed script compiled from `host/bridge.js` and its imports.
- WABT 1.0.42 supplies the runtime in `host/rt/`. See https://github.com/WebAssembly/wabt/tree/1.0.42/wasm2c. The Darwin Clang branch in `wasm-rt.h` gives C++ callers direct access to the C11 thread-local objects. The build disables mmap and uses explicit bounds checks.
- The Steinberg VST3 SDK validator and Spotify Pedalboard were external test tools. Their results apply to the particular versions listed in the test records.

## Rebuilding generated files

For a normal local build, follow the root `README.txt` and run `/bin/bash BuildMac.sh` from `Native/`. The following steps are optional for source development. Work on a fresh copy. Regeneration writes new files and can invalidate the release manifests. A matching compiler version alone does not guarantee a byte-identical result.

From `Native/`, extract and verify both source trees.

```sh
mkdir studio-source stock-source
tar -xf Source/Studio39.tar.xz -C studio-source
tar -xf Source/Upstream.tar.xz -C stock-source
(cd studio-source && shasum -a 256 -c SHA256SUMS.txt)
(cd stock-source && shasum -a 256 -c SHA256SUMS)
```

To rebuild the WebAssembly modules, use Python 3 and Zig 0.13.0 on PATH. Begin with empty build and object directories. The Braids panel generator also uses the stock source tree. These commands run from `Native/` and preserve the archived inputs.

```sh
export ZIG="$(command -v zig)"
studio="$PWD/studio-source"
stock="$PWD/stock-source"
(cd "$stock" && python3 "$studio/engine/build.py" && python3 "$studio/studio/build.py")
python3 "$studio/studio/braids-menu-build.py" "$stock"
(cd "$studio/studio/alternate" && python3 build.py)
```

To translate the supplied or regenerated WebAssembly modules, put WABT 1.0.42’s `wasm2c` on PATH. The translation script selects the core module, the individual DSP modules except the standalone Clouds build, and the alternate modules. It produces 44 C source/header pairs under `host/gen/`.

```sh
python3 host/generate.py studio-source "$(command -v wasm2c)"
python3 host/dispatch.py
```

The host catalogue and JavaScript bundle use Node.js and esbuild 0.28.2. The command below uses the editable JS in `host/studio/` and `host/bridge.js`.

```sh
(cd host && node catalogue.mjs && python3 bundle.py "$(command -v esbuild)")
```

On Linux, 162 compile inputs from the core, stock and Braids panel scripts passed C++ dependency preprocessing against the subset. The catalogue, dispatch table and JavaScript bundle were regenerated and compared with the supplied files using Node.js 24.24.0 and esbuild 0.28.2. This check did not compile Zig, run wasm2c, test the Mac SDK or verify Apple approval.

## Artwork, fonts and measurements

The Studio source includes the panel credit map `studio/faces/README.txt`, the corresponding layouts and `studio/panel-art.py`. Re-exporting artwork requires the separate upstream design files listed there. Circuit and panel adaptations are credited under CC BY-SA 3.0. Inter’s licence is in `Inter-LICENSE.txt` in the Studio archive.

For the Studio listening models, see `studio/Ears_EN.md` and `studio/Stage_EN.md`. They describe the equalisation and horizontal-plane adaptation of measurements by Bill Gardner and Keith Martin. The generated filters and builders are included. Regenerating the measurements-based filters requires the separate normal-pinna KEMAR SOFA input identified in `studio/Ears_EN.md`. The ordinary Mac build needs neither the design files nor that dataset.
