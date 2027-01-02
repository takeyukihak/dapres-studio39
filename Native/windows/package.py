"""Build the Windows release from the 29 tested x64 VST3 bundles."""
import csv
import hashlib
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NATIVE = ROOT / "Native"
BUILD = ROOT / "build"
REPORT = ROOT / "checks-windows" / "report.tsv"
OUTPUT = ROOT / "out"
NAME = "Dapres-Windows-0.7.5-VST3.zip"
SOURCE = "https://github.com/takeyukihak/dapres-studio39/tree/windows-0.7.5.1"
sys.dont_write_bytecode = True
sys.path.insert(0, str(NATIVE / "verify"))
import verify_windows as verify

PRODUCTS = verify.INSTRUMENTS + verify.EFFECTS
README = rf"""D’APRÈS    Studio 39 for Windows    0.7.5
15 instruments and 14 effects    VST3    Windows x64

Installation
Use a 64-bit Windows VST3 host. Close the host and extract this entire ZIP.
Copy the Dapres folder, or just the individual .vst3 folders you want,
to the system VST3 directory, normally
C:\Program Files\Common Files\VST3\

Keep each .vst3 folder intact, including Contents and Resources.
Windows may request administrator permission to copy into Program Files.
Reopen your host and rescan the VST3 folders. Look for D’APRÈS.
These plug-ins are unsigned. Check the ZIP against the published SHA-256
before installing. If Windows or your host blocks a plug-in, leave the
security settings enabled.

First sound
Load Resonance on an instrument track. Select Slack and repeat a note as
you raise Structure. Listen for the point where the rattle drops away.
For Frost, insert the effect on a stereo track. Play audio through it
before engaging Freeze.

Opening older sessions
Keep a backup and render affected tracks with their previous plug-ins
before migrating. Frost 0.7.4 replaced 28 Orchestra and 16 Electric voices
in the Overcast factory banks. The 0.7.5 banks match 0.7.4. Automatic
defaults, keyboard handling and host tempo can affect playback in 0.7.5.
Check recalled settings and automation by ear before saving changes.

Removal
Close your host. Remove the installed .vst3 folders you no longer need
from the VST3 directory, then rescan. Keep copies for older projects.

Verification
report.tsv lists the JUCE host checks for each bundled x64 binary at
44.1, 48 and 96 kHz with 127 samples per block. The checks cover loading,
audio buses, MIDI input support, signal output, effect processing and
recall of the Output parameter. They run offline. Individual DAWs,
graphics, audio devices and real-time performance may differ.

Credits and source
Takeyuki Hakozaki developed D’APRÈS independently, drawing on 28 designs
by Émilie Gillet for Mutable Instruments. Inflection is an original
instrument using the Rings engine. Ears also credits Tom Whitwell.
No affiliation or endorsement is implied.

Original D’APRÈS code without a separate licence is licensed under the
GNU Affero General Public License, version 3 only (AGPL-3.0-only).
Individual licences, copyright notices and attribution remain in force.
See LICENSE, Credits.txt, Notices.txt and the Notices folder.
This software is provided without warranty to the extent permitted by law.

Source and Windows build scripts
{SOURCE}

Project
https://dapres-audio.com/

Bug reports
https://dapres-audio.com/report/
"""


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for data in iter(lambda: f.read(1024 * 1024), b""):
            h.update(data)
    return h.hexdigest()


def write(path, text):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_bytes(text.replace("\r\n", "\n").replace("\n", "\r\n").encode("utf-8"))


def notice(src, dest):
    # Update only the distribution headings and source references. Preserve
    # the original component terms and the history of the upstream Mac port.
    text = src.read_text(encoding="utf-8")
    text = text.replace("Studio 39 for Mac  •  0.7.5  •  Build 75.2", "Studio 39 for Windows  •  0.7.5  •  x64")
    text = text.replace("AUv2 and VST3  /  29", "VST3  /  29")
    text = text.replace("Studio 39 for Mac / 0.7.5 / Build 75.2", "Studio 39 for Windows / 0.7.5 / x64")
    text = text.replace("Studio 39 for Mac / Additional", "Studio 39 for Windows / Additional")
    text = text.replace("The corresponding source package for this version is named", "The corresponding source is available at")
    text = text.replace("Dapres-Mac-0.7.5-Source.zip", SOURCE)
    text = text.replace("The root source manifest covers the original and generated files.",
                        "The Mac manifests describe the base release before the Windows changes.")
    text = text.replace("For a normal local build, follow the root `README.txt` and run `/bin/bash BuildMac.sh` from `Native/`.",
                        "For the Windows build, run `Native/windows/build.cmd` from the source root.")
    write(dest, text)


