"""Duet VST3 default and original modes. No audio, state or MIDI files are written."""
from pathlib import Path
import os,sys,hashlib,json
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
from pedalboard import load_plugin
path=Path(sys.argv[1]).resolve()
for sr,block in ((44100,32),(48000,127),(96000,512)):
    hashes=set()
    for ix in [-1,0,1,2,3]:
        plug=load_plugin(str(path))
        assert plug.name=='Duet'
        if ix>=0:plug.program=plug.parameters['program'].valid_values[ix]
        state=plug.raw_state
        other=load_plugin(str(path))
        other.raw_state=state
        def render(p):
            midi=[(bytes(e),at) for e,at in [([144,52,110],.02),([128,52,0],.20),([144,52,110],.27),([128,52,0],.46)]]
            out=p.process(midi,sample_rate=sr,buffer_size=block,duration=.52,num_channels=2,reset=True)
            assert out.shape[0]==2 and np.isfinite(out).all() and np.max(np.abs(out))>1e-5
            return out
        a=render(plug)
        assert np.array_equal(a,render(other))
        digest=hashlib.sha256(a.tobytes()).hexdigest()
        if ix>=0:hashes.add(digest)
        print(sr,block,ix,plug.program,round(float(np.max(np.abs(a))),7),digest,flush=True)
    assert len(hashes)==4
print("PASS Duet 15/15 MIDI, stereo output and exact state recall. Four distinct drum pairs per sample rate.")
