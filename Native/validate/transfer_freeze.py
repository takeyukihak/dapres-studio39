#!/usr/bin/env python3
"""Check transfer of synthetic Freeze data across trusted old and new VST3 builds.
Run python3 validate/transfer_freeze.py old-build new-build. No user audio or session needed.
"""
import base64, json, sys, subprocess, os, hashlib
from pathlib import Path
os.environ["OPENBLAS_NUM_THREADS"]="1"
sys.dont_write_bytecode=True
from frost import require, payload, process, RATE, MODES
from pedalboard import load_plugin
import numpy as np

def digest(obj):
    return hashlib.sha256(obj).hexdigest()

def trial(root,idx,prior):
    bundle=(Path(root)/'Frost_artefacts/Release/VST3/Frost.vst3').resolve()
    p=load_plugin(str(bundle))
    if prior is None:
        p.parameters['mode'].raw_value=idx/3
        for key in ['mix','reverb','feedback','freeze']:
            p.parameters[key].raw_value=float(key=='mix')
        x=np.random.default_rng(301).uniform(-.24,.24,(2,72000)).astype(np.float32)
        process(p,x)
        p.parameters['freeze'].raw_value=1.
        process(p,np.zeros((2,12000),np.float32),reset=False)
        state=p.raw_state
    else:
        state=base64.b64decode(prior['state'])
    # Check both the source and receiving builds on a fresh instance.
    q=load_plugin(str(bundle))
    q.raw_state=state
    packet=payload(q)
    require(packet is not None and abs(q.parameters['mode'].raw_value-idx/3)<1e-6,'Missing PCM or incorrect mode')
    after=q.process(np.zeros((2,RATE),np.float32),sample_rate=RATE,buffer_size=127,reset=True)
    require(np.isfinite(after).all() and np.max(np.abs(after))>1e-6 and payload(q)==packet,'Silent or damaged recording')
    result=dict(mode=MODES[idx],packet=digest(packet),render=digest(after.tobytes()))
    if prior is None:
        result['state']=base64.b64encode(state).decode('ascii')
    else:
        require(result['packet']==prior['packet'] and result['render']==prior['render'],'Different recording or playback')
        result['match']=True
    return result

if __name__=='__main__':
    if sys.argv[1]=='--worker':
        print(json.dumps(trial(sys.argv[2],int(sys.argv[3]),json.load(sys.stdin))))
    else:
        def call(root,i,prior):
            out=subprocess.check_output([sys.executable,__file__,'--worker',root,str(i)],text=True,input=json.dumps(prior),timeout=120)
            return json.loads(out.splitlines()[-1])
        print(json.dumps([call(sys.argv[2],i,call(sys.argv[1],i,None)) for i in range(3)],indent=2))
