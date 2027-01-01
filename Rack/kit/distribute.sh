#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
# Run after kit/validate.sh from the source root on the signing Mac.
#   bash Rack/kit/distribute.sh check
#   bash Rack/kit/distribute.sh release rack       # or singles
#   bash Rack/kit/distribute.sh verify rack        # or singles
# Repeating release resumes the same submission. Only release can upload.
# DAPRES_TEAM and DAPRES_PROFILE select existing Keychain references.
# Never install, publish, store a password or copy a private key.
set -euo pipefail
umask 077
export LANG=C LC_ALL=C
exec python3 -I - "$@" <<'PY'
import fcntl, hashlib, json, os, plistlib, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path

class Failure(Exception):
    pass

def require(ok, message):
    if not ok:
        raise Failure(message)

def run(*args, timeout=360, env=None):
    # Tool output may include account names, identities, profiles or history.
    cmd = list(map(str, args))
    try:
        result = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout, env=env)
    except (OSError, subprocess.TimeoutExpired):
        raise Failure(f"{Path(cmd[0]).name} unavailable or timed out")
    operation = " ".join(cmd[:2]) if cmd[0] == "xcrun" else Path(cmd[0]).name
    require(result.returncode == 0, f"{operation} failed ({result.returncode})")
    output = result.stdout if cmd[:2] == ["xcrun","notarytool"] else result.stdout + result.stderr
    return output.decode("utf-8", "replace")

def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as src:
        for block in iter(lambda: src.read(1048576), b""):
            h.update(block)
    return h.hexdigest()

def regular(p):
    return p.is_file() and not p.is_symlink()

def inventory(root):
    require(root.is_dir() and not root.is_symlink(), "Invalid package directory")
    result = {}
    for file in sorted(root.rglob("*")):
        require(not file.is_symlink() and (file.is_file() or file.is_dir()), "Unexpected link or special file")
        if file.is_file():
            result[file.relative_to(root).as_posix()] = digest(file)
    return result

def credentials():
    team = os.getenv("DAPRES_TEAM")
    profile = os.getenv("DAPRES_PROFILE")
    downloads = Path.home() / "Downloads"
    # Reuse the team and profile alias only. Receipts never cross versions.
    for folder, version in [("Dapres_39_075_2_Work", "0.7.5"), ("Dapres_39_075_Work", "0.7.5"),
                            ("Dapres_39_074_Work", "0.7.4"),
                            ("Dapres_39_Integrated_Mac", "0.7.3"), ("Dapres_39_Auto_Mac", "0.7.3")]:
        root = downloads / folder
        if version != "0.7.3":
            root = root / f"Dapres-Mac-{version}-Source/Native"
        root = root / ("release-" + version)
        a, t = root / "profile.txt", root / f"Frost-{version}/team.txt"
        if profile or not (regular(a) and regular(t)):
            continue
        if any(f.resolve() != f or f.stat().st_uid != os.getuid() or f.stat().st_size > 128 for f in (a,t)):
            continue
        old, code = a.read_text().strip(), t.read_text().strip()
        if (not team or team == code) and re.fullmatch("[A-Z0-9]{10}", code) and re.fullmatch(r"Dapres(?:-[0-9]+-[0-9]+)?", old):
            profile, team = old, code
    ids = {}
    for line in run("security", "find-identity", "-v").splitlines():
        m = re.search(r'([a-fA-F0-9]{40}) "(Developer ID (Application|Installer): .+ \(([A-Z0-9]{10})\))"', line)
        if m:
            key, identity, kind, code = m.groups()
            ids.setdefault(code, {}).setdefault(kind, set()).add((key.upper(), identity))
    teams = [code for code, values in ids.items() if (not team or team == code) and len(values) == 2]
    require(len(teams) == 1, "No unique Developer ID Application and Installer pair")
    team = teams[0]
    require(all(len(values) == 1 for values in ids[team].values()), "Multiple active signing identities for this team")
    app = next(iter(ids[team]["Application"]))
    installer = next(iter(ids[team]["Installer"]))[1]
    return team, app, installer, profile or "Dapres"

