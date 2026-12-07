"""Offline contract tests: python3 -m unittest discover -s tests -p test_zotero_sync.py."""

import copy
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock
import urllib.error


ROOT = Path(__file__).resolve().parents[1]


def load_module(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts/publications" / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sync = load_module("zotero_sync", "sync_zotero.py")


def item(key="ABCD1234", date="2025-03", title="A paper's title", item_type="journalArticle"):
    return {"key": key, "version": 3,
            "library": {"type": "group", "id": sync.GROUP_ID},
            "meta": {"parsedDate": date},
            "data": {"key": key, "itemType": item_type, "title": title,
                     "date": "March 2025", "publicationTitle": "Journal"},
            "bib": '<div class="csl-bib-body"><div class="csl-entry">'
                   'Horn, A., &#x2026; Smith, B. (2025). A paper\'s title. '
                   '<i>Journal</i>. <a href="https://doi.org/10.1234/example">'
                   'https://doi.org/10.1234/example</a></div></div>'}


class Response:
    def __init__(self, data, version=137, total=None, next_url=None, headers=None, status=200):
        self.status = status
        self.headers = {"Last-Modified-Version": str(version),
                        "Total-Results": str(len(data) if total is None else total)}
        if next_url:
            self.headers["Link"] = f'<{next_url}>; rel="next"'
        self.headers.update(headers or {})
        self.body = json.dumps(data).encode()

    def read(self, size):
        return self.body[:size]

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass


class Transport:
    def __init__(self, *responses):
        self.responses = list(responses)
        self.requests = []

    def __call__(self, request, timeout):
        self.requests.append(request)
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


class StubClient:
    def __init__(self, items, version=137):
        self.items, self.version, self.requested_version = items, version, "not called"

    def fetch(self, version):
        self.requested_version = version
        if isinstance(self.items, Exception):
            raise self.items
        return self.items, self.version


class MappingTests(unittest.TestCase):
    def test_original_four_fields_and_explicit_venue_keep_metrics_parser_contract(self):
        content, count = sync.bibliography([item()])
        text = content.decode()
        self.assertEqual(count, 1)
        self.assertTrue(text.startswith("- key: ABCD1234\n  title: 'A paper''s title'\n  date: '2025-03'\n"))
        self.assertIn("Horn, A., … Smith, B.", text)
        self.assertIn('<i>Journal</i>', text)
        self.assertIn('href="https://doi.org/10.1234/example"', text)
        self.assertNotIn("<div", text)
        self.assertTrue(text.endswith("  journal: 'Journal'\n"))
        metrics = load_module("publication_metrics_test", "fetch_metrics.py")
        with tempfile.TemporaryDirectory() as directory:
            metrics.PUBLICATIONS = Path(directory) / "publications.yaml"
            metrics.PUBLICATIONS.write_bytes(content)
            self.assertEqual(metrics.papers(), [{"key": "ABCD1234", "doi": "10.1234/example",
                                                "title": "A paper's title", "year": 2025}])

    def test_parsed_date_preserves_precision_and_does_not_use_raw_date(self):
        for date in ("", "2025", "2025-03", "2024-02-29"):
            self.assertEqual(sync.publication(item(date=date))["date"], date)
        no_parsed_date = item()
        no_parsed_date["meta"] = {}
        self.assertEqual(sync.publication(no_parsed_date)["date"], "")
        for date in ("March 2025", "2025-00", "2025-02-29", "0000"):
            with self.subTest(date=date), self.assertRaises(sync.SyncError):
                sync.publication(item(date=date))

    def test_title_rich_text_becomes_plain_text_without_losing_comparisons(self):
        for source, expected in (
                ('Connectivity in <span style="font-variant:small-caps;">Early</span>-Stage Disease',
                 'Connectivity in Early-Stage Disease'),
                ('<span>StimFit—</span>an approach', 'StimFit—an approach'),
                ('A &amp; B: x &lt; 2, y > 3; H<sub>2</sub>O', 'A & B: x < 2, y > 3; H2O'),
                ('Comparing x < y and z > 1', 'Comparing x < y and z > 1')):
            with self.subTest(source=source):
                self.assertEqual(sync.publication(item(title=source))["title"], expected)

    def test_explicit_venue_uses_structured_fields_and_plain_text(self):
        for item_type, field, source, expected in (
                ("journalArticle", "publicationTitle", "<i>Brain</i> &amp; Behavior", "Brain & Behavior"),
                ("preprint", "repository", "<span>medRxiv</span>", "medRxiv"),
                ("conferencePaper", "proceedingsTitle", "Annual <b>Meeting</b>", "Annual Meeting"),
                ("bookSection", "bookTitle", "<i>A Book</i>", "A Book"),
                ("book", "publisher", "Publisher", "")):
            value = item(item_type=item_type)
            del value["data"]["publicationTitle"]
            value["data"][field] = source
            with self.subTest(item_type=item_type):
                self.assertEqual(sync.publication(value)["journal"], expected)
        value = item()
        value["data"]["publicationTitle"] = ""
        value["data"]["repository"] = "medRxiv"
        self.assertEqual(sync.publication(value)["journal"], "medRxiv")
        del value["data"]["repository"]
        content, _ = sync.bibliography([value])
        self.assertTrue(content.decode().endswith("  journal: ''\n"))

    def test_same_date_preserves_previous_key_order_and_keeps_duplicate_titles(self):
        previous = "- key: ZZZZ9999\n- key: ABCD1234\n"
        records = [item(), item("ZZZZ9999"), item("BBBB2222"), item("CCCC3333", "2026")]
        content, count = sync.bibliography(records, previous)
        keys = [line[7:] for line in content.decode().splitlines() if line.startswith("- key: ")]
        self.assertEqual(keys, ["CCCC3333", "ZZZZ9999", "ABCD1234", "BBBB2222"])
        self.assertEqual(count, 4)

    def test_non_publication_items_are_ignored_and_empty_snapshot_is_refused(self):
        note = item("NOTE1234", item_type="note")
        content, count = sync.bibliography([note, item()])
        self.assertEqual(count, 1)
        self.assertNotIn(b"NOTE1234", content)
        with self.assertRaises(sync.SyncError):
            sync.bibliography([note])

    def test_citation_entities_are_safe_and_inline_formatting_survives(self):
        value = item()
        value["bib"] = ('<div class="csl-entry">A &amp; B: &lt;value&gt; '
                        '<span style="color:red" onclick="bad()"><i>Journal</i></span> '
                        '<a href="https://doi.org/10.1/test?a=1&amp;b=2">link</a></div>')
        citation = sync.publication(value)["citation"]
        self.assertIn('A &amp; B: &lt;value&gt;', citation)
        self.assertIn('<span><i>Journal</i></span>', citation)
        self.assertIn('href="https://doi.org/10.1/test?a=1&amp;b=2"', citation)
        self.assertNotIn("onclick", citation)
        self.assertNotIn("style=", citation)

    def test_invalid_or_unsafe_citation_is_rejected(self):
        for bib in ('<div class="csl-entry"><script>bad()</script></div>',
                    '<div class="csl-entry"><a href="javascript:bad()">bad</a></div>',
                    '<div class="csl-entry"><i>unclosed</div>',
                    '<div class="csl-entry">one</div><div class="csl-entry">two</div>'):
            with self.subTest(bib=bib), self.assertRaises(sync.SyncError):
                sync.CitationParser().citation(bib)


class NetworkTests(unittest.TestCase):
    next_url = f"https://api.zotero.org/groups/{sync.GROUP_ID}/items/top?start=100"

    def test_pagination_requires_exact_total_and_unique_keys(self):
        transport = Transport(Response([item()], total=2, next_url=self.next_url),
                              Response([item("BBBB2222")], total=2))
        client = sync.ZoteroClient(opener=transport)
        items, version = client.fetch()
        self.assertEqual([row["key"] for row in items], ["ABCD1234", "BBBB2222"])
        self.assertEqual(version, 137)
        self.assertIn("limit=100", transport.requests[0].full_url)
        self.assertIn("style=apa-6th-edition", transport.requests[0].full_url)
        for responses in ([Response([item()], total=2)],
                          [Response([item()], total=2, next_url=self.next_url), Response([item()], total=2)]):
            with self.subTest(responses=responses), self.assertRaises(sync.SyncError):
                sync.ZoteroClient(opener=Transport(*responses)).fetch()

    def test_changed_version_restarts_instead_of_mixing_pages(self):
        transport = Transport(Response([item()], version=137, total=2, next_url=self.next_url),
                              Response([item("BBBB2222")], version=138, total=2),
                              Response([item("CCCC3333")], version=139))
        sleeps = []
        result, version = sync.ZoteroClient(opener=transport, sleep=sleeps.append).fetch(130)
        self.assertEqual([r["key"] for r in result], ["CCCC3333"])
        self.assertEqual(version, 139)
        self.assertEqual(sleeps, [1])
        self.assertEqual(transport.requests[0].get_header("If-modified-since-version"), "130")
        self.assertIsNone(transport.requests[2].get_header("If-modified-since-version"))

    def test_retry_after_and_successful_backoff_are_honored(self):
        busy = urllib.error.HTTPError(self.next_url, 429, "busy", {"Retry-After": "3", "Backoff": "7"}, None)
        transport = Transport(busy, Response([item()], total=2, next_url=self.next_url,
                                            headers={"Backoff": "4"}),
                              Response([item("BBBB2222")], total=2))
        sleeps = []
        sync.ZoteroClient(opener=transport, sleep=sleeps.append).fetch()
        self.assertEqual(sleeps, [7, 4])

    def test_network_retries_are_bounded(self):
        transport = Transport(*[urllib.error.URLError("offline") for _ in range(5)])
        sleeps = []
        with self.assertRaisesRegex(sync.SyncError, "after 5 attempts"):
            sync.ZoteroClient(opener=transport, sleep=sleeps.append).fetch()
        self.assertEqual(sleeps, [1, 2, 4, 8])

    def test_optional_secret_is_header_only_and_cross_origin_next_is_blocked(self):
        transport = Transport(Response([item()], total=2, next_url="https://example.com/items"))
        client = sync.ZoteroClient(api_key="secretForTest", opener=transport)
        with self.assertRaisesRegex(sync.SyncError, "pagination URL"):
            client.fetch()
        self.assertEqual(len(transport.requests), 1)
        request = transport.requests[0]
        self.assertEqual(request.get_header("Zotero-api-key"), "secretForTest")
        self.assertNotIn("secretForTest", request.full_url)
        self.assertEqual(request.get_header("Zotero-api-version"), "3")
        self.assertIsNone(sync.NoRedirect().redirect_request(request, None, 302, "", {}, "https://example.com"))

    def test_wrong_library_and_invalid_json_fail_closed(self):
        wrong = item()
        wrong["library"]["id"] = 1
        response = Response([])
        response.body = b"not json"
        for value in (Response([wrong]), response):
            with self.subTest(value=value), self.assertRaises(sync.SyncError):
                sync.ZoteroClient(opener=Transport(value)).fetch()


class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.output = Path(self.temp.name) / "publications.yaml"
        self.state = Path(self.temp.name) / "state.json"

    def test_dry_run_writes_neither_snapshot_nor_state(self):
        self.output.write_bytes(b"old snapshot\n")
        self.state.write_bytes(b"old state\n")
        message = sync.sync(self.output, self.state, dry_run=True, client=StubClient([item()]))
        self.assertIn("no files written", message)
        self.assertEqual(self.output.read_bytes(), b"old snapshot\n")
        self.assertEqual(self.state.read_bytes(), b"old state\n")

    def test_successful_snapshot_enables_304_without_write_churn(self):
        sync.sync(self.output, self.state, client=StubClient([item()]))
        content, metadata = self.output.read_bytes(), self.state.read_bytes()
        times = self.output.stat().st_mtime_ns, self.state.stat().st_mtime_ns
        not_modified = urllib.error.HTTPError("https://api.zotero.org", 304, "not modified", {}, None)
        transport = Transport(not_modified)
        message = sync.sync(self.output, self.state, client=sync.ZoteroClient(opener=transport))
        self.assertIn("unchanged", message)
        self.assertEqual(transport.requests[0].get_header("If-modified-since-version"), "137")
        self.assertEqual((self.output.read_bytes(), self.state.read_bytes()), (content, metadata))
        self.assertEqual((self.output.stat().st_mtime_ns, self.state.stat().st_mtime_ns), times)

    def test_invalid_state_local_edit_or_force_requires_full_fetch(self):
        sync.sync(self.output, self.state, client=StubClient([item()]))
        self.output.write_bytes(self.output.read_bytes() + b"# local edit\n")
        client = StubClient([item()])
        sync.sync(self.output, self.state, client=client)
        self.assertIsNone(client.requested_version)
        forced = StubClient([item()])
        sync.sync(self.output, self.state, force=True, client=forced)
        self.assertIsNone(forced.requested_version)

    def test_older_mapping_schema_requires_full_fetch(self):
        sync.sync(self.output, self.state, client=StubClient([item()]))
        metadata = json.loads(self.state.read_text())
        metadata["schema"] = sync.SCHEMA - 1
        self.state.write_text(json.dumps(metadata))
        client = StubClient([item()])
        sync.sync(self.output, self.state, client=client)
        self.assertIsNone(client.requested_version)

    def test_request_or_validation_failure_preserves_both_files(self):
        sync.sync(self.output, self.state, client=StubClient([item()]))
        old = self.output.read_bytes(), self.state.read_bytes()
        malformed = copy.deepcopy(item())
        del malformed["bib"]
        for client in (StubClient(sync.SyncError("offline")), StubClient([malformed]), StubClient([])):
            with self.subTest(client=client), self.assertRaises(sync.SyncError):
                sync.sync(self.output, self.state, force=True, client=client)
            self.assertEqual((self.output.read_bytes(), self.state.read_bytes()), old)

    def test_state_changes_without_bibliography_do_not_rewrite_snapshot(self):
        sync.sync(self.output, self.state, client=StubClient([item()]))
        timestamp = self.output.stat().st_mtime_ns
        result = sync.sync(self.output, self.state, client=StubClient([item()], version=138))
        self.assertIn("bibliography unchanged", result)
        self.assertEqual(self.output.stat().st_mtime_ns, timestamp)
        self.assertEqual(json.loads(self.state.read_text())["library_version"], 138)

    def test_cli_failure_has_nonzero_status_and_no_secret_in_error(self):
        with mock.patch.object(sync, "sync", side_effect=sync.SyncError("Zotero returned HTTP 403")), \
                mock.patch("sys.stderr", new_callable=io.StringIO) as stderr:
            self.assertEqual(sync.main([]), 1)
            self.assertEqual(stderr.getvalue(), "Zotero sync failed: Zotero returned HTTP 403\n")


if __name__ == "__main__":
    unittest.main()
