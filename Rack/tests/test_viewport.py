# SPDX-License-Identifier: AGPL-3.0-only
"""Check meter-driven UI work in the unminified editor bundle.

python3 tests/test_viewport.py /path/to/studio/index.html [--chromium /path/to/chromium]
Use --baseline only to measure the old, unculled editor. This does not alter the bundle.
"""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'ui'))
from test_ui import engine


def fixture():
    # Space the instruments so that each scroll exposes a new pair. The first
    # cable runs diagonally across several otherwise unrelated viewport regions.
    script = """
    import {rows,makeNode,wire} from './web/studio/rack-state.js'
    const nodes = [...rows.keys()].map((id,i) => ({
        ...makeNode('n'+(i+1),id), x:20+i%6*620, y:20+Math.floor(i/6)*1380
    }))
    const edges = nodes.slice(0,-1).map(({key},i) => wire('w'+(i+1),key,'0','n29','pitch',.04))
    console.log(JSON.stringify({version:1,nodes,edges,listen:'n29',zoom:1,
                                active:'n1',running:true,midi:'off'}))
    """
    state = json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', script], cwd=ROOT, text=True))
    assert len(state['nodes']) == 29 and state['nodes'][-1]['p']['id'] == 'inflection'
    return state


def instrument(script):
    # Count calls at the point of use, including the custom hardware cursor.
    # Fail if the emitted code has changed rather than silently recording zero.
    markers = [
        (r'function drawPrint\(canvas, (\w+), frame(?:, \w+)?\) \{',
         r'\g<0>window.track(\1.key,frame);'),
        (r'if \((\w+)\.p\.id === "plaits" && (\w+)\) plaitsTouch',
         r'if(\2)window.track(\1.key,\2);\g<0>'),
        (r'cursor\(frame\?\.meters\?\.find', r'window.track(key,frame);\g<0>'),
    ]
    for pattern, replacement in markers:
        script, count = re.subn(pattern, replacement, script)
        assert count == 1, (pattern, count)
    return script


SETUP = """
window.logs=[];window.serial=0;window.ids=new WeakMap()
window.track=(key,f)=>{if (f)logs.push([key,ids.get(f)])}
window.studioPost=x=>{if(x==='ready')window.studioRestore('');else window.patch=JSON.parse(x)}
window.pushFrame=()=>{
 const f=structuredClone(feedFrames[view])
 serial++
 ids.set(f,serial);ids.set(f.lamps,serial)
 for(const m of f.meters)if(m.print)m.print.time+=serial
 window.studioFrame(f)
}
window.expected=()=>{
 const p=document.getElementById('viewport'),clip=p.getBoundingClientRect()
 return [...document.querySelectorAll('[data-rack-node]')].filter(b=>{
 const r=(view==='imprint'?b.querySelector('canvas'):b).getBoundingClientRect()
 return r.left<clip.left+p.clientWidth && r.top<clip.top+p.clientHeight && r.right>clip.left && r.bottom>clip.top
 }).map(b=>b.dataset.rackNode)
}
let layoutReads=0
const rect=Element.prototype.getBoundingClientRect
Element.prototype.getBoundingClientRect=function(){layoutReads++;return rect.call(this)}
for(const [prototype,keys] of [[Element.prototype,['clientWidth','clientHeight']],[HTMLElement.prototype,['offsetWidth','offsetHeight']]]){
 for(const key of keys){
  const desc=Object.getOwnPropertyDescriptor(prototype,key)
  Object.defineProperty(prototype,key,{...desc,get(){layoutReads++;return desc.get.call(this)}})
 }
}
window.measure=n=>{
 logs=[]
 const keys=expected()
 layoutReads=0;for(let i=0;i<n;i++)pushFrame()
 const offscreen=logs.filter(([key])=>!keys.includes(key)).length
 const stale=logs.filter(([key,id])=>!id || id<=serial-n).length
 const unique=new Set(logs.map(([key,id])=>key+'-'+id)).size
 return {keys,layoutReads,total:logs.length,offscreen,stale,unique}
}
"""


def settle(page):
    page.evaluate("""() => new Promise(ok => requestAnimationFrame(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => ok(1)))))""")


