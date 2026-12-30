"""Install a verified Hugo build on the shared Netstim host, or undo that install."""
import filecmp
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

# These belong to the hosting account, including files beside Hugo's historical media.
RESERVED = {"dev", "published_manuscripts", "blogs", "tmp", ".well-known",
            "Horn_CV.pdf", "googleaa880bdb4061cd1c.html"}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def changes(site, live):
    require(not live.is_symlink() and not (live / "dev").is_symlink()
            and (live / "published_manuscripts").is_dir()
            and "Require valid-user" in (live / "dev/.htaccess").read_text()
            and "data-story-scene" in (live / "index.html").read_text(), "Unexpected live site")
    rules = (site / ".htaccess").read_text()
    require("https://www.netstim.org" in rules and "AuthType" not in rules and "X-Robots-Tag" not in rules
            and "noindex" not in (site / "index.html").read_text(), "Expected a production build")
    require("http_response_code(410)" in (site / "contact/jobs.php").read_text()
            and "data-jobs-form" not in (site / "jobs/index.html").read_text(), "Jobs inquiries must stay closed")

    files = []
    for source in site.rglob("*"):
        path = source.relative_to(site)
        target = live / path
        require(path.parts[0] not in RESERVED and not source.is_symlink()
                and not target.is_symlink(), f"Protected deployment path: {path}")
        if source.is_dir():
            require(not target.exists() or target.is_dir(), f"Expected directory: {path}")
            continue
        require(source.is_file() and (not target.exists() or target.is_file()), f"Expected file: {path}")
        # rsync --link-dest links unchanged files to the current release.
        if target.exists() and (source.samefile(target) or filecmp.cmp(source, target, shallow=False)):
            continue
        if path.parts[0] == "wp-content":
            require(path.parts[:2] == ("wp-content", "uploads") and not target.exists(),
                    f"Refusing to overwrite historical media: {path}")
        files.append(str(path))
    # Install assets before the pages referencing them. Switch the homepage last.
    return sorted(files, key=lambda p: (p == "index.html", p.endswith(".html"), p))


def rollback(live, release):
    for name in reversed(json.loads((release / "files.json").read_text())):
        previous = release / "previous" / name
        target = live / name
        # A failed install can leave part of the list in staging.
        staged = release / "site" / name
        if staged.exists():
            continue
        if previous.is_file():
            staged.parent.mkdir(parents=True, exist_ok=True)
            os.link(previous, staged)
            os.replace(staged, target)
        elif target.is_file():
            target.unlink()
    print("Restored previous Netstim files.")


def publish(live, release):
    site = release / "site"
    files = changes(site, live)
    if not files:
        print("Production already matches the checked files.")
        return
    # All writes below replace directory entries. Hard links retain the old bytes
    # without duplicating the manuscripts and uploads on every deployment.
    backup = release / "previous"
    subprocess.run(["cp", "-al", str(live), str(backup)], check=True)
    subprocess.run(["diff", "-qr", "--no-dereference", str(live), str(backup)], check=True)
    (release / "files.json").write_text(json.dumps(files))
    # New directories must be readable by Apache even with a private SSH umask.
    old_mask = os.umask(0o022)
    try:
        for name in files:
            dest = live / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            os.replace(site / name, dest)
    except BaseException:
        rollback(live, release)
        raise
    finally:
        os.umask(old_mask)
    print(f"Installed {len(files)} files. Private backup: {release.name}/previous")


def finish(release):
    # Keep two verified rollback points. Never prune the original launch archives.
    shutil.rmtree(release / "site")
    if not (release / "files.json").exists():
        release.rmdir()
        return
    (release / "verified").touch()
    backups = [p for p in release.parent.iterdir()
               if re.fullmatch(r"[0-9]+-[0-9]+", p.name) and not p.is_symlink()
               and (p / "verified").is_file()]
    for old in sorted(backups, key=lambda p: (p / "verified").stat().st_mtime, reverse=True)[2:]:
        shutil.rmtree(old)


if __name__ == "__main__":
    root = Path.home() / "public_html/sites/netstim"
    folder = Path.cwd()
    require(folder.parent == (Path.home() / "netstim-deploy").resolve()
            and re.fullmatch(r"[0-9]+-[0-9]+", folder.name), "Unexpected release directory")
    if sys.argv[1:] == ["publish"]:
        publish(root, folder)
    elif sys.argv[1:] == ["rollback"]:
        if (folder / "files.json").exists():
            rollback(root, folder)
    elif sys.argv[1:] == ["finish"]:
        finish(folder)
    else:
        raise SystemExit("Expected publish, rollback or finish")
