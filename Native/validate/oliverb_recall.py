#!/usr/bin/env python3
"""Test four trusted Frost VST3 builds in separate processes. No audio is saved.
Usage: python3 validate/oliverb_recall.py BUILD03 BUILD04 BUILD05 CANDIDATE
Requires NumPy and Pedalboard. Version 05 means the unmodified 0.5.0 build.
"""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

os.environ["OPENBLAS_NUM_THREADS"] = os.environ["OMP_NUM_THREADS"] = "1"
import numpy as np
import pedalboard

CASES = [(32000, 64), (44100, 512), (48000, 127), (88200, 385), (96000, 2048)]
OLD = '03-04'
NEW = '05'
OLIVERB = 'SP Oliverb'
STRETCH = 'SP Stretch'


def require(ok, message):
    if not ok:
        raise ValueError(message)


def configure(p, variation, rate):
    # The 48 kHz Oliverb setting reproduces the original migration.py fixture.
    if rate == 48000 and variation == OLIVERB:
        for k, v in p.parameters.items():
            if k not in ('bypass', 'program', 'preset', 'midi_program', 'midi_channel') and v.type == float:
                v.raw_value = .25 if v.raw_value > .5 else .75
        p.parameters['feedback'].raw_value = .1
    elif rate == 96000 and variation == OLIVERB:
        p.parameters['position'].raw_value = .13
        p.parameters['feedback'].raw_value = .8
        p.parameters['size'].raw_value = .61
    p.parameters['mix'].raw_value = 1.
    p.parameters['freeze'].raw_value = 0.
    choices = p.parameters['variation']
    choices.raw_value = choices.valid_values.index(variation) / (len(choices.valid_values) - 1)


def render(p, rate, block, variation):
    v = p.parameters['variation']
    require(v.valid_values[round(v.raw_value * (len(v.valid_values) - 1))] == variation, 'Variation changed')
    frames = 72000 if rate == 48000 and variation == OLIVERB else rate * 2
    x = np.random.default_rng(4).uniform(-.17, .17, (2, frames)).astype(np.float32)
    y = p.process(x, sample_rate=rate, buffer_size=block, reset=True)
    require(y.shape == x.shape and np.isfinite(y).all() and np.max(np.abs(y)) > 1e-6,
            f'Invalid output at {rate} Hz, {variation}')
    return hashlib.sha256(y.tobytes()).hexdigest()


def fields(p):
    return {k.decode('ascii'): v.decode('ascii') for k, v in
            re.findall(rb'(frostOliverb|frostScan)="([^"]+)"', p.preset_data)}


