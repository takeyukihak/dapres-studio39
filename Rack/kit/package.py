# SPDX-License-Identifier: AGPL-3.0-only
import os,sys,subprocess,shutil,plistlib,hashlib
from pathlib import Path
def run(*args,**kw):subprocess.run(args,check=True,**kw)
rack=sys.argv[1]=="rack"
name="Studio-Rack" if rack else "Studio-Hardware"
folder=Path("out" if rack else "singles")
folder.mkdir(exist_ok=True)
root=Path("Packages")/name
root.mkdir(parents=True,exist_ok=True)
for fmt,ext in (("AU","component"),("VST3","vst3")):
    files=sorted(f for f in Path("build").glob("*_artefacts/Release/"+fmt+"/*."+ext) if (f.stem=="Studio Rack")==rack and (f/"Contents/MacOS"/f.stem).is_file())
    assert len(files)==(1 if rack else (29 if "PANEL_GROUP" not in os.environ else (9 if os.environ["PANEL_GROUP"]=="2" else 10))),files
    for f in files:
        bundle=root/f.name
        shutil.copytree(f,bundle,symlinks=True)
        contents=bundle/"Contents"
        info=plistlib.loads((contents/"Info.plist").read_bytes())
        binary=contents/"MacOS"/info["CFBundleExecutable"]
        run("lipo",binary,"-verify_arch","x86_64","arm64")
        def skip(path,files):
            if rack:return []
            omitted={"index.html","rack-app.js","core.js","wasm","skin.css"}
            if Path(path).name=="faces":
                faces="plaits braids elements clouds beads warps peaks grids branches edges stages frames streams yarns tides tides2 rings marbles blades ripples shelves blinds shades veils kinks links ears volts inflection".split()
                order="Facet Alloy Matter Frost Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord Crest Current Resonance Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference Inflection".split()
                return [x for x in files if x.endswith(".svg") and x not in [faces[order.index(f.stem)]+suffix for suffix in (".svg","2.svg")]]
            return omitted.intersection(files)
        shutil.copytree("Derived/Resources",contents/"Resources",dirs_exist_ok=True,ignore=skip)
        run("codesign","--force","--sign","-","--timestamp=none",bundle)
        run("codesign","--verify","--strict",bundle)
        if fmt=="VST3":
            run("python3","-c","import ctypes,sys; m=ctypes.CDLL(sys.argv[1]); f=m.GetPluginFactory; f.restype=ctypes.c_void_p; assert f()",binary)
if rack:
    # Keep the preview warning beside the development ZIP and installer.
    # The plug-in directory contains only the two bundles under test.
    shutil.copyfile("Rack/README.md",folder/"README.md")
    dest=(folder/(name+"-0.8.3-macOS.zip")).absolute()
    run("ditto","-c","-k","--keepParent",root,dest)
    h=hashlib.sha256()
    with open(dest,'rb') as f:
        for block in iter(lambda:f.read(1048576),b''):h.update(block)
    digest=h.hexdigest()
    print(digest,dest)
    dest.with_suffix(".sha256").write_text(digest+"  "+dest.name+"\n")
else:
    run("tar","-czf",folder/("Panels-"+os.getenv("PANEL_GROUP","all")+".tar.gz"),"-C",root,".")
