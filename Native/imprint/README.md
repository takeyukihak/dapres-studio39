# Studio 39 / Imprint

The drawings share their construction with the browser studies. Each stereo plug-in supplies its own measurements. A visual correspondence may use output energy, a parameter, a gate, a stored value or a combination. A weighted signal or pitch comparison is an estimate. It introduces no new audible path.

**Preview** identifies a still image before the first sound. The editable score remains available on Inflection. In Slack the contact record starts empty. **Hold** keeps a print still over a rest or a stopped host. **Bypass** identifies the dry path.

## Reading the instrument

### 01 / Facet

Thirty-two 15 ms slices compare the left and right outputs. The lower edge sorts their mean 1 ms correlation weighted by output level. Yellow follows the fraction of side energy in the active slice. Red shows the write position.

### 02 / Alloy

Every 5 ms the first difference of the left output is measured against its energy. A column holds 90 ms. Yellow selects the current column. Red measures its accumulated roughness. The numbers are time slots, not oscillator models.

### 03 / Matter

The last half-second lies above the current one. The bow joins points the same distance from their shared edge. The reflection is visual and leaves playback direction unchanged.

### 04 / Frost

The most recent 2.048 seconds of output bend 32 bands. Each band contains four 16 ms peaks. Yellow follows the Position setting. Red marks the strongest interval. The display does not inspect frozen sample memory.

### 05 / Scatter

In the first four programs the loops count the peak number of simultaneous grains in each of 32 steps. Other programs show local peaks of the stereo RMS envelope with a 1.5% threshold for each rise and fall. The lower ticks follow output peaks. Yellow marks the preceding step, red the current one.

### 06 / Contact

Each arc spans one millisecond. Its width within a row follows the stereo level. An arc opens upward when the stronger final sample is positive and downward when negative. Red marks polarity changes. The right channel’s share of energy shifts the lower crests.

### 07 / Duet

Six lines divide the last 32 cells of a 480 ms stereo energy record into equal shares. Yellow places the intersections according to the right channel’s share. Crosses mark intersections within 13 ms. The red cut follows recording, not additional triggers.

### 08 / Relief

The three contours accumulate drum triggers and accents on the sequencer’s own 32 steps. The seven alternate map programs use peaks of the left, right and first-difference signals in sixteenth-note windows.

### 09 / Fork

Observe the two gates at attacks, at changes and during sustained output. A fan joins consecutive observations across the two lanes. Its depth follows the peak. In alternative timing modes the cuts mark channel activity.

### 10 / Pixel

The four oscillator signs are sampled once per millisecond. Width compares occupancy in successive windows of up to 240 ms. Yellow follows the active state, red the negative output samples.

### 11 / Fold

The upper contour holds 80 five-millisecond peaks of the output and, in the base programs, the envelope. The lower edge stretches in proportion to their area. Yellow follows elapsed time. The fold is visual only.

### 12 / Quartet

Each channel’s gain and the stereo output level determine the size of a frame. Sixty 16 ms cells retain their history. Yellow identifies the largest smoothed contribution.

### 13 / Press

The two histories combine reduction meters with output peaks. The strongest pair in the last 120 cells is compared to the present through the crossing lines. The label gives its age, not a processing delay.

### 14 / Accord

The three interval controls are read on attacks and changes, then every 125 ms of sound. The red cuts follow the output envelope. Yellow joins the upper voice whose interval moved least. Alternate modes use left and right RMS and stereo peak instead of pitches.

### 15 / Crest

Every millisecond the last left and right samples extend a 40 ms trace. Red follows the left channel, yellow the midpoint. The dot marks the latest detected upward crossing in the left channel.

### 16 / Current

The four slope outputs are ranked every 16 ms. Crossings show changes of relative order between readings. In alternate oscillator modes the inputs are the positive and negative stereo traces. No cable is switched.

### 17 / Resonance

Resonance reads 16 harmonic bands from the stereo output. Silver joins the previous strike’s band maxima to the current response. Yellow shows the three strongest current bands. Slack prints 500 ms of plate and fitting levels with one yellow mark per millisecond of contact.

### 18 / Map

The three pitch voltages are recorded at changes and new attacks. Each line mirrors a value about 1 V, with the latest reading in yellow. Alternate programs compare left and right RMS with first-difference energy.

### 19 / Divide

Two cuts follow the native cutoff readings. Output peak moves the crossbar. Its curvature follows level and Cross FM.

### 20 / Liquid

Each ring retains the peak, time and cutoff of one 96 ms interval. The lower line follows the recent peak against −30 dB.

### 21 / Strata

Four columns show 32 output peaks weighted by the four equalizer gains. Tilt offsets the neighbouring profiles.

### 22 / Polarity

Stereo input and output samples draw the two ends of a 60 ms phase portrait. The angle is fitted by their dot and cross products.

### 23 / Balance

The outer channels share the left input. Their gain-weighted sum opens towards the actual right output in yellow. Null separates the two contours.

### 24 / Aperture

Each pair takes one input. Four branch levels follow input magnitude times gain. Red marks changes of leader.

### 25 / Logic

The circuit reports maximum, minimum and held voltage. A change in the held reading adds a red cut.

### 26 / Junction

The two weighted input paths reach the left sum. The third path is the measured difference between right and left sums. Width follows 12 ms peaks.

### 27 / Impact

Each of 32 ridges follows a portion of the last two seconds of output. The envelope sets the yellow cut. Gate openings and detected attacks leave red marks.

### 28 / Reference

The native oscillator offset is compared with the nearest equal-tempered semitone. Pitch error accumulates as relative phase until that semitone changes.

### 29 / Inflection

The eight editable knots define the curve. Silver shows progressive changes of articulation. Yellow follows the played curve, and the red point follows its measured phase.

## Rebuild

The seven original files in plates/ come from the web edition. The generated bundle selects the drawing functions, supplies labels for the stereo measurements and connects the existing paths to the native canvas. The drum contour calculation has a native equivalent. Inflection caches the static part of the score. The visual runtime is separate from audio processing. The observations are collected only while the editor is open. The queue drops excess observations if the editor cannot keep up.

Run `python3 imprint/bundle.py` from Native after changing these sources. The build reads the included Art.inc. If editing the host audio bridge, also rebuild program.inc with `python3 host/bundle.py` with esbuild on PATH.

The development build includes the editor checks. To repeat just those checks from Native, run `/bin/bash tests/ImprintTests.sh build-mac` after compilation. Set DAPRES_IMPRINT_PNG to a writable absolute directory for still frames.

The original notices and licences apply. Imprint contributions are distributed under GPL-3.0-or-later.
