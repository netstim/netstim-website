# Institute for Network Stimulation (Netstim)

On a push to `main`, **Site checks** publishes the production build to
[www.netstim.org](https://www.netstim.org/) after all checks pass. The
[GitHub Pages preview](https://netstim.github.io/netstim-website/) and the password-protected
Hetzner preview update independently. Pull requests run the checks without publishing.

Publications are synchronized from the [Netstim Zotero group](https://www.zotero.org/groups/5249585/netstim_publications)
once a day. Only a changed bibliography triggers the normal checks and deployments.
See [publication sync and maintenance](scripts/publications/README.md).

## Build and preview

Use Hugo 0.169.0 extended with the Git history available.

```sh
hugo --gc --minify
hugo server --disableFastRender
```

Build the project preview with a trailing-slash base URL, a preview banner, and noindex.

```sh
HUGO_PARAMS_PREVIEW=true hugo --gc --minify \
  --baseURL https://netstim.github.io/netstim-website/ --destination /tmp/netstim-preview
node .github/scripts/serve.mjs 8795 /tmp/netstim-preview /netstim-website/
```

Open [the local project preview](http://127.0.0.1:8795/netstim-website/).

## Verify

```sh
python3 .github/scripts/check-site.py public
python3 .github/scripts/check-site.py /tmp/netstim-preview https://netstim.github.io/netstim-website/
python3 .github/scripts/check-design.py
python3 .github/scripts/check-css-used.py public /tmp/netstim-preview
python3 -m unittest discover -s tests -p 'test_publish.py'
```

`check-site.py` also confirms that every address of the old WordPress site (`tests/old-routes.json`) still
answers. The checks use only the Python standard library. Browser tests use Node 22, Playwright 1.48.2, and axe-core 4.10.3. Install the locked dependencies with `npm ci` and `npx playwright install --with-deps chromium webkit` on CI. With the existing audit tools installed locally, set `NODE_PATH=/tmp/ldbs-audit/scripts/node_modules` and point `AXE_SCRIPT` at the local axe bundle.

```sh
node .github/scripts/check-browser.mjs public https://www.netstim.org/ /tmp/netstim-browser
node .github/scripts/check-interactions.mjs public
node .github/scripts/check-interactions.mjs /tmp/netstim-preview https://netstim.github.io/netstim-website/
node tests/test_csp_browser.mjs public
```

## Production on Hetzner

Look for **Publish the checked production build to www.netstim.org** in **Site checks**.
To retry, run **Site checks** on `main` with **Publish** selected. A run skips publication
if a newer commit has reached `main`. The two preview workflows have their own results.

[`deploy-live.sh`](.github/scripts/deploy-live.sh) uses the Hetzner host, port, user and
SSH key below. It checks the server's pinned Ed25519 fingerprint, stages the build in
`~/netstim-deploy/<run>-<attempt>/site` and verifies every checksum before installation.
[`publish.py`](.github/scripts/publish.py) checks the existing site at
`~/public_html/sites/netstim`, verifies a private hard-link snapshot and replaces changed files
individually, assets before HTML. This relies on staging and production sharing a filesystem.
Existing files outside the package stay in place. Retire old addresses explicitly with redirects.

If installation or public checks fail, the release restores the affected files.
The two most recent successful updates keep their rollback copies under
`~/netstim-deploy/<run>-<attempt>/previous`. These snapshots protect against file replacement.
Keep independent backups for disk loss or in-place edits.

### Manual deployment package

Build with production defaults in an empty destination directory to avoid shipping stale files.
Include the generated `.htaccess` for security headers, HTTPS, the canonical hostname and old redirects. Production Apache 2.4
uses `mod_rewrite`, `mod_headers`, and directory indexes. The build keeps manuscript URLs absolute, so their
separately hosted files need to stay reachable. On the GitHub Pages preview, forwarding pages stand in for
the 301s.

The Jobs inquiry form is closed. Copy `server/contact/` (including dotfiles) to `contact/`
in the production package to overwrite the previous mailer. The generated `.htaccess` also
returns HTTP 410 for that URL. See [deployment and testing](server/README.md).

On Hetzner, the live site shares its hosting account with other sites. Back up the Netstim directory
outside the web root and verify the backup before switching releases. Preserve `dev/`,
`published_manuscripts/`, historical media in `wp-content/uploads/` and other files maintained
outside Hugo. Avoid running `rsync --delete` against the live root. Verify the homepage and its assets,
legacy addresses, HTTP 410 on `/contact/jobs.php`, HTTPS redirects and the access controls on `/dev/` after the switch.

### Staging preview on Hetzner (`/dev`)

`.github/workflows/deploy-dev.yml` builds a `noindex`, password-protected preview for
`https://www.netstim.org/dev/` on every push to `main` and syncs it with `rsync` over SSH once these
GitHub repository secrets are set:

- `HETZNER_HOST` (e.g. `fq9k.your-vhost.de`)
- `HETZNER_USER` (SSH user from konsoleH)
- `HETZNER_SSH_KEY` (private SSH key for deploys)
- `HETZNER_HTPASSWD_PATH` (absolute path to `.htpasswd` outside `public_html`, e.g. `/usr/home/<user>/.htpasswd-dev`)
- Optional: `HETZNER_PORT` (defaults to `222`), `HETZNER_DEV_PATH` (defaults to `public_html/dev`), `HETZNER_KNOWN_HOSTS`, and repository variable `HETZNER_DEV_URL` (defaults to `https://www.netstim.org/dev/`).

See [editing](docs/editing.md) (start here if you want to change something), [structure, addresses and
redirects](docs/structure.md) and [design](docs/design.md).
