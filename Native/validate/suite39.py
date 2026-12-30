#!/usr/bin/env python3
"""Independent fresh-state Frost build comparison. Run python3 suite39.py work/b6 work/macverify >results39.json.
Linux VST3, Pedalboard and NumPy. Different releases load only in separate processes.
Each case tests a fresh 0.6.1, fresh 0.7.5 and a new 0.7.5 instance after state restoration.
No 0.6.1 preset migration is tested here. No audio or state data leaves the process.
"""
import hashlib,json,os,re,subprocess,sys
import gc
from pathlib import Path
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import numpy as np
from pedalboard import load_plugin

RATES=(44100,48000,96000)
BLOCKS=(32,127,512)
MODES=['Grains','Stretch','Loop delay','Spectral']
VARIATIONS=['Original','Reverse grains','Asymmetric grains','Ping pong','Reverse loop',
            'Beat repeat','Filter bank','Eight strings','Modulated room',
            'SP Grains','SP Stretch','SP Loop','SP Spectral','SP Oliverb','SP Resonestor',
            'SP Beat repeat','SP Spectral clouds','Parasites Grains','Parasites Stretch',
            'Parasites Loop','Parasites Spectral','Parasites Oliverb','Parasites Resonestor',
            'Lenticular ARS','Lenticular Stretch','Lenticular Loop','Lenticular Voice',
            'OC Ensemble','OC Organ','OC Choir','OC FM','OC DX Bass','OC DX Keys',
            'OC DX Pads','OC DX Orchestra','OC DX Electric']
CASES=[(i,0,label) for i,label in enumerate(MODES)]+[(0,i,label) for i,label in enumerate(VARIATIONS) if i]
METRICS=('parameters','nonzero','fresh_audio','roundtrip_parameters','roundtrip_audio')

def sha(data):
    return hashlib.sha256(data).hexdigest()
def require(test,message):
    if not test:
        raise ValueError(message)
def group(v):
    if v==0:return 'Original'
    if v<9:return 'Studies'
    if v<17:return 'SP'
    if v<23:return 'Parasites'
    if v<27:return 'Lenticular'
    return 'OC'
