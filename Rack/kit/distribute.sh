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

def run(*args, timeout=360):
    # Tool output may include account names, identities, profiles or history.
    cmd = list(map(str, args))
    try:
        result = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout)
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
        if regular(probe) and os.access(probe, os.X_OK):
            for rate in (44100,48000,96000) if name=="Studio Rack" else (48000,):
                run(probe,out,rate)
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
            verify_signature(final,"Developer ID Installer:")
            assess(final)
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
        verify_signature(pkg,installer)
        require(digest(pkg)==state["signed"], "Candidate digest changed")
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
