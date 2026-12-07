#!/usr/bin/env python3
"""Fetch the citation data of the Publications page from Google Scholar and OpenAlex.

Nothing here runs in the site build: run it by hand, look at what it prints, and commit the three
files it writes. Run it again whenever papers were added to data/publications.yaml, and every few
months so that the numbers stay current. Only the Python standard library is used.

    python3 scripts/publications/fetch_metrics.py                      # both sources
    python3 scripts/publications/fetch_metrics.py --only scholar       # one of them
    python3 scripts/publications/fetch_metrics.py --only scholar --scholar-page saved.html

What it asks, and what it writes:

data/publication_scholar.json                                   (Google Scholar)
    The numbers people know: the citations, the h-index and the citations per year of the profile
    SCHOLAR_PROFILE (the lab head's public profile, the one his page links to), and the citation
    counts of the profile's hundred most-cited papers, each matched to its entry in
    data/publications.yaml by its title. The page shows these numbers where it has them.
    Google Scholar has no interface for programs. This script asks for ONE page, the profile itself,
    which Google's robots.txt allows; it does not page through the list (robots.txt forbids that, so
    the hundred most-cited papers are all there is), and it does nothing to get around a refusal.
    Scholar answers a script from an ordinary computer most of the time and refuses the servers of
    GitHub, so this cannot run in CI. If it refuses here: open the profile in a browser with
    "&pagesize=100" at the end of the address, save the page, and pass the file with --scholar-page.
    The numbers are those of the profile, which holds a few items that the page's list does not.

The other two files are made from OpenAlex (https://openalex.org, CC0), which knows which paper
cites which:

data/publication_metrics.json
    For every paper in data/publications.yaml (found by its DOI; a paper without a DOI by its exact
    title): the OpenAlex work, how often it is cited in total, and how often in each year. OpenAlex
    gives the per-year counts for about the last ten years only, so the page's chart starts there.
    The page's totals, its chart and its list of most-cited papers are made from this file when the
    site is built (layouts/_partials/bibliography.html), for the papers the page shows.

assets/data/publication-network.json
    The citation network the page draws (assets/js/publications-metrics.js):
      papers   the lab's papers that OpenAlex knows: [OpenAlex work, citations, year of publication].
               The page finds a paper's row by the work (`data-work` on the row), so a paper that the
               page does not list is not drawn
      cites    [a, b]: paper a cites paper b (positions in `papers`), from each work's reference list
      citing   for each of the lab's NETWORK_PAPERS most-cited papers, the NETWORK_CITING most-cited
               works that cite it: title, authors ("Surname AB, … Surname CD"), journal, year, DOI,
               citations, and `cites`, the positions in `papers` of the lab papers it cites.
               A citing work that is itself one of the lab's papers is not listed twice: it is a
               link in `cites`.

Requests to OpenAlex: one per 40 papers, one per paper without a DOI, and one per paper of the
network's core (about 70 in all). OpenAlex answers a few hundred requests a day without a key; set
OPENALEX_API_KEY to use your own (https://openalex.org/settings/api). No address or name is sent with
any request; Google Scholar is sent the profile's public address and nothing else.
"""
import argparse
import datetime
import difflib
import html
import json
import os
import pathlib
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
PUBLICATIONS = ROOT / "data" / "publications.yaml"
METRICS = ROOT / "data" / "publication_metrics.json"
NETWORK = ROOT / "assets" / "data" / "publication-network.json"
SCHOLAR = ROOT / "data" / "publication_scholar.json"

SCHOLAR_PROFILE = "1jF_5-0AAAAJ"   # scholar.google.com/citations?user=…, as linked on the lab head's page
SCHOLAR_URL = "https://scholar.google.com/citations?user="
SCHOLAR_ROWS = 100                 # the most papers the profile page lists
NEAR = 0.93                        # how alike two spellings of a title must be to count as one paper
# A paper that Google Scholar lists under another title than data/publications.yaml: Scholar's title, the key here.
SCHOLAR_SAME = {
    "Probabilistic Sweetspots Predict Motor Outcome for DBS in Parkinson's Disease": "PQH6GRX6",
}

