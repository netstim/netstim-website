"""Rehearse publishing and rollback without SSH or a real web root."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / ".github/scripts"))
import publish


def put(root, path, text):
    file = root / path
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(text)


class ReleaseTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        home = Path(tmp.name)
        self.live = home / "public_html/sites/netstim"
        self.release = home / "netstim-deploy/42-1"
        self.site = self.release / "site"
        self.protected = {
            "dev/.htaccess": "Require valid-user",
            "published_manuscripts/paper.pdf": "paper",
            "wp-content/uploads/old.png": "old media",
            "Horn_CV.pdf": "cv",
            "blogs/manual.html": "separate site",
        }
        for path, text in self.protected.items():
            put(self.live, path, text)
        put(self.live, "jobs/index.html", "data-jobs-form")
        put(self.live, "index.html", "old data-story-scene")
        put(self.live, "contact/jobs.php", "old mailer")
        put(self.site, ".htaccess", "https://www.netstim.org")
        put(self.site, "index.html", "new data-story-scene")
        put(self.site, "jobs/index.html", "positions")
        put(self.site, "contact/jobs.php", "http_response_code(410)")
        put(self.site, "css/new.css", "new stylesheet")
        put(self.site, "wp-content/uploads/old.png", "old media")

    def assert_original(self):
        self.assertEqual((self.live / "index.html").read_text(), "old data-story-scene")
        self.assertEqual((self.live / "contact/jobs.php").read_text(), "old mailer")
        self.assertFalse((self.live / "css/new.css").exists())
        for name, value in self.protected.items():
            self.assertEqual((self.live / name).read_text(), value)

    def test_publish_and_restore(self):
        mask = os.umask(0o077)
        try:
            publish.publish(self.live, self.release)
        finally:
            os.umask(mask)
        self.assertEqual((self.live / "css").stat().st_mode & 0o777, 0o755)
        self.assertEqual((self.live / "jobs/index.html").read_text(), "positions")
        self.assertEqual((self.live / "contact/jobs.php").read_text(), "http_response_code(410)")
        self.assertEqual((self.live / "css/new.css").read_text(), "new stylesheet")
        self.assertEqual((self.release / "previous/index.html").read_text(), "old data-story-scene")
        for name, value in self.protected.items():
            self.assertEqual((self.live / name).read_text(), value)
        publish.rollback(self.live, self.release)
        self.assert_original()

    def test_interrupted_install(self):
        replace = os.replace

        def fail_on_homepage(source, target):
            if source == self.site / "index.html":
                raise OSError("write failed")
            replace(source, target)

        with patch.object(os, "replace", side_effect=fail_on_homepage), self.assertRaises(OSError):
            publish.publish(self.live, self.release)
        self.assert_original()

    def test_failed_backup_check_stops_install(self):
        with patch.object(subprocess, "run", side_effect=[None, subprocess.CalledProcessError(1, "diff")]):
            with self.assertRaises(subprocess.CalledProcessError):
                publish.publish(self.live, self.release)
        self.assert_original()

    def test_reject_protected_output_and_preview(self):
        for path in [*self.protected, "index.html", "jobs/index.html", "contact/jobs.php"]:
            with self.subTest(path=path):
                file = self.site / path
                old = file.read_text() if file.exists() else None
                put(self.site, path, "noindex data-jobs-form")
                with self.assertRaises(RuntimeError):
                    publish.publish(self.live, self.release)
                self.assert_original()
                if old is not None:
                    file.write_text(old)
                else:
                    file.unlink()
                    if file.parent != self.site:
                        file.parent.rmdir()

    def test_symlink_cannot_redirect_an_update(self):
        (self.live / "css").symlink_to(self.live / "published_manuscripts")
        with self.assertRaises(RuntimeError):
            publish.publish(self.live, self.release)
        self.assert_original()

    def test_unchanged_files_need_no_backup(self):
        for src in self.site.rglob("*"):
            if src.is_file():
                put(self.live, src.relative_to(self.site), src.read_text())
        publish.publish(self.live, self.release)
        self.assertFalse((self.release / "previous").exists())
        publish.finish(self.release)
        self.assertFalse(self.release.exists())

    def test_unprotected_preview_stops_install(self):
        put(self.live, "dev/.htaccess", "Require all granted")
        with self.assertRaises(RuntimeError):
            publish.publish(self.live, self.release)
        self.assertFalse((self.release / "previous").exists())

    def test_only_completed_rollbacks_rotate(self):
        for name in ("40-1", "41-1", "manual"):
            put(self.release.parent / name, "verified", "")
            os.utime(self.release.parent / name / "verified", (1, 1) if name == "40-1" else (2, 2))
        put(self.release.parent / "39-1", "incomplete", "")
        publish.publish(self.live, self.release)
        publish.finish(self.release)
        self.assertFalse((self.release.parent / "40-1").exists())
        for name in ("41-1", "manual", "39-1", "42-1"):
            self.assertTrue((self.release.parent / name).is_dir())
        publish.rollback(self.live, self.release)
        self.assert_original()
