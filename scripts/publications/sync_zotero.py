#!/usr/bin/env python3
"""Sync the public Zotero group into the Publications page's checked-in snapshot.

Only the Python standard library is needed. A normal site build never contacts Zotero.
Run with --dry-run to fetch and validate without writing either file. --force ignores
the saved library version. An optional ZOTERO_API_KEY is sent only in a request header.

The four original fields retain the YAML/HTML format also read by fetch_metrics.py.
An explicit journal/venue field avoids interpreting an italicized book title as a journal.
Selections, topics, images, research-page references and citation metrics live in
separate files and are never changed here. All Zotero keys, including duplicates of
the same paper, are retained. The API is read-only; no requests modify Zotero.

API protocol: https://www.zotero.org/support/dev/web_api/v3/basics
Version consistency: https://www.zotero.org/support/dev/web_api/v3/syncing
"""

import argparse
import calendar
import email.utils
import hashlib
import html
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request


ROOT = Path(__file__).resolve().parents[2]
GROUP_ID = 5249585
STYLE = "apa-6th-edition"
LOCALE = "en-US"
SCHEMA = 2
MAX_BODY = 20 * 1024 * 1024
MAX_WAIT = 300
KEY = re.compile(r"[A-Z0-9]{8}\Z")
SKIPPED_TYPES = {"attachment", "note", "annotation"}
VENUE_FIELDS = ("publicationTitle", "proceedingsTitle", "bookTitle", "repository",
                "encyclopediaTitle", "dictionaryTitle", "websiteTitle", "blogTitle",
                "forumTitle", "programTitle")


class SyncError(Exception):
    """An incomplete or unexpected response must not replace the snapshot."""


class LibraryChanged(SyncError):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        # Never forward an optional API credential to a redirect destination.
        return None


def integer_header(headers, name):
    value = headers.get(name, "")
    if not re.fullmatch(r"\d+", str(value)):
        raise SyncError(f"Zotero response has no valid {name} header")
    return int(value)


def next_link(header):
    links = []
    for part in re.split(r",(?=\s*<)", header or ""):
        target = re.match(r"\s*<([^>]+)>", part)
        relation = re.search(r';\s*rel=(?:"([^"]+)"|([^;\s]+))', part)
        if target and relation and "next" in (relation[1] or relation[2]).split():
            links.append(target[1])
    if len(links) > 1:
        raise SyncError("Zotero response has multiple next-page links")
    return links[0] if links else None


