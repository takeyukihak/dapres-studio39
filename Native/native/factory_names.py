"""Regenerate the five DX7 program lists from the actual Studio 39 bank dumps."""
from pathlib import Path
import tarfile, json
root = Path(__file__).resolve().parent
with tarfile.open(root.parent / 'Source/Studio39.tar.xz') as archive:
    rows=[]
    for i in range(1,6):
        stem = ('plaits_' if i < 4 else 'overcast_')+str(i)+'_'
        file, = [m for m in archive.getmembers() if '/overcast/poly4/dsp/dx/banks/'+stem in m.name and m.name.endswith('.syx')]
        b = archive.extractfile(file).read()
        assert len(b)==4104 and b[0]==240 and b[-1]==247 and sum(b[6:-1])%128==0
        row=[]
        for j in range(32):
            n=124+128*j
            s=''.join(chr(c) if 32<=c<=126 else ' ' for c in b[n:n+10]).strip()
            row.append(json.dumps(f'{j+1:02d}  {s}'.rstrip()))
        rows.append('    {'+', '.join(row)+'}')
(root/'FactoryNames.inc').write_text(',\n'.join(rows)+'\n')