API = "https://api.openalex.org/works"
BATCH = 40             # DOIs per request
NETWORK_PAPERS = 60    # the lab's most-cited papers whose citing works are fetched
NETWORK_CITING = 10    # the most-cited citing works kept for each of them
AUTHORS_SHOWN = 3      # authors named before "…" in a citing work's author line
PAUSE = 0.12           # seconds between requests
AGENT = "publication-metrics/1.0"


def get(params):
    """One request to OpenAlex; waits and tries again when the service is busy."""
    key = os.environ.get("OPENALEX_API_KEY")
    if key:
        params = {**params, "api_key": key}
    url = API + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": AGENT})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=40) as response:
                time.sleep(PAUSE)
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt == 4:
                raise SystemExit(f"OpenAlex answered {error.code} for {url.split('api_key=')[0]}\n{error.read()[:400].decode(errors='replace')}")
        except (urllib.error.URLError, TimeoutError) as error:
            if attempt == 4:
                raise SystemExit(f"OpenAlex could not be reached: {error}")
        time.sleep(2 ** attempt)


def papers():
    """Key, DOI, title and year of every entry of data/publications.yaml, in the file's order."""
    found = []
    for block in re.split(r"(?m)^- key: ", PUBLICATIONS.read_text(encoding="utf-8"))[1:]:
        key = block.split("\n", 1)[0].strip().strip("'\"")
        flat = re.sub(r"\s*\n\s+", " ", block)
        doi = re.search(r'href="https?://(?:dx\.)?doi\.org/([^"]+)"', flat)
        title = re.search(r"\btitle: (.*?) (?:date|citation):", flat)
        text = title.group(1).strip() if title else ""
        if len(text) > 1 and text[0] == text[-1] and text[0] in "'\"":
            text = text[1:-1].replace("''", "'")
        year = re.search(r"\bdate: '?(\d{4})", flat)
        found.append({"key": key, "doi": urllib.parse.unquote(doi.group(1)).lower() if doi else "", "title": text, "year": int(year.group(1)) if year else 0})
    return found


def fold(text):
    """A title reduced to its letters and digits, for comparing two spellings of it."""
    text = unicodedata.normalize("NFKD", text or "")
    return re.sub(r"[^a-z0-9]+", "", "".join(c for c in text if not unicodedata.combining(c)).lower())


def short_id(work):
    return str(work.get("id") or "").rstrip("/").rsplit("/", 1)[-1]


def initials(name):
    """"Andreas Horn" as "Horn A", as the page writes the lab's own papers."""
    parts = [p for p in re.split(r"\s+", (name or "").strip()) if p]
    if len(parts) < 2:
        return name or ""
    given = "".join(p[0] for p in parts[:-1] if p[0].isalpha()).upper()
    return f"{parts[-1]} {given}".strip()


def author_line(work):
    names = [initials((a.get("author") or {}).get("display_name")) for a in work.get("authorships") or []]
    names = [n for n in names if n]
    if len(names) > AUTHORS_SHOWN + 1:
        names = names[:AUTHORS_SHOWN] + ["… " + names[-1]]
    return ", ".join(names)


def scholar_page(saved):
    """The profile page of SCHOLAR_PROFILE: asked for once, or read from a page saved in a browser."""
    if saved:
        data = pathlib.Path(saved).read_bytes()
        try:
            return data.decode("utf-8")
        except UnicodeDecodeError:
            return data.decode("latin-1")
    url = f"{SCHOLAR_URL}{SCHOLAR_PROFILE}&hl=en&pagesize={SCHOLAR_ROWS}"
    request = urllib.request.Request(url, headers={"Accept": "text/html", "Accept-Language": "en", "User-Agent": AGENT})
    try:
        with urllib.request.urlopen(request, timeout=40) as response:
            return response.read().decode(response.headers.get_content_charset() or "utf-8", errors="replace")
    except (urllib.error.URLError, TimeoutError) as error:
        raise SystemExit(f"Google Scholar did not answer ({error}). Nothing was written; see --scholar-page at the top of this file.")