def check(page, state, baseline):
    view = state['view']
    frame = engine(state)
    assert len(frame['meters']) == 29
    page.evaluate("""([data, frame]) => {
        window.view=data.view
        window.feedFrames={[view]:frame}
        studioRestore(data)
        document.querySelector('#viewport').scrollTo(0,0)
    }""", [state, frame])

    def measure(label, n=8):
        settle(page)
        result = page.evaluate('n=>measure(n)', n)
        keys = set(result['keys'])
        print(view, label, len(keys), 'visible,', result['total'], 'updates,',
              result['offscreen'], 'offscreen,', result['layoutReads'], 'layout reads',
              flush=True)
        assert result['total'] == result['unique'] and not result['stale'], result
        assert result['total'] == (29 if baseline else len(keys)) * n, result
        if not baseline:
            assert result['offscreen'] == result['layoutReads'] == 0, result
        return keys

    visible = measure('initial', 24)
    assert 0 < len(visible) < 29
    for label, pos in [('middle', [1530, 1300]), ('bottom', [0, 5650])]:
        page.evaluate("""pos=>{
            window.logs=[]
            document.querySelector('#viewport').scrollTo(...pos)
        }""", pos)
        settle(page)
        if not baseline:
            # A newly visible panel should catch up before another frame arrives.
            entered = set(page.evaluate('expected()')) - visible
            drawn = page.evaluate('logs.filter(([k,id])=>id===serial).map(x=>x[0])')
            assert entered and entered <= set(drawn), (entered, drawn)
        visible = measure(label, 24)

    assert page.locator('g[data-cable]').count() == 28
    page.evaluate("""()=>{
        const e=document.querySelector('[data-cable=w1]').children[1]
        const c=e.getPointAtLength(e.getTotalLength()/2),v=document.querySelector('#viewport')
        v.scrollTo(c.x-v.clientWidth/2,c.y-v.clientHeight/2)
    }""")
    settle(page)
    assert page.evaluate("""()=>{
        const e=document.querySelector('[data-cable=w1]').children[1]
        if(expected().some(k=>k==='n1'||k==='n29'))return false
        feedFrames[view].values[1]=1;pushFrame()
        const a=Number(e.getAttribute('stroke-width'))
        feedFrames[view].values[1]=5;pushFrame()
        return Number(e.getAttribute('stroke-width'))>a
    }"""), 'visible cable stopped responding with both ends outside viewport'

    if not baseline:
        page.evaluate('document.querySelector("#viewport").scrollTo(0,0)')
        settle(page)
        assert page.evaluate('expected().length>0')
        page.evaluate("""()=>{
            window.logs=[]
            const stale=JSON.stringify({keys:['wrong']})
            studioFrame(stale)
            Object.defineProperty(document,'hidden',{configurable:true,value:true})
            document.dispatchEvent(new Event('visibilitychange'))
            pushFrame();pushFrame();studioFrame(stale)
        }""")
        assert page.evaluate('logs') == []
        page.evaluate('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))')
        assert page.evaluate('logs.every(([k,id])=>id===serial)&&logs.length===expected().length')

    page.evaluate('document.getElementById("scale").click()')
    assert len(measure('fit')) == 29
    page.evaluate('document.getElementById("plus").click()')
    measure('zoom')
    page.set_viewport_size({'width': 780, 'height': 560})
    measure('small')
    page.set_viewport_size({'width': 950, 'height': 680})
    measure('normal')
    assert not page.locator('#warning').inner_text(), page.locator('#warning').inner_text()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('index', type=Path)
    parser.add_argument('--chromium')
    parser.add_argument('--baseline', action='store_true')
    args = parser.parse_args()
    state = fixture()
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        source = args.index.resolve().parent
        out = Path(folder) / 'studio'
        shutil.copytree(source, out)
        logo = source.parent / 'wordmark.svg'
        if logo.is_file():
            shutil.copy(logo, folder)
        script = out / 'rack-app.js'
        script.write_text(instrument(script.read_text(encoding='utf-8')), encoding='utf-8')
        browser = pw.chromium.launch(executable_path=args.chromium,
                                     args=['--disable-gpu', '--allow-file-access-from-files'])
        try:
            page = browser.new_page(viewport={'width': 950, 'height': 680})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.add_init_script(SETUP)
            page.goto((out / args.index.name).as_uri())
            for view in ('hardware', 'imprint'):
                check(page, dict(state, view=view), args.baseline)
                assert not errors, errors
        finally:
            browser.close()
    print('Baseline measured' if args.baseline else 'PASS viewport, cables, visibility and stale frames')


if __name__ == '__main__':
    main()
