"""Install only the checked manifest after reconfirming the private backup."""
import os, stat, hashlib, subprocess, base64, json, tempfile, shutil
from pathlib import Path
os.umask(0o077)
def require(cond, msg):
    if not cond:
        raise SystemExit('FAIL '+msg)
def digest(path):
    h = hashlib.sha256()
    with open(path,'rb') as f:
        for b in iter(lambda: f.read(1024*1024),b''):
            h.update(b)
    return h.hexdigest()
root=Path.cwd().resolve()
home=Path.home().resolve()
folder=home/'netstim-release-backups'/TAG
require(folder.resolve()==folder and folder.is_dir() and folder.stat().st_uid==os.getuid() and stat.S_IMODE(folder.stat().st_mode)==0o700, 'missing private backup')
record=json.loads((folder/'verified.json').read_text())
require(record['root']==str(root) and record['baseline']==OLD, 'wrong backup or site')
require(record['sha256']==BACKUP_SHA and digest(folder/'site.tar')==BACKUP_SHA,'backup checksum')
print('CHECK Verified backup again before installation.',flush=True)
seq=['contact/jobs.php','contact/.user.ini','contact/.htaccess','.htaccess']
seq+=[f for f in NEW if f.startswith(('css/','js/','fonts/'))]
seq+=['jobs/index.html','privacy/index.html','search-index.json','story/index.html','index.html']
require(len(seq)==14 and set(seq)==set(NEW)==set(PAYLOAD),'release scope')
require((root/'dev').is_dir() and 'AuthType Basic' in (root/'dev/.htaccess').read_text() and 'The Adaptive Times' in (root/'dev/index.html').read_text(), 'preview mismatch')
with tempfile.TemporaryDirectory(dir=str(folder)) as tmp:
    stage=Path(tmp)
    for name in seq:
        p=stage/name
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_bytes(base64.b64decode(PAYLOAD[name],validate=True))
        require(digest(p)==NEW[name], 'release digest mismatch '+name)
        p.chmod(0o644)
    subprocess.run(['php','-l',str(stage/'contact/jobs.php')],check=True,stdout=subprocess.DEVNULL)
    require(b'jobs-uk-koeln.onlyfy.jobs/' in (stage/'jobs/index.html').read_bytes() and b'data-jobs-form' not in (stage/'jobs/index.html').read_bytes(), 'jobs content')
    require(b'The Adaptive Times' in (stage/'index.html').read_bytes() and b'The Adaptive Times' in (stage/'story/index.html').read_bytes(), 'masthead')
    require(b'http_response_code(410)' in (stage/'contact/jobs.php').read_bytes(), 'retired endpoint')
    before={}
    for name in seq:
        p=root/name
        require(p.resolve()==p and not p.is_symlink() and p.parent.is_dir() and os.access(str(p.parent),os.W_OK), 'unsafe destination '+name)
        require(stage.stat().st_dev==p.parent.stat().st_dev, 'atomic install support')
        before[name]=digest(p) if p.is_file() else None
        if name in OLD:
            require(before[name]==OLD[name], 'changed since backup '+name)
        else:
            require(not p.exists() or before[name]==NEW[name], 'unexpected asset '+name)
    print('CHECK All input and destination digests match.',flush=True)
    (folder/'release.json').write_text(json.dumps({'before':before,'after':NEW},sort_keys=True))
    for name in seq:
        if before[name]!=NEW[name]:
            os.replace(str(stage/name),str(root/name))
            print('INSTALL',name,flush=True)
    for name in seq:
        require(digest(root/name)==NEW[name], 'installed content '+name)
print('SUCCESS Release verified on disk, including the retired Jobs endpoint.',flush=True)
