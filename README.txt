D’APRÈS  /  Studio 39 for Mac  /  0.7.5  /  Build 75.2
Source and build instructions

This archive contains the sources and build tools for 29 plug-ins in
AUv2 and VST3 formats. Each release has its own source archive and digest.
Earlier measurements in Native/docs/ apply to the versions they name.
Apple signing credentials and submission records are excluded.

Verify the source
From the directory containing this file, run the following commands.

    shasum -a 256 -c SHA256SUMS
    cd Native
    shasum -a 256 -c SHA256SUMS

The expected SHA-256 of Native/SHA256SUMS is
8f466dafd575afabe61db9175a049957e841366ed607ada3e627695a909f21ea

Build on macOS
Install Xcode developer tools and CMake 3.22 or newer. From Native/ run

    /bin/bash BuildMac.sh

The standard build targets macOS 12 and later on Apple silicon and Intel.
It uses DapresAll with DAPRES_CLASSIC disabled. Plug-ins are written below
build-mac/ in each product’s artefacts directory. This command builds and
checks local copies. It leaves the installed plug-ins in place and makes
no Apple submission. Release.command is a separate distribution tool that
can submit installer packages to Apple. Use BuildMac.sh for development.

The normal build uses the included JUCE archive, C translations, runtime
and JavaScript bundle. It requires no Studio download. Native/THIRD_PARTY.md
and Native/licenses/PROVENANCE.md describe the components, changes and
optional steps for rebuilding the generated files from the two archives in
Native/Source/. Apple SDKs and external compiler tools are separate.

Frost compatibility
The 44 replacement factory voices introduced in 0.7.4 remain in this build.
Projects saved with those slots in an earlier release can sound different.
Render affected tracks in the earlier version first if you need their
original sound. Keep a copy of the earlier project and installer.

Credits and licences
See Credits.txt, Notices.txt, Native/licenses/, Notices/ and the original
source headers. Each component retains its own licence and attribution.

Original D’APRÈS code without a separate licence is licensed under the
GNU Affero General Public License, version 3 only (AGPL-3.0-only).
The full terms are in LICENSE. This release uses JUCE’s AGPLv3 option.
See DISTRIBUTION.md for the scope, component terms and source inventory.

Checks/Imprint-macOS.tsv contains the Mac measurements for build 75.2.
Checks/Imprint.tsv contains the earlier Linux measurements. Checks/Scope.md
describes the tests and their limits.

Downloads and bug reports
https://dapres-audio.com/mac/
https://dapres-audio.com/report/
