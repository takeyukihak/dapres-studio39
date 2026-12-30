"""Offline release simulations. Only temporary files, fake commands and fake data."""
from pathlib import Path
import subprocess,tempfile,re,zipfile,hashlib,os
src=Path(__file__).resolve().parents[2]
with tempfile.TemporaryDirectory(prefix='Release test ') as name:
 d=Path(name)/'Dapres_39_Integrated_Mac'
 d.mkdir()
 (d/'mac').mkdir()
 text=(src/'Release.command').read_text().replace('export PATH=', 'export PATH="$PWD":').replace('$EUID != 0','1 != 0')
 (d/'Release.command').write_text(text)
 (d/'CMakeLists.txt').write_bytes((src/'CMakeLists.txt').read_bytes())
 names=re.search(r'^products=\((.*)\)',text,re.M)[1]
 assert len(set(names.split()))==29
 assert names.split()==list(dict.fromkeys(re.findall(r'^dapres_plugin\((\w+)',(d/'CMakeLists.txt').read_text(),re.M)))
 assert names==re.search(r'^PRODUCTS=\((.*)\)',(src/'BuildMac.sh').read_text(),re.M)[1]
 def stub(n,script):
  file=d/n
  file.write_text('#!/bin/bash\nset -e\n'+script)
  file.chmod(0o700)
 stub('uname','echo Darwin')
 stub('caffeinate',':')
 stub('xcrun','''if [[ "$1" == notarytool && "$2" == history ]]; then
   [[ -f credentials ]] || exit 1
   echo '{"history":[]}' 
 elif [[ "$1" == notarytool && "$2" == store-credentials ]]; then
   [[ "$4" == --apple-id && "$5" == test@example.invalid && "$6" == --team-id && "$7" == 123456ABCD && $# == 7 ]]
   touch credentials
 else
   [[ ! -f missing-tools ]]
 fi''')
 stub('security','''for repeat in 1 2; do
 echo '"Developer ID Installer: Mock (123456ABCD)"'
 echo '"Developer ID Application: Mock (123456ABCD)"'
 done''')
 stub('BuildMac.sh','''if [[ "$1" == package ]]; then
 [[ "$DAPRES_SIGNED_TEST" == 1 ]]
 echo package >> log
 for p in '''+names+'''; do
 out="$5/$p-0.7.5"
 mkdir -p "$out"
 echo mock > "$out/signed.pkg"
 shasum -a 256 < "$out/signed.pkg" | awk '{print $1}' > "$out/signed.sha256"
 echo "$3" > "$out/team.txt"
 echo "$p-0.7.5.pkg" > "$out/filename.txt"
 if [[ -f break-sign ]]; then exit 2; fi
 done
else
 [[ "$DAPRES_PREPARE_CMAKE" == auto ]]
 echo build >>log
 mkdir -p build-mac
 echo mock > build-mac/DapresProbe
 chmod +x build-mac/DapresProbe
 [[ ! -f break-build ]]
fi''')
 stub('mac/package.sh','''echo "$1 ${3##*/}" >> log
 base="$3/${3##*/}.pkg"
 if [[ "$1" == verify ]]; then test -f "$base"; exit $?; fi
 if [[ "$1" == submit ]]; then
    mkdir "$3/submission"
    cp "$3/signed.sha256" "$3/submission/input.sha256"
    printf '00000000-0000-0000-0000-%012d\\n' "$(grep -c '^submit ' log)" >"$3/submission/id.txt"
    if [[ -f break-submit && "$3" == *Frost* ]]; then exit 9; fi
    exit 0
 fi
 [[ "$1" == resume && -d "$3/submission" && "$DAPRES_BATCH_WAIT" == 1 ]]
 if [[ "$3" == *Frost* && -f wait-frost ]]; then exit 75; fi
 if [[ "$3" == *Impact* && -f wait-once ]]; then rm wait-once; exit 75; fi
 if [[ "$3" == *Alloy* && -f rejected ]]; then exit 1; fi
 echo mock >"$base"
 (cd "$3" && shasum -a 256 "${base##*/}") > "$base.sha256"''')
 z=d/'Dapres-Mac-0.7.5-Integrated.zip'
 dest=d/'release-0.7.5'
 (d/'SHA256SUMS').write_text(hashlib.sha256((d/'CMakeLists.txt').read_bytes()).hexdigest()+'  CMakeLists.txt\n')
 def execute(rc,inp=''):
  p=subprocess.run(['/bin/bash','Release.command'],input=inp,cwd=d,text=True,capture_output=True,env=dict(HOME=str(d),PATH='/usr/bin:/bin'))
  if p.returncode!=rc: raise AssertionError((p.returncode,rc,p.stdout[-500:],p.stderr[-500:]))
  assert not (d/'.dapres-running').exists()
 sibling=d.parent/'Dapres_39_Integrated_Mac 2'
 sibling.mkdir()
 (sibling/'Release.command').touch()
 (sibling/'.dapres-running').mkdir()
 execute(1)
 assert not (d/'log').exists()
 (sibling/'.dapres-running').rmdir()
 prior=sibling/'release-0.7.5'
 receipt=prior/'Frost-0.7.5/submission'
 receipt.mkdir(parents=True)
 (prior/'kit.sha256').write_text(hashlib.sha256((d/'SHA256SUMS').read_bytes()).hexdigest()+'\n')
 execute(1)
 assert not (d/'log').exists() and receipt.is_dir()
 (prior/'kit.sha256').write_text('9b6d63f842e2f22fb7d17d68a43a4bec4dd17169077db8107cf089ae0cca7f3b\n')
 execute(1)
 assert not (d/'log').exists() and receipt.is_dir()
 (prior/'kit.sha256').write_text('a'*64+'\n')
 print('PASS sibling active lock and identical kit receipt block duplicate runs. Different build in the same release series remains distinct.')
 for flag,status in [('missing-tools',1),('break-build',1),('break-sign',2)]:
  (d/flag).touch()
  execute(status)
  assert not z.exists() and not dest.exists()
  (d/flag).unlink()
 (d/'break-submit').touch()
 assert 'submit ' not in (d/'log').read_text()
 execute(9,'\ntest@example.invalid\n')
 assert not z.exists() and dest.exists()
 (d/'break-submit').unlink()
 assert len(list(dest.glob('*/submission')))==2
 for flag in ('wait-frost','wait-once'): (d/flag).touch()
 execute(1)
 assert not z.exists()
 assert len(list(dest.glob('*/submission')))==29
 assert len(list(dest.glob('*/*-0.7.5.pkg')))==28
 (d/'wait-frost').unlink()
 part=dest/'Frost-0.7.5'/'signed.pkg'
 part.write_text('tampered')
 execute(1)
 assert not z.exists()
 part.write_text('mock\n')
 execute(0)
 log=(d/'log').read_text().splitlines()
 assert log.count('resume Frost-0.7.5')==4 and log.count('resume Impact-0.7.5')==2
 assert [x for x in log if x.startswith('submit ')]==['submit '+p+'-0.7.5' for p in names.split()]
 assert log.count('package')==2 and log.count('build')==3
 with zipfile.ZipFile(z) as f:
  assert f.testzip()==None and set(f.namelist())=={p+'-0.7.5.pkg'+suffix for p in names.split() for suffix in ('','.sha256')}
 report=(d/'report.txt').read_text()
 assert 'COMPLETE  Dapres-Mac-0.7.5-Integrated.zip' in report and all(secret not in report for secret in ('test@example.invalid','123456ABCD',name))
 execute(1)
 assert report.count('Automatic submission  Studio 39 Integrated / Native 0.7.5 (75.2)')==2
 assert 'approval' not in text and 'PAUSED' not in report
 print('PASS automatic submission with no version entry. Stored credentials require no stdin. Previous 75.2 kit receipts prevent duplicate uploads.')
 print('PASS simulated prerequisites, build/sign stops, first-use profile, interrupted upload, 29 submissions, pending retries, changed package refused, 58 files, report privacy, overwrite protection. No Apple service used.')