def worker(folder, refs):
    bundle = (Path(folder) / 'Frost_artefacts/Release/VST3/Frost.vst3').resolve()
    require(bundle.is_dir(), f'Missing {bundle.name}')
    def load():
        p = pedalboard.load_plugin(str(bundle))
        require(p.is_effect and p.name == 'Frost', 'Expected the Frost effect')
        return p
    cases = []
    for i, (rate, block) in enumerate(CASES):
        if refs is not None and i!=refs["which"]:continue
        if refs is None:
            # Pass only serialized test settings and audio digests to the parent.
            fixture = {}
            for variation in (OLIVERB, STRETCH):
                p = load()
                configure(p, variation, rate)
                require(not fields(p), 'Expected an untagged reference build')
                fixture[variation] = dict(audio=render(p, rate, block, variation),
                                          state=base64.b64encode(p.raw_state).decode('ascii'))
            cases.append(fixture)
            continue
        old3, old4, v5 = [r[i] for r in refs["sources"]]
        ref_old = old4[OLIVERB]['audio']
        ref_new = v5[OLIVERB]['audio']
        ref_stretch = v5[STRETCH]['audio']
        require(ref_old == old3[OLIVERB]['audio'], 'Reference versions 03 and 04 differ')
        ambiguous = (old3[OLIVERB]['state'] == old4[OLIVERB]['state'] == v5[OLIVERB]['state'])
        results = {}
        def check(name, p, target, tag, variation=OLIVERB):
            actual = render(p, rate, block, variation)
            require(actual == target, f'{rate} Hz: {name} audio mismatch')
            markers = fields(p)
            require(markers.get('frostScan') == 'host', f'{rate} Hz: unexpected scan setting')
            if tag:
                require(markers.get('frostOliverb') == tag, f'{rate} Hz: {name} marker mismatch')
            results[name] = True
        def recall(raw):
            p = load()
            p.raw_state = raw
            return p
        fresh = load()
        configure(fresh, OLIVERB, rate)
        check('fresh_06', fresh, ref_old, OLD)
        check('fresh_06_resaved', recall(fresh.raw_state), ref_old, OLD)
        for label, ref in [('03', old3), ('04', old4)]:
            imported = recall(base64.b64decode(ref[OLIVERB]['state']))
            check('import_' + label, imported, ref_old, OLD)
            check('resave_' + label, recall(imported.raw_state), ref_old, OLD)
        # An untagged 05 Oliverb preset is indistinguishable from 03/04.
        imported = recall(base64.b64decode(v5[OLIVERB]['state']))
        check('untagged_precedence', imported, ref_old, OLD)
        # Replace the compatibility attribute in a disposable in-memory preset.
        # Padding keeps both the VST3 chunk offsets and JUCE XML length intact.
        src, dst = b'frostOliverb="03-04"', b'frostOliverb="05"'
        preset = imported.preset_data
        require(preset.count(src) == 1, 'Missing or repeated compatibility marker')
        override = load()
        override.preset_data = preset.replace(src, dst.ljust(len(src)))
        check('explicit_05', override, ref_new, NEW)
        check('explicit_05_resaved', recall(override.raw_state), ref_new, NEW)
        # An Oliverb-only preference must never leak into SP Stretch.
        configure(imported, STRETCH, rate)
        # 06 has the aligned-word behaviour of 03/04 by default. Check
        # both this path and the explicit 05 override.
        ref_six=old4[STRETCH]['audio']
        stretch = load()
        configure(stretch, STRETCH, rate)
        check('fresh_stretch', stretch, ref_six, None, STRETCH)
        check('recalled_stretch', recall(base64.b64decode(v5[STRETCH]['state'])),
              ref_six, None, STRETCH)
        for key, param in stretch.parameters.items():
            if key not in ('program', 'preset', 'midi_program', 'midi_channel'):
                imported.parameters[key].raw_value = param.raw_value
        check('stretch_after_legacy', imported, ref_six, None, STRETCH)
        restore05 = load()
        raw=stretch.preset_data
        require(raw.count(b'frostStretch="06"')==1,'No Stretch marker')
        restore05.preset_data=raw.replace(b'frostStretch="06"',b'frostStretch="05"')
        check('stretch_05', restore05, ref_stretch, None, STRETCH)
        check('stretch_05_resaved', recall(restore05.raw_state), ref_stretch, None, STRETCH)
        cases.append(dict(rate=rate, block=block, untagged_state_bytes_identical=ambiguous,
                          different_oliverb_references=ref_old != ref_new,
                          different_stretch_references=old4[STRETCH]['audio'] != ref_stretch,
                          checks=results))
    return cases


def main():
    if len(sys.argv) > 1 and sys.argv[1] == '--worker':
        print(json.dumps(worker(sys.argv[2], json.load(sys.stdin))))
        return
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ['native03', 'native04', 'native05', 'candidate']:
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    def run(root, refs=None):
        out = subprocess.run([sys.executable, str(Path(__file__).resolve()), '--worker', str(root)],
                             input=json.dumps(refs), text=True, stdout=subprocess.PIPE, check=True, timeout=240)
        return json.loads(out.stdout.strip().splitlines()[-1])
    refs = [run(root) for root in [args.native03, args.native04, args.native05]]
    tests = [run(args.candidate, dict(which=i,sources=refs))[0] for i in range(len(CASES))]
    require(any(c['different_oliverb_references'] for c in tests), 'No discriminating Oliverb case')
    require(any(c['different_stretch_references'] for c in tests), 'No discriminating Stretch case')
    print(json.dumps(dict(numpy=np.__version__, pedalboard=pedalboard.__version__,
                          passed=sum(len(c['checks']) for c in tests), tests=tests), indent=2))


if __name__ == '__main__':
    main()
