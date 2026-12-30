# SPDX-License-Identifier: AGPL-3.0-only
"""Register and validate the staged AUs on the disposable GitHub macOS runner."""
import os, subprocess, sys, time, plistlib, tempfile
from pathlib import Path
if os.getenv("GITHUB_ACTIONS")!="true" or os.getenv("HOSTED_TEST_MACHINE")!="github-hosted" or sys.platform!="darwin":
    raise SystemExit("Requires the temporary hosted macOS runner")
root=Path("Packages")/("Studio-Rack" if sys.argv[1]=="rack" else "Studio-Hardware")
plugins=sorted(root.glob("*.component"))
assert plugins
targets=[]
# Establish the login session's component list before installing anything.
# A fresh runner may not yet have opened an audio host.
def scan():
    rows=[]
    for flag in ("-a","-al"):
        result=subprocess.run(["/usr/bin/auval",flag],capture_output=True,text=True,timeout=60)
        found=result.stdout.splitlines()
        print(flag,"status",result.returncode,"listing rows",len(found),flush=True)
        if result.returncode:print(result.stderr[:380],flush=True)
        rows.extend(found)
    return list(dict.fromkeys(s for s in rows if "Dapr" in s))
if sys.argv[1]=="rack":scan()
base=Path('/Library/Audio/Plug-Ins/Components')
subprocess.run(["sudo","mkdir","-p",base],check=True)
# Stage each bundle completely before it becomes discoverable. A scan in
# the middle of a copy can miss the next bundles in the same directory.
for f in plugins:
    if (base/f.name).exists():raise RuntimeError("Unexpected pre-existing component")
if sys.argv[1] in ("installed","rack"):
    folder=Path("out" if sys.argv[1]=="rack" else "singles")
    files=list(folder.glob(root.name+"-*.pkg"))
    assert len(files)==1 and len(plugins)==(1 if sys.argv[1]=="rack" else 29)
    vst=base.parent/"VST3"
    for f in plugins:
        if (vst/f.with_suffix(".vst3").name).exists():raise RuntimeError("Unexpected pre-existing VST3")
    subprocess.run(["sudo","installer","-pkg",files[0],"-target","/"],check=True)
    for f in plugins:
        for staged,dest in ((f,base/f.name),(f.with_suffix(".vst3"),vst/f.with_suffix(".vst3").name)):
            subprocess.run(["diff","-qr",staged,dest],check=True)
            subprocess.run(["codesign","--verify","--strict","--all-architectures",dest],check=True)
    print("Installed bundles match package sources",2*len(plugins),flush=True)
else:
    with tempfile.TemporaryDirectory(dir=os.environ["RUNNER_TEMP"]) as tmp:
        for f in plugins:
            subprocess.run(["ditto",f,Path(tmp)/f.name],check=True)
        subprocess.run(["sudo","mv",*sorted(Path(tmp).glob("*.component")),base],check=True)
for f in plugins:
    dest=base/f.name
    subprocess.run(["codesign","--verify","--strict",dest],check=True)
    c=plistlib.loads((dest/"Contents/Info.plist").read_bytes())["AudioComponents"][0]
    targets.append(tuple(c[k] for k in ("type","subtype","manufacturer")))
assert len(targets)==len(set(targets))
missing=targets
for n in range(36):
    if n in (0,6,18):
        # Only touch the current run's newly installed AUs. Recheck every
        # component with auval, independently of the in-process host probe.
        for f,key in zip(plugins,targets):
            if key in missing:
                subprocess.run(["sudo","touch",base/f.name],check=True)
        subprocess.run(["sudo","touch",base],check=True)
        subprocess.run(["killall","-TERM","AudioComponentRegistrar"],check=False)
    time.sleep(2)
    if n in (4,16) and sys.argv[1]=="rack":
        # A bulk installer can finish before the per-user registry starts
        # watching the directory. Re-announce only the newly installed
        # bundle, without changing its contents, signature or final path.
        for f,key in zip(plugins,targets):
            if key not in missing:continue
            bundle=base/f.name
            with tempfile.TemporaryDirectory(dir=os.environ["RUNNER_TEMP"]) as tmp:
                parked=Path(tmp)/f.name
                subprocess.run(["sudo","mv",bundle,parked],check=True)
                try:
                    time.sleep(2)
                    scan()
                finally:
                    subprocess.run(["sudo","mv",parked,bundle],check=True)
                subprocess.run(["diff","-qr",f,bundle],check=True)
                subprocess.run(["codesign","--verify","--strict","--all-architectures",bundle],check=True)
            time.sleep(3)
    if n in (8,20) and sys.argv[1]=="rack":
        # Refresh only the disposable runner's cache, leaving the installed
        # binaries untouched. Keep the previous cache for diagnostics.
        cache=Path.home()/"Library/Caches/AudioUnitCache"
        if cache.is_dir():
            target=Path(os.environ["RUNNER_TEMP"])/("AudioUnitCache-"+str(n))
            cache.rename(target)
        subprocess.run(["killall","-TERM","AudioComponentRegistrar"],check=False)
        time.sleep(3)
    lines=scan()
    missing=[x for x in targets if not any(tuple(s.split()[:3])==x for s in lines)]
    print("Registered",len(targets)-len(missing),"of",len(targets),flush=True)
    if not missing: break
print("\n".join(lines))
errors=[]
for fields in targets:
    result=subprocess.run(["auval","-v",*fields],capture_output=True,text=True,timeout=120)
    if result.returncode:
        print(result.stdout[-1500:],result.stderr[-500:])
        errors.append(fields)
    else:print("AU VALIDATION SUCCEEDED"," ".join(fields),flush=True)
if errors: raise SystemExit("Failed validation "+repr(errors))