class ZoteroClient:
    def __init__(self, group_id=GROUP_ID, api_key=None, opener=None, sleep=time.sleep):
        self.group_id = group_id
        self.path = f"/groups/{group_id}/items/top"
        self.api_key = api_key
        self.open = opener or urllib.request.build_opener(NoRedirect()).open
        self.sleep = sleep
        self.pending_wait = 0
        if api_key and not re.fullmatch(r"[A-Za-z0-9]+", api_key):
            raise SyncError("ZOTERO_API_KEY must contain only ASCII letters and digits")

    def url(self):
        params = {"format": "json", "include": "data,bib", "style": STYLE,
                  "locale": LOCALE, "linkwrap": "1", "limit": "100",
                  "sort": "date", "direction": "desc"}
        return "https://api.zotero.org" + self.path + "?" + urllib.parse.urlencode(params)

    def validate_url(self, url):
        parsed = urllib.parse.urlsplit(url)
        if (parsed.scheme != "https" or parsed.netloc != "api.zotero.org"
                or parsed.path != self.path or parsed.fragment):
            raise SyncError("Zotero returned an unexpected pagination URL")

    def defer(self, seconds):
        if seconds > MAX_WAIT:
            raise SyncError("Zotero requested a long backoff; retry a later sync")
        self.pending_wait = max(self.pending_wait, seconds)

    def server_delay(self, headers):
        backoff = headers.get("Backoff")
        if backoff is not None:
            if not re.fullmatch(r"\d+", backoff):
                raise SyncError("Zotero returned an invalid Backoff header")
            self.defer(int(backoff))

    def request(self, url, version=None):
        self.validate_url(url)
        headers = {"Accept": "application/json", "Zotero-API-Version": "3",
                   "User-Agent": "NetStimPublicationsSync/1.0"}
        if self.api_key:
            headers["Zotero-API-Key"] = self.api_key
        if version is not None:
            headers["If-Modified-Since-Version"] = str(version)
        for attempt in range(5):
            if self.pending_wait:
                wait, self.pending_wait = self.pending_wait, 0
                self.sleep(wait)
            try:
                request = urllib.request.Request(url, headers=headers)
                with self.open(request, timeout=30) as response:
                    self.server_delay(response.headers)
                    if response.status == 304:
                        if version is None:
                            raise SyncError("Unexpected unconditioned 304 response")
                        return None, response.headers
                    if response.status != 200:
                        raise SyncError(f"Unexpected Zotero HTTP status {response.status}")
                    body = response.read(MAX_BODY + 1)
                    if len(body) > MAX_BODY:
                        raise SyncError("Zotero page exceeded the response-size limit")
                    try:
                        return json.loads(body), response.headers
                    except (ValueError, UnicodeDecodeError) as error:
                        raise SyncError("Zotero returned invalid JSON") from error
            except urllib.error.HTTPError as error:
                self.server_delay(error.headers)
                if error.code == 304 and version is not None:
                    return None, error.headers
                if error.code != 429 and not 500 <= error.code < 600:
                    raise SyncError(f"Zotero returned HTTP {error.code}") from None
                if attempt == 4:
                    raise SyncError(f"Zotero HTTP {error.code} persisted after 5 attempts") from None
                retry = error.headers.get("Retry-After")
                delay = 2 ** attempt
                if retry:
                    if re.fullmatch(r"\d+", retry):
                        delay = max(delay, int(retry))
                    else:
                        try:
                            stamp = email.utils.parsedate_to_datetime(retry).timestamp()
                            delay = max(delay, stamp - time.time())
                        except (TypeError, ValueError, OverflowError):
                            pass
                self.defer(delay)
            except (urllib.error.URLError, TimeoutError, OSError):
                # Do not log exception bodies, URLs or headers, which may contain secrets.
                if attempt == 4:
                    raise SyncError("Zotero could not be reached after 5 attempts") from None
                self.defer(2 ** attempt)

    def fetch(self, version=None):
        """Return (items, version), or (None, version) for a conditional 304.

        A full snapshot also accounts for deleted items. Mixing pages from different
        library versions is rejected and retried twice before leaving the old data.
        """
        for restart in range(3):
            try:
                return self._fetch(version if restart == 0 else None)
            except LibraryChanged:
                if restart == 2:
                    raise SyncError("Zotero library changed repeatedly during pagination") from None
                self.defer(2 ** restart)

    def _fetch(self, version):
        url, seen_urls, seen_keys, items = self.url(), set(), set(), []
        library_version, total = None, None
        while url:
            if url in seen_urls or len(seen_urls) >= 10000:
                raise SyncError("Zotero pagination repeated or exceeded its limit")
            seen_urls.add(url)
            page, headers = self.request(url, version if library_version is None else None)
            if page is None:
                return None, version
            current_version = integer_header(headers, "Last-Modified-Version")
            current_total = integer_header(headers, "Total-Results")
            if library_version is None:
                library_version, total = current_version, current_total
            elif current_version != library_version:
                raise LibraryChanged()
            elif current_total != total:
                raise SyncError("Zotero result count changed without a version change")
            if not isinstance(page, list):
                raise SyncError("Zotero did not return an item array")
            for item in page:
                if not isinstance(item, dict) or not KEY.fullmatch(str(item.get("key", ""))):
                    raise SyncError("Zotero returned an invalid item key")
                if item["key"] in seen_keys:
                    raise SyncError("Zotero returned a duplicate item key across pages")
                seen_keys.add(item["key"])
                library = item.get("library", {})
                if library.get("type") != "group" or library.get("id") != self.group_id:
                    raise SyncError("Zotero returned an item from an unexpected library")
                items.append(item)
            url = next_link(headers.get("Link"))
            if len(items) > total or (url and not page):
                raise SyncError("Zotero pagination is inconsistent with its result count")
        if len(items) != total:
            raise SyncError("Zotero pagination ended before all items were received")
        return items, library_version


