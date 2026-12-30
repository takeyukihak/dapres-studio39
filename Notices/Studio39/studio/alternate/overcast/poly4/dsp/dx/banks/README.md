# Overcast six-operator factory banks for D’APRÈS 0.7.4

Updated on 2026-12-30. Each SysEx message has 32 packed voices and a
checksum. Banks 1, 2 and 3 are the original Plaits bass and synth, keys
and percussion, and organ, pads and strings banks. Twenty further slots
in banks 4 and 5 use those Plaits data unchanged. Slot 26 of bank 4 now
uses the exact Plaits name padding. The other 44 slots contain new voices
programmed for D’APRÈS. Their parameters are in create_fm.py. Older projects
using those slots sound different. The three user slots are unchanged.

The Plaits data are copyright 2021 Emilie Gillet. The Overcast code is
copyright 2026 almogzach. See the [MIT terms](../../../../LICENSE).

- https://github.com/pichenettes/eurorack/tree/f4cfa7697095a28d292bff758beb51deb49b5a86
- https://github.com/almogzach/overcast/tree/08f1f5cd3c42caf99632293b4d2ffc4c7b50d36b

## Rebuild and test

Run `python3 create_fm.py` here to regenerate banks 4 and 5, dx_banks.cc
and dx_voice_trim.inc. The script reads only the three original Plaits
messages and trim.json. Use the source build described in the alternate
directory after editing the designs. For the supplied data, the optional
`--update-wasm` argument reproduces the update to the existing Studio 39
module. It updates the fixed-size bank and trim region and verifies the
complete output digest. The instruction stream is unchanged.

For a silent check from this directory, run
`node check_fm.mjs ../../../../../overcast.wasm steady results.json`.
This tests each factory slot at MIDI notes 36, 48, 60 and 72. The high
setting tests notes 36, 60 and 84 with different chord and tone controls.
Each case starts with a fresh module and silent inputs. Test results
characterize these cases only. Levels vary with performance and effects.

The signed integers in trim.json are quarter-dB steps. The 116 retained
slots keep their previous trims. For the new voices, trim targets were
−25.4 dBFS and −27.8 dBFS for banks 4 and 5 respectively, averaged over
four per-note RMS measurements in dB with zero trim. Corrections were
limited to +8.5 dB and to the available margin below a measured −10.2 dBFS
peak. Each value is fixed for the slot, independent of pitch or velocity.

## Bank 4 · orchestra

| Slot | Voice | Origin |
|---:|---|---|
| 1 | `BOIS MAT` | D’APRÈS 0.7.4 |
| 2 | `SOUS BOIS` | D’APRÈS 0.7.4 |
| 3 | `ARCHET` | D’APRÈS 0.7.4 |
| 4 | `EBENE` | D’APRÈS 0.7.4 |
| 5 | `CORDE NUE` | D’APRÈS 0.7.4 |
| 6 | `ALTO` | D’APRÈS 0.7.4 |
| 7 | `CRIN` | D’APRÈS 0.7.4 |
| 8 | `SOIE` | D’APRÈS 0.7.4 |
| 9 | `VELOURS` | D’APRÈS 0.7.4 |
| 10 | `QUATRE` | D’APRÈS 0.7.4 |
| 11 | `VIBRE` | D’APRÈS 0.7.4 |
| 12 | `STRINGS 2` | Plaits 3 / 26 |
| 13 | `LIGNES` | D’APRÈS 0.7.4 |
| 14 | `ARC TENDU` | D’APRÈS 0.7.4 |
| 15 | `FILS` | D’APRÈS 0.7.4 |
| 16 | `CORDIER` | D’APRÈS 0.7.4 |
| 17 | `PAVILLON` | D’APRÈS 0.7.4 |
| 18 | `CUIVRE MAT` | D’APRÈS 0.7.4 |
| 19 | `COR ROND` | D’APRÈS 0.7.4 |
| 20 | `COR VIF` | D’APRÈS 0.7.4 |
| 21 | `GRAND COR` | D’APRÈS 0.7.4 |
| 22 | `CORS` | D’APRÈS 0.7.4 |
| 23 | `BUGLE` | D’APRÈS 0.7.4 |
| 24 | `SOURDINE` | D’APRÈS 0.7.4 |
| 25 | `LAITON` | D’APRÈS 0.7.4 |
| 26 | `BRASS   1` | Plaits 3 / 30 |
| 27 | `COULISSE` | D’APRÈS 0.7.4 |
| 28 | `ECLAT` | D’APRÈS 0.7.4 |
| 29 | `TROMBE` | D’APRÈS 0.7.4 |
| 30 | `BR TRUMPET` | Plaits 3 / 32 |
| 31 | `TUTTI` | D’APRÈS 0.7.4 |
| 32 | `BRASS 6 BC` | Plaits 3 / 31 |

## Bank 5 · keys

| Slot | Voice | Origin |
|---:|---|---|
| 1 | `E.PIANO 1` | Plaits 2 / 1 |
| 2 | `FENDER 1` | Plaits 2 / 2 |
| 3 | `WINTRHODES` | Plaits 2 / 3 |
| 4 | `RS-EP C` | Plaits 2 / 4 |
| 5 | `*Mark III` | Plaits 2 / 5 |
| 6 | `CLAV-E.PNO` | Plaits 2 / 6 |
| 7 | `SYN-CLAV` | Plaits 2 / 7 |
| 8 | `CLAVINET` | Plaits 2 / 8 |
| 9 | `PIANO   5` | Plaits 2 / 9 |
| 10 | `GRD PIANO1` | Plaits 2 / 10 |
| 11 | `STEINWAY` | Plaits 2 / 11 |
| 12 | `GUIT ACOUS` | Plaits 2 / 12 |
| 13 | `SITAR` | Plaits 2 / 13 |
| 14 | `KOTO` | Plaits 2 / 14 |
| 15 | `HARPSICH 1` | Plaits 2 / 15 |
| 16 | `CLAV    3` | Plaits 2 / 16 |
| 17 | `FELT` | D’APRÈS 0.7.4 |
| 18 | `OAK` | D’APRÈS 0.7.4 |
| 19 | `PORCELAINE` | D’APRÈS 0.7.4 |
| 20 | `RAIL` | D’APRÈS 0.7.4 |
| 21 | `TABLE` | D’APRÈS 0.7.4 |
| 22 | `TINE` | D’APRÈS 0.7.4 |
| 23 | `LAME` | D’APRÈS 0.7.4 |
| 24 | `VOILE` | D’APRÈS 0.7.4 |
| 25 | `IVOIRE` | D’APRÈS 0.7.4 |
| 26 | `LUCIOLE` | D’APRÈS 0.7.4 |
| 27 | `RUBAN` | D’APRÈS 0.7.4 |
| 28 | `PERCUTE` | D’APRÈS 0.7.4 |
| 29 | `MEMBRANE` | D’APRÈS 0.7.4 |
| 30 | `RESSORT` | D’APRÈS 0.7.4 |
| 31 | `ZINC` | D’APRÈS 0.7.4 |
| 32 | `HALO` | D’APRÈS 0.7.4 |