def text_of(markup):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", markup))).strip()


def lacks_subtitle(short, long):
    """True when `long` is `short` and a subtitle: the same words, then a colon, a full stop, a dash or a bracket."""
    start, rest = fold(short), ""
    if len(start) < 30 or not fold(long).startswith(start):
        return False
    seen = 0
    for at, char in enumerate(long):
        seen += len(fold(char))
        if seen >= len(start):
            rest = long[at + 1:].lstrip()
            break
    return rest[:1] in tuple(":.?–—-(")


def same_paper(row, listed, folded):
    """The entries of data/publications.yaml that are this row of the profile, and how they were found."""
    title = row["title"]
    if title in SCHOLAR_SAME:
        return [p for p in listed if p["key"] == SCHOLAR_SAME[title]], "named"
    name = fold(title)
    if name in folded:
        return folded[name], "same"
    in_year = [p for p in listed if not row["year"] or not p["year"] or abs(p["year"] - row["year"]) <= 1]
    # Scholar cuts a long title short and ends it with "…"
    if title.endswith("…") and len(name) >= 30:
        longer = {fold(p["title"]) for p in in_year if fold(p["title"]).startswith(name)}
        if len(longer) == 1:
            return folded[longer.pop()], "cut short"
    # one of the two has a subtitle that the other lacks
    with_subtitle = {fold(p["title"]) for p in in_year if lacks_subtitle(title, p["title"]) or lacks_subtitle(p["title"], title)}
    if len(with_subtitle) == 1:
        return folded[with_subtitle.pop()], "subtitle"
    # a slightly different spelling
    score, other = max(((difflib.SequenceMatcher(None, name, fold(p["title"])).ratio(), fold(p["title"])) for p in in_year), default=(0, ""))
    if score >= NEAR:
        return folded[other], "near"
    return [], ""


