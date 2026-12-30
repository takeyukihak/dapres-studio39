#!/usr/bin/env python3
"""Offline flow tests. No Xcode, plugin loading, or changes to system tools."""
from pathlib import Path
import json
import os
import plistlib
import shutil
import subprocess
import sys
import tempfile

# Fake external commands only in a disposable patched copy of validate.sh.
SHIM = r'''
import sys, os, json, plistlib
from pathlib import Path
args = sys.argv[1:]
tool = Path(sys.argv[0]).name
s = lambda arg: args[args.index(arg)+1]
def read_item(obj, parts):
    for p in parts:
        obj = obj[int(p)] if isinstance(obj,list) else obj[p]
    return obj
if tool == 'uname': print('Darwin' if args[0]=='-s' else 'arm64')
elif tool in ('xcrun','xcode-select'): print('/unused')
elif tool in ('plistbuddy', 'plutil'):
    try:
        with open(args[-1],'rb') as f: data = plistlib.load(f)
        if tool == 'plistbuddy':
            print(read_item(data, s('-c')[7:].split(':')))
        elif args[0]=='-extract':
            sys.stdout.buffer.write(plistlib.dumps(read_item(data,args[1].split('.'))))
    except Exception: sys.exit(1)
elif tool in ('auval','validator'):
    with open(os.environ['TRACE'],'a') as f: print(tool, *args, file=f)
    if tool=='auval' and os.environ.get('HIDE_AU')!='1': print('AU VALIDATION SUCCEEDED.')
    sys.exit(1 if os.environ.get('FAIL_TOOL')==tool else 0)
else:
    fields = json.loads(Path(args[-1]).read_text())
    if tool=='lipo': print(fields.get('cpu','arm64 x86_64'))
    elif tool=='nm':
        for sym in fields['symbols']: print('00000000 T _'+sym)
    elif tool=='otool' and '-hv' in args: print('MH_MAGIC_64 ARM64 ALL 0x00 '+fields.get('type','BUNDLE')+' 44 2048 NOUNDEFS')
    elif tool=='otool':
        print('Load command 0\n      cmd LC_BUILD_VERSION\n platform '+fields.get('platform','1')+'\n    minos 12.0')
        for rp in fields.get('rpaths',[]): print('  cmd LC_RPATH\n path '+rp+' (offset 12)')
        for dep in fields.get('deps',[]): print('  cmd LC_LOAD_DYLIB\n name '+dep+' (offset 24)')
    else: sys.exit(37)
'''
SCRIPT = Path(__file__).resolve().parents[1]/'validate.sh'
component = dict(type='aufx', subtype='Xxfx', manufacturer='Dapr', factoryFunction='MyFactory',
                 version=65536, name='D’APRÈS: Test')
def write_plist(root, **extra):
    data = dict(CFBundleVersion='10', CFBundleShortVersionString='1.0.0',
                CFBundleExecutable='Dapres Test', CFBundleIdentifier='com.example.' + root.suffix[1:])
    if root.suffix=='.component': data['AudioComponents']=[component]
    data.update(extra)
    (root/'Contents'/'Info.plist').write_bytes(plistlib.dumps(data,fmt=plistlib.FMT_BINARY))
def macho(path, **data):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(data))
    path.chmod(0o755)
def exe(root): return root/'Contents'/'MacOS'/'Dapres Test'
def bundle(root):
    syms=['MyFactory'] if root.suffix=='.component' else ['bundleEntry','bundleExit','GetPluginFactory']
    macho(exe(root),symbols=syms, deps=['/usr/lib/libSystem.B.dylib','/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation'])
    write_plist(root)
def change(path,**cols):
    p=json.loads(path.read_text());p.update(cols);macho(path,**p)
