"""VST3 recall and waveform regression for D’APRÈS Native 0.7.1–0.7.5.
Run python3 upgrade.py OLD_DIR NEW_DIR REPORT.json [optional_product]
Directories can be CMake builds or collections of Product.vst3 bundles.
Use NumPy and Pedalboard. No installation, writes to presets or audio device.
Old 0.7.1/2 single-program controls can return NaN to a host. We report that
defect separately and verify the label and stored mode. 0.7.5 must be finite.
"""
import os
os.environ['OPENBLAS_NUM_THREADS']='1'
import sys, json, re, math, hashlib
from pathlib import Path
from xml.etree import ElementTree as ET
import numpy as np
import pedalboard as pb

NAMES='Resonance Frost Inflection Facet Alloy Matter Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord Crest Current Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference'.split()
SINGLE={'Strata':'Equalizer','Polarity':'Bipolar','Logic':'Sign + logic + hold',
        'Junction':'Mult + sum + mix','Impact':'Preamp + follower','Reference':'Reference tone'}
VERSIONS=('0.7.1','0.7.2','0.7.3','0.7.4','0.7.5')
RATE=48000
BLOCK=127
def require(ok,msg):
    if not ok:raise ValueError(msg)
def locate(folder,name):
    p=Path(folder).resolve()
    b=p/(name+'.vst3')
    return b if b.is_dir() else p/(name+'_artefacts')/'Release'/'VST3'/(name+'.vst3')
def sha(raw):
    return hashlib.sha256(raw).hexdigest()
def xml(data):
    require(data[:4]==b'VC2!','not a JUCE XML state')
    return ET.fromstring(data[8:8+int.from_bytes(data[4:8],'little')])
def decode(raw):
    # JUCE MemoryBlock::toBase64Encoding uses a little-endian bit stream and
    # a custom alphabet. Read the inner component, independently of host values.
    data=xml(raw).findtext('IComponent')
    size,chunk=data.split('.',1)
    abc='.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+'
    buf=bytearray()
    carry=nbits=0
    for char in chunk:
        carry|=abc.index(char)<<nbits
        nbits+=6
        if nbits>=8:
            buf.append(carry&255)
            carry>>=8
            nbits-=8
    require(len(buf)==int(size),'component length mismatch')
    node=xml(buf)
    items=node.findall('PARAM')
    vals={item.attrib['id']:float(item.attrib['value']) for item in items}
    require(vals and len(vals)==len(items) and all(map(math.isfinite,vals.values())),'invalid saved values')
    return node.tag,node.attrib,vals
def snapshot(p):
    raw=bytes(p.raw_state)
    tag,attrs,values=decode(raw)
    params=p.parameters
    host={key:float(v.raw_value) for key,v in params.items()}
    bad=[k for k,v in host.items() if not math.isfinite(v)]
    if p.name in SINGLE:
        label=params['program'].string_value
        require(label==SINGLE[p.name] and values['mode']==0,(p.name,p.version,label,values['mode']))
        if bad:
            require(p.version in VERSIONS[:2] and bad==['program'] and math.isnan(host['program']),
                    ('unexpected nonfinite parameter',p.name,p.version,bad))
        else:
            require(host['program']==0.,('wrong singleton value',p.name,host['program']))
    else:require(not bad,('unexpected nonfinite parameter',p.name,p.version,bad))
    return dict(raw=raw,tag=tag,attrs=attrs,values=values,host=host,bad=bad)
def compare(src,restored,defaults):
    require(src['tag']==restored['tag']==defaults['tag'],'state ID changed')
    expected_attrs=dict(src['attrs'])
    if src['tag']=='Dapres7' and 'duetAuto' in defaults['attrs']:
        # Unmarked states predate first-trigger corrections and must remain
        # in legacy mode, including after another edit and reload.
        require(defaults['attrs']['duetAuto']=='1','new Duet default not enabled')
        expected_attrs.setdefault('duetAuto','0')
    require(expected_attrs==restored['attrs'],('state attributes changed',src['tag'],expected_attrs,restored['attrs']))
    for field in ('values','host'):
        a,b,c=(i[field] for i in (src,restored,defaults))
        require(set(a)<=set(b)==set(c),('parameter set changed',field,set(a)-set(b),set(c)-set(b)))
        for key,value in b.items():
            expected=a.get(key,c[key])
            # snapshot already checked every non-finite case and the underlying
            # saved value and exact program name. Do not treat NaNs as equal.
            if field=='host' and key=='program' and ('program' in src['bad'] or 'program' in restored['bad']):continue
            require(math.isfinite(expected) and math.isfinite(value) and abs(expected-value)<1e-5,
                    ('recall mismatch',field,key,expected,value))
