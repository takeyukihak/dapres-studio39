# D’APRÈS / Studio 39 for Mac / 0.7.5 / Build 75.2

Takeyuki Hakozaki developed D’APRÈS as an independent adaptation of instruments by Émilie Gillet. Her decision to share their firmware and circuit designs made this work possible. The original designers, Mutable Instruments, Apple, Steinberg and JUCE have no implied affiliation with or endorsement of this project.

## How to read the notices

Each component retains its own terms. The corresponding source package for this version is named `Dapres-Mac-0.7.5-Source.zip`. It contains `Credits.txt`, `Notices.txt`, the build scripts and the source archives. Paths below refer to its `Native/` directory. In an installed plug-in the bundled notices are grouped under `Contents/Resources/Notices/`.

- `licenses/PROVENANCE.md` identifies the sources, changes, build tools and regeneration steps.
- `licenses/ComponentNotices.txt` supplements the licence files with source-header notices, framework dependencies and artwork credits.
- `licenses/GPL-3.txt`, `licenses/AGPL-3.0.txt` and `licenses/Apache-2.0.txt` contain the full terms of the respective licences. The individual source headers and component notices identify where they apply.

## Instruments and firmware

Émilie Gillet, Fred’s Lab and contributors are credited in the firmware and `licenses/Studio.txt`. The STM32F firmware generally carries MIT notices. The AVR ports of Grids, Branches and Edges carry GNU GPL version 3 or later. File-specific notices also cover the alternate Grids code, Braids envelope headers and the stmlib event queue. See `licenses/Mutable.txt` and `licenses/stmlib.txt`.

D’APRÈS adapted the engines for host timing, MIDI, independent state, sample-rate conversion and session recall. The C++ ports of Slack, Inflection and the filter models retain GPL-3.0-or-later notices. The corresponding source files, reference implementations and their notes are under `native/slack`, `native/inflection` and `native/filters`. See also `native/voices/README.md` and `native/matter/README.md` for the optional direct ports.

Frost incorporates Superparasites by Patrick Dowling, with contributions by Émilie Gillet, Matthias Puech and Julius Kammerl. Its native source is under `third_party/mi/supercell` and `third_party/mi/spmlib`. See `licenses/Superparasites.txt`. The Overcast engine is by almogzach. The five factory banks contain 116 Plaits slots and 44 voices programmed for D’APRÈS. The slot map, source and trim data are in the Studio archive.

Ari Russo’s Twigs contribution is under GNU GPL version 3. Its original notice is in `studio/alternate/twigs/LICENSE` inside the Studio archive. The Studio adapters carry their own GPL-3.0-or-later notices. See `licenses/Studio.txt`, `licenses/Padbangers-CREDITS-LICENSES.txt`, `licenses/Padbangers-LICENSE.txt`, `licenses/Yarns-MPE.txt` and the original files for the other firmware authors and terms.

## Framework and runtime

- JUCE 8.0.12 offers the GNU AGPLv3 and the JUCE licence as alternative terms. See `licenses/JUCE.md` and the original framework archive. CMake applies a vendor-name correction to the extracted VST3 wrapper. The original archive remains intact.
- The Steinberg VST3 SDK included with this JUCE version carries the MIT licence in `licenses/VST3.txt`. The Apple AudioUnitSDK carries the Apache 2.0 licence.
- QuickJS by Fabrice Bellard, Charlie Gordon and contributors carries MIT notices. See `host/qjs/LICENSE`, `licenses/QuickJS.txt` and the source-header notices in `licenses/ComponentNotices.txt`.
- The WABT runtime by the WebAssembly Community Group participants carries the Apache 2.0 licence. The Darwin thread-local declarations were adapted for C++ clients.
- The JUCE source archive includes optional dependencies and examples for other platforms. Consult the included JUCE module notices for each component. This software is based in part on the work of the Independent JPEG Group.

## Hardware, diagrams and measurements

The original circuit designs and adapted panel artwork are credited separately under CC BY-SA 3.0. Ears also credits Tom Whitwell. The file list and changes are recorded in `studio/faces/README.txt` in the Studio archive. The listening models acknowledge Bill Gardner and Keith Martin, MIT Media Lab Machine Listening Group, for the KEMAR measurements © 1994 MIT Media Laboratory. The Inter fonts in the website materials retain their SIL Open Font License 1.1 notice.

https://creativecommons.org/licenses/by-sa/3.0/  
https://sound.media.mit.edu/resources/KEMAR.html  
https://juce.com/legal/juce-8-licence/  
https://www.gnu.org/licenses/agpl-3.0.html  
https://www.gnu.org/licenses/gpl-3.0.html
