# SPDX-License-Identifier: AGPL-3.0-only
from pathlib import Path
import os, shutil, subprocess, tarfile, lzma, base64, hashlib, sys
D=Path("Derived")
N=D/"Native"
R=D/"Rack"
B=D/"Resources"
S=B/"studio"
if D.exists(): shutil.rmtree(D)
shutil.copytree("Native",N)
with tarfile.open(N/"Source/Studio39.tar.xz","r:xz") as tar:
    for item in tar:
        name=Path(item.name)
        if name.is_absolute() or ".." in name.parts or not item.isfile():
            raise ValueError("Unexpected source member")
        dest=R/"web"/name
        dest.parent.mkdir(parents=True,exist_ok=True)
        with tar.extractfile(item) as source,dest.open("xb") as target:
            shutil.copyfileobj(source,target)
shutil.copytree("Rack",R,dirs_exist_ok=True)
shutil.copy(R/"kit/package.json",R/"package.json")
clouds=lzma.decompress(base64.b64decode((R/"kit/clouds.c.xz.b64").read_bytes()))
assert hashlib.sha256(clouds).hexdigest()=="748f0c45881bc35fd69962a3732a1fb9b8a3d35f431105ee33afea0fb2a8fc52"
(N/"host/gen/clouds.c").write_bytes(clouds)
shutil.copy(R/"kit/clouds.h",N/"host/gen/clouds.h")
subprocess.run([sys.executable,str(R/"kit/bindings.py")],check=True)
def change(path,was,now):
    p=N/path
    s=p.read_text()
    assert s.count(was)==1, (path,was)
    p.write_text(s.replace(was,now))
for fn in ("host/Plugin.cpp","native/Editor.cpp"):
    p=N/fn
    p.write_text('#include "Studio.h"\n'+p.read_text())
change("native/Editor.cpp","return new NativeEditor(*this);","return dr::single(*this,new NativeEditor(*this),DAPRES_KIND,activity,false);")
change("host/Panel.h","return new StudioEditor(*this);","return dr::single(*this,new StudioEditor(*this),DAPRES_KIND,activity,freshDuet());")
change("CMakeLists.txt","VERSION 0.7.5 LANGUAGES C CXX","VERSION 0.8.0 LANGUAGES C CXX OBJCXX")
change("CMakeLists.txt",'BUILD_VERSION "75.2"','BUILD_VERSION "80.1"')
change("CMakeLists.txt","PRIVATE juce::juce_audio_processors studio_host)","PRIVATE juce::juce_audio_processors)")
change("CMakeLists.txt","add_dependencies(DapresAll DapresProbe ClassicTests InputTests EngineTests StudioTests StudioWrapperTests)","")
with (N/"CMakeLists.txt").open("a") as f:
    f.write('\ninclude(../Rack/kit/Rack.cmake)\n')
for p in (N/"imprint/plates").glob("print-*.js"):
    shutil.copy(p,R/"ui/plates"/p.name)
W=R/"web"
S.mkdir(parents=True)
(B/"wasm").mkdir()
for p in [W/"engine/core.wasm",*(W/"studio").glob("*.wasm")]:
    shutil.copy(p,B/"wasm"/p.name)
for p in list((W/"studio").glob("*.css"))+list((R/"ui").glob("*.css"))+list((R/"ui").glob("*.html")):
    shutil.copy(p,S/p.name)
for name in ("wordmark.svg","bold.woff","roman.woff"):
    shutil.copy(W/name,B/name)
shutil.copytree(W/"studio/faces",S/"faces")
shutil.copytree(N/"licenses",B/"Notices")
for file in [Path("LICENSE"),Path("Credits.txt"),Path("Notices.txt"),N/"THIRD_PARTY.md",W/"Inter-LICENSE.txt",W/"DSP-notices.txt"]:
    shutil.copy(file,B/"Notices"/file.name)
for src,dest in [("core/render.js",B/"core.js"),("ui/single.js",S/"single.js"),("ui/main.js",S/"rack-app.js")]:
    subprocess.run([os.environ.get("ESBUILD","esbuild"),str(R/src),"--bundle","--format=iife","--target=safari15","--loader:.wasm=binary","--outfile="+str(dest)],check=True)
shutil.copy(B/"core.js",R/"core/rack.js")