def prepare_notices(stage):
    write(stage / "README.txt", README)
    shutil.copyfile(ROOT / "LICENSE", stage / "LICENSE")
    for name in ["Credits.txt", "Notices.txt"]:
        notice(ROOT / name, stage / name)
    shutil.copytree(ROOT / "Notices", stage / "Notices")
    docs = stage / "Notices" / "Native"
    docs.mkdir(exist_ok=True)
    notice(NATIVE / "THIRD_PARTY.md", docs / "THIRD_PARTY.md")
    for path in (NATIVE / "licenses").iterdir():
        if path.is_file() and path.suffix in (".md", ".txt"):
            notice(path, docs / path.name)
    for name in ("AGPL-3.0.txt", "GPL-3.txt", "VST3.txt", "QuickJS.txt", "Studio.txt", "ComponentNotices.txt",
                 "Apache-2.0.txt", "JUCE.md", "Mutable.txt", "stmlib.txt", "PROVENANCE.md"):
        if not (docs / name).stat().st_size:
            raise ValueError(f"empty notice {name}")
    return docs


def stage_plugins(stage, docs):
    candidates = [p for p in BUILD.rglob("*.vst3") if p.is_dir()]
    for name in PRODUCTS:
        bundle = verify.unique((p for p in candidates if p.name == name + ".vst3"), name)
        target = stage / "Dapres" / bundle.name
        binary = Path("Contents") / "x86_64-win" / bundle.name
        metadata = Path("Contents") / "Resources" / "moduleinfo.json"
        for rel in [binary, metadata]:
            if rel == metadata and not (bundle / rel).exists():
                continue
            (target / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(bundle / rel, target / rel)
        local = target / "Contents" / "Resources" / "Notices"
        shutil.copytree(docs, local)
        for filename in ("Credits.txt", "Notices.txt"):
            shutil.copyfile(stage / filename, local / filename)


def check(stage):
    REPORT.parent.mkdir(exist_ok=True)
    subprocess.run([sys.executable, str(NATIVE / "verify" / "verify_windows.py"), "--build", str(BUILD),
                    "--plugins", str(stage / "Dapres"), "--report", str(REPORT)], check=True)
    with REPORT.open(encoding="utf-8", newline="") as report:
        rows = list(csv.DictReader(report, delimiter="\t"))
    expected = {(name, hz) for name in PRODUCTS for hz in verify.RATES}
    if len(rows) != 87 or {(r["product"], int(r["rate"])) for r in rows} != expected:
        raise ValueError("incomplete verification report")
    hashes = {}
    for name in PRODUCTS:
        plugin = name + ".vst3"
        hashes[name] = digest(stage / "Dapres" / plugin / "Contents" / "x86_64-win" / plugin)
    for r in rows:
        if (r["status"] != "PASS" or r["dll_sha256"] != hashes[r["product"]]
                or r["recall"] != "ok" or r["block"] != "127"):
            raise ValueError(f"verification mismatch for {r['product']}")
    shutil.copyfile(REPORT, stage / "report.tsv")


def archive(stage, output):
    fragments = {str(ROOT), ROOT.as_posix(), str(BUILD), BUILD.as_posix()}
    paths = [s.lower().encode(enc) for s in fragments for enc in ("utf-8", "utf-16le")]
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=5) as z:
        for file in sorted(stage.rglob("*")):
            if not file.is_file():
                continue
            rel = file.relative_to(stage).as_posix()
            if file.is_symlink() or file.suffix.lower() in (".exe", ".pdb", ".obj", ".lib", ".exp", ".ilk"):
                raise ValueError(f"unexpected file {rel}")
            data = file.read_bytes()
            lower = data.lower()
            if any(token in lower for token in paths):
                raise ValueError(f"absolute build path in {rel}")
            z.writestr(rel, data)
    with zipfile.ZipFile(output) as z:
        if z.testzip() is not None:
            raise ValueError("ZIP integrity check failed")
        if len([p for p in z.namelist() if p.endswith(".vst3")]) != 29:
            raise ValueError("incorrect plug-in count")


def main():
    with tempfile.TemporaryDirectory(prefix="win-", dir=ROOT) as tmp:
        stage = Path(tmp) / "stage"
        docs = prepare_notices(stage)
        stage_plugins(stage, docs)
        check(stage)
        package = Path(tmp) / NAME
        archive(stage, package)
        checksum = digest(package) + "  " + NAME + "\n"
        sidecar = Path(tmp) / (NAME + ".sha256")
        sidecar.write_bytes(checksum.encode("ascii"))
        OUTPUT.mkdir(exist_ok=True)
        package.replace(OUTPUT / package.name)
        sidecar.replace(OUTPUT / sidecar.name)
        print(checksum, end="")


if __name__ == "__main__":
    main()
