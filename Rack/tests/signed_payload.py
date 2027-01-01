# SPDX-License-Identifier: AGPL-3.0-only
"""Exercise the release checks with fake packages and no system calls."""
import contextlib, io, json, os, plistlib, shutil, tempfile
from pathlib import Path
from unittest.mock import patch

script = Path(__file__).resolve().parents[1] / "kit/distribute.sh"
source = script.read_text().split("<<'PY'\n",1)[1].rsplit("\nPY",1)[0]
compile(source,str(script),"exec")
api = {}
exec(source.split("\ntry:\n    main()")[0],api)
Failure = api["Failure"]
team = "ABCD123456"
installer = f"Developer ID Installer: Test ({team})"
app = f"Developer ID Application: Test ({team})"
version, build = "0.8.3", "83.88"
calls, submissions = [], []
fault = ""
def payload(base):
    for category, extension in (("Components","component"),("VST3","vst3")):
        path = base / category / f"Studio Rack.{extension}" / "Contents"
        info = dict(CFBundleExecutable="Studio Rack", CFBundleIdentifier="com.dapres-audio.studiorack",
                    CFBundleVersion=build, CFBundleShortVersionString=version,
                    AudioComponents=[dict(type="aumu",subtype="Dr80",manufacturer="Dapr")])
        exe = path / "MacOS/Studio Rack"
        exe.parent.mkdir(parents=True)
        exe.write_bytes(b"test payload")
        exe.chmod(0o700)
        (path / "Info.plist").write_bytes(plistlib.dumps(info))
        for name in ("Notices/LICENSE","studio/faces/README.txt","core.js","studio/index.html","studio/rack-app.js"):
            p=path/"Resources"/name
            p.parent.mkdir(parents=True,exist_ok=True)
            p.write_text("fixture")
