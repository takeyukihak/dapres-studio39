# SPDX-License-Identifier: AGPL-3.0-only
import lzma,tarfile,hashlib
from pathlib import Path
out=Path("compact")
out.mkdir(exist_ok=True)
files=sorted(Path("Packages/Studio-Hardware").glob("*"))
assert len(files)==58
path=out/"Studio-Hardware-0.8.0-macOS.tar.xz"
with lzma.open(path,"wb",filters=[{"id":lzma.FILTER_LZMA2,"preset":1,"dict_size":128*1024*1024}]) as stream:
    with tarfile.open(fileobj=stream,mode="w|",bufsize=256*1024) as arch:
        for item in files:
            group="Components" if item.suffix==".component" else "VST3"
            arch.add(item,"Studio-Hardware/"+group+"/"+item.name)
with open(path,"rb") as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
print(path,digest,path.stat().st_size)
(out/(path.name+".sha256")).write_text(digest+"  "+path.name+"\n")
