# SPDX-License-Identifier: AGPL-3.0-only
"""Exercise the individual Hardware editor with a local host bridge.
Run after prepare.py. Requires Python Playwright and Chromium.

python3 Rack/tests/single_ui.py Derived/Resources/studio/single.html Native
"""
import argparse
import json
from pathlib import Path
import re

from playwright.sync_api import sync_playwright


def param(key, value=0, low=0, high=1, step=0, name=None, items=()):
    text = items[int(value)] if items else f'{value:.3f}'
    return dict(id=key, name=name or key.capitalize(), value=value, min=low,
                max=high, step=step, text=text, choices=list(items), initial=value)


def switch(key):
    return param(key, 0, 0, 1, 1, items=('Off', 'On'))


def menu(key, items, value):
    return param(key, value, 0, len(items)-1, 1, items=items)


def alternate(key, limit):
    if limit:
        return param(key, -1, -1, limit, 1)
    return param(key, -.01, -.01, 1, .01)


def fixtures(native):
    data = {}
    for row in (native / 'host/catalogue.inc').read_text().splitlines():
        kind = int(row.split(':')[0].split()[1])
        body = row[row.index('{'):].replace('{', '[').replace('}', ']').strip()[:-1]
        parsed = json.loads(re.sub(r'([\d.])f([,\]])', r'\1\2', body))
        _, _, _, mode, note, names, defaults, count, programs = parsed
        labels = [name for name, _ in programs]
        p = [menu('mode', labels[:137] if kind == 1 else labels, mode)]
        p += [param(f'main{i}', defaults[i], name=name) for i, name in enumerate(names)]
        p += [param('note', note, 12, 108, 1), param('bpm', 112, 30, 280, .1),
              switch('freeze'), param('level', .8), switch('bypass'), switch('sync')]
        limits = [0]*7 + [2, 7, 16, 15, 7, 0, 255, 0, 0, 5, 0, 0, 1, 1]
        p += [alternate(f'alt{i}', limits[i] if kind == 1 else 0) for i in range(count)]
        if kind == 1:
            p += [menu('padProgram', ['Off'] + labels[137:233], 0),
                  menu('dubProgram', ['Off'] + labels[233:], 0)]
            p += [alternate(f'dub{i}', x) for i, x in enumerate([0, 0, 0, 0, 0, 15, 15, 7, 4, 1, 100])]
        if kind == 14:
            p += [param('mpe', 0, 0, 1, 1), param('mpeBR', 48, 0, 48, 1),
                  param('mpeMB', 2, 0, 24, 1), param('mpeHR', 0, 0, 3, 1),
                  param('mpeNP', 0, 0, 2, 1), param('mpePO', 0, 0, 500, 1)]
        data[str(kind)] = dict(kind=kind, params=p, freshDuet=True,
                               activity=.3, nprograms=len(labels))

    source = (native / 'native/Processor.cpp').read_text()

    def choice(key):
        match = re.search(r'choice\("' + key + r'","[^"]+",\{([^}]+)\},(\d+)\)', source)
        return menu(key, json.loads('[' + match[1] + ']'), int(match[2]))

    for kind in [4, 17, 29]:
        p = [switch('bypass'), param('level', .8)]
        if kind == 4:
            p += [choice('mode'), switch('freeze')]
            p += [param(k, .5) for k in 'position size density texture spread feedback reverb scan mix'.split()]
            p += [param('pitch', 0, -24, 24), choice('study')]
        if kind == 17:
            p += [choice('model')]
            p += [param(k, .5) for k in 'structure brightness damping position repeat'.split()]
            p += [choice('snap')]
        if kind == 29:
            p += [switch('sync'), param('art', .5), param('tempo', 104, 30, 240, .1),
                  param('root', 43, 30, 54, 1), param('span', 12, 0, 24, 1)]
            p += [param(f'h{i}', v) for i, v in enumerate([1, .76, .41, .89, .71, .2, .82, .53])]
            p += [param(f't{i}', (i+.5)/8, .024, .976) for i in range(8)]
        data[str(kind)] = dict(kind=kind, params=p, activity=.3)
    return data


def verify(page, html, native):
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda req: errors.append(req.url))
    page.add_init_script('window.messages=[];window.studioPost=x=>window.messages.push(x)')
    page.goto(html.resolve().as_uri())
    assert page.evaluate('messages.splice(0)') == ['ready']
    page.evaluate('v=>{window.fixtures=v}', fixtures(native))
    for width, height in [(800, 565), (660, 460)]:
        page.set_viewport_size({'width': width, 'height': height})
        for kind in range(1, 30):
            result = page.evaluate("""k=>{
                const f=fixtures[k]
                studioRestore(JSON.stringify(f))
                const face=document.querySelector('.rp-plate,.score-box')
                const r=face.getBoundingClientRect()
                const values=f.params.map(p=>p.id==='level'?.375:p.value)
                studioFrame(JSON.stringify({values,activity:.1}))
                return [r.width>35,r.height>100,document.body.scrollWidth<=innerWidth,
                        document.body.scrollHeight<=innerHeight,
                        +document.querySelector('#level input').value===.375]
            }""", kind)
            assert all(result), (kind, width, result)
    count = page.evaluate("""()=>{
        let n=0
        for(const f of Object.values(structuredClone(fixtures))){
            for(let i=0;i<f.nprograms;i++){
                for(const p of f.params){
                    if(p.id==='mode')p.value=i<137?i:0
                    if(p.id==='padProgram')p.value=i>=137&&i<233?i-136:0
                    if(p.id==='dubProgram')p.value=i>=233?i-232:0
                }
                studioRestore(JSON.stringify(f))
                n++
            }
        }
        return n
    }""")
    assert count == 674
    assert not page.evaluate('messages.length'), 'Host automation echoed back as edits'

    def edits():
        return page.evaluate('messages.splice(0).map(x=>JSON.parse(x))')

    def drag(selector, key):
        r = page.locator(selector).first.bounding_box()
        x, y = r['x'] + .5*r['width'], r['y'] + .5*r['height']
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x, y - 60, steps=5)
        page.mouse.up()
        page.wait_for_function("messages.some(x=>JSON.parse(x).gesture==='end')")
        records = [m for m in edits() if m['id'] == key]
        assert records[0]['gesture'] == 'begin'
        assert records[-1]['gesture'] == 'end'
        assert any(m['gesture'] == 'change' for m in records)
        assert records[0]['value'] != records[-1]['value']

    page.evaluate('studioRestore(JSON.stringify(fixtures[1]))')
    drag('#surface button[data-param=main0]', 'main0')
    drag('#controls input', 'main0')
    page.select_option('#bank select', value='234')
    assert edits() == [{'id': 'dubProgram', 'value': 2, 'gesture': 'set'}]
    page.select_option('#bank select', value='137')
    batch = edits()
    assert [(x['id'], x['value']) for x in batch] == [('padProgram', 1), ('dubProgram', 0)]
    page.evaluate('studioRestore(JSON.stringify(fixtures[29]))')
    drag('#surface .point:nth-child(4)', 'h2')
    assert not errors, errors
    print('PASS 29 Hardware editors, 674 programs, automation, program banks, gestures')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('html', type=Path)
    parser.add_argument('native', type=Path)
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium,
                                     args=['--allow-file-access-from-files', '--disable-gpu'])
        try:
            verify(browser.new_page(), args.html, args.native)
        finally:
            browser.close()