def main():
    with tempfile.TemporaryDirectory(prefix='dapres-validate-fixtures-') as temp:
        env = dict(os.environ)
        root=Path(temp)
        env['HOME']=str(root/'home')
        env['TRACE']=str(root/'trace')
        tools=root/'test-tools';tools.mkdir()
        for key in ('uname','xcode-select','xcrun','plistbuddy','plutil','lipo','otool','nm','auval','validator'):
            tool=tools/key;tool.write_text('#!'+sys.executable+'\n'+SHIM);tool.chmod(0o755)
        code=SCRIPT.read_text().replace('export PATH=/usr/bin:', 'export PATH='+str(tools)+':/usr/bin:')
        code=code.replace('/usr/libexec/PlistBuddy',str(tools/'plistbuddy'))
        code=code.replace('" /Library/Audio/Plug-Ins/Components;', '" '+str(root/'install')+';')
        code=code.replace('mktemp -d /tmp/', 'mktemp -d '+str(root)+'/')
        test_copy=root/'validate'; test_copy.write_text(code)
        au=root/'試作品 01.component';vst=root/'試作品 01.vst3'
        bundle(au);bundle(vst)
        def check(case, wanted, *flags, failure=False, **overrides):
            args=['/bin/bash', str(test_copy),str(au),str(vst),*map(str,flags)]
            r=subprocess.run(args,env={**env,**overrides},text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=30)
            assert r.returncode==(1 if failure else 0) and wanted in r.stdout,(case,r.returncode,r.stdout)
            assert not any(root.glob('dapres-validate.*')), 'temp files leaked'
            print('PASS',case,flush=True)
        check('plain','静的検査')
        assert not Path(env['TRACE']).exists()
        check('no install','標準の Components','--auval',failure=True)
        install=root/'install'/au.name
        shutil.copytree(au,install)
        check('runtime','Steinberg validator','--arch','native','--validator',tools/'validator','--auval')
        assert Path(env['TRACE']).read_text().splitlines()==['auval -v aufx Xxfx Dapr','validator '+str(vst)]
        check('validator nonzero','validator が失敗','--validator',tools/'validator',failure=True,FAIL_TOOL='validator')
        check('auval incomplete','完了メッセージ','--auval',failure=True,HIDE_AU='1')
        write_plist(install,CFBundleVersion='999')
        check('wrong install','内容が異なります','--auval',failure=True)
        shutil.copytree(au,install.parent/'Other.component')
        check('ambiguous install','複数','--auval',failure=True)
        framework=au/'Contents/Frameworks/Test Audio.framework'
        versions=framework/'Versions'
        dylib=versions/'A/Test Audio'
        macho(dylib,type='DYLIB',deps=['@loader_path/Helper.dylib'])
        helper=dylib.parent/'Helper.dylib'
        macho(helper,type='DYLIB',deps=['@rpath/Test Audio.framework/Test Audio'])
        (versions/'Current').symlink_to('A')
        (framework/'Test Audio').symlink_to('Versions/Current/Test Audio')
        change(exe(au),rpaths=['@loader_path/../Frameworks'],deps=['@rpath/Test Audio.framework/Test Audio'])
        check('universal framework cycle','最低 macOS 12.0','--arch','universal')
        change(helper,cpu='x86_64')
        check('wrong cpu in dependency','必要な arm64',failure=True)
        helper.unlink()
        check('missing transitive library','依存先',failure=True)
        change(exe(au),deps=['/opt/homebrew/lib/example.dylib'])
        check('absolute external library','依存先',failure=True)
        change(exe(au),deps=['@loader_path/../../../../other'])
        check('relative external library','依存先',failure=True)
        bundle(au)
        link=au/'Contents/alias'
        for label, target in [('absolute','/etc/passwd'),('relative','../../'+au.name+'/Contents/Info.plist'),('cycle','alias'),('dangling','absent')]:
            link.symlink_to(target);check('unsafe symlink '+label,'リンク先',failure=True);link.unlink()
        write_plist(au,AudioComponents=[component,component])
        check('duplicate components','重複',failure=True)
        write_plist(au,AudioComponents=[dict(component,version='65536')])
        check('string version','型は整数',failure=True)
        write_plist(au,AudioComponents=[dict(component,manufacturer='dapr')])
        check('lowercase manufacturer','大文字',failure=True)
        write_plist(au,AudioComponents=[dict(component,subtype='tst')])
        check('bad subtype','ASCII',failure=True)
        write_plist(au,CFBundleVersion='11')
        check('build mismatch','一致しません',failure=True)
        write_plist(au,CFBundleIdentifier='com.example.vst3')
        check('shared id warning','同一です')
        write_plist(au,CFBundleExecutable='../x')
        check('path traversal','ファイル名',failure=True)
        write_plist(au)
        change(exe(au),symbols=[])
        check('AU missing factory','MyFactory',failure=True)
        bundle(au)
        change(exe(vst),symbols=['bundleEntry','bundleExit'])
        check('VST3 missing factory','GetPluginFactory',failure=True)
        bundle(vst)
        change(exe(vst),platform='2')
        check('wrong platform','macOS 以外',failure=True)
        change(exe(vst),platform='1',cpu='arm64')
        check('missing x86_64','必要な x86_64','--arch','universal',failure=True)
        exe(vst).chmod(0o644)
        check('no executable bit','実行権限',failure=True)
if __name__=='__main__': main()