def mock(*args,env=None,timeout=None):
    cmd=args[0]
    if cmd=="lipo" or args[:2]==("codesign","--verify"):
        return ""
    if args[:2]==("codesign","--display"):
        selected = "Z" * 10 if fault=="team" and args[-2]=="x86_64" else team
        return f"Authority={app}\nTeamIdentifier={selected}\nIdentifier=com.dapres-audio.studiorack\nTimestamp=now\nflags=runtime\n"
    if args[:2]==("pkgutil","--check-signature"):
        return f"Signed with a trusted timestamp on: now\n1. {installer}\n"
    if args[:2]==("pkgutil","--expand-full"):
        pkg, out = args[2:]
        assert pkg.is_file()
        root=out/"Payload"
        shutil.copytree(source_units,root)
        if fault=="script":
            (out/"Scripts").mkdir()
        if fault=="missing_unit":
            shutil.rmtree(root/"VST3/Studio Rack.vst3")
        if fault=="tamper" and pkg.read_bytes()==b"stapled":
            (root/"Components/Studio Rack.component/Contents/MacOS/Studio Rack").write_bytes(b"different")
        return ""
    if args[:3]==("xcrun","stapler","validate"):
        return ""
    if args[:3]==("xcrun","stapler","staple"):
        args[3].write_bytes(b"stapled")
        return ""
    if cmd=="spctl":
        return "Notarized Developer ID"
    if cmd==probe:
        unit, rate=args[1:]
        assert unit.is_dir() and unit.parents[1].name=="Payload"
        keys = {k for k in env if k.startswith("RACK_")}
        if "RACK_LONG_STARTER" in env:
            assert rate==48000 and keys=={"RACK_COMPARE_PLAYBACK","RACK_LONG_STARTER","RACK_HOST_CLOCK"}
            assert all(env[k]=="1" for k in keys)
            calls.append((unit.suffix,rate,True,False,True))
            if fault=="missing_long" and unit.suffix==".vst3":
                return ""
            frames=575945 if fault=="short_long" else 576000
            rows=[f"Rack playback {unit.name} rate=48000 block=127 load_ms=0 frames={frames} "
                  "differences=0 silent=0 longest_gap=0 first=-1 latency=1276/1276 late_us=5 process_us=84"]
            if fault!="missing_timing":
                rows.append(f"Host timing blocks=4536 arrived_late={int(fault=='late_starter')} finished_late=0 over_budget=0 "
                            "affected=0 affected_lead_below_1ms=0 different_on_late_entry=0 different_on_late_exit=0 different_on_time=0")
            if fault!="missing_transport":
                rows.append(f"Starter transport {unit.name} bpm=110 midi=off frames=576000 blocks=4536 "
                            "last=55 active_seconds_after_warmup=9")
            return "\n".join(rows)
        assert keys <= {"RACK_COMPARE_PLAYBACK","RACK_RECALL_PATCH","RACK_HOST_CLOCK"}
        wide = "RACK_RECALL_PATCH" in env
        if wide:
            assert env["RACK_RECALL_PATCH"]==str(fixture)
        compare = env.get("RACK_COMPARE_PLAYBACK")=="1"
        calls.append((unit.suffix,rate,compare,wide,False))
        if not compare:
            header=f"OK {unit.name} 0->2 rate={rate} block=127 peak=0.1 midi=ok release=ok mute=ok recall=ok stateBytes=100"
            if fault=="old_probe":
                return header
            return "\n".join([header, f"Short gates {unit.name} rate={rate} passed=7",
                            *(f"Rack controllers {unit.name} rate={rate} channel={ch} wheel=ok pedal=ok" for ch in (1,16))])
        if fault=="missing_report":
            return ""
        if fault=="timeout" and unit.suffix==".vst3" and wide and rate==96000:
            raise Failure("DapresProbe unavailable or timed out")
        block=1024 if wide else 127
        frames=((2*rate+block-1)//block)*block
        diff=int(fault=="gap" and wide and unit.suffix==".component")
        assert env.get("RACK_HOST_CLOCK")=="1"
        late=int(fault=="late_short" and not wide)
        over=int(fault=="long_render" and wide)
        timing=(f"Host timing blocks={frames//block} arrived_late={late} finished_late={over} over_budget={over} "
                "affected=0 affected_lead_below_1ms=0 different_on_late_entry=0 different_on_late_exit=0 different_on_time=0")
        if fault=="missing_short_timing":timing=""
        return (f"Rack playback {unit.name} rate={rate} block={block} load_ms=1 frames={frames}"
                f" differences={diff} silent=0 longest_gap=0 first=-1 latency=1024/1024\n{timing}")
    raise AssertionError(args)
def build_stub(pkg,paths,version,app,installer,team,directory):
    out=directory/pkg.name
    out.write_bytes(b"candidate")
    return out
def expect_failure(label,mode="verify"):
    global fault
    fault=label
    try:
        api["release"](mode,"rack")
    except Failure:
        return
    raise AssertionError(f"{label} incorrectly passed")
def matrix():
    expected={(fmt,rate,cmp,wide,False) for fmt in (".component",".vst3")
                for cmp,wide in ((False,False),(True,False),(True,True))
                for rate in ((48000,96000) if wide else (44100,48000,96000))}
    expected.update((fmt,48000,True,False,True) for fmt in (".component",".vst3"))
    assert set(calls)==expected and len(calls)==18
    calls.clear()

api.update(run=mock,build_package=build_stub,
           submit=lambda *a: submissions.append(a[0]),
           credentials=lambda:(team,("test",app),installer,"test"))
base=Path.cwd()
with tempfile.TemporaryDirectory(dir=base) as td, patch("subprocess.run",side_effect=AssertionError("no commands")), \
     patch.dict(os.environ, HOME=td, RACK_HOST_CLOCK="1", RACK_COMPARE_PLAYBACK="1", RACK_LONG_STARTER="1",
                RACK_HOST_PRIORITY="interactive", RACK_RECALL_PATCH="bad", RACK_RECALL_EXPORT="bad"), \
     patch.object(tempfile,"tempdir",td), contextlib.redirect_stdout(io.StringIO()):
    try:
        os.chdir(td)
        source_units=Path(td)/"Packages/Studio-Rack"
        payload(source_units)
        probe=Path(td)/"build/DapresProbe"
        fixture=Path(td)/"test-29-active.json"
        scene={"listen":"n29","nodes":[{"key":f"n{i}","p":{"id":str(i)}} for i in range(1,30)],
               "edges":[{"id":f"w{i}","from":f"n{i}","out":"0","input":"pitch","to":"n29","amount":.04}
                        for i in range(1,29)]}
        expect_failure("no_host","release")
        probe.parent.mkdir()
        probe.write_text("dummy")
        probe.chmod(0o700)
        expect_failure("no_fixture","release")
        fixture.write_text(json.dumps(scene))
        faults=("team","gap","timeout","old_probe","missing_report","script","missing_unit",
                "missing_long","short_long","missing_transport","missing_timing","late_starter",
                "late_short","long_render","missing_short_timing")
        for label in faults:
            expect_failure(label,"release")
        assert not submissions
        calls.clear()
        expect_failure("tamper","release")
        matrix()
        assert len(submissions)==1 and not list(Path("Release").glob("*.pkg"))
        expect_failure("tamper","release")
        matrix()
        assert len(submissions)==1
        fault=""
        api["release"]("release","rack")
        matrix()
        api["release"]("verify","rack")
        matrix()
        assert len(submissions)==1
        for label in faults:
            expect_failure(label)
        scene["nodes"][1]["p"]["id"]="1"
        fixture.write_text(json.dumps(scene))
        expect_failure("duplicate")
        probe.unlink()
        expect_failure("no_host")
    finally:
        os.chdir(base)
print("Mock packages only. Both formats, all 18 checks, retry and offline verification passed.")
print("Rejected missing test inputs, duplicate modules, wrong identity, missing bundle, scripts, missing results, mismatch, timeout and changed payload. No external commands.")
