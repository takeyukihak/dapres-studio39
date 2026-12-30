"""Offline Facet VST3 tests. Invoke python3 validate/facet.py BUILD [--json OUT]."""
import os
os.environ['OPENBLAS_NUM_THREADS'] = '1'
from pathlib import Path
import argparse, csv, hashlib, json
import numpy as np
import pedalboard

def check(condition, message):
    if not condition:
        raise RuntimeError(str(message))

def fingerprint(data):
    return hashlib.sha256(data.tobytes()).hexdigest()

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('build', type=Path)
    ap.add_argument('--json', type=Path)
    ap.add_argument('--catalog', type=Path, default=Path(__file__).resolve().parents[1] / 'Programs.tsv')
    args = ap.parse_args()
    path = args.build.resolve() / 'Facet_artefacts/Release/VST3/Facet.vst3'
    p = pedalboard.load_plugin(str(path))
    check(p.name == 'Facet' and p.is_instrument, p.name)
    with args.catalog.open(encoding='utf-8', newline='') as f:
        names = {int(r[2]): r[3].rsplit(' / ', 1)[-1] for r in csv.reader(f, delimiter='\t') if r[1] == 'Facet'}
    check(set(names) == set(range(241)), 'Unexpected Facet catalogue')
    # Use VST3 parameter order. The original 137-entry selector keeps its range.
    # The two extension banks start with Off. AU parameter ordering can differ.
    def controls():
        return p._parameters[:46]
    ctl = controls()
    for n, label in [(0, 'Program'), (19, 'Manual · Step · Turing'), (25, 'Pattern'), (28, 'Filter'),
                     (33, 'Padbangers'), (34, 'DUB STAB'), (45, 'DUB Pattern')]:
        check(ctl[n].name == label, (n, label, ctl[n].name))
    check([ctl[i].num_steps for i in (0, 33, 34)] == [137, 97, 9], 'Changed bank sizes')
    default = bytes(p.raw_state)
    check(ctl[33].string_value == ctl[34].string_value == 'Off', 'Extension bank not off at startup')
    check(ctl[25].raw_value == ctl[45].raw_value == 0, 'Auto pattern missing')

    def sound(duration=.3, held=False):
        notes = [(bytes([144, 55, 104]), .005)]
        if not held:
            notes.append((bytes([128, 55, 0]), .22))
        y = p.process(notes, duration=duration, sample_rate=48000, num_channels=2, buffer_size=127, reset=True)
        check(y.shape == (2, round(duration * 48000)) and np.isfinite(y).all() and np.abs(y).max() > 0,
              ('invalid or silent output', y.shape, controls()[33].string_value, controls()[34].string_value))
        return y

    def restore(positions):
        raw = bytes(p.raw_state)
        check(raw, 'Empty state')
        p.raw_state = default
        check(controls()[33].raw_value == controls()[34].raw_value == 0, 'State clear failed')
        p.raw_state = raw
        now = controls()
        for idx, value in positions.items():
            check(abs(now[idx].raw_value - value) < 2e-6, (idx, value, now[idx].raw_value))
        return raw

    results = dict(version=p.version, host='Pedalboard ' + pedalboard.__version__, sample_rate=48000, block=127,
                   padbangers=[], filters=[], dub=[], patterns=[])
    # DUB takes precedence over an active Padbangers bank. Verify all eight
    # programs in that situation, and against independent renders with pads off.
    for n in range(1, 9):
        p.raw_state = default
        ctl = controls()
        ctl[33].raw_value = 1
        ctl[34].raw_value = n / 8
        ctl[45].raw_value = 10 / 101  # DUB Pattern 9, explicit
        name = ctl[34].string_value
        check(name == names[232 + n], (n, name))
        y = sound(1.2, True)
        restore({33: 1, 34: n / 8, 45: 10 / 101})
        check(np.array_equal(y, sound(1.2, True)), ('DUB audio recall', n))
        controls()[33].raw_value = 0
        check(np.array_equal(y, sound(1.2, True)), ('DUB bank precedence', n))
        results['dub'].append(dict(program=232+n, name=name, peak=float(np.abs(y).max()),
                                   audio_sha256=fingerprint(y), recall=True, precedence=True))
        print('DUB', n, name, results['dub'][-1]['peak'], flush=True)

    # Sweep all 101 explicit DUB patterns on the same program. Test the two
    # boundary values with an additional render after restoring the state.
    p.raw_state = default
    controls()[34].raw_value = 1 / 8
    for seed in range(101):
        ctl = controls()
        val = (seed + 1) / 101
        ctl[45].raw_value = val
        check(int(float(ctl[45].string_value)) == seed, ('DUB Pattern', seed, ctl[45].string_value))
        y = sound(1.2, True)
        restore({33: 0, 34: 1 / 8, 45: val})
        check(int(float(controls()[45].string_value)) == seed, ('DUB Pattern recall', seed))
        if seed in (0, 100):
            check(np.array_equal(y, sound(1.2, True)), ('DUB pattern render recall', seed))
        results['patterns'].append(dict(pattern=seed, peak=float(np.abs(y).max()), audio_sha256=fingerprint(y), recall=True))
        if seed % 10 == 0:
            print('DUB Pattern', seed, flush=True)
    check(results['patterns'][0]['audio_sha256'] != results['patterns'][-1]['audio_sha256'], 'DUB Pattern has no effect')

    p.raw_state = default
    for n in range(1, 97):
        ctl = controls()
        ctl[33].raw_value = n / 96
        name = ctl[33].string_value
        check(name == names[136 + n], (n, name, names[136+n]))
        y = sound()
        restore({33: n / 96, 34: 0})
        results['padbangers'].append(dict(program=136+n, name=name, peak=float(np.abs(y).max()),
                                          audio_sha256=fingerprint(y), recall=True))
        if n % 8 == 0:
            print('Padbangers', n, name, flush=True)

    # Offsets account for the -1 = Auto sentinel in both discrete parameters.
    for mode in (1, 2):
        outputs = set()
        p.raw_state = default
        for filt in range(6):
            ctl = controls()
            ctl[33].raw_value = 1 / 96
            ctl[19].raw_value = (mode + 1) / 3
            ctl[28].raw_value = (filt + 1) / 6
            y = sound()
            digest = fingerprint(y)
            check(digest not in outputs, ('Indistinguishable filter', mode, filt))
            outputs.add(digest)
            restore({33: 1/96, 34: 0, 19: (mode+1)/3, 28: (filt+1)/6})
            check(np.array_equal(y, sound()), ('Filter recall', mode, filt))
            results['filters'].append(dict(sequence=mode, filter=filt, audio_sha256=digest, recall=True))
        print('Filter sequence', mode, 'six distinct renders', flush=True)
    if args.json:
        args.json.write_text(json.dumps(results, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print('PASS 96 Padbangers programs, 12 filter settings, 8 DUB programs, 101 DUB patterns and state recall')

if __name__ == '__main__':
    main()
