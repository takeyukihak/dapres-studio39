"""Render test events through each VST3 and reload state, in isolated processes."""
from pathlib import Path
import json,sys,os,subprocess
os.environ['OPENBLAS_NUM_THREADS']='1'
root=Path(sys.argv[1]).resolve()
if len(sys.argv)==2:
 specs=json.loads((Path(__file__).resolve().parents[1]/'host/products.json').read_text())
 fx={r['title']:r['fx'] for r in specs}
 fx.update({'Frost':True,'Resonance':False,'Inflection':False})
 failures=[]
 for name,insert in fx.items():
  r=subprocess.run([sys.executable,__file__,str(root),name,str(int(insert))],timeout=120)
  if r.returncode:failures.append(name)
 print(len(fx),'products. Failures',failures)
 sys.exit(int(bool(failures)))
import numpy as np,pedalboard
name=sys.argv[2];fx=int(sys.argv[3])
def load():
 return pedalboard.load_plugin(str(root/(name+'_artefacts')/'Release'/'VST3'/(name+'.vst3')))
p=load()
assert p.name==name and p.is_instrument!=bool(fx)
for sr,block in [(44100,32),(48000,127),(96000,512)]:
 duration=2.2 if name in ['Map','Fold','Inflection'] else .52
 if fx:
  t=np.arange(int(sr*duration))/sr
  a=np.stack([.28*np.sin(1237*t),.24*np.sin(691*t)]).astype('float32')
  y=p.process(a,sample_rate=sr,buffer_size=block,reset=True)
 else:
  y=p.process([(bytes([144,52,110]),.01),(bytes([128,52,0]),duration-.08)],duration=duration,sample_rate=sr,num_channels=2,buffer_size=block,reset=True)
 assert np.isfinite(y).all() and y.shape[0]==2 and np.max(abs(y))>0,(name,sr)
 print(name,sr,block,round(float(np.max(abs(y))),6),flush=True)
q=load();q.raw_state=p.raw_state
assert all(abs(float(q.parameters[k].raw_value)-float(v.raw_value))<.0001 for k,v in p.parameters.items() if k not in ('midi_program','program','preset'))