class CitationParser(HTMLParser):
    """Keep the CSL entry's safe inline HTML; discard its layout wrappers."""
    allowed = {"i", "b", "em", "strong", "sub", "sup", "span", "a"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth, self.entries = 0, 0
        self.parts, self.stack = [], []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "div":
            if not self.depth and "csl-entry" in attrs.get("class", "").split():
                self.entries += 1
                self.depth = 1
            elif self.depth:
                self.depth += 1
            return
        if not self.depth:
            return
        if tag == "br":
            self.parts.append(" ")
            return
        if tag not in self.allowed:
            raise SyncError("Zotero citation contains unexpected HTML")
        rendered = "<" + tag + ">"
        if tag == "a":
            href = attrs.get("href", "")
            try:
                target = urllib.parse.urlsplit(href)
            except ValueError:
                raise SyncError("Zotero citation contains an invalid link") from None
            if (target.scheme not in {"http", "https"} or not target.netloc
                    or any(ord(c) < 32 for c in href)):
                raise SyncError("Zotero citation contains an unsafe link")
            rendered = '<a href="' + html.escape(href, quote=True) + '">'
        self.parts.append(rendered)
        self.stack.append(tag)

    def handle_endtag(self, tag):
        if not self.depth:
            return
        if tag == "div":
            self.depth -= 1
            if not self.depth and self.stack:
                raise SyncError("Zotero citation contains unbalanced HTML")
        elif tag in self.allowed:
            if not self.stack or self.stack.pop() != tag:
                raise SyncError("Zotero citation contains unbalanced HTML")
            self.parts.append("</" + tag + ">")
        elif tag != "br":
            raise SyncError("Zotero citation contains unexpected HTML")

    def handle_data(self, data):
        if self.depth:
            self.parts.append(html.escape(data, quote=False))

    def citation(self, source):
        self.feed(source)
        self.close()
        result = " ".join("".join(self.parts).split())
        if self.entries != 1 or self.depth or self.stack or not result:
            raise SyncError("Zotero did not return exactly one complete citation")
        return result


class TitleParser(HTMLParser):
    """Zotero titles allow inline rich text; the site's title field is plain text."""
    formatting = {"a", "b", "em", "font", "i", "s", "sc", "small", "span",
                  "strong", "sub", "sup", "u"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in {"br", "div", "p"}:
            self.parts.append(" ")
        elif tag not in self.formatting:
            # Preserve literal mathematical/comparison text that resembles a tag.
            self.parts.append(self.get_starttag_text())

    def handle_endtag(self, tag):
        if tag in {"div", "p"}:
            self.parts.append(" ")
        elif tag not in self.formatting and tag != "br":
            self.parts.append("</" + tag + ">")

    def handle_startendtag(self, tag, attrs):
        if tag == "br":
            self.parts.append(" ")
        elif tag not in self.formatting:
            self.parts.append(self.get_starttag_text())

    def handle_data(self, data):
        self.parts.append(data)

    def title(self, source):
        self.feed(source)
        self.close()
        return " ".join("".join(self.parts).split())


def publication(item):
    data = item.get("data")
    if not isinstance(data, dict) or not isinstance(data.get("itemType"), str):
        raise SyncError("Zotero item has no valid bibliographic data")
    if data["itemType"] in SKIPPED_TYPES:
        return None
    if data.get("key") != item["key"]:
        raise SyncError("Zotero item key does not match its bibliographic data")
    title = data.get("title")
    if not isinstance(title, str) or not title.strip():
        raise SyncError("Zotero bibliographic item has no title")
    meta = item.get("meta")
    if not isinstance(meta, dict):
        raise SyncError("Zotero bibliographic item has no metadata")
    date = meta.get("parsedDate", "")
    if not isinstance(date, str) or (date and not re.fullmatch(r"\d{4}(?:-\d{2}(?:-\d{2})?)?", date)):
        raise SyncError("Zotero item has an unexpected parsed date")
    if date:
        parts = [int(p) for p in date.split("-")]
        if not parts[0] or (len(parts) > 1 and not 1 <= parts[1] <= 12):
            raise SyncError("Zotero item has an invalid parsed date")
        if len(parts) == 3 and not 1 <= parts[2] <= calendar.monthrange(parts[0], parts[1])[1]:
            raise SyncError("Zotero item has an invalid parsed date")
    bib = item.get("bib")
    if not isinstance(bib, str):
        raise SyncError("Zotero bibliographic item has no formatted citation")
    title = TitleParser().title(title)
    if not title:
        raise SyncError("Zotero bibliographic item has no plain-text title")
    venue = ""
    for field in VENUE_FIELDS:
        if field not in data:
            continue
        if not isinstance(data[field], str):
            raise SyncError("Zotero item has an invalid publication venue")
        venue = TitleParser().title(data[field])
        if venue:
            break
    return {"key": item["key"], "title": title, "date": date,
            "citation": CitationParser().citation(bib), "journal": venue}


def bibliography(items, previous=""):
    records = [record for item in items if (record := publication(item)) is not None]
    if not records:
        raise SyncError("Zotero returned no publications; refusing to clear the snapshot")
    order = {key: i for i, key in enumerate(re.findall(r"(?m)^- key: ([A-Z0-9]{8})\s*$", previous))}
    records.sort(key=lambda r: (order.get(r["key"], len(order)), r["key"]))
    records.sort(key=lambda r: r["date"], reverse=True)
    lines = []
    for record in records:
        lines.append("- key: " + record["key"])
        for field in ("title", "date", "citation", "journal"):
            value = record[field]
            if any(ord(c) < 32 for c in value):
                raise SyncError("Zotero publication contains a control character")
            lines.append("  " + field + ": '" + value.replace("'", "''") + "'")
    return ("\n".join(lines) + "\n").encode("utf-8"), len(records)


def digest(content):
    return hashlib.sha256(content).hexdigest()


def saved_version(state, group_id, previous):
    try:
        data = json.loads(state.read_text(encoding="utf-8"))
        if (data["schema"] == SCHEMA and data["group_id"] == group_id
                and data["style"] == STYLE and data["locale"] == LOCALE
                and data["sha256"] == digest(previous)
                and type(data["library_version"]) is int and data["library_version"] >= 0
                and type(data["publication_count"]) is int and data["publication_count"] > 0):
            return data
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return None


def atomic_write(path, content):
    """Stage and fsync a complete file on the same filesystem before replacing it."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix="." + path.name + ".", delete=False) as out:
            temporary = Path(out.name)
            out.write(content)
            out.flush()
            os.fsync(out.fileno())
        os.chmod(temporary, (path.stat().st_mode & 0o777) if path.exists() else 0o644)
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def sync(output, state, group_id=GROUP_ID, dry_run=False, force=False, client=None):
    if output.resolve() == state.resolve():
        raise SyncError("Bibliography and sync-state paths must be different")
    previous = output.read_bytes() if output.exists() else b""
    cached = None if force else saved_version(state, group_id, previous)
    client = client or ZoteroClient(group_id, os.environ.get("ZOTERO_API_KEY"))
    items, version = client.fetch(cached["library_version"] if cached else None)
    if items is None:
        if cached is None:
            raise SyncError("Zotero returned 304 without a validated local snapshot")
        return f"Zotero library unchanged (version {version}); kept {cached['publication_count']} publications."
    content, count = bibliography(items, previous.decode("utf-8"))
    changed = content != previous
    if dry_run:
        return (f"Dry run: {count} publications from Zotero version {version}; bibliography "
                f"{'would change' if changed else 'unchanged'}; no files written.")
    metadata = {"schema": SCHEMA, "group_id": group_id, "library_version": version,
                "style": STYLE, "locale": LOCALE, "publication_count": count,
                "sha256": digest(content)}
    state_content = (json.dumps(metadata, indent=2, sort_keys=True) + "\n").encode("utf-8")
    if changed:
        atomic_write(output, content)
    if not state.exists() or state.read_bytes() != state_content:
        atomic_write(state, state_content)
    return (f"Synced {count} publications from Zotero version {version}; "
            f"bibliography {'updated' if changed else 'unchanged'}.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--group-id", type=int, default=GROUP_ID)
    parser.add_argument("--output", type=Path, default=ROOT / "data/publications.yaml")
    parser.add_argument("--state", type=Path, default=ROOT / "data/publications_zotero.json")
    parser.add_argument("--dry-run", action="store_true", help="validate and report without writing files")
    parser.add_argument("--force", action="store_true", help="fetch all pages even if the saved version matches")
    args = parser.parse_args(argv)
    if args.group_id <= 0:
        parser.error("--group-id must be positive")
    try:
        print(sync(args.output, args.state, args.group_id, args.dry_run, args.force))
    except (SyncError, OSError, UnicodeError) as error:
        # HTTP exceptions are translated above; no credential-bearing body is logged.
        print(f"Zotero sync failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
