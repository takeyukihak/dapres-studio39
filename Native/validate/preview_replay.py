#!/usr/bin/env python3
"""Replay synthetic flat 241-program Facet states on the split-bank 0.7.5 VST3.

From the development kit:
  python3 validate/preview_replay.py /path/to/Facet.vst3 --quick
  python3 validate/preview_replay.py /path/to/Facet.vst3 --json /tmp/facet-check.json

Reference hashes in docs/Mac-073/preview-241.tsv use Linux x86_64, Pedalboard
0.9.26 and 48 kHz stereo at 127 frames per block. This is an exact PCM test.
For other architectures or compilers use --state-only to check parameter values
without depending on identical floating point rendering. Only a fresh plug-in
instance receives test settings. No project, user preset or audio file is used.
"""
import argparse, csv, hashlib, json, math, os
from pathlib import Path
from xml.etree import ElementTree as ET
os.environ['OPENBLAS_NUM_THREADS'] = '1'
import numpy as np
import pedalboard


def must(ok, why):
    if not ok:
        raise AssertionError(why)


def juce_xml(raw):
    must(raw[:4] == b'VC2!', 'bad JUCE state header')
    n = int.from_bytes(raw[4:8], 'little')
    must(0 < n <= len(raw) - 8, 'bad JUCE state size')
    return ET.fromstring(raw[8:8+n])


ALPH = '.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+'
PAD = {7: 2, 8: 7, 9: 16, 10: 15, 11: 7, 13: 255, 16: 5, 19: 1, 20: 1}
DUB = {5: 15, 6: 15, 7: 7, 8: 4, 9: 1, 10: 100}
BOUNDARIES = (0, 136, 137, 232, 233, 240)


def state_params(raw):
    n, text = juce_xml(raw).findtext('IComponent').split('.', 1)
    inner = sum(ALPH.index(c) << (6*i) for i, c in enumerate(text)).to_bytes(int(n), 'little')
    root = juce_xml(inner)
    must(root.tag == 'Dapres1', root.tag)
    params = {item.get('id'): float(item.get('value')) for item in root.findall('PARAM')}
    must(len(params) == len(root), 'duplicate parameter ID')
    return params


def pack(root):
    def serial(x, pad):
        xml = b'<?xml version="1.0" encoding="UTF-8"?> ' + ET.tostring(x, encoding='utf-8')
        return b'VC2!' + len(xml).to_bytes(4, 'little') + xml + pad

    # 0.7.1 JUCE VST3 wrapper and private-data tail, from generated test states.
    payload = serial(root, bytes(17) + b'JUCEPrivateData')
    outer = ET.Element('VST3PluginState')
    n = int.from_bytes(payload, 'little')
    encoded = ''.join(ALPH[(n >> i) & 63] for i in range(0, len(payload)*8, 6))
    ET.SubElement(outer, 'IComponent').text = str(len(payload)) + '.' + encoded
    return serial(outer, bytes(1))


def make_flat(index, stress=False):
    # Preserve parameter ordering of the two 0.7.1 templates. A flat preview
    # only stores the global index and 21 normalized alternate controls.
    values = {f'alt{i}': -.01 for i in range(21)}
    values.update(bpm=112., bypass=0., freeze=0., level=.800000011920929,
                  main0=.3400000035762787, main1=.4600000083446503,
                  main2=.3799999952316284, main3=.6499999761581421,
                  main4=.449999988079071, mode=index, note=52., sync=1.)
    order = sorted(values)
    if index < 137:
        values.update(level=.5625, alt1=.5)
        order = ([f'alt{i}' for i in range(7)] +
                 [k for k in order if not k.startswith('alt')] +
                 [f'alt{i}' for i in range(7, 21)])
    elif index < 233:
        values.update(alt7=0., alt13=float(index % 2 == 0))
    else:
        values.update(alt10=.09)
    if stress:
        for n in range(21):
            values[f'alt{n}'] = ((n*3+16) % 101) / 100

    root = ET.Element('Dapres1')
    for key in order:
        ET.SubElement(root, 'PARAM', id=key, value=str(values[key]))
    raw = pack(root)
    must(len(values) == 33 and state_params(raw) == values, 'invalid test payload')
    return raw, values


def expected(flat, default_mode):
    ix = int(flat['mode'])
    out = flat.copy()
    out['mode'] = ix if ix < 137 else default_mode
    out['padProgram'] = ix - 136 if 137 <= ix < 233 else 0
    out['dubProgram'] = ix - 232 if ix >= 233 else 0

    def expand(x, limit):
        if not limit:
            return x
        return -1 if x < 0 else math.floor(float(np.float32(x))*limit + .5)

    for i in range(21):
        x = flat['alt' + str(i)]
        if i >= 7:
            out['alt' + str(i)] = expand(x, PAD.get(i, 0))
        if i < 11:
            out['dub' + str(i)] = expand(x, DUB.get(i, 0))
    return out


def verify(plugin, target, ix):
    now = state_params(plugin.raw_state)
    must(set(target) == set(now), (ix, set(target) ^ set(now)))
    for k, val in target.items():
        must(abs(now[k] - val) <= 2e-6, (ix, k, val, now[k]))


def render(plugin, ix):
    events = [(bytes([144, 55, 104]), .005)]
    if ix < 233:
        events = [(bytes([144, 52, 112]), .01), (bytes([128, 52, 0]), .235)]
    duration = .28 if ix < 233 else 1.2
    out = plugin.process(events, duration=duration, sample_rate=48000,
                         num_channels=2, buffer_size=127, reset=True)
    must(out.shape == (2, round(48000*duration)) and np.isfinite(out).all(), ('audio', ix))
    return hashlib.sha256(out.tobytes()).hexdigest()


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('plugin', type=Path)
    ap.add_argument('--quick', action='store_true')
    ap.add_argument('--state-only', action='store_true')
    ap.add_argument('--reference', type=Path,
                    default=Path(__file__).resolve().parents[1] / 'docs/Mac-073/preview-241.tsv')
    ap.add_argument('--json', type=Path)
    args = ap.parse_args()
    plug = pedalboard.load_plugin(str(args.plugin.resolve()))
    must(plug.name == 'Facet' and plug.version == '0.7.5', (plug.name, plug.version))
    default_mode = state_params(plug.raw_state)['mode']
    if not args.state_only:
        with args.reference.open(encoding='utf-8') as f:
            refs = {int(r['Flat program']): r['Expected SHA256'] for r in csv.DictReader(f, delimiter='\t')}
        must(set(refs) == set(range(241)), 'incomplete reference')

    for ix in BOUNDARIES:
        raw, values = make_flat(ix, True)
        plug.raw_state = raw
        verify(plug, expected(values, default_mode), ix)
    cases = BOUNDARIES if args.quick else range(241)
    errors = []
    for ix in cases:
        raw, values = make_flat(ix)
        plug.raw_state = raw
        target = expected(values, default_mode)
        verify(plug, target, ix)
        if not args.state_only:
            pcm = render(plug, ix)
            verify(plug, target, ix)
            if refs[ix] != pcm:
                errors.append(ix)
        if ix % 20 == 0:
            print('Checked', ix, flush=True)

    result = dict(version=plug.version, host='Pedalboard ' + pedalboard.__version__,
                  controller_checks=BOUNDARIES, states_loaded=len(cases),
                  audio_exact=None if args.state_only else len(cases)-len(errors), mismatches=errors)
    print(json.dumps(result))
    if args.json:
        with args.json.open('x', encoding='utf-8') as f:
            f.write(json.dumps(result, indent=2) + '\n')
    must(not errors, errors)


if __name__ == '__main__':
    main()
