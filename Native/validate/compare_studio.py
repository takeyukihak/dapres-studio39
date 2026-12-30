"""Compare a Studio ZIP to the original in this kit, without extracting or executing it.
Reports changed source bytes. This cannot determine if a host was regenerated, or if
a change is audible. Pass a Studio ZIP and optionally --base another Studio ZIP.
The output contains relative archive paths only. No Mac build depends on Python.
"""
import argparse
from hashlib import sha256
from pathlib import Path, PurePosixPath
import json, re, zipfile

def inventory(path):
    files = {}
    total = 0
    root = None
    with zipfile.ZipFile(path) as z:
        for item in z.infolist():
            p = PurePosixPath(item.filename)
            if item.is_dir() or '__MACOSX' in p.parts or p.name == '.DS_Store':
                continue
            if p.is_absolute() or '..' in p.parts or len(p.parts) < 2 or not re.fullmatch(r'Studio\d+',p.parts[0]):
                raise ValueError('Expected a StudioNN source archive')
            if root is None:
                root = p.parts[0]
            key = '/'.join(p.parts[1:])
            total += item.file_size
            if root != p.parts[0] or key in files or total > 2**30:
                raise ValueError('Unexpected roots, duplicate paths or oversize archive')
            digest = sha256()
            with z.open(item) as stream:
                for block in iter(lambda:stream.read(2**18), b''):
                    digest.update(block)
            files[key] = digest.hexdigest()
    if not files or 'studio/engine.js' not in files:
        raise ValueError('Studio engine missing')
    return root, files

def compare(base, new, vendored):
    a, src = inventory(base)
    b, dst = inventory(new)
    added = sorted(dst.keys() - src.keys())
    removed = sorted(src.keys() - dst.keys())
    changed = sorted(k for k in src.keys() & dst.keys() if src[k] != dst[k])
    delta = sorted(added + removed + changed)
    return dict(baseline=a, candidate=b, unchanged=len(dst)-len(added)-len(changed),
                added=added, removed=removed, changed=changed,
                host_source_paths=[k for k in delta if k.startswith("studio/") and k[7:] in vendored],
                wasm_paths=[k for k in delta if k.lower().endswith('.wasm')])

if __name__ == '__main__':
    here = Path(__file__).resolve().parents[1]
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('candidate',type=Path)
    cli.add_argument('--base',type=Path,required=True,help="Path to the separately downloaded Studio39.zip")
    args = cli.parse_args()
    host = here/'host/studio'
    print(json.dumps(compare(args.base,args.candidate,
                     {p.relative_to(host).as_posix() for p in host.rglob('*') if p.is_file()}),
                     indent=2,ensure_ascii=False))
