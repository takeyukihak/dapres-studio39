"""Pass two Accord.vst3 bundle paths (0.7.1 and 0.7.5) plus an output JSON path.
Run separate instances at short synthetic note events. Audio is not saved.
"""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
from pathlib import Path
from xml.etree import ElementTree as ET
import argparse, json, hashlib, struct, time
import numpy as np
import pedalboard

def check(ok, why):
    if not ok:
        raise RuntimeError(str(why))

def sha(data):
    return hashlib.sha256(data).hexdigest()

def module_sha(path):
    executable = [x for x in (path/'Contents').glob('*/Accord*') if x.is_file() and x.name in ('Accord','Accord.so','Accord.vst3')]
    check(len(executable)==1, executable)
    return sha(executable[0].read_bytes())

def xml(data):
    check(data[:4]==b'VC2!', 'JUCE header')
    n=struct.unpack_from('<I',data,4)[0]
    return ET.fromstring(data[8:8+n])

def decode(raw):
    n,content=xml(raw).findtext('IComponent').split('.',1)
    alphabet='.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+'
    block=sum(alphabet.index(c) << (6*i) for i,c in enumerate(content)).to_bytes(int(n),'little')
    state=xml(block)
    check(state.tag=='Dapres14',state.tag)
    return {e.get('id'):float(e.get('value')) for e in state.findall('PARAM')}

def render(v,channel=0):
    events=[(bytes([144+channel,57,110]),.01),(bytes([128+channel,57,0]),.22)]
    pcm=v.process(events,duration=.32,sample_rate=48000,num_channels=2,buffer_size=127,reset=True)
    check(pcm.shape==(2,15360) and np.isfinite(pcm).all(),('invalid PCM',pcm.shape))
    return pcm

def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('old',type=Path)
    a.add_argument('new',type=Path)
    a.add_argument('output',type=Path)
    a.add_argument('--all',action='store_true',help='Extend the six original waveforms to all 49 catalogue entries.')
    args=a.parse_args()
    previous=pedalboard.load_plugin(str(args.old.resolve()))
    current=pedalboard.load_plugin(str(args.new.resolve()))
    check(previous.name==current.name=='Accord' and previous.version=='0.7.1' and current.version=='0.7.5',(previous.version,current.version))
    check(previous._parameters[0].num_steps==current._parameters[0].num_steps==49,'program range')
    expected={'mpe':0.,'mpeBR':48.,'mpeMB':2.,'mpeHR':0.,'mpeNP':0.,'mpePO':0.}
    result={'plugin':'Accord','host':'Pedalboard '+pedalboard.__version__,
            'before':previous.version,'after':current.version,'sha256_071':module_sha(args.old),'sha256_073':module_sha(args.new),
            'rate':48000,'frames_per_block':127,'duration':.32,'note':57,'velocity':110,'on':.01,'off':.22,
            'mpe_defaults_after_legacy_recall':expected,'cases':[]}
    controls=current._parameters[16:22]
    check([x.name for x in controls]==['MPE 1M','Member bend','Master bend','Release hold','Note priority','Glide ms'],'MPE controls')
    for param,value in zip(controls,[1.,.25,1.,1.,1.,.6]):
        param.raw_value=value
    initial=render(current,1)
    check(np.max(np.abs(initial))>0,'MPE member note silent')
    active=bytes(current.raw_state)
    dirty={k:v for k,v in decode(active).items() if k in expected}
    result['active_mpe_before_loading']=dirty
    check(all(dirty[k]!=clean for k,clean in expected.items()),dirty)
    start=time.monotonic()
    for ix in range(49 if args.all else 6):
        params=previous._parameters[:16]
        params[0].raw_value=ix/48
        params[9].raw_value=.625
        params[4].raw_value=.43
        name=params[0].string_value
        before=render(previous)
        saved=bytes(previous.raw_state)
        old=decode(saved)
        check(len(old)==16 and old['mode']==ix and not (old.keys() & expected.keys()),old)
        current.raw_state=active
        check(all(decode(current.raw_state)[k]==v for k,v in dirty.items()), 'MPE setup')
        current.raw_state=saved
        restored=decode(current.raw_state)
        check(restored==old|expected, (ix,restored))
        after=render(current)
        check(decode(current.raw_state)==restored, 'state changed on render')
        difference=np.abs(before-after)
        case={'index':ix,'program':name,'state_sha256':sha(saved),'previous_pcm_sha256':sha(before.tobytes()),
              'restored_pcm_sha256':sha(after.tobytes()),'all_16_original_values_preserved':True,
              'mpe_reset':True,'max_absolute_error':float(difference.max()),'peak':float(np.abs(after).max())}
        result['cases'].append(case)
        print(ix,name,case['max_absolute_error'],case['peak'],round(time.monotonic()-start,1),flush=True)
        if ix==5 or ix==48:
            result['total']=len(result['cases'])
            result['exact']=sum(c['previous_pcm_sha256']==c['restored_pcm_sha256'] for c in result['cases'])
            result['silent']=[c['index'] for c in result['cases'] if c['peak']==0]
            args.output.write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n')
    check(result['exact']==result['total'] and not result['silent'], (result['exact'],result['silent']))

if __name__=='__main__':
    main()
