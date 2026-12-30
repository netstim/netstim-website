set -eu -o pipefail
version=0.169.0
base="https://github.com/gohugoio/hugo/releases/download/v$version"
pkg="hugo_extended_${version}_darwin-universal.pkg"
webroot="$RUNNER_TEMP/netstim-verified"
mkdir "$webroot"
(
  cd "$RUNNER_TEMP"
  curl -fsSL --retry 3 -O "$base/$pkg"
  printf '%s  %s\n' d48dfd5adab308f941e83e48c5ba925747cf383395972278942cf526ad27cf38 "$pkg" | shasum -a 256 -c -
  pkgutil --expand-full "$pkg" verified-hugo
)
"$RUNNER_TEMP/verified-hugo/Payload/hugo" --minify --destination "$webroot"
python3 .github/scripts/check-site.py "$webroot"
cp -R server/contact "$webroot/contact"
manifest="$PWD/.github/release/new.sha256"
(
 cd "$webroot"
 shasum -a 256 -c "$manifest"
)
echo "CHECK All fourteen files match the locally tested release."