def scholar(listed, saved=None):
    """Write data/publication_scholar.json from the profile page."""
    page = scholar_page(saved)
    figures = [int(n) for n in re.findall(r'<td class="gsc_rsb_std">(\d+)</td>', page)]
    if 'id="gsc_prf_in"' not in page or len(figures) < 6:
        raise SystemExit("Google Scholar did not send the profile page (it refuses scripts at times). Nothing was written; see --scholar-page at the top of this file.")
    citations, _, h_index, _, i10_index, _ = figures[:6]

    # the chart: its years, and one bar per year that has citations (z-index counts the years from the right)
    years = [int(y) for y in re.findall(r'<span class="gsc_g_t"[^>]*>(\d{4})</span>', page)]
    by_year = {str(year): 0 for year in years}
    for place, count in re.findall(r'class="gsc_g_a"[^>]*z-index:(\d+)[^>]*><span class="gsc_g_al">(\d+)</span>', page):
        if 1 <= int(place) <= len(years):
            by_year[str(years[len(years) - int(place)])] = int(count)

    rows = []
    for row in re.findall(r'<tr class="gsc_a_tr">(.*?)</tr>', page, re.S):
        title = re.search(r'class="gsc_a_at"[^>]*>(.*?)</a>', row, re.S)
        cited = re.search(r'class="gsc_a_ac[^"]*"[^>]*>(\d+)</a>', row)
        year = re.search(r'class="gsc_a_h gsc_a_hc[^"]*"[^>]*>(\d{4})</span>', row)
        if title and cited:
            rows.append({"title": text_of(title.group(1)), "cited_by": int(cited.group(1)), "year": int(year.group(1)) if year else 0})

    # each of Scholar's papers to its entry here: the same title, or nearly the same title in the same year (±1)
    folded = {}
    for paper in listed:
        folded.setdefault(fold(paper["title"]), []).append(paper)
    works, near, unknown = {}, [], []
    for row in rows:
        same, how = same_paper(row, listed, folded)
        if not same:
            unknown.append(row)
            continue
        if how == "near":
            near.append((row["title"], same[0]["title"]))
        for paper in same:   # an entry that Zotero holds twice gets the number under both keys
            # two of Scholar's rows for one paper (a preprint beside the article): the higher count, not their sum
            works[paper["key"]] = max(works.get(paper["key"], 0), row["cited_by"])

    SCHOLAR.write_text(json.dumps({
        "source": "Google Scholar",
        "profile": SCHOLAR_URL + SCHOLAR_PROFILE,
        "fetched": datetime.date.today().isoformat(),
        "citations": citations,
        "h_index": h_index,
        "i10_index": i10_index,
        "by_year": by_year,
        "works": works,
    }, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print(f"Google Scholar: {citations:,} citations, h-index {h_index}, i10-index {i10_index}; citations per year {years[0] if years else '?'} to {years[-1] if years else '?'}")
    print(f"  {len(rows)} papers on the profile page, {len(rows) - len(unknown)} of them found in {PUBLICATIONS.relative_to(ROOT)}")
    print(f"  wrote {SCHOLAR.relative_to(ROOT)}")
    if near:
        print("\n  Matched by a title that is spelled a little differently (check these):")
        for theirs, ours in near:
            print(f"    {theirs}\n      = {ours}")
    if unknown:
        print("\n  On the profile, not in the list here (no count is taken from these; a paper that has\n  another title here can be named in SCHOLAR_SAME at the top of this file):")
        for row in unknown:
            print(f"    {row['cited_by']:>5}  {row['year'] or '    '}  {row['title'][:84]}")
    print()


def main():
    options = argparse.ArgumentParser(description="Fetch the citation data of the Publications page.")
    options.add_argument("--only", choices=("scholar", "openalex"), help="ask one source only")
    options.add_argument("--scholar-page", metavar="FILE", help="read the Google Scholar profile from a page saved in a browser instead of asking for it")
    asked = options.parse_args()

    listed = papers()
    print(f"{len(listed)} entries in {PUBLICATIONS.relative_to(ROOT)}")
    if asked.only != "openalex":
        scholar(listed, asked.scholar_page)
    if asked.only == "scholar":
        return 0

    # 1. the lab's papers, by DOI
    by_doi = {}
    dois = sorted({p["doi"] for p in listed if p["doi"]})
    select = "id,doi,display_name,publication_year,cited_by_count,counts_by_year,referenced_works"
    for start in range(0, len(dois), BATCH):
        batch = dois[start:start + BATCH]
        answer = get({"filter": "doi:" + "|".join(batch), "select": select, "per-page": 100})
        for work in answer.get("results") or []:
            doi = str(work.get("doi") or "").lower().replace("https://doi.org/", "")
            # a DOI that OpenAlex lists for two works: keep the one that is cited more
            if doi and (doi not in by_doi or (work.get("cited_by_count") or 0) > (by_doi[doi].get("cited_by_count") or 0)):
                by_doi[doi] = work
        print(f"  papers {min(start + BATCH, len(dois))}/{len(dois)}", end="\r")
    print()

    works = {}       # Zotero key -> OpenAlex work
    missing = []
    for paper in listed:
        work = by_doi.get(paper["doi"]) if paper["doi"] else None
        if not work and paper["title"]:
            # no DOI, or a DOI that OpenAlex does not know: the work with exactly this title
            query = re.sub(r"[^\w\s]+", " ", paper["title"].replace("ﬁ", "fi").replace("ﬂ", "fl"))
            answer = get({"filter": "title.search:" + query, "select": select, "per-page": 5, "sort": "cited_by_count:desc"})
            same = [w for w in answer.get("results") or [] if fold(w.get("display_name")) == fold(paper["title"])]
            work = same[0] if same else None
        if work:
            works[paper["key"]] = work
        else:
            missing.append(paper)

    metrics = {}
    for key, work in works.items():
        years = {str(item["year"]): int(item["cited_by_count"]) for item in work.get("counts_by_year") or [] if item.get("cited_by_count")}
        metrics[key] = {"openalex": short_id(work), "cited_by": int(work.get("cited_by_count") or 0), "by_year": dict(sorted(years.items()))}

    # 2. which of the lab's papers cite which: one node per OpenAlex work (Zotero holds a few papers twice)
    node_of = {}     # OpenAlex id -> position in `keys`
    keys = []
    for paper in listed:
        work = works.get(paper["key"])
        if work and short_id(work) not in node_of:
            node_of[short_id(work)] = len(keys)
            keys.append(paper["key"])
    cites = set()
    for key in keys:
        source = node_of[short_id(works[key])]
        for reference in works[key].get("referenced_works") or []:
            target = node_of.get(str(reference).rstrip("/").rsplit("/", 1)[-1])
            if target is not None and target != source:
                cites.add((source, target))

    # 3. the works that cite the lab's most-cited papers
    core = sorted(keys, key=lambda k: -metrics[k]["cited_by"])[:NETWORK_PAPERS]
    citing = {}
    for n, key in enumerate(core, 1):
        target = node_of[short_id(works[key])]
        answer = get({
            "filter": "cites:" + short_id(works[key]),
            "sort": "cited_by_count:desc",
            "per-page": NETWORK_CITING,
            "select": "id,doi,display_name,publication_year,cited_by_count,authorships,primary_location",
        })
        for work in answer.get("results") or []:
            wid = short_id(work)
            if not wid:
                continue
            if wid in node_of:
                if node_of[wid] != target:
                    cites.add((node_of[wid], target))
                continue
            entry = citing.setdefault(wid, {
                "title": re.sub(r"<[^>]+>", "", str(work.get("display_name") or "")).strip(),
                "authors": author_line(work),
                "venue": str((((work.get("primary_location") or {}).get("source")) or {}).get("display_name") or ""),
                "year": work.get("publication_year"),
                "doi": str(work.get("doi") or "").replace("https://doi.org/", ""),
                "cited_by": int(work.get("cited_by_count") or 0),
                "cites": [],
            })
            if target not in entry["cites"]:
                entry["cites"].append(target)
        print(f"  citing works {n}/{len(core)}", end="\r")
    print()

    today = datetime.date.today().isoformat()
    METRICS.write_text(json.dumps({"source": "OpenAlex", "fetched": today, "works": metrics}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    NETWORK.parent.mkdir(parents=True, exist_ok=True)
    NETWORK.write_text(json.dumps({
        "source": "OpenAlex",
        "fetched": today,
        "papers": [[metrics[k]["openalex"], metrics[k]["cited_by"], works[k].get("publication_year")] for k in keys],
        "cites": sorted(cites),
        "citing": sorted(citing.values(), key=lambda w: -w["cited_by"]),
    }, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

    total = sum(metrics[k]["cited_by"] for k in keys)
    print(f"{len(works)} of {len(listed)} entries found ({len(keys)} works), cited {total:,} times")
    print(f"network: {len(keys)} papers, {len(cites)} links between them, {len(citing)} citing works")
    print(f"wrote {METRICS.relative_to(ROOT)} and {NETWORK.relative_to(ROOT)} ({NETWORK.stat().st_size // 1024} KB)")
    if missing:
        print("\nNot found in OpenAlex (shown without a count, and not in the network):")
        for paper in missing:
            print(f"  {paper['key']}  {paper['title'][:90]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
