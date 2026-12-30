"""Check Frost bank recall through the VST3 preset format. Only generated voices."""
import sys,base64,os,struct
from pathlib import Path
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np,pedalboard
path=Path(sys.argv[1]).resolve()/'Frost_artefacts/Release/VST3/Frost.vst3'
def load():return pedalboard.load_plugin(str(path))
def bank(h):
 op=bytes([99,80,60,80,99,95,90,0,39,0,0,0,56,0,85,h*2,0])
 voice=op*6+bytes([99,99,99,99,50,50,50,50,31,0,35,0,0,0,0,24])+b'Frost test'
 data=voice*32
 return bytes([240,67,0,9,32,0])+data+bytes([-sum(data)%128,247])
def patch(x,slot,invalid=False):
 data=b' dxSlot="%d"'%slot
 for i in range(3):
  block=bank(i+1)
  if invalid and i==0:block=block[:-2]+bytes([block[-2]^1,247])
  data+=b' dxBank%d="'%i+base64.b64encode(block)+b'"'
 y=bytearray(x);table=struct.unpack_from('<Q',y,40)[0]
 assert y[table:table+4]==b'List' and y[48:52]==b'VC2!'
 for offset,typ in [(40,'Q'),(52,'I'),(table+20,'Q'),(table+32,'Q')]:
  struct.pack_into('<'+typ,y,offset,struct.unpack_from('<'+typ,y,offset)[0]+len(data))
 return bytes(y).replace(b' schema="1"',data+b' schema="1"',1)
p=load();p.variation='OC DX Bass';p.mix=1.0
old=p.preset_data
x=np.zeros((2,24000),dtype=np.float32)
x[:,:1024]=np.random.default_rng(739).uniform(-.25,.25,(2,1024))
ys=[]
for slot in [1,2,3]:
 q=load();q.preset_data=patch(old,slot)
 saved=q.preset_data
 assert b'dxSlot="%d"'%slot in saved and all(base64.b64encode(bank(i)) in saved for i in (1,2,3))
 r=load();r.raw_state=q.raw_state
 assert saved==r.preset_data
 y=r.process(x,sample_rate=48000,buffer_size=127,reset=True)
 assert np.isfinite(y).all() and np.max(abs(y))>0
 assert all(not np.array_equal(z,y) for z in ys)
 ys.append(y)
 q.preset_data=patch(old,1,True)
 assert saved==q.preset_data
 q.preset_data=old
 assert b'dxBank' not in q.preset_data
 print(slot,np.max(abs(y)))
print('PASS 3 bank recalls, 3 distinct outputs after reset, bad checksum rejected, old preset clears user data')
