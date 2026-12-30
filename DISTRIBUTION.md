# Studio 39 for Mac · 0.7.5 · build 75.2

30 December 2026 · [Mac downloads](https://dapres-audio.com/mac/) · [Build instructions](README.txt)

## Licence for original code

Original D’APRÈS software contributions in this release for which no separate licence has already been specified are licensed under the [GNU Affero General Public License, version 3 only](LICENSE) (SPDX identifier `AGPL-3.0-only`). You may redistribute and modify that code under the terms of this licence. It comes without warranty, to the extent permitted by law. See sections 15 and 16 of the licence.

This grant covers the original code within the rights holder’s control. Existing licences and notices remain in force. Third-party works, names, marks and artwork are outside the scope of this grant. The same distinctions apply to the source archives included in this tree.

## Component licences

| Material | Terms and sources |
| --- | --- |
| Imprint and other previously licensed D’APRÈS code | [Imprint](Native/imprint/README.md), the browser adapters and the direct ports of Slack, Inflection and the filter models retain their GPL-3.0-or-later notices. |
| Original firmware, stmlib and alternate firmware | See the individual notices, including MIT, GPL-3.0-or-later and the GPL-3.0-only terms for Twigs. The [source inventory](Native/licenses/PROVENANCE.md) records the upstream revisions, changes and regeneration steps. |
| JUCE 8.0.12 | This distribution uses the AGPLv3 option. See the [framework licence](Native/licenses/JUCE.md) and the bundled archive. |
| Hardware and panel artwork | Adapted layouts retain their Creative Commons Attribution-ShareAlike 3.0 notices. [Credits](Credits.txt) include Émilie Gillet and, for Ears, Tom Whitwell. See the [panel sources and changes](Notices/Studio39/studio/faces/README.txt). |
| Frost voice banks | The five banks contain 116 slots from Plaits and 44 new D’APRÈS voices. The slot map and references are in the Studio source archive. |
| Other dependencies and materials | See the [third-party overview](Native/THIRD_PARTY.md), [notices](Notices.txt), [licence texts](Native/licenses/) and the original headers. |

For the terms governing combined GPLv3 and AGPLv3 works, see section 13 of the [GNU GPL](Native/licenses/GPL-3.txt) and [GNU AGPL](LICENSE). Preserve the applicable notices and provide corresponding source as required by the respective licences when distributing binaries.

## Source and verification

The source for the 29 AUv2 and VST3 plug-ins is in [Native](Native/). It includes the versioned framework archive, the Studio and upstream source archives, the generated code and the scripts used to build the plug-ins. The [build notes](README.txt) describe the toolchain and the two checksum manifests.

The 29 individual installers and the collection installer carry Developer ID signatures and Apple notarization tickets. The signing credentials remain with the publisher. The dated build notes in Native, including [UPDATE.md](Native/UPDATE.md), describe the code at the time of the build. [Release notes](CHANGELOG.md) and [test conditions](Checks/Scope.md) record the results for this release.

Use the [bug report form](https://dapres-audio.com/report/) to report a reproducible problem. No account or email address is required.
