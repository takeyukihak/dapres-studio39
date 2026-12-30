#!/usr/bin/env python3
"""Mock BuildMac.sh orchestration only. Does not call Apple utilities or CMake."""
from pathlib import Path
import os, subprocess, tempfile, hashlib
SRC = Path(__file__).resolve().parents[2] / 'BuildMac.sh'
products = ['Resonance', 'Frost', 'Inflection', 'Facet', 'Alloy', 'Matter', 'Scatter', 'Contact', 'Duet', 'Relief', 'Fork', 'Pixel', 'Fold', 'Quartet', 'Press', 'Accord', 'Crest', 'Current', 'Map', 'Divide', 'Liquid', 'Strata', 'Polarity', 'Balance', 'Aperture', 'Logic', 'Junction', 'Impact', 'Reference']
with tempfile.TemporaryDirectory(prefix='dpr-builder-') as td:
    d=Path(td).resolve()
    root=d/'A & B Instruments'
    root.mkdir()
    repo=root/'BuildMac.sh'
    # Replace the platform gate and CMake locator in the test copy only.
    s=SRC.read_text().replace('$(/usr/bin/uname -s)','Darwin').replace('[[ $EUID != 0 ]]','true')
    start=s.index('  for candidate in ')
    end=s.index('; do',start)
    s=s[:start]+'  for candidate in "$FAKE/cmake"'+s[end:]
    s=s.replace('export PATH=/usr/bin:/bin:/usr/sbin:/sbin','export PATH="$FAKE:/usr/bin:/bin"')
    repo.write_text(s)
    def new(p,body):
        p.parent.mkdir(exist_ok=True,parents=True)
        p.write_text('#!/bin/bash\nset -eu\n'+body+'\n')
        p.chmod(0o755)
    (root/'mac').mkdir()
    # Exact official digest is checked in source. Only this disposable copy
    # accepts a synthetic tarball. Network, Gatekeeper and tar are all mocks.
    cm_source=(SRC.parent/'mac/cmake.sh').read_text()
    real_hash='55d0cc30ab949dfa074a84cce5b90b45554ed035e032cd6470bc8dae09e86778'
    assert cm_source.count(real_hash)==1
    fake_hash=hashlib.sha256(b'local-fixture').hexdigest()
    (root/'mac/cmake.sh').write_text(cm_source.replace(real_hash,fake_hash))
    new(d/'curl',r'''
[[ "$1" == -q && "$*" == *'--proto =https --proto-redir =https'* ]]
while [[ "$1" != --output ]]; do shift; done
[[ "$3" == 'https://github.com/Kitware/CMake/releases/download/v4.5.2/cmake-4.5.2-macos-universal.tar.gz' ]]
echo curl >>"$FAKE/actions"
if [[ "$FAKE_CASE" == download_tamper ]]; then printf altered >"$2"; else printf local-fixture >"$2"; fi
''')
    new(d/'tar',r'''
[[ "$1" == -xzf && "$3" == -C && "$2" == "$4/"* ]]
echo unpack >>"$FAKE/actions"
app="$4/cmake-4.5.2-macos-universal/CMake.app"
mkdir -p "$app/Contents/bin"
cp "$FAKE/cmake" "$app/Contents/bin/cmake"
''')
    new(d/'codesign',r'''
echo codesign >>"$FAKE/actions"
[[ "$FAKE_CASE" != download_bad_signature ]]
if [[ "$1" == --display ]]; then
    if [[ "$FAKE_CASE" == download_wrong_signer ]]; then echo 'TeamIdentifier=OTHER12345'; else echo 'TeamIdentifier=W38PE5Y733'; fi
    echo 'Authority=Developer ID Application: Kitware Inc. (W38PE5Y733)'
else
    [[ "$1" == --verify && "$*" == *'--strict'* && "$*" == *'--all-architectures'* ]]
fi
''')
    new(d/'spctl',r'''
echo gatekeeper >>"$FAKE/actions"
[[ "$1" == --assess && "$2" == --type && "$3" == execute && "$FAKE_CASE" != download_rejected ]]
''')

    new(d/'xcode-select','[[ "$FAKE_CASE" != notools ]]')
    new(d/'xcrun','[[ "$1" == --sdk || "$1" == --find ]]')
    new(d/'cmake',r'''
case "$1" in
  --version)
     if [[ "$0" == */.dapres-cmake-* ]]; then echo "cmake version 4.5.2"
     elif [[ "$FAKE_CASE" == too_old || "$FAKE_CASE" == download* ]]; then echo "cmake version 3.21.1"
     else echo "cmake version 3.22.0"; fi ;;
  -S)
     [[ "$2" == "$HOME" && "$4" == "$HOME/build-mac" && "$*" == *'arm64;x86_64'* ]]
     printf 'CMAKE_HOME_DIRECTORY:INTERNAL=%s\n' "$HOME" >"$4/CMakeCache.txt"
     [[ "$*" == *'-DDAPRES_CLASSIC=OFF'* && "$*" == *'-DDAPRES_UI_TESTS=ON'* ]]
     echo 'DAPRES_CLASSIC:BOOL=OFF' >>"$4/CMakeCache.txt"
     echo configure >>"$FAKE/actions" ;;
  --build)
     [[ "$FAKE_CASE" != broken ]]
     for p in Resonance Frost Inflection Facet Alloy Matter Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord Crest Current Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference; do
       [[ "$*" == *DapresAll* ]]
       base="$2/${p}_artefacts/Release"
       mkdir -p "$base/AU/$p.component" "$base/VST3/$p.vst3"
     done
     [[ "$*" == *DapresAll* ]]
     printf '%s\n' '#!/bin/bash' '[[ "$FAKE_CASE" != badDSP ]]' > "$2/EngineTests"
     chmod +x "$2/EngineTests"
     cp "$2/EngineTests" "$2/ClassicTests"
     cp "$2/EngineTests" "$2/StudioTests"
     cp "$2/EngineTests" "$2/StudioWrapperTests"
     cp "$2/EngineTests" "$2/InputTests"
     for ui in Frost Resonance Inflection; do cp "$2/EngineTests" "$2/${ui}_EditorTests"; done
     printf '%s\n' '#!/bin/bash' '[[ -d "$1" ]] || exit 2' 'echo "probe ${1##*/} $2" >>"$FAKE/actions"' '[[ "$FAKE_CASE" != badProbe || "$1" != *Frost.component ]]' > "$2/DapresProbe"
     chmod +x "$2/DapresProbe"
     echo compiled >>"$FAKE/actions" ;;
  *) exit 9 ;;
esac
''')
    for p in ('native/Engine.cpp','native/Processor.cpp','native/Editor.cpp','third_party/JUCE-8.0.12.tar.gz','third_party/mi/rings/dsp/part.cc','third_party/mi/clouds/dsp/granular_processor.cc','third_party/mi/stmlib/dsp/units.cc'):
        f=root/p; f.parent.mkdir(exist_ok=True,parents=True); f.write_text('test')
    (root/'CMakeLists.txt').write_text('project(DapresNative VERSION 0.1.0 LANGUAGES C CXX)\n')
    new(root/'validate/validate.sh',r'''
[[ -d "$1" && -d "$2" && "$3" == --arch && "$4" == universal ]]
echo "validate $1" >> "$FAKE/actions"
[[ "$FAKE_CASE" != badcheck || "$1" != *Inflection* ]]
''')
    new(root/'mac/package.sh',r'''
[[ "$1" == check || "$1" == build ]]
[[ "$2" == --au && -d "$3" && "$4" == --vst3 && -d "$5" && "$6" == --team && "$7" == 123456ABCD ]]
[[ "$8" == --id && "$9" == com.dapres-audio.pkg.* && "${10}" == --version && "${11}" == 0.1.0 ]]
[[ "${12}" == --out ]]
echo "$1 $9" >> "$FAKE/actions"
if [[ "$1" == build ]]; then mkdir -p "${13}"; touch "${13}/signed.pkg"; fi
''')
    n=0
    def run(args=None, ok=True,mode='normal'):
        global n
        n+=1
        (d/'actions').write_text('')
        p=subprocess.run(['/bin/bash',str(repo),*(args or [])],cwd=d,env=dict(HOME=str(root),FAKE=str(d),FAKE_CASE=mode,PATH='/usr/bin:/bin'),text=True,capture_output=True)
        if (p.returncode==0)!=ok: raise Exception((mode,args,p.stdout,p.stderr))
        print('PASS', mode, args or [], 'OK' if ok else 'blocked')
        return (d/'actions').read_text().splitlines()
    pkg=['package','--team','123456ABCD']
    run(pkg,False)
    run(['package','--team','BAD'],False)
    run(ok=False,mode='too_old')
    run(ok=False,mode='notools')
    run(ok=False,mode='broken')
    run(ok=False,mode='badcheck')
    run(ok=False,mode='badDSP')
    failed=run(ok=False,mode='badProbe')
    assert failed[-1]=='probe Frost.component 44100'
    entries=run()
    assert len(entries)==205 and all(e.startswith('validate ') for e in entries[2:31])
    assert entries[31:]==['probe '+p+suffix+' '+hz for p in products for suffix in ('.component','.vst3') for hz in ('44100','48000','96000')]
    assert not (root/'dist-mac').exists()
    assert not any(e.startswith('build ') for e in run(pkg,False,mode='badcheck'))
    entries=run(pkg)
    assert [e for e in entries if e.startswith('build ')]==['build com.dapres-audio.pkg.'+p.lower() for p in products]
    for p in products: assert (root/'dist-mac'/(p+'-0.1.0')/'signed.pkg').exists()
    run(pkg,False)
    run(pkg+['--out','new folder'])
    assert (d/'new folder/Resonance-0.1.0/signed.pkg').exists()
    def download(mode,ok,answer='y'):
        (d/'actions').write_text('')
        master,slave=os.openpty()
        try:
            os.write(master,(answer+'\n').encode())
            proc=subprocess.Popen(['/bin/bash',str(repo)],cwd=d,env=dict(HOME=str(root),FAKE=str(d),FAKE_CASE=mode,PATH='/usr/bin:/bin',DAPRES_PREPARE_CMAKE='1'),stdin=slave,stdout=slave,stderr=subprocess.STDOUT)
            os.close(slave)
            data=bytearray()
            while True:
                try: chunk=os.read(master,8192)
                except OSError: break
                if not chunk: break
                data.extend(chunk)
            assert (proc.wait(timeout=20)==0)==ok,(mode,data[-600:])
        finally: os.close(master)
        return (d/'actions').read_text().splitlines()
    assert not download('download',False,'n')
    assert download('download_tamper',False)==['curl']
    for m in ('download_bad_signature','download_wrong_signer','download_rejected'):
        assert 'compiled' not in download(m,False)
    (d/'actions').write_text('')
    auto=subprocess.run(['/bin/bash',str(repo)],cwd=d,env=dict(HOME=str(root),FAKE=str(d),FAKE_CASE='download',PATH='/usr/bin:/bin',DAPRES_PREPARE_CMAKE='auto'),stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=40)
    actions=(d/'actions').read_text().splitlines()
    assert auto.returncode==0 and actions.count('curl')==1 and 'gatekeeper' in actions and 'compiled' in actions and b'[y/N]' not in auto.stdout,(actions,auto.stdout[-500:])
    print('PASS automatic CMake acquisition, no stdin, with archive, signature and Gatekeeper verification.')
    assert 'curl' not in download('download',True)
    print('7 offline CMake setup cases passed.')
    previous=d/'Dapres_Mac_071'
    previous.mkdir()
    cached=next(x.parent for x in root.glob('.dapres-cmake-*/.ready'))
    staged=previous/cached.name
    cached.rename(staged)
    old_archive=next(staged.glob('*.tar.gz'))
    old_archive.write_bytes(b'wrong fixture')
    assert not download('download',False,'n')
    old_archive.write_bytes(b'local-fixture')
    assert 'compiled' not in download('download_wrong_signer',False,'n')
    actions=download('download',True,'n')
    assert 'curl' not in actions and 'gatekeeper' in actions and 'unpack' in actions
    assert old_archive.read_bytes()==b'local-fixture' and (staged/'.ready').is_file()
    print('3 adjacent-kit cache cases passed, including invalid digest and incorrect signer.')
    (root/'build-mac/.dapres-build').write_text('wrong owner')
    run(ok=False)
    print(n,'simulated commands passed.')
