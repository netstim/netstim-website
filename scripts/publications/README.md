# Publications

## Zotero is the bibliography source

Add papers and correct metadata in the [Netstim Publications group](https://www.zotero.org/groups/5249585/netstim_publications)
(group ID `5249585`). The **Sync Zotero publications** GitHub Actions workflow checks once a day.
GitHub may delay scheduled jobs, and a changed bibliography takes another few minutes to build and deploy.
To check immediately, run that workflow manually from the repository's Actions tab.

The importer reads the group's top-level items, including all pages of results, and asks Zotero for APA 6
citations to match the existing site. It writes `data/publications.yaml` and the library version/digest in
`data/publications_zotero.json`. Both files are generated; edits to the bibliography belong in Zotero.
The journal/venue is read from structured metadata so an italicized paper title is not mistaken for it.
Changes to existing Zotero records keep their keys, links, topic assignments and citation metrics on the site.

A changed bibliography is committed by the GitHub Actions bot. The sync then calls the normal **Site checks**,
**Preview on GitHub Pages**, and **Deploy preview to Hetzner (/dev)** workflows with that commit. These
explicit calls matter because a push made with `GITHUB_TOKEN` does not trigger other push workflows.
Only a changed bibliography deploys; a version update without a bibliography change just updates the state.
**Site checks** publishes the checked commit to `www.netstim.org` if it is still the tip of `main`.
The other two workflows refresh the GitHub Pages preview and `www.netstim.org/dev/`.

The group is publicly readable, so no Zotero API key is needed. If access later becomes private, add a
read-only group key as the repository Actions secret **ZOTERO_API_KEY**. The importer sends it only in an
API request header; it is never included in the website or generated data.

The last complete snapshot remains usable if Zotero is unavailable. The importer validates pagination and
the library version before replacing it; failed fetches leave it untouched. Build failures leave the
previously deployed site in place and appear in Actions. If a Zotero item referenced by a selected paper or
a research page is deleted, remove or replace that reference too; Hugo deliberately rejects missing keys.
For a transient deployment failure, use **Re-run failed jobs** on that sync run. Starting a fresh sync
without another bibliography change does not redeploy the already saved snapshot.

## Local commands

The importer needs Python 3 and only its standard library:

```sh
python3 scripts/publications/sync_zotero.py --dry-run
python3 scripts/publications/sync_zotero.py
python3 -m unittest discover -s tests -p 'test_zotero_sync.py'
```

`--force` fetches the complete library even when the saved version is unchanged. For a private group, set
`ZOTERO_API_KEY` in the environment. Never put a key in a URL or commit it to the repository.

## Curation and citation metrics

New papers appear in the full Publications list automatically. Selected papers, their pictures and order
remain curated in `data/selected_papers.yaml`. Topics remain in `data/publication_topics.yaml`; a new paper
without an assignment appears under **All topics**. Research-page paper references also use Zotero keys.
Keep existing Zotero records when correcting metadata rather than deleting and recreating them.

Citation counts and network data are a separate snapshot. Run `python3 scripts/publications/fetch_metrics.py`
when those need updating, then review and commit its outputs. A new paper does not need citation metrics
to appear in the bibliography.