def stimulus(sr):
    # Continuous periodic excitation for TD-PSOLA plus stereo noise and impulses for effects.
    t=np.arange(int(sr*2.5),dtype=np.float64)/sr
    x=np.random.default_rng(4).uniform(-.026,.026,(2,len(t)))
    phase=2*np.pi*197*t
    x[0]+=.29*np.sin(phase)
    x[1]+=.25*np.sin(phase+.23)
    x[0,sr//10::sr//4]+=.47
    x[1,sr//10::sr//4]-=.41
    return x.astype('float32')
def configure(p,mode,variation):
    controls={'output':.25,'mode':mode/3,'freeze':0.,'position':.75,'size':.75,
              'density':.25,'texture':.25,'pitch_st':.75,'stereo_spread':.25,
              'feedback':.1,'reverb':.75,'scan':.75,'mix':1.,'variation':variation/35}
    for k,v in controls.items():
        p.parameters[k].raw_value=v
    return controls
def values(p):
    return {k:float(v.raw_value) for k,v in p.parameters.items()}
def equivalent(a,b):
    return a.keys()==b.keys() and all(abs(a[k]-b[k])<1.e-6 for k in a)
def process(p,x,sr,block,label):
    y=p.process(x.copy(),sample_rate=sr,buffer_size=block,reset=True)
    require(y.shape==x.shape and y.dtype==np.float32 and np.isfinite(y).all(),
            f'Invalid audio from {label}, {sr} Hz, {block} frames')
    return dict(hash=sha(y.tobytes()),rms=float(np.sqrt(np.mean(y.astype(float)**2))),
                peak=float(np.max(np.abs(y))),active=int(np.count_nonzero(y)))
def worker(build,restore,n,start):
    root=Path(build).resolve()/'Frost_artefacts/Release/VST3/Frost.vst3'
    info=(root/'Contents/Resources/moduleinfo.json').read_text()
    version=re.search(r'"Version":\s*"([0-9.]+)"',info)[1]
    require(version==('0.7.5' if restore else '0.6.1'),f'Unexpected version {version}')
    binary=sha((root/'Contents/x86_64-linux/Frost.so').read_bytes())
    p=load_plugin(str(root))
    modes=list(p.parameters['mode'].valid_values)
    variations=list(p.parameters['variation'].valid_values)
    require(modes==MODES and variations==VARIATIONS,f'Unexpected choices {modes} / {variations}')
    del p
    sr=RATES[n]
    x=stimulus(sr)
    results=[]
    for j,(mode,variation,label) in enumerate(CASES[start:start+6],start):
        block=BLOCKS[(n+j)%len(BLOCKS)]
        p=load_plugin(str(root))
        asked=configure(p,mode,variation)
        params=values(p)
        require(all(abs(params[k]-v)<1.e-6 for k,v in asked.items()) and not params['bypass'],
                f'Unapplied controls for {label} at {sr} Hz, got {params}')
        signal=process(p,x,sr,block,label)
        row=dict(mode=label,family=group(variation),rate=sr,block=block,frames=x.shape[1],params=params,output=signal)
        if restore:
            saved=p.raw_state
            require(len(saved)>0,f'No state for {label}')
            q=load_plugin(str(root))
            q.raw_state=saved
            row['roundtrip_parameters']=equivalent(values(q),params)
            row['roundtrip_audio']=process(q,x,sr,block,label)['hash']==signal['hash']
            del q
        results.append(row)
        del p
        gc.collect()
    print(json.dumps(dict(version=version,binary_sha256=binary,cases=results)))
def read(args):
    build,restore,n=args
    # Collect independent groups, keeping peak memory bounded even if the
    # host defers freeing whole plug-in instances until process shutdown.
    batch=[]
    for start in range(0,len(CASES),6):
        out=subprocess.check_output([sys.executable,__file__,'--worker',build,str(int(restore)),str(n),str(start)],text=True,timeout=300)
        batch.append(json.loads(out.strip().splitlines()[-1]))
    print(f'Finished {("candidate" if restore else "reference")} {RATES[n]} Hz',file=sys.stderr,flush=True)
    header,cases=combine(batch)
    return dict(**header,cases=cases)
def combine(runs):
    head={k:runs[0][k] for k in ('version','binary_sha256')}
    require(all(all(run[k]==v for k,v in head.items()) for run in runs),'Build changed during comparison')
    return head,[case for run in runs for case in run['cases']]
def stats(cases):
    return {key:sum(t[key] for t in cases) for key in METRICS}
def check(old_build,new_build):
    runs=list(map(read,[(build,flag,n) for build,flag in ((old_build,False),(new_build,True)) for n in range(3)]))
    a,old=combine(runs[:3])
    b,new=combine(runs[3:])
    require(len(old)==len(new)==117,'Incomplete matrix')
    cases=[]
    for src,dst in zip(old,new):
        fields=('mode','family','rate','block','frames')
        require(all(src[k]==dst[k] for k in fields),'Mismatched trials')
        t={k:dst[k] for k in fields}
        x,y=src['output'],dst['output']
        t.update(parameters=equivalent(src['params'],dst['params']),fresh_audio=x['hash']==y['hash'],
                 nonzero=min(x['rms'],y['rms'])>1.e-8 and min(x['peak'],y['peak'])>1.e-6,
                 roundtrip_parameters=dst['roundtrip_parameters'],roundtrip_audio=dst['roundtrip_audio'],
                 rms=y['rms'],peak=y['peak'],active=y['active'],reference_rms=x['rms'],reference_peak=x['peak'],
                 baseline_sha256=x['hash'],fresh_sha256=y['hash'])
        cases.append(t)
    counts=stats(cases)
    groups={}
    for g in ('Original','Studies','SP','Parasites','Lenticular','OC'):
        rows=[r for r in cases if r['family']==g]
        groups[g]=dict(total=len(rows),passed=stats(rows))
    failures=[dict(mode=t['mode'],rate=t['rate'],failed=[k for k in METRICS if not t[k]]) for t in cases if not all(t[k] for k in METRICS)]
    print(json.dumps(dict(baseline=a,candidate=b,total=len(cases),passed=counts,groups=groups,failures=failures,
                        stimulus='Stereo 197 Hz sine, impulses and PCG64 noise seed 4, 2.5 s, Float32, 100% wet, Freeze off',
                        samples_per_build=sum(t['frames']*2 for t in cases),cases=cases),indent=2))
    if failures:
        print(json.dumps(failures),file=sys.stderr)
        sys.exit(1)
if __name__=='__main__':
    if sys.argv[1]=='--worker':worker(sys.argv[2],bool(int(sys.argv[3])),int(sys.argv[4]),int(sys.argv[5]))
    else:check(*sys.argv[1:])
