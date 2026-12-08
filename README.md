# Institute for Network Stimulation (Netstim)

> [!WARNING]
> **Under construction.** This repository contains the upcoming Netstim website.
> Visit **[www.netstim.org](https://www.netstim.org/)** for the official website of the Institute for Network Stimulation.
> The [GitHub Pages preview](https://netstim.github.io/netstim-website/) is a work in progress and may contain incomplete or outdated information.

The site is built with Hugo. GitHub Actions builds the preview from `main`.

Publications are synchronized from the [Netstim Zotero group](https://www.zotero.org/groups/5249585/netstim_publications)
once a day. A changed bibliography triggers the normal checks and deployment of both previews;
unchanged checks do not rebuild the site. See [publication sync and maintenance](scripts/publications/README.md).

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
```

`check-site.py` also confirms that every address of the old WordPress site (`tests/old-routes.json`) still
answers. The checks use only the Python standard library. Browser tests use Node 22, Playwright 1.48.2, and axe-core 4.10.3. Install the locked dependencies with `npm ci` and `npx playwright install --with-deps chromium webkit` on CI. With the existing audit tools installed locally, set `NODE_PATH=/tmp/ldbs-audit/scripts/node_modules` and point `AXE_SCRIPT` at the local axe bundle.

```sh
node .github/scripts/check-browser.mjs public https://www.netstim.org/ /tmp/netstim-browser
node .github/scripts/check-interactions.mjs public
node .github/scripts/check-interactions.mjs /tmp/netstim-preview https://netstim.github.io/netstim-website/
node tests/test_csp_browser.mjs public
```

## Deployment package

Build with the production defaults and package every file in `public/` including `.htaccess`, which Hugo
generates (`layouts/home.htaccess`): security headers and a 301 for every old address. Production Apache 2.4
uses `mod_rewrite`, `mod_headers`, and directory indexes. The build keeps manuscript URLs absolute, so their
separately hosted files need to stay reachable. On the GitHub Pages preview, forwarding pages stand in for
the 301s.

The Jobs contact form also needs PHP on the destination server. Copy the contents of `server/contact/`
(including its dotfiles) to `public/contact/` before packaging a production build. The Hetzner workflow
does this automatically; the GitHub Pages build links to that hosted form. See [form deployment and testing](server/README.md).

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
