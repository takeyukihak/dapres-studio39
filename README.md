# D’APRÈS / Studio 39

**Windows x64 0.7.5 · VST3 · Imprint**

All 15 instruments and 14 effects are available as individual VST3 plug-ins in one ZIP. This branch contains the Windows build. See [Windows build and verification](Native/windows/README.md) for instructions. The Windows plug-ins are unsigned. Keep each `.vst3` folder intact when copying it into `C:\Program Files\Common Files\VST3`. Studio Rack is developed separately.

**Mac 0.7.5 · build 75.2 · Imprint**  
15 instruments and 14 audio effects · Audio Units v2 and VST3

[Download for Mac](https://dapres-audio.com/mac/) · [Play Imprint](https://dapres-audio.com/play/imprint39/?model=slack#rings) · [Essay](https://dapres-audio.com/after.html) · [Visual identity](https://dapres-audio.com/identity.html) · [Report a bug](https://dapres-audio.com/report/)

All 29 plug-ins are free. No account, email address or activation is required. Each Mac installer includes AUv2 and VST3 for Apple silicon and Intel on macOS 12 or later. For a smaller download, choose an individual plug-in.

**Updating Frost from 0.7.3 or earlier** · 44 factory voices changed in 0.7.4. Render tracks that use those voices before updating, and keep the earlier project and installer. [Read the changes](CHANGELOG.md).

## What I keep

Émilie Gillet made the code and circuit designs for her instruments available to study. I take a new control away, play the passage again and listen for the detail that disappears with it. Sometimes the most useful place for a new idea is a print.

On Ears, designed by Émilie Gillet and Tom Whitwell, the ridges spread apart. A finger moving at a steady speed produces a slowing pulse. For [Impact](https://dapres-audio.com/identity.html#work-impact), I gave each millisecond a millimetre of paper. The red marks follow the crossings. The intervals between them are the subject of the print.

Twenty-eight studies begin with Mutable Instruments designs. The twenty-ninth, Inflection, is my own score of time and height, heard here through the Rings engine. D’APRÈS is an independent project by Takeyuki Hakozaki. No affiliation or endorsement is implied.

## Listen to one change

In the browser, open **Slack** in Resonance. The silver marks follow the vibrating plate. Red follows a loose fitting. A yellow stroke records a millisecond in which the two touched. Raise Structure and listen to the rattle disappear while the note continues. The opening image uses a separate simulation and produces no sound. During play the image follows the instrument. Difference monitors the subtraction while the diagram follows Imprint.

The desktop collection uses individual DAW instruments and effects. Signal paths, available inputs and controls differ from the browser rack. In the shared editors, changing the program also changes the visible controls. Returning an alternate control to Auto restores its program value. A static blue drawing identifies the signal path, and the adjacent indicator follows output.

## Imprint in the plug-in

Open the same study twice. In one instance, change a single note or vary the input. Watch where the two prints separate. In Resonance the three strongest measured harmonics make the yellow line. Switch to Slack to see the plate and the fitting on either side of a half-second of contact marks.

[Read the 29 prints](Native/imprint/README.md) · [Mac measurements](Checks/Imprint-macOS.tsv) · [Linux measurements](Checks/Imprint.tsv) · [Test conditions](Checks/Scope.md)

## Build and verify on Mac

The Mac build passed all 90 Imprint checks. With the editor open and closed, the two instances produced identical audio across 10,525,252 channel samples. These offline checks use the audio sample clock. Physical display latency and individual DAW behaviour are outside their scope.

For a local build, use a clean checkout of the [original Mac source](https://github.com/takeyukihak/dapres-studio39/tree/b6040bc4d72ca886b344c73208e83893323f1c2d) on a Mac. The original manifests describe that tree. The build writes its own measurements to `Native/build-mac/Imprint.tsv`.

```sh
shasum -a 256 -c SHA256SUMS
cd Native
shasum -a 256 -c SHA256SUMS
/bin/bash BuildMac.sh
```

See [README.txt](README.txt) for prerequisites and [Native/README.md](Native/README.md) for the Japanese instructions. Avoid running the distribution utility during development. It can sign packages and send them to Apple.

- [Changes and recall behaviour](CHANGELOG.md)
- [Source map and regeneration](Native/licenses/PROVENANCE.md)
- [Credits](Credits.txt) and [third-party terms](Native/THIRD_PARTY.md)
- [Distribution and component licences](DISTRIBUTION.md)
- [Bug reporting](SUPPORT.md) and [contributions](CONTRIBUTING.md)

## Licence

Original D’APRÈS code without a separate licence is licensed under the [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`). Existing licences and credits remain in force. See [the scope and component terms](DISTRIBUTION.md).

For reproducible issues, use the [private report form](https://dapres-audio.com/report/). Individual technical support is unavailable.
