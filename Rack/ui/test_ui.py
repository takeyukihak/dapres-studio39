# SPDX-License-Identifier: AGPL-3.0-only
"""Run with Python Playwright and Node after building the local bundles.

python3 ui/test_ui.py /path/to/studio/index.html [--chromium /path/to/chromium]
"""
import argparse
import json
from pathlib import Path
import subprocess

from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parent.parent
bridge = """window.studioPost = text => {
 if(text === "ready") window.studioRestore("")
 else window.patch = JSON.parse(text)
}"""
render = """
import { readFileSync } from 'node:fs'
globalThis.audioIO = new Float32Array(99+3*64)
globalThis.loadWasm = name => {
 const bytes = readFileSync('web/'+(name==='core.wasm'?'engine/':'studio/')+name)
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
}
await import('./core/rack.js')
rackStart()
rackSet(readFileSync(0,'utf8'))
audioIO[96] = 124
audioIO[97] = 1
audioIO[98] = 1
audioIO.set([144,52,96],99)
for(let i=0;i<900;i++){rackRender();audioIO[98]=0}
console.log(rackFrame())
"""


def engine(state):
    r = subprocess.run(
        ['node', '--input-type=module', '-e', render],
        input=json.dumps(state), cwd=base, capture_output=True, text=True
    )
    if r.returncode:
        raise RuntimeError(r.stderr[-1024:])
    return json.loads(r.stdout)


def check(page, index):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.add_init_script(bridge)
    page.goto(index.resolve().as_uri())
    page.set_default_timeout(5000)
    page.wait_for_selector('[data-rack-node="n1"]')
    click = page.click
    query = page.evaluate
    current = lambda: query('patch')
    warning = lambda: query("document.getElementById('warning').textContent")

    def verify():
        assert not errors, errors
        assert not warning(), warning()

    def restore():
        q = current()
        query("studioRestore(JSON.stringify(patch))")
        page.wait_for_function(
            "document.querySelectorAll('g[data-cable]').length === patch.edges.length"
        )
        verify()
        assert page.locator('.rack-instrument').count() == len(q['nodes'])

    def frame():
        data = engine(current())
        assert data['playing'] and data['peak'] > 0
        assert len(data['meters']) == len(current()['nodes'])
        query("s => window.studioFrame(s)", json.dumps(data))
        assert query("document.getElementById('peak').value") > 0
        assert query("document.getElementById('midiLED').classList.contains('hot')")
        verify()
        return data

    assert page.locator('.rack-instrument').count() == 3
    click('[data-node="n1"][data-out="2"]')
    click('[data-node="n2"][data-in="1"]')
    assert len(current()['edges']) == 5
    click('#imprint')
    assert len(current()['edges']) == 5
    click('#undo')
    assert current()['view'] == 'hardware'
    click('#undo')
    assert len(current()['edges']) == 4
    click('#redo')
    assert len(current()['edges']) == 5
    click('#cables')
    page.locator('#content .route button:last-child').first.click()
    assert len(current()['edges']) == 4
    click('#close')
    click('#imprint')
    page.locator('[data-node="n1"][data-out="3"]').drag_to(
        page.locator('[data-node="n2"][data-in="2"]'))
    assert len(current()['edges']) == 5
    head = page.locator('[data-rack-node="n1"] .rp-head')
    head.drag_to(head, source_position={'x': 15, 'y': 14}, target_position={'x': 25, 'y': 24})
    assert current()['nodes'][0]['x'] > 21
    page.select_option('#midi', 'n2')
    page.select_option('#listen', 'n1')
    click('#mute')
    click('#run')
    click('#sync')
    assert current()['muted'] and current()['running'] and not current()['sync']
    click('#mute')
    page.select_option('#listen', 'n3')
    click('#hardware')
    restore()
    frame()
    click('#add')
    types = query("Array.from(document.querySelectorAll('.collection button'), x=>x.dataset.id)")
    assert len(set(types)) == 29
    click('#close')
    click('#imprint')
    for model in types:
        if model in ('marbles', 'rings', 'clouds'):
            continue
        query("""type=>{
         document.getElementById('add').click()
         document.querySelector('.collection button[data-id='+type+']').click()
        }""", model)
        assert current()['nodes'][-1]['p']['id'] == model
    click('#arrange')
    assert len(current()['nodes']) == 29
    for view in ['hardware', 'imprint']:
        click('#'+view)
        restore()
        data = frame()
        assert page.locator('#idle').is_hidden()
        assert page.locator('.rp-head .idle').count() == 0
        idle = dict(data['meters'][-1], sleeping=True, held=True, l=0, r=0, peak=0)
        paused = dict(data, meters=data['meters'][:-1]+[idle])
        query("s => window.studioFrame(s)", json.dumps(paused))
        assert page.locator('#idle').is_visible()
        assert page.locator('.rp-head .idle').count() == 1
        assert page.locator('[data-rack-node="'+idle['key']+'"] .idle').inner_text() == 'Idle'
        query("s => window.studioFrame(s)", json.dumps(data))
        assert page.locator('#idle').is_hidden()
        assert page.locator('.rp-head .idle').count() == 0
        if view == 'imprint':
            expected = ['Hold' if m['held'] else 'Live' for m in data['meters']]
            actual = query("[...document.querySelectorAll('.ink canvas')].map(c=>c.dataset.status)")
            assert actual == expected, list(zip(types, expected, actual))
        assert not query("""[...document.querySelectorAll('[data-rack-node]')].some(
         (e,i,a) => a.slice(0,i).some(b =>
          e.offsetLeft < b.offsetLeft+b.offsetWidth && b.offsetLeft < e.offsetLeft+e.offsetWidth &&
          e.offsetTop < b.offsetTop+b.offsetHeight && b.offsetTop < e.offsetTop+e.offsetHeight))""")
        for n in current()['nodes']:
            query("""key=>{
             const s=document.querySelector('.focus select')
             s.value=key;s.onchange()
             document.querySelectorAll('#edit button')[1].click()
            }""", n['key'])
            assert query("!document.getElementById('overlay').hidden")
            query("document.getElementById('close').click()")
        verify()
    page.set_viewport_size({'width': 760, 'height': 560})
    click('#scale')
    assert query("""[...document.querySelectorAll('header,.bus,#edit,#messages')]
                .every(e=>e.scrollWidth<=e.clientWidth)""")
    verify()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('index', type=Path)
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=args.chromium,
            args=['--disable-gpu', '--allow-file-access-from-files']
        )
        try:
            check(browser.new_page(viewport={'width': 1180, 'height': 760}), args.index)
        finally:
            browser.close()
    print('PASS 29 modules, 58 settings panels, both views, DSP frames, patching and recall')
