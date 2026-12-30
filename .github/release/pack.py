import os, sys, base64, re
from pathlib import Path
def manifest(name):
    rows=[line.split('  ') for line in Path(name+'.sha256').read_text().splitlines()]
    result={}
    for sha,f in rows:
        if not re.fullmatch('[a-z0-9/._-]+',f,re.I) or f.startswith('/') or '..' in f or f in result or not re.fullmatch('[0-9a-f]{64}',sha):
            raise SystemExit('Invalid manifest')
        result[f]=sha
    return result
old=manifest('old')
new=manifest('new')
if len(new)!=14 or len(old)!=9 or not set(old).issubset(new):raise SystemExit('Unexpected manifest')
print('OLD =',repr(old))
print('NEW =',repr(new))
print('TAG =',repr(sys.argv[2]))
if sys.argv[1]=='install':
    root=Path(os.environ['RUNNER_TEMP'])/'netstim-verified'
    print('BACKUP_SHA =',repr(sys.argv[3]))
    print('PAYLOAD =',repr({name:base64.b64encode((root/name).read_bytes()).decode() for name in new}))
elif sys.argv[1]!='backup':
    raise SystemExit('Unexpected mode')
print(Path(sys.argv[1]+'.py').read_text())
