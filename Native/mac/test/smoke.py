#!/usr/bin/env python3
"""Linux/macOS test of orchestration only. All Apple operations are simulated.
Runs a temporary copy, with a locked local mock PATH, never the release tool itself.
No network, signing, keychain access or installation. Python 3.9+.
"""
from pathlib import Path
import json, os, plistlib, shutil, subprocess, sys, tempfile, hashlib

SOURCE = Path(__file__).resolve().parents[1] / "package.sh"
BASH = "/bin/bash"
mock = r'''
import hashlib,json,os,plistlib,shutil,sys
from pathlib import Path
cmd=Path(sys.argv[0]).name
a=sys.argv[1:]
m=os.environ["MODE"]
t=Path(os.environ["MOCK_TMP"])
assert Path.cwd()==t
with (t/"calls").open("a") as log: print(cmd,*a,file=log)
team="123456ABCD"
app=f"Developer ID Application: Sample Test ({team})"
inst=f"Developer ID Installer: Sample Test ({team})"
job="d01e0001-aaaa-42b9-b555-80000ffffffa"
def arg(name): return a[a.index(name)+1]
def stamp(data): sys.stdout.buffer.write(plistlib.dumps(data))
if cmd=="uname": print("Darwin")
elif cmd=="security":
    assert a==["find-identity","-v"]
    print("  1) "+'A'*40+' "'+app+'"')
    print("  2) "+'A'*40+' "'+app+'"')
    if m=="ambiguous": print("  3) "+'C'*40+' "'+app+'"')
    if m=="wrong_team": inst=inst.replace(team, "333333ABCD")
    print("  4) "+'B'*40+' "'+inst+'"')
    print("  5) "+'B'*40+' "'+inst+'"')
    print("     4 valid identities found")
elif cmd=="plutil":
    src=Path(a[-1]).read_bytes()
    data=json.loads(src) if src.lstrip().startswith(b"{") else plistlib.loads(src)
    if "-extract" in a: print(data[arg("-extract")])
elif cmd=="PlistBuddy":
    data=plistlib.loads(Path(a[-1]).read_bytes())
    for k in arg("-c").split(":")[1:]: data=data[int(k)] if k.isdigit() else data[k]
    print(data)
elif cmd=="lipo": print("x86_64 arm64" if not (m=="mixed" and ".vst3" in a[-1]) else "arm64")
elif cmd=="ditto": shutil.copytree(a[0],a[1])
elif cmd=="codesign":
    b=Path(a[-1])
    assert str(b).startswith(str(t/"dapres-pkg."))
    if "--sign" in a:
        assert arg("--sign")=="A"*40 and "--timestamp" in a and "--deep" not in a
        assert arg("--options")=="runtime" and b.is_dir()
        (b/"Contents/MacOS/Signal").write_bytes(b"signed")
    elif "--display" in a:
        assert arg("--architecture") in ("arm64","x86_64")
        print("Authority="+app+"\nTeamIdentifier="+team+"\nIdentifier=com.example.Signal")
        print("CodeDirectory v=20400 flags=0x10000(runtime)")
        if m!="no_timestamp": print("Timestamp=1 Jan 2027 at 01:00")
    else: assert "--verify" in a and "--strict" in a
elif cmd=="pkgbuild":
    assert "--timestamp" in a and arg("--sign")==inst
    assert arg("--install-location")=="/Library/Audio/Plug-Ins"
    assert arg("--ownership")=="recommended" and arg("--identifier")=="com.example.pkg"
    parts=plistlib.loads(Path(arg("--component-plist")).read_bytes())
    assert len(parts)==2 and all(not item["BundleIsRelocatable"] for item in parts)
    files=[]
    for d in parts:
        p=d["RootRelativeBundlePath"]+"/Contents/MacOS/Signal"
        assert (Path(arg("--root"))/p).read_bytes()==b"signed"
        files.append("./"+p)
    Path(a[-1]).write_text("\n".join(files)+"\n")
elif cmd=="pkgutil":
    if "--payload-files" in a: print(Path(a[-1]).read_text())
    else:
        print("  1. "+inst)
        if m!="no_pkg_ts": print(" Signed with a trusted timestamp on: 1 Jan 2027")
        else: print(" Signed with an untrusted timestamp")
elif cmd=="spctl":
    assert "--assess" in a
    if m=="denied": sys.exit(1)
    print("source=Notarized Developer ID")
elif cmd=="xcrun":
    if "--find" in a: sys.exit()
    if a[0]=="stapler":
        p=Path(a[-1])
        if a[1]=="staple":
            assert p.name=="result.pkg"
            p.write_text(p.read_text()+"STAPLE")
        else: assert p.read_text().endswith("STAPLE")
    elif a[0]=="notarytool":
        assert arg("--keychain-profile")=="Demo Profile"
        assert "--password" not in a
        if a[1]=="history":
            if m=="no_credentials": sys.exit(1)
            stamp({})
        elif a[1]=="submit":
            assert "--no-wait" in a and Path(a[2]).name=="Do & See-0.1.0.pkg"
            h=hashlib.sha256(Path(a[2]).read_bytes()).hexdigest()
            (t/"remote_hash").write_text(h)
            if m=="lost": sys.exit(1)
            stamp({"id":job})
        elif a[1] in ("wait","info"):
            assert a[2]==job
            stamp({"id":job, "status":{"invalid":"Invalid","pending":"In Progress"}.get(m,"Accepted")})
        elif a[1]=="log":
            assert a[2]==job
            h="0"*64 if m=="mismatch" else (t/"remote_hash").read_text()
            Path(a[-1]).write_text(json.dumps({"sha256":h,"issues":None}))
        else: raise AssertionError(a)
    else: raise AssertionError(a)
else: raise AssertionError(cmd)
'''

