# Imprint · 0.7.5 / 75.2

30 December 2026 · Studio 39 · 29 plug-ins · 90 checks

The [Mac run](Imprint-macOS.tsv) and the earlier [Linux x86-64 run](Imprint.tsv) used the plug-in processors and their JUCE editors. Each product used its default program, with separate Modal and Slack runs for Resonance. Each run covers 30 configurations at three sample rates. The tests measure offline processor and editor behaviour. They do not measure display or audio-device latency, host compatibility, other presets or long performances.

## Procedure

At 44.1, 48 and 96 kHz, blocks contained 127 frames. Instruments received MIDI notes 52 and 64. Effects received stereo test signals with a change in frequency, balance and level. The driven interval lasted at least 680 ms, or 2.1 s for Map. Both the audio sample and the screen state came from the same instance. A second instance processed the identical sequence without its editor.

The first sample exceeds 0.000001 on at least one channel. Time zero is the start of the driven segment. The first Live observation is the integer millisecond at the end of the block where the test first observed that state. Polls were requested about every 15 ms until Live. Later observations include eight scheduled captures. Each check requires actual output before Live and an observation within 43 ms of onset. The plug-in normally requests a drawing at 24 Hz. The test calls the update directly in audio time. This is an offline alignment test.

The image comparison omits the top 25 and bottom 24 pixels and both seven-pixel edges. At least twelve interior pixels must change by over 16 levels on a colour channel. Each run must show at least two Live frames, a change from the opening and movement after the processing pause. Six redraws without host samples must preserve the print. Hold begins on the fourth redraw, hiding the Inflection playhead. Separate host and parameter bypass impulses check the reported latency. The last check resets and measures the silence.

## Results

Both platforms passed all 90 cases. On each platform, the comparison of two instances of build 75.2 with the editor open and closed covered 10,525,252 floating-point channel samples. Every pair matched bit for bit. This comparison is internal to each run. The time columns use the sample clock and exclude physical output and display delay.

Repeat from Native after a developer build with `/bin/bash tests/ImprintTests.sh build-mac`.
