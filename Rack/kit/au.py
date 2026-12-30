# SPDX-License-Identifier: AGPL-3.0-only
"""Register and validate the staged AUs on the disposable GitHub macOS runner."""
import os, re, subprocess, sys, time, plistlib, tempfile
from pathlib import Path
if os.getenv("GITHUB_ACTIONS")!="true" or os.getenv("HOSTED_TEST_MACHINE")!="github-hosted" or sys.platform!="darwin":
    raise SystemExit("Requires the temporary hosted macOS runner")
root=Path("Packages")/("Studio-Rack" if sys.argv[1]=="rack" else "Studio-Hardware")
plugins=sorted(root.glob("*.component"))
assert plugins
targets=[]
# The individual packages are discovered in batches.
def scan():
    rows=[]
    for flag in ("-a","-al"):
        result=subprocess.run(["/usr/bin/auval",flag],capture_output=True,text=True,timeout=60)
        found=result.stdout.splitlines()
        print(flag,"status",result.returncode,"listing rows",len(found),flush=True)
        if result.returncode:print(result.stderr[:380],flush=True)
        rows.extend(found)
    return list(dict.fromkeys(s for s in rows if "Dapr" in s))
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
def validate_rack(fields):
    # Let the login session discover the installed bundle normally. Once
    # opening begins, a failure is a plug-in error and must not be retried.
    command=["/usr/bin/auval","-v",*fields]
    missing=re.compile(
        r"(?:didn't|did not|cannot|can't|could not|couldn't|unable to) find (?:the |a )?(?:specified |matching )?(?:audio (?:unit|component)|component|au)\b"
        r"|(?:audio (?:unit|component)|component|au) (?:was )?not found\b"
        r"|no matching (?:audio (?:unit|component)|component)\b",re.I)
    for attempt in range(1,37):
        try:
            result=subprocess.run(command,capture_output=True,text=True,timeout=120)
        except subprocess.TimeoutExpired as error:
            print("auval timeout",error.stdout,error.stderr,flush=True)
            raise
        text=result.stdout+"\n"+result.stderr
        print("auval",*fields,"attempt",attempt,"status",result.returncode,flush=True)
        if result.returncode==0 and "AU VALIDATION SUCCEEDED" in text:
            print("AU VALIDATION SUCCEEDED"," ".join(fields),flush=True)
            return
        opening=re.search(r"opening (?:the |an )?(?:audio unit|component|au)\b|(?:cold|warm) open|initializ|AU VALIDATION FAILED",text,re.I)
        pending=result.returncode>=0 and not opening and missing.search(text)
        if attempt==1 or not pending or attempt==36:
            print("auval stdout",result.stdout,flush=True)
            print("auval stderr",result.stderr,flush=True)
        if not pending:
            raise SystemExit("Failed AU validation "+" ".join(fields))
        if attempt==36:
            raise SystemExit("AU not discovered "+" ".join(fields))
        time.sleep(2)

if sys.argv[1]=="rack":
    validate_rack(targets[0])
    raise SystemExit(0)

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
