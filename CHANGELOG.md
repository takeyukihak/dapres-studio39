# Studio 39 for Mac 0.7.5 · build 75.2

30 December 2026 · [Mac downloads](https://dapres-audio.com/mac/) · [Source and component licences](DISTRIBUTION.md)

The 29 individual installers and the collection installer are signed and notarized. Each plug-in includes Apple silicon and Intel code for macOS 12 and later. All 90 [Imprint checks](Checks/Scope.md) passed on the Mac build.

Original D’APRÈS code without a separate licence is now available under AGPL-3.0-only. Existing component licences and credits remain in force.

## Imprint · 75.2

All 29 editors use the current Imprint drawings. Each processor supplies one millisecond of observations at a time. The editor draws the latest available state on a 24 Hz timer. Slack retains the two mechanical signals and collision marks. Inflection keeps its eight draggable knots. See the Imprint notes for the differences between the browser studies and the stereo plug-ins.

## What changes when playing

- In the shared editors, controls follow the selected signal path. In a stereo insert, controls that feed other jacks are omitted where identified. Parameters and automation IDs are retained. A parameter in the DAW list can be inactive for a particular patch.
- Program families group long menus without moving the original indices. Auto follows the actual starting position. Double-click an alternate control to return to Auto. For tempo-aware modes, the host tempo replaces the local control when the host supplies a valid clock.
- For example, Scatter shows the material controls of Drizzlet. Duet names both lanes according to the selected processor. Quartet distinguishes gain, manual and LFO functions. Four-character firmware mnemonics and general parameters are retained where a more specific assignment has not been established.
- The blue diagrams in the 26 shared editors describe signal paths. The adjoining lamp indicates output activity. It does not measure a difference with the original. Inflection credits the Rings sound engine separately from its original score.
- At the keyboard, the shared instruments return to a held key, respond to sustain and respect channel-specific pitch bend. Accord retains its independent MPE path. Automation sent during performance, overlapping notes, pedal events and envelope timing at different sample rates can produce different audio than 0.7.4.
- In 27 studies Auto returns to the reference settings after an edit. Older projects which depended on a stale value can sound different. New Duet instances handle the Pulse shaper and Turing machine first trigger. Their earlier defaults are retained on recall of unmarked Duet states.
- Frost displays the names in all five factory DX banks. The bank data and numbering from 0.7.4 are unchanged. In DX modes Voice is the existing Density parameter. The move from 0.7.3 to 0.7.4 replaced 28 Orchestra and 16 Electric voices. Render affected tracks with the earlier version before updating.
- Generate display metadata with `node panel-data.mjs` in Native/host and `python3 factory_names.py` in Native/native. The regular build consumes the generated tables.

## Scope

The Mac versions are stereo processors and instruments. Virtual patch cables, CV-only jacks, browser monitoring and alternate firmware front panels need not have direct equivalents in a DAW. A count of menu entries is not a count of independent synthesis engines. The web interface can change independently of the build snapshot. Keep prior projects and renders when comparing versions.

