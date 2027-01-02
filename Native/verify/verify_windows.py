"""Run an isolated JUCE load, audio and state test for every Windows x64 VST3."""
import argparse
import csv
import hashlib
import math
import re
import struct
import subprocess
import sys
from pathlib import Path

INSTRUMENTS = "Facet Alloy Matter Duet Relief Fork Pixel Fold Accord Crest Current Resonance Map Reference Inflection".split()
EFFECTS = "Frost Scatter Contact Quartet Press Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact".split()
RATES = (44100, 48000, 96000)
LINE = re.compile(r"OK (\w+)\.vst3 ([02])->2 rate=(\d+) block=127 peak=(\S+) recall=ok stateBytes=(\d+)")


def identify(path, is_dll):
    with path.open("rb") as f:
        if f.read(2) != b"MZ":
            raise ValueError("missing DOS header")
        f.seek(60)
        offset, = struct.unpack("<I", f.read(4))
        f.seek(offset)
        signature, machine, _, _, _, _, _, flags, magic = struct.unpack("<4sHHIIIHHH", f.read(26))
        if (signature, machine, magic) != (b"PE\0\0", 0x8664, 0x20B) or bool(flags & 0x2000) != is_dll:
            raise ValueError("expected Windows x64 PE32+ " + ("DLL" if is_dll else "EXE"))
        f.seek(0)
        digest = hashlib.sha256()
        for data in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(data)
        return digest.hexdigest()


def unique(paths, label):
    paths = list(paths)
    if len(paths) != 1:
        raise ValueError(f"expected one {label}, found {len(paths)}")
    return paths[0]


def run(host, bundle, name, inputs, hz):
    p = subprocess.run([str(host), str(bundle), str(hz)], capture_output=True,
                       text=True, errors="replace", timeout=90)
    lines = [line.strip() for line in p.stdout.splitlines() if line.startswith("OK ")]
    if p.returncode != 0 or len(lines) != 1:
        raise RuntimeError(f"host exit {p.returncode} (0x{p.returncode & 0xFFFFFFFF:08X}) "
                           + (p.stderr or p.stdout).strip()[-600:])
    match = LINE.fullmatch(lines[0])
    if not match or match.groups()[:3] != (name, str(inputs), str(hz)):
        raise RuntimeError(f"unexpected report {lines[0]}")
    peak, size = match.groups()[3:]
    if not math.isfinite(float(peak)) or float(peak) <= 0 or int(size) <= 0:
        raise RuntimeError(f"invalid signal or empty state {lines[0]}")
    return peak, size


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", required=True, type=Path, help="build tree containing DapresProbe.exe")
    parser.add_argument("--plugins", type=Path, help="optional staged bundle tree, defaults to build tree")
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args()
    build = args.build.resolve()
    root = (args.plugins or build).resolve()
    host = unique(build.rglob("DapresProbe.exe"), "host")
    print("DapresProbe.exe SHA-256", identify(host, False), flush=True)
    products = INSTRUMENTS + EFFECTS
    folders = [p for p in root.rglob("*.vst3") if p.is_dir()]
    args.report.parent.mkdir(exist_ok=True, parents=True)
    passed = 0
    with args.report.open("w", encoding="utf-8", newline="") as out:
        w = csv.writer(out, delimiter="\t", lineterminator="\n")
        w.writerow("product rate block in_buses out_buses inputs outputs peak state_bytes recall dll_sha256 status detail".split())
        for name in products:
            inputs = 0 if name in INSTRUMENTS else 2
            digest = ""
            try:
                bundle = unique((p for p in folders if p.name == name + ".vst3"), name)
                dll = unique((p for p in bundle.rglob("*.vst3") if p.is_file()), name + " binary")
                if dll != bundle / "Contents" / "x86_64-win" / bundle.name:
                    raise ValueError("invalid VST3 binary path")
                digest = identify(dll, True)
                error = ""
            except (OSError, ValueError, struct.error) as e:
                error = str(e)
            for hz in RATES:
                try:
                    if error:
                        raise ValueError(error)
                    peak, size = run(host, bundle, name, inputs, hz)
                except (OSError, RuntimeError, ValueError, subprocess.TimeoutExpired) as e:
                    detail = " ".join(str(e).split())
                    print(f"FAIL {name} {hz} {detail}", flush=True)
                    w.writerow([name, hz, 127, "", "", "", "", "", "", "", digest, "FAIL", detail])
                else:
                    passed += 1
                    print(f"OK {name} {hz} {inputs}->2 peak={peak} recall=ok stateBytes={size}", flush=True)
                    w.writerow([name, hz, 127, int(inputs != 0), 1, inputs, 2, peak, size, "ok", digest, "PASS", ""])
                out.flush()
    print(f"Windows x64 VST3 {passed}/87 passed", flush=True)
    return 0 if passed == 87 else 1


if __name__ == "__main__":
    sys.exit(main())
