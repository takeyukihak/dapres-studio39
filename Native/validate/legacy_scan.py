#!/usr/bin/env python3
"""Regression test. python3 legacy_scan.py native01-build native05-build candidate-build.
Run in a Linux environment with pedalboard and numpy. No user projects needed.
"""
from pathlib import Path
import os,sys,subprocess,json,base64,hashlib
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
from pedalboard import load_plugin

def instantiate(root):
    return load_plugin(str(Path(root).resolve()/'Frost_artefacts/Release/VST3/Frost.vst3'))
def configure(p,mode):
    for k,v in p.parameters.items():
        if k not in ('bypass','program','preset','midi_program','midi_channel') and v.type==float:
            v.raw_value=.25 if v.raw_value>.5 else .75
    p.parameters['mode'].raw_value=mode/3
    p.parameters['mix'].raw_value=1.
    p.parameters['feedback'].raw_value=.1
    p.parameters['freeze'].raw_value=0.
def pick(p,n):
    v=p.parameters['variation']
    v.raw_value=n/(len(v.valid_values)-1)
def audio(p):
    x=np.random.default_rng(4).uniform(-.17,.17,(2,72000)).astype('float32')
    y=p.process(x,sample_rate=48000,buffer_size=127,reset=True)
    assert np.isfinite(y).all() and np.max(abs(y))>0
    return hashlib.sha256(y.tobytes()).hexdigest()
def reference(root):
    out=[]
    for mode in range(3):
        p=instantiate(root)
        configure(p,mode)
        row=dict(original=audio(p),state=base64.b64encode(p.raw_state).decode('ascii'))
        if 'variation' in p.parameters:
            pick(p,5)
            row['beat_repeat']=audio(p)
        out.append(row)
    print(json.dumps(out))
def obtain(root):
    data=subprocess.check_output([sys.executable,__file__,'--reference',root],text=True)
    return json.loads(data.strip().splitlines()[-1])
def check(earlier,modern,root):
    old,new=obtain(earlier),obtain(modern)
    result={}
    for mode,(a,b) in enumerate(zip(old,new)):
        assert a['original']!=b['original'], 'Test must discriminate tempo sources'
        p=instantiate(root)
        p.raw_state=base64.b64decode(a['state'])
        checks={'loaded_01':audio(p)==a['original']}
        saved=p.raw_state
        p=instantiate(root)
        p.raw_state=saved
        checks['resaved_01']=audio(p)==a['original']
        pick(p,5)
        checks['beat_repeat_after_01']=audio(p)==b['beat_repeat']
        pick(p,0)
        checks['return_to_original']=audio(p)==a['original']
        p.raw_state=base64.b64decode(b['state'])
        checks['loaded_05_over_01']=audio(p)==b['original']
        p=instantiate(root)
        configure(p,mode)
        checks['fresh_05_behavior']=audio(p)==b['original']
        result[['Grains','Stretch','Loop delay'][mode]]=checks
    print(json.dumps(result,indent=2))
    assert all(all(r.values()) for r in result.values())
if __name__=='__main__':
    if sys.argv[1]=='--reference':reference(sys.argv[2])
    else:check(*sys.argv[1:])
