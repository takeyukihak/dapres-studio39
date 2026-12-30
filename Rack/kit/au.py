# SPDX-License-Identifier: AGPL-3.0-only
"""Register and validate the staged AUs on the disposable GitHub macOS runner."""
import os, subprocess, sys, time, plistlib, re
from pathlib import Path
if os.getenv("GITHUB_ACTIONS")!="true" or os.getenv("HOSTED_TEST_MACHINE")!="github-hosted" or sys.platform!="darwin":
    raise SystemExit("Requires the temporary hosted macOS runner")
root=Path("Packages")/("Studio-Rack" if sys.argv[1]=="rack" else "Studio-Hardware")
plugins=sorted(root.glob("*.component"))
assert plugins
targets=[]
base=Path('/Library/Audio/Plug-Ins/Components')
subprocess.run(["sudo","mkdir","-p",base],check=True)
for f in plugins:
    dest=base/f.name
    if dest.exists():raise RuntimeError("Unexpected pre-existing component")
    subprocess.run(["sudo","ditto",f,dest],check=True)
    subprocess.run(["codesign","--verify","--strict",dest],check=True)
    c=plistlib.loads((dest/"Contents/Info.plist").read_bytes())["AudioComponents"][0]
    targets.append(tuple(c[k] for k in ("type","subtype","manufacturer")))
subprocess.run(["killall","-TERM","AudioComponentRegistrar"],check=False)
for n in range(15):
    time.sleep(2)
    result=subprocess.run(["auval","-a"],capture_output=True,text=True,timeout=60)
    lines=[s for s in result.stdout.splitlines() if "Dapr" in s]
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