def bundle(p,version="0.1.0"):
    b=p/"Contents"
    (b/"MacOS").mkdir(parents=True)
    (b/"Info.plist").write_bytes(plistlib.dumps({
        "CFBundleIdentifier":"com.example.Signal",
        "CFBundleExecutable":"Signal",
        "CFBundleShortVersionString":version,
        "CFBundleVersion":"7",
        "AudioComponents":[{"type":"aumf"}]
    }))
    exe=b/"MacOS/Signal"
    exe.write_bytes(b"fixture")
    exe.chmod(0o755)

with tempfile.TemporaryDirectory(prefix="dpr-pipeline-") as tmp:
    d=Path(tmp).resolve()
    bin_=d/"bin"
    bin_.mkdir()
    # Explicit allowlist to prevent calling real keychain tools, even on macOS.
    for command in "cat mktemp awk grep cut rm mkdir chmod tee sort tr paste find dirname sed ln cp shasum".split():
        path=shutil.which(command)
        assert path, command
        (bin_/command).symlink_to(path)
    for command in "uname security plutil PlistBuddy lipo ditto codesign pkgbuild pkgutil spctl xcrun".split():
        p=bin_/command
        p.write_text("#!"+sys.executable+"\n"+mock)
        p.chmod(0o755)
    validator=d/"validate/validate.sh"
    validator.parent.mkdir()
    validator.write_text('test "$4" = universal && test "$MODE" != staticbad\n')
    work=d/"mac/package.sh"; work.parent.mkdir()
    src=SOURCE.read_text()
    src=src.replace('export PATH=/usr/bin:/bin:/usr/sbin:/sbin','export PATH="$MOCK_TMP/bin"')
    src=src.replace('/usr/libexec/PlistBuddy','PlistBuddy').replace('/private/tmp/',str(d)+'/')
    src=src.replace('[[ $EUID != 0 ]]','true')
    assert 'export PATH="$MOCK_TMP/bin"' in src
    work.write_text(src)
    au=d/"Do & See.component"; vst=d/"Do & See.vst3"
    bundle(au); bundle(vst)
    out=d/"Example Folder/0.1.0"
    profile=["--profile","Demo Profile"]
    options=["--au",str(au),"--vst3",str(vst),"--team","123456ABCD","--id","com.example.pkg","--version","0.1.0"]
    calls=d/"calls"
    final=out/"Do & See-0.1.0.pkg"
    probe = d/"build-mac/DapresProbe"
    probe.parent.mkdir()
    probe.write_text('#!/bin/bash\n[[ "$MODE" != "probe-failed" && "$(cat "$1/Contents/MacOS/Signal")" == signed ]]\n')
    probe.chmod(0o755)
    n=0
    def run(cmd,mode="good",ok=True,path=out,extra=None):
        global n
        args=options if cmd in ("check","build") else profile if cmd in ("submit","notarize","resume") else []
        p=subprocess.run([BASH,str(work),cmd,*args,"--out",str(path),*(extra or [])],cwd=d,text=True,capture_output=True,env={"DAPRES_SIGNED_TEST":"1","MODE":mode,"MOCK_TMP":str(d),"HOME":str(d)})
        n+=1
        if (p.returncode==0) != ok or "Traceback" in p.stderr:
            raise AssertionError(f"{cmd}/{mode} exit {p.returncode}:\n{p.stdout}\n{p.stderr}")
        assert not list(d.glob("dapres-pkg.*"))
        for b in (au,vst): assert (b/"Contents/MacOS/Signal").read_bytes()==b"fixture"
        print(f"PASS  {cmd:10} {mode:16} "+("OK" if ok else "blocked"))
    run("check")
    assert not out.exists()
    run("check","mixed",False)
    run("check","wrong_team",False)
    run("check","ambiguous",False)
    run("check","staticbad",False)
    run("check","good",False,path=au/"nested")
    companion=d/"Other.vst3"; bundle(companion)
    options[3]=str(companion); run("check","mismatch_name",False); options[3]=str(vst)
    options[-1]="0.2.0"; run("check","mismatch_version",False); options[-1]="0.1.0"
    private=au/"sensitive.p12"; private.write_text("fixture")
    run("check","private_files",False); private.unlink()
    run("build","probe-failed",False)
    run("build","no_timestamp",False)
    run("build","no_pkg_ts",False)
    assert not out.exists()
    symlink=vst/"Contents/ref"
    symlink.symlink_to(d); run("check","good",False)
    symlink.unlink()
    run("build")
    run("build",ok=False)
    assert "notarytool submit" not in calls.read_text()
    assert not final.exists()
    assert "STAPLE" not in (out/"signed.pkg").read_text()
    run("notarize","no_credentials",False)
    run("notarize","pending",False)
    run("notarize",ok=False)
    run("resume","invalid",False)
    run("resume","mismatch",False)
    run("resume","denied",False)
    assert not final.exists()
    run("resume")
    assert calls.read_text().count("notarytool submit")==1
    assert not (out/"signed.pkg").read_text().endswith('STAPLE')
    assert final.read_text().endswith("STAPLE")
    run("verify"); run("resume",ok=False)
    final.write_bytes(b'altered'); run("verify",ok=False)
    diff=d/"Lost response"
    run("build",path=diff); run("notarize","lost",False,path=diff)
    run("resume",path=diff,extra=["--submission","d01e0001-aaaa-42b9-b555-80000ffffffa"])
    assert calls.read_text().count("notarytool submit")==2
    changed=d/"Different receipt"
    run("build",path=changed)
    (changed/"signed.pkg").write_bytes(b'changed')
    run("notarize",path=changed,ok=False)
    assert calls.read_text().count("notarytool submit")==2
    batch=d/"Batch"
    run("build",path=batch)
    run("submit",path=batch)
    assert (batch/"submission/id.txt").is_file() and not (batch/final.name).exists()
    run("submit",path=batch,ok=False)
    run("resume",path=batch)
    run("verify",path=batch)
    assert calls.read_text().count("notarytool submit")==3
    print(f"{n} simulated commands passed. No Mac certificates or signing services were used.")