def notary(profile, action, *args, timeout=360):
    result = run("xcrun", "notarytool", action, *args, "--keychain-profile", profile,
                 "--output-format", "json", timeout=timeout)
    return json.loads(result)

def products(root, rack):
    identifiers = {"Studio Rack":"Dr80"}
    if not rack:
        names = ("Facet Alloy Matter Frost Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord "
                 "Crest Current Resonance Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference Inflection")
        identifiers = {name:f"Da{i:02}" for i,name in enumerate(names.split(),1)}
        identifiers.update(Frost="Fr04", Resonance="Rs17", Inflection="If29")
    paths = {root / (name + ext): name for name in identifiers for ext in (".component", ".vst3")}
    entries = set(root.iterdir())
    if entries == {root/"Components",root/"VST3"}:
        paths = {root / ("Components" if path.suffix==".component" else "VST3") / path.name: name
                 for path,name in paths.items()}
        entries = {path for folder in entries for path in folder.iterdir()}
    require(entries == set(paths), "A complete and matching AU and VST3 set is required")
    versions = set()
    shared = None
    for unit, name in paths.items():
        base = unit / "Contents"
        info = plistlib.loads((base / "Info.plist").read_bytes())
        binary = base / "MacOS" / name
        require(info["CFBundleExecutable"] == name and set((base / "MacOS").iterdir()) == {binary}
                and regular(binary) and os.access(binary,os.X_OK), "Unexpected plug-in executable")
        require(info["CFBundleIdentifier"] == "com.dapres-audio." + name.replace(" ","").lower(), "Plug-in identifier mismatch")
        versions.add((info["CFBundleShortVersionString"], info["CFBundleVersion"]))
        if unit.suffix == ".component":
            au, = info["AudioComponents"]
            effects = {"Frost","Scatter","Contact","Quartet","Press","Divide","Liquid","Strata","Polarity",
                       "Balance","Aperture","Logic","Junction","Impact"}
            require(au["subtype"] == identifiers[name] and au["type"] == ("aufx" if name in effects else "aumu")
                    and au["manufacturer"] == "Dapr", "Incorrect Audio Unit metadata")
        resources = base / "Resources"
        required = ["Notices/LICENSE", "studio/faces/README.txt"]
        required += ["core.js","studio/index.html","studio/rack-app.js"] if rack else ["studio/single.html","studio/single.js"]
        require(all(regular(resources / f) for f in required), "Missing instrument resources or notices")
        if rack:
            # Both formats must run the same engine and panel resources.
            # The VST3 bundle also carries its format-specific descriptor.
            files = inventory(resources)
            if unit.suffix == ".vst3":
                files.pop("moduleinfo.json", None)
            require(shared is None or shared == files, "Rack AU and VST3 resources differ")
            shared = files
        run("lipo", binary, "-verify_arch", "x86_64", "arm64")
        run("codesign","--verify","--strict","--all-architectures",unit)
    require(len(versions)==1, "Mixed builds in one package")
    version, build = versions.pop()
    require(re.fullmatch(r"\d+\.\d+\.\d+",version) and re.fullmatch(r"\d+(?:\.\d+)*",build), "Invalid version")
    return paths, version, build

def verify_signature(pkg, identity):
    report = run("pkgutil","--check-signature",pkg)
    require(identity in report and re.search(r"(?i)(?:^|\s)trusted timestamp(?:\s|:|$)",report),
            "Installer identity or timestamp mismatch")
    return report