def render(p):
    duration=2.2 if p.name in ('Map','Fold','Inflection') else .52
    if p.is_instrument:
        source=[(bytes([144,52,110]),.01),(bytes([128,52,0]),duration-.08)]
        args=dict(num_channels=2,duration=duration)
    else:
        t=np.arange(int(RATE*duration))/RATE
        source=np.stack([.28*np.sin(1237*t),.24*np.sin(691*t)]).astype('float32')
        args={}
    x=p.process(source,sample_rate=RATE,buffer_size=BLOCK,reset=True,**args)
    require(np.isfinite(x).all() and x.shape[0]==2 and np.max(np.abs(x))>0,('invalid waveform',p.name))
    return x
def run_one(name,old,new):
    a,b=[pb.load_plugin(str(locate(d,name))) for d in (old,new)]
    require(a.name==b.name==name and a.is_instrument==b.is_instrument,('bad product',name))
    require(a.version in VERSIONS and b.version in VERSIONS and a.version<=b.version,
            ('unexpected version',name,a.version,b.version))
    before=snapshot(a)
    defaults=snapshot(b)
    added=sorted(set(defaults['host'])-set(before['host']))
    b.raw_state=before['raw']
    restored=snapshot(b)
    compare(before,restored,defaults)
    x,y=render(a),render(b)
    # Exercise an edited legacy preset too. Pre-set all new controls away
    # from default and check that old saved states cannot inherit these edits.
    a.parameters['output'].raw_value=0.4375
    adjusted=snapshot(a)
    require(abs(adjusted['host']['output']-.4375)<1e-5,'output edit failed')
    params=b.parameters
    for k in added+['output']:
        params[k].raw_value=1. if defaults['host'][k]<.5 else 0.
    staged=snapshot(b)
    for k in added:
        require(staged['host'][k]!=defaults['host'][k],('failed to alter extra parameter',k))
    b.raw_state=adjusted['raw']
    migrated=snapshot(b)
    compare(adjusted,migrated,defaults)
    b.parameters['output'].raw_value=.25
    require(abs(b.parameters['output'].raw_value-.25)<1e-5,'second edit failed')
    b.raw_state=migrated['raw']
    recalled=snapshot(b)
    compare(migrated,recalled,defaults)
    state_equal=before['raw']==restored['raw']
    require(x.shape==y.shape,'output shape changed')
    result=dict(name=name,state_sha256=sha(before['raw']),parameters_match=True,
                old_audio_sha256=sha(x.tobytes()),new_audio_sha256=sha(y.tobytes()),
                max_difference=float(np.max(abs(y-x))),exact=x.tobytes()==y.tobytes(),
                saved_parameters=len(before['values']),host_parameters=len(before['host']),
                new_controls_reset=added,edited_state_recalled=True,roundtrip_recalled=True,
                serialized_initial_identical=state_equal,nonfinite_source=before['bad'],
                nonfinite_candidate=restored['bad'])
    if name in SINGLE:
        result.update(program_label=SINGLE[name],saved_mode=before['values']['mode'],
                      recalled_mode=restored['values']['mode'],candidate_program_finite=not restored['bad'])
    return a.version,b.version,result
def main():
    if len(sys.argv) not in (4,5):sys.exit(__doc__)
    out=[]
    versions=None
    for name in ([sys.argv[4]] if len(sys.argv)==5 else NAMES):
        old,new,row=run_one(name,sys.argv[1],sys.argv[2])
        if versions is None:versions=old,new
        require(versions==(old,new),'mixed builds')
        out.append(row)
        print(name,row['parameters_match'],row['exact'],row['max_difference'],row['nonfinite_source'],row['nonfinite_candidate'],flush=True)
    obj=dict(platform=sys.platform,source=versions[0],candidate=versions[1],rate=RATE,block=BLOCK,
             fixture='Initial state PCM. Edited output restored, re-saved and loaded again. New controls pre-set away from default.',
             nonfinite_policy='Only historical single-program NaNs in 0.7.1/2 permit fallback to verified label and serialized mode=0. Reported separately. 0.7.5 must be finite.',
             products=out)
    Path(sys.argv[3]).write_text(json.dumps(obj,indent=2,allow_nan=False)+'\n')
    require(all(r['parameters_match'] and r['exact'] for r in out),'PCM or parameter mismatch')
if __name__=='__main__':main()
