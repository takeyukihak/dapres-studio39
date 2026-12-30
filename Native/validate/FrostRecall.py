#!/usr/bin/env python3
"""Frost VST3 0.7.4 to 0.7.5. Read-only plug-ins; saves no audio or preset data.
Usage: python3 -B FrostRecall.py /path/to/linux074 /path/to/linux075 /new/results/folder
Dependencies: Linux x86_64, Python 3.12, NumPy and pedalboard.
"""
from pathlib import Path
import os,sys
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import hashlib,datetime as dt,base64,json,csv,subprocess,concurrent.futures,platform
import numpy as np,pedalboard as pb
B=['Bass','Keys','Pads','Orchestra','Electric']
C=[(48000,127),(44100,32),(96000,512)]
def digest(x):return hashlib.sha256(x).hexdigest()
def fmt(x):return base64.b64encode(x).decode('ascii')
def now():return dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec='seconds')
def require(v,msg):
    if not v: raise RuntimeError(msg)
def location(base):
    p=(Path(base)/'Frost_artefacts/Release/VST3/Frost.vst3').resolve(strict=True)
    return p,digest((p/'Contents/x86_64-linux/Frost.so').read_bytes())
def changed(bank,k):return False  # all 160 factory slots kept from 0.7.4
def worker(version,base,sr,block):
    path,binhash=location(base)
    def load():
        p=pb.load_plugin(str(path))
        require(p.name=='Frost' and p.version==version,(p.name,p.version))
        return p
    direct=load()
    old=version=='0.7.4'
    if not old:
        recalled=load();via_preset=load();saved_again=load()
    x=np.zeros((2,sr//2),dtype=np.float32)
    x[:,:8192]=np.random.default_rng(739).uniform(-.27,.27,(2,8192))
    def render(p):
        y=p.process(x.copy(),sample_rate=sr,buffer_size=block,reset=True)
        require(y.shape==x.shape and y.dtype==np.float32 and np.isfinite(y).all() and np.max(abs(y))>0,'Invalid render')
        return y
    def check(p):
        require(str(p.variation)=='OC DX '+bank and 1+int(p.parameters['density'].raw_value*32)==slot and abs(p.parameters['mix'].raw_value-1.)<1e-7,(bank,slot,str(p.variation),p.parameters['density'].raw_value))
    prior=[] if old else json.load(sys.stdin)
    rows=[]
    for bank in B:
        direct.variation='OC DX '+bank
        direct.mix=1.
        for slot in range(1,33):
            direct.parameters['density'].raw_value=(slot-.5)/32.
            check(direct)
            target=render(direct)
            state=direct.raw_state; preset=direct.preset_data
            if old:
                rows.append(dict(bank=bank,slot=slot,sr=sr,block=block,state=fmt(state),preset=fmt(preset),pcm=digest(target.tobytes())))
            else:
                o=prior[len(rows)]
                require((o['bank'],o['slot'],o['sr'],o['block'])==(bank,slot,sr,block),'Case mismatch')
                s=base64.b64decode(o['state']);t=base64.b64decode(o['preset'])
                recalled.raw_state=s;via_preset.preset_data=t
                saved_again.raw_state=recalled.raw_state
                row=dict(Hz=sr,Block=block,Bank=bank,Slot=slot,ExpectedChange=changed(bank,slot),ObservedChange=(o['pcm']!=digest(target.tobytes())),State074=digest(s),Preset074=digest(t),PCM074=o['pcm'],PCM075Direct=digest(target.tobytes()),Peak075=float(np.max(np.abs(target))))
                for key,p in [('Raw',recalled),('Preset',via_preset),('Resaved',saved_again)]:
                    check(p)
                    y=render(p)
                    require(p.raw_state==state and p.preset_data==preset,('state changed',key,bank,slot))
                    row['PCM075'+key]=digest(y.tobytes());row['MaxDiff'+key]=float(np.max(abs(target-y)))
                    require(target.tobytes()==y.tobytes(),('PCM changed',sr,key,bank,slot))
                row['State075']=digest(state);row['Preset075']=digest(preset)
                rows.append(row)
    require(location(base)[1]==binhash,'Binary changed during test')
    print(json.dumps(rows))
def one(pair):
    sr,block=pair;started=now()
    def call(ver,root,prev):
        result=subprocess.run([sys.executable,'-B',str(Path(__file__).resolve()),'test',ver,str(root),str(sr),str(block)],text=True,input=prev,capture_output=True,timeout=600)
        if result.returncode!=0: raise RuntimeError((sr,ver,result.returncode,result.stderr[-1500:]))
        return result.stdout.strip().splitlines()[-1]
    prev=call('0.7.4',oldbase,None)
    print(now(),sr,'0.7.4 complete',flush=True)
    rows=json.loads(call('0.7.5',newbase,prev))
    require(len(rows)==160,'Missing cases')
    summary=dict(started=started,finished=now(),rate=sr,block=block,slots=len(rows),direct_equals_recalled=len(rows),unchanged_state=sum(r['State074']==r['State075'] for r in rows),unchanged_preset=sum(r['Preset074']==r['Preset075'] for r in rows),max_abs_delta=max(r['MaxDiff'+k] for r in rows for k in ('Raw','Preset','Resaved')),distinct_new=len({r['PCM075Direct'] for r in rows}),changed=sum(r['ObservedChange'] for r in rows),unexpected=[[r['Bank'],r['Slot']] for r in rows if r['ExpectedChange']!=r['ObservedChange']])
    with (output/('Frost'+str(sr)+'.tsv')).open('x',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]),delimiter='\t');w.writeheader();w.writerows(rows)
    print(now(),sr,'0.7.5 complete',summary,flush=True)
    return summary
if __name__=='__main__':
    if sys.argv[1]=='test':worker(sys.argv[2],sys.argv[3],int(sys.argv[4]),int(sys.argv[5]))
    else:
        oldbase,newbase,output=map(lambda p:Path(p).resolve(),sys.argv[1:])
        output.mkdir(parents=True,exist_ok=False)
        a,h1=location(oldbase);b,h2=location(newbase)
        require(a!=b and h1!=h2,'Expected two distinct VST3 binaries')
        report=dict(started=now(),host=platform.system()+' '+platform.machine(),python=platform.python_version(),numpy=np.__version__,pedalboard=pb.__version__,binary074=h1,binary075=h2,method=digest(Path(__file__).read_bytes()))
        print(report,flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool: report['results']=list(pool.map(one,C))
        report['finished']=now();report['passed']=all(len(s['unexpected'])==0 and s['max_abs_delta']==0 and s['changed']==0 for s in report['results'])
        (output/'FrostRecall.json').write_text(json.dumps(report,indent=2)+'\n')
        require(report['passed'],'Unexpected differences')
