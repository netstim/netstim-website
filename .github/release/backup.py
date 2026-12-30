"""Private, verified backup of the Netstim site. Never follow symlinks."""
import os, stat, hashlib, tarfile, shutil, sys, json, time, tempfile
from pathlib import Path
os.umask(0o077)
def require(cond, msg):
    if not cond:
        raise SystemExit('FAIL '+msg)
def fingerprint(stream):
    h = hashlib.sha256()
    for block in iter(lambda: stream.read(1024*1024), b''):
        h.update(block)
    return h.hexdigest()
def digest(path):
    with open(path,'rb') as f:
        return fingerprint(f)
root = Path.cwd().resolve()
home = Path.home().resolve()
require(home in root.parents and (home/'public_html') in root.parents, 'wrong backup boundary')
require((root/'dev').is_dir() and (root/'dev').resolve().parent == root, 'unexpected preview location')
require('AuthType Basic' in (root/'dev/.htaccess').read_text() and 'The Adaptive Times' in (root/'dev/index.html').read_text(), 'preview mismatch')
for name, sha in OLD.items():
    p = root/name
    require(p.is_file() and p.resolve()==p and digest(p)==sha, 'changed baseline '+name)
require(all(os.access((root/name).parent,os.W_OK) for name in NEW), 'cannot install')
print('CHECK Netstim site confirmed, baseline files match and are writable.',flush=True)
storage = home/'netstim-release-backups'
require(not storage.is_symlink() and (not storage.exists() or stat.S_IMODE(storage.stat().st_mode)==0o700), 'backup location not private')
storage.mkdir(mode=0o700,exist_ok=True)
require(storage.resolve().parent==home and root not in storage.resolve().parents and storage.stat().st_uid==os.getuid(), 'backup location')
dest = storage/TAG
dest.mkdir(mode=0o700)
def paths():
    def failed(err):
        raise SystemExit('FAIL reading site directory tree')
    for base,dirs,files in os.walk(str(root),onerror=failed,followlinks=False):
        for name in sorted(dirs+files):
            yield Path(base,name)
inventory=list(paths())
needed=sum(p.lstat().st_size for p in inventory if not p.is_symlink() and p.is_file())
require(shutil.disk_usage(str(dest)).free > needed+4096*len(inventory)+64*1024*1024, 'disk capacity')
print('BACKUP Copying',len(inventory),'entries,',needed,'bytes of regular files.',flush=True)
archive=dest/'site.tar'
with tarfile.open(str(archive),'x',dereference=False) as t:
    for p in inventory:
        t.add(str(p),arcname=p.relative_to(root).as_posix(), recursive=False)
remaining={p.relative_to(root).as_posix() for p in inventory}
count=size=0
# Compare every archived file to the source again, including hard link targets.
with tarfile.open(str(archive),'r:') as t:
    for m in t:
        require(m.name in remaining,'unexpected archive entry')
        remaining.remove(m.name)
        p=root/m.name
        st=p.lstat()
        if m.isfile() or m.islnk():
            require(stat.S_ISREG(st.st_mode),'file type changed')
            with t.extractfile(m) as f:
                require(fingerprint(f)==digest(p),'archived file differs')
            count+=1
            size+=st.st_size
        elif m.issym():
            require(stat.S_ISLNK(st.st_mode) and m.linkname==os.readlink(str(p)), 'link differs')
        else:
            require(m.isdir() and stat.S_ISDIR(st.st_mode),'unsupported archive entry')
require(not remaining and size==needed and set(inventory)==set(paths()), 'incomplete archive')
checksum=digest(archive)
(dest/'site.tar.sha256').write_text(checksum+'  site.tar\n')
(dest/'verified.json').write_text(json.dumps(dict(sha256=checksum,files=count,bytes=size,root=str(root),baseline=OLD),sort_keys=True))
print('BACKUP Verified',count,'regular files with',size,'bytes. SHA256',checksum,flush=True)
print('READY '+TAG,flush=True)
