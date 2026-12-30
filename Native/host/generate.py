from pathlib import Path
from subprocess import run
import re,json,sys
root=Path(__file__).resolve().parent/'gen'
src=Path(sys.argv[1])/'studio'
items={p.stem:p for p in src.glob('*.wasm') if p.stem!='clouds'}
items['core']=src.parent/'engine/core.wasm'
items.update({'alt'+p.stem:p for p in (src/'alternate').glob('*.wasm')})
for key,f in items.items():
 run([sys.argv[2],f,'-n',key,'-o',root/(key+'.c')],check=True)
print(len(items))