def rack_audio(units):
    probe = Path.cwd() / "build/DapresProbe"
    patch = Path.cwd() / "test-29-active.json"
    require(regular(probe) and os.access(probe, os.X_OK) and regular(patch),
            "Missing rack playback host or fixture. Run kit/validate.sh first.")
    scene = json.loads(patch.read_text())
    require(scene["listen"] == "n29" and [n["key"] for n in scene["nodes"]]==[f"n{i}" for i in range(1,30)]
            and len({node["p"]["id"] for node in scene["nodes"]}) == 29
            and scene["edges"] == [{"id":f"w{i}","out":"0","to":"n29","input":"pitch","amount":.04,
                                    "from":f"n{i}"} for i in range(1,29)], "Invalid active rack fixture")
    reference = digest(probe), digest(patch)
    base = {k:v for k,v in os.environ.items() if not k.startswith("RACK_")}
    for unit in units:
        for rate in (44100,48000,96000):
            report = run(probe,unit,rate,env=base)
            lines = report.splitlines()
            complete = [line for line in lines if line.startswith(f"OK {unit.name} 0->2 rate={rate} block=127 ")]
            require(len(complete)==1 and " midi=ok release=ok mute=ok recall=ok " in complete[0]
                    and f"Short gates {unit.name} rate={rate} passed=7" in lines
                    and all(f"Rack controllers {unit.name} rate={rate} channel={ch} wheel=ok pedal=ok" in lines
                            for ch in (1,16)), "Missing rack audio result")
        for wide, rates in ((False,(44100,48000,96000)),(True,(48000,96000))):
            env = dict(base, RACK_COMPARE_PLAYBACK="1", RACK_HOST_CLOCK="1")
            if wide:
                env["RACK_RECALL_PATCH"] = str(patch)
            block = 1024 if wide else 127
            for rate in rates:
                report = run(probe,unit,rate,env=env)
                frames = ((2*rate+block-1)//block)*block
                rows = [s for s in report.splitlines() if s.startswith("Rack playback ")]
                timing = [s for s in report.splitlines() if s.startswith("Host timing ")]
                require(len(timing)==1 and re.fullmatch(
                        f"Host timing blocks={frames//block} arrived_late=0 finished_late=0 over_budget=0 "
                        "affected=0 affected_lead_below_1ms=0 different_on_late_entry=0 different_on_late_exit=0 different_on_time=0",
                        timing[0]), f"Timing failed for {unit.name} at {rate} Hz, {block} frames")
                require(len(rows)==1 and rows[0].startswith(f"Rack playback {unit.name} rate={rate} block={block} ")
                        and f" frames={frames} differences=0 silent=0 longest_gap=0 first=-1 " in rows[0],
                        "Missing or mismatched rack playback comparison")
                print("Playback matched", unit.suffix, rate, block, frames, flush=True)
        env = dict(base, RACK_COMPARE_PLAYBACK="1", RACK_LONG_STARTER="1", RACK_HOST_CLOCK="1")
        lines = run(probe,unit,48000,env=env).splitlines()
        rows = [s for s in lines if s.startswith("Rack playback ")]
        timing = [s for s in lines if s.startswith("Host timing ")]
        transport = [s for s in lines if s.startswith("Starter transport ")]
        require(len(rows)==1 and rows[0].startswith(f"Rack playback {unit.name} rate=48000 block=127 ")
                and " frames=576000 differences=0 silent=0 longest_gap=0 first=-1 " in rows[0]
                and transport == [f"Starter transport {unit.name} bpm=110 midi=off frames=576000 blocks=4536 "
                                  "last=55 active_seconds_after_warmup=9"],
                "Missing or incomplete rack transport comparison")
        require(len(timing)==1 and re.fullmatch(
                r"Host timing blocks=4536 arrived_late=0 finished_late=0 over_budget=0 "
                r"affected=0 affected_lead_below_1ms=0 different_on_late_entry=0 different_on_late_exit=0 different_on_time=0",
                timing[0]), "Missing or incomplete rack transport timing")
        print(transport[0], timing[0], flush=True)
    require((digest(probe),digest(patch)) == reference, "Rack test inputs changed")

def signed_rack(pkg, signature, expected=None, tested=None):
    # Inspect the extracted payload, including on a resumed submission.
    # A stapled copy can reuse this invocation's checks only for identical bytes.
    source = digest(pkg)
    team = re.search(r"Developer ID Installer:[^\n]* \(([A-Z0-9]{10})\)", signature)
    require(team, "Missing installer team")
    with tempfile.TemporaryDirectory() as temporary:
        expanded = Path(temporary) / "expanded"
        run("pkgutil","--expand-full",pkg,expanded,timeout=1200)
        root = expanded / "Payload"
        files = inventory(root)
        require(not (expanded / "Scripts").exists() and not (expanded / "Scripts").is_symlink()
                and set(root.iterdir())=={root/"Components",root/"VST3"}, "Unexpected rack installer layout")
        units, version, build = products(root,True)
        require((version,build)==expected if expected else pkg.name==f"Studio-Rack-{version}-macOS.pkg",
                "Rack package version mismatch")
        for unit in units:
            for arch in ("arm64","x86_64"):
                details = run("codesign","--display","--verbose=4","--architecture",arch,unit)
                require("TeamIdentifier="+team[1] in details.splitlines()
                        and "Identifier=com.dapres-audio.studiorack" in details.splitlines()
                        and re.search(r"(?m)^Authority=Developer ID Application: ",details)
                        and re.search(r"(?m)^Timestamp=.+",details) and re.search(r"flags=.*runtime",details),
                        "Signed rack identity mismatch")
        if tested is None:
            rack_audio(units)
        else:
            require(files==tested, "Stapled rack payload differs from playback test")
        require(inventory(root)==files and digest(pkg)==source, "Signed rack changed during verification")
        print("Signed rack payload verified", version, build, source, flush=True)
        return files

def build_package(pkg, paths, version, app, installer, team, directory):
    root = directory / "payload"
    components = []
    probe = Path.cwd() / "build/DapresProbe"
    for unit, name in paths.items():
        relative = ("Components/" if unit.suffix == ".component" else "VST3/") + unit.name
        out = root / relative
        shutil.copytree(unit, out)
        for p in (out, *out.rglob("*")):
            p.chmod(0o755 if p.is_dir() or p.parent == out/"Contents/MacOS" else 0o644)
        run("codesign","--force","--sign",app[0],"--options","runtime","--timestamp",out)
        for arch in ("arm64", "x86_64"):
            details = run("codesign","--display","--verbose=4","--architecture",arch,out)
            identifier = "com.dapres-audio." + name.replace(" ","").lower()
            require(all(line in details.splitlines() for line in ("TeamIdentifier="+team,"Authority="+app[1],"Identifier="+identifier))
                    and re.search(r"(?m)^Timestamp=.+",details) and re.search(r"flags=.*runtime",details), "Invalid bundle signature")
        if name!="Studio Rack" and regular(probe) and os.access(probe, os.X_OK):
            run(probe,out,48000)
        run("codesign","--verify","--deep","--strict","--all-architectures",out)
        components.append(dict(RootRelativeBundlePath=relative,BundleIsRelocatable=False,BundleIsVersionChecked=True,
                               BundleHasStrictIdentifier=True,BundleOverwriteAction="upgrade"))
    meta = directory / "components.plist"
    meta.write_bytes(plistlib.dumps(components))
    identifier = "com.dapres-audio." + ("studio-rack" if len(paths)==2 else "studio-hardware") + ".pkg"
    built = directory / pkg.name
    run("pkgbuild","--root",root,"--component-plist",meta,"--ownership","recommended",
        "--install-location","/Library/Audio/Plug-Ins","--identifier",identifier,"--version",version,
        "--timestamp","--sign",installer,built,timeout=1200)
    verify_signature(built, installer)
    expanded = directory / "expanded"
    run("pkgutil","--expand-full",built,expanded,timeout=1200)
    require(inventory(root) == inventory(expanded / "Payload") and not (expanded / "Scripts").exists(), "Installer content mismatch")
    return built

def write_record(path, value):
    with tempfile.NamedTemporaryFile(dir=path.parent, mode="w", delete=False) as tmp:
        json.dump(value, tmp)
        tmp.flush()
        os.fsync(tmp.fileno())
    os.replace(tmp.name,path)

def submit(pkg, profile, receipt, state):
    sha = state["signed"]
    require(digest(pkg)==sha, "Signed candidate changed")
    request = state.get("id")
    if not request:
        jobs = notary(profile, "history")["history"]
        require(isinstance(jobs,list) and all(isinstance(item,dict) and item.get("name") for item in jobs),
                "Unable to check notarization history")
        matches = [item for item in jobs if item.get("name") == pkg.name]
        if matches:
            require(len(matches)==1 and state.get("reserved"), "Previous submission exists. Preserve its original receipt.")
            request = matches[0]["id"]
        else:
            require(not state.get("reserved"), "Submission outcome unknown. Retry this command later to recover its ID.")
            state["reserved"]=True
            write_record(receipt,state)
            request = notary(profile,"submit",pkg,"--no-progress","--no-wait",timeout=1800)["id"]
        require(re.fullmatch(r"[a-fA-F0-9-]{36}",request), "Invalid submission identifier")
        state["id"]=request
        write_record(receipt,state)
    while True:
        info = notary(profile, "info", request)
        require(info["id"].lower()==request.lower(), "Submission identifier changed")
        if info["status"] != "In Progress":
            break
        print("Awaiting notarization", flush=True)
        try:
            notary(profile, "wait", request, "--timeout","10m", timeout=650)
        except Failure:
            # A timed-out wait must not create another upload.
            time.sleep(10)
    require(info["status"] == "Accepted", "Submission has not been accepted")
    log = json.loads(run("xcrun","notarytool","log",request,"--keychain-profile",profile))
    require(log["sha256"].lower()==sha and digest(pkg)==sha, "Notarization digest mismatch")

def assess(pkg):
    run("xcrun","stapler","validate",pkg)
    require("Notarized Developer ID" in run("spctl","--assess","--type","install","--verbose=4",pkg),
            "Gatekeeper did not confirm a notarized installer")

def release(mode, scope):
    rack = scope == "rack"
    name = "Studio-Rack" if rack else "Studio-Hardware"
    dst = Path.cwd() / "Release"
    if mode == "verify":
        packages = sorted(dst.glob(name+"-*-macOS.pkg"))
        require(packages and not dst.is_symlink(), "No release found")
        for final in packages:
            checksum = dst / (final.name + ".sha256")
            require(regular(final) and regular(checksum) and checksum.read_text()==digest(final)+"  "+final.name+"\n",
                    "Final package or checksum mismatch")
            signature = verify_signature(final,"Developer ID Installer:")
            assess(final)
            if rack:
                signed_rack(final, signature)
            print("Verified", final.name, digest(final))
        return
    sources = Path.cwd() / "Packages" / name
    inputs = inventory(sources)
    units, version, build = products(sources, rack)
    filename = f"{name}-{version}-macOS.pkg"
    final = dst / filename
    checksum = dst / (filename + ".sha256")
    work = Path.home() / "Library/Application Support/Dapres/Signing" / name / (version+"-"+build)
    team, app, installer, profile = credentials()
    require(not work.is_symlink() and not dst.is_symlink(), "Invalid staging directory")
    work.mkdir(mode=0o700, parents=True, exist_ok=True)
    dst.mkdir(parents=True, exist_ok=True)
    statefile = work / "receipt.json"
    pkg = work / f"{name}-{version}-{build}-macOS.pkg"
    with (work / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        data = {"team":team, "input":hashlib.sha256(json.dumps(inputs,sort_keys=True).encode()).hexdigest()}
        if statefile.exists():
            require(regular(statefile), "Invalid existing receipt")
            state=json.loads(statefile.read_text())
            require(all(state[k]==v for k,v in data.items()), "Input changed. Preserve the original receipt and increment the build.")
        else:
            require(not (final.exists() or checksum.exists() or pkg.exists()), "A package already exists without a receipt")
            state=data
            write_record(statefile,state)
        if not pkg.exists() and not state.get("reserved") and not state.get("id"):
            state.pop("signed",None)
        if "signed" not in state:
            require(not pkg.exists(), "Candidate already exists without its digest")
            with tempfile.TemporaryDirectory(dir=work) as tmp:
                old = os.umask(0o022)
                try:
                    built = build_package(pkg, units, version, app, installer, team, Path(tmp))
                finally:
                    os.umask(old)
                require(inputs==inventory(sources), "Build changed during signing")
                state["signed"]=digest(built)
                write_record(statefile,state)
                os.link(built, pkg)
        require(regular(pkg), "Submitted candidate missing")
        signature = verify_signature(pkg,installer)
        require(digest(pkg)==state["signed"], "Candidate digest changed")
        tested = signed_rack(pkg, signature, (version,build)) if rack else None
        if "final" not in state:
            submit(pkg,profile,statefile,state)
            with tempfile.TemporaryDirectory(dir=work) as tmp:
                signed = Path(tmp) / filename
                shutil.copyfile(pkg,signed)
                run("xcrun","stapler","staple",signed)
                verify_signature(signed,installer)
                assess(signed)
                state["final"]=digest(signed)
                os.replace(signed, work / "stapled.pkg")
                write_record(statefile,state)
        saved = work / "stapled.pkg"
        require(regular(saved) and digest(saved)==state["final"], "Invalid stapled installer")
        if rack:
            signed_rack(saved, verify_signature(saved,installer), (version,build), tested)
        if not final.exists():
            with tempfile.TemporaryDirectory(dir=dst) as tmp:
                target = Path(tmp) / filename
                shutil.copyfile(saved,target)
                target.chmod(0o644)
                os.link(target,final)
        require(regular(final) and digest(final)==state["final"], "Output already contains a different installer")
        verify_signature(final,installer)
        assess(final)
        value = state["final"]+"  "+filename+"\n"
        if not checksum.exists():
            with tempfile.TemporaryDirectory(dir=dst) as tmp:
                target = Path(tmp) / checksum.name
                target.write_text(value)
                target.chmod(0o644)
                os.link(target,checksum)
        require(regular(checksum) and checksum.read_text()==value, "Output checksum mismatch")
        print("Verified",filename,state["final"])

def main():
    require(sys.platform=="darwin" and os.getuid()!=0, "Requires a macOS login with access to the signing Keychain")
    os.environ["PATH"]="/usr/bin:/bin:/usr/sbin:/sbin"
    if not os.getenv("DEVELOPER_DIR") and Path("/Applications/Xcode.app/Contents/Developer").is_dir():
        os.environ["DEVELOPER_DIR"]="/Applications/Xcode.app/Contents/Developer"
    args=sys.argv[1:]
    if args==["check"]:
        run("xcrun","--find","stapler")
        run("xcrun","--find","notarytool")
        profile=credentials()[3]
        require(isinstance(notary(profile,"history")["history"],list),"Unable to check notarization history")
        print("Signing pair and notarization profile available")
        return
    require(len(args)==2 and args[0] in ("release","verify") and args[1] in ("rack","singles"),
            "Expected check, release rack|singles, or verify rack|singles")
    release(*args)

try:
    main()
except Failure as e:
    sys.exit(str(e))
except (OSError, KeyError, ValueError, TypeError, plistlib.InvalidFileException) as e:
    sys.exit("Release interrupted. Preserve existing receipts. "+type(e).__name__)
PY
