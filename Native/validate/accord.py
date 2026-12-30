"""Render synthetic per-note control events. No audio is stored."""
from pathlib import Path
import sys,os
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np,pedalboard
path=Path(sys.argv[1]).resolve()/'Accord_artefacts/Release/VST3/Accord.vst3'
def new():
 return pedalboard.load_plugin(str(path))
def measure(rate,mode,events):
 p=new()
 p.program=p.parameters['program'].valid_values[mode]
 p.mpe_1m=1.
 y=p.process([(bytes(e),t) for t,e in events],duration=.48,sample_rate=rate,num_channels=2,buffer_size=127,reset=True)
 assert np.isfinite(y).all()
 return y[:,int(rate*.22):int(rate*.44)]
def peak(y):return np.max(np.abs(y))
def pitch(y,sr):
 data=y.mean(axis=0)
 return np.argmax(abs(np.fft.rfft(data*np.hanning(len(data)),n=sr)))
for sr in (44100,48000,96000):
 n=[(.01,[145,57,110])]
 assert not peak(measure(sr,0,[(.01,[144,57,110])]))
 for m in range(6):assert peak(measure(sr,m,n))>0,m
 y=measure(sr,0,n)
 bend=measure(sr,0,n+[(.09,[225,0,80])])
 back=measure(sr,0,n+[(.05,[146,62,99]),(.09,[225,0,80]),(.16,[130,62,0])])
 left=measure(sr,0,n+[(.09,[177,74,0])])
 press=measure(sr,0,n+[(.09,[209,127])])
 print(sr,'base / bent / recalled Hz',*[pitch(a,sr) for a in (y,bend,back)],'CC74 L/R RMS ratio',round(float(np.linalg.norm(left[0])/np.linalg.norm(left[1])),3),'pressure gain',round(float(peak(press)/peak(y)),3),flush=True)
 assert abs(pitch(y,sr)-220)<=2 and abs(pitch(bend,sr)-440)<=2 and abs(pitch(back,sr)-440)<=2
 assert np.linalg.norm(left[0])>2*np.linalg.norm(left[1]) and peak(press)>1.4*peak(y)
p=new();p.mpe_1m=1.;p.master_bend=18.;p.member_bend=15.;p.release_hold=3.;p.note_priority=2.;p.glide_ms=80.
q=new();q.raw_state=p.raw_state
for key in ['mpe_1m','master_bend','member_bend','release_hold','note_priority','glide_ms']:
 assert abs(float(q.parameters[key].raw_value)-float(p.parameters[key].raw_value))<1e-5,key
print('PASS Accord 1M, 6 shapes, 3 sample rates, bend, return, slide, pressure and state restore')
