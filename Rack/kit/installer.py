# SPDX-License-Identifier: AGPL-3.0-only
"""Build a scripts-free local installer, with relocatable bundle search disabled."""
import hashlib,plistlib,shutil,subprocess,sys
from pathlib import Path
rack = sys.argv[1] == "rack"
name = "Studio-Rack" if rack else "Studio-Hardware"
folder = Path("out" if rack else "singles")
stage = Path("Install")/name
if stage.exists():shutil.rmtree(stage)
for ext,subdir in (("component","Components"),("vst3","VST3")):
    plugins=sorted((Path("Packages")/name).glob("*."+ext))
    assert len(plugins)==(1 if rack else 29)
    for item in plugins:shutil.copytree(item,stage/subdir/item.name,symlinks=True)
meta=stage.with_suffix(".plist")
subprocess.run(["pkgbuild","--analyze","--root",stage,meta],check=True)
data=plistlib.loads(meta.read_bytes())
for entry in data:
    entry.update(BundleIsRelocatable=False,BundleIsVersionChecked=True,BundleOverwriteAction="upgrade")
meta.write_bytes(plistlib.dumps(data))
version="0.8.3" if rack else "0.8.0"
package=folder/(name+"-"+version+"-macOS.pkg")
subprocess.run(["pkgbuild","--root",stage,"--component-plist",meta,"--install-location","/Library/Audio/Plug-Ins","--identifier","com.dapres-audio."+name.lower()+".pkg","--version",version,"--ownership","recommended",package],check=True)
items=subprocess.check_output(["pkgutil","--payload-files",package],text=True).splitlines()
for sub in ("Components","VST3"):
    assert len([s for s in items if s.lstrip("./").startswith(sub+"/") and s.endswith("/Contents/Info.plist")])==(1 if rack else 29)
h=hashlib.sha256()
with open(package,"rb") as f:
    for block in iter(lambda:f.read(1048576),b''):h.update(block)
digest=h.hexdigest()
print(digest,package)
package.with_suffix(".pkg.sha256").write_text(digest+"  "+package.name+"\n")
