#!/usr/bin/env bash
# Run only after the production build has passed the site and browser checks.
set -euo pipefail

tip() { git ls-remote --exit-code origin refs/heads/main | cut -f1; }
revision=$(git rev-parse HEAD)
current=$(tip)
if [[ $current != "$revision" ]]; then
  echo "Skipping a superseded revision."
  exit 0
fi
install -d public/contact
install -m 644 server/contact/{jobs.php,.htaccess,.user.ini} public/contact/
test -s public/.htaccess
test -z "$(find public -type l -print -quit)"

umask 077
private=$(mktemp -d)
trap 'rm -rf "$private"' EXIT
printf '%s\n' "${HETZNER_SSH_KEY:?}" > "$private/key"
unset HETZNER_SSH_KEY
port=${HETZNER_PORT:-222}
host=${HETZNER_HOST:?}
server="${HETZNER_USER:?}@$host"
# Same Ed25519 host key verified at the production cutover.
for attempt in 1 2 3; do
  ssh-keyscan -T 10 -t ed25519 -p "$port" "$host" > "$private/hosts" 2>/dev/null && break
done
test "$(ssh-keygen -lf "$private/hosts" | awk '{print $2}')" = 'SHA256:qbtun9o/jIP2RnelE63PtlU/uljvA9Vg+HTZt3Vw5GA'
ssh_opts=(-i "$private/key" -p "$port" -o BatchMode=yes -o IdentitiesOnly=yes
          -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$private/hosts" -o ServerAliveInterval=20)
remote() { ssh "${ssh_opts[@]}" "$server" "$@"; }

release="netstim-deploy/${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
remote "set -eu; umask 077; test ! -L netstim-deploy; mkdir -p netstim-deploy;
        test \"\$(stat -c %a netstim-deploy)\" = 700; mkdir '$release' '$release/site'"
rsync -rcpz --chmod=Du=rwx,Dgo=rx,Fu=rw,Fgo=r --link-dest=../../../public_html/sites/netstim \
  -e "ssh ${ssh_opts[*]}" public/ "$server:$release/site/"
(cd public && find . -type f -print0 | sort -z | xargs -0 sha256sum) |
  remote "cd '$release/site' && sha256sum --quiet -c - && php -l contact/jobs.php"

current=$(tip)
if [[ $current != "$revision" ]]; then
  echo "A newer main arrived during staging. Leaving production untouched."
  remote "cd '$release' && python3 - finish" < .github/scripts/publish.py
  exit 0
fi
remote "cd '$release' && python3 - publish" < .github/scripts/publish.py

origin=https://www.netstim.org
verify() {
  local path file
  for path in / /jobs/ /privacy/ /story/ /search-index.json; do
    file="public$path"
    if [[ $path == */ ]]; then file+=index.html; fi
    curl -fsS --max-time 30 --retry 2 -H 'Cache-Control: no-cache' "$origin$path" |
      cmp - "$file" || return 1
  done
  status 410 "$origin/contact/jobs.php" &&
    status 410 "$origin/contact/jobs.php" -d '' &&
    status 401 "$origin/dev/" &&
    status 301 "$origin/about-us/jobs/" &&
    status 301 'https://netstim.org/research/' &&
    status 301 'http://www.netstim.org/research/'
}
status() {
  local expected=$1
  shift
  test "$(curl -sS --max-time 20 --retry 2 -o /dev/null -w '%{http_code}' "$@")" = "$expected"
}
if ! verify; then
  echo "::error::Public checks failed. Restoring the previous Netstim files."
  remote "cd '$release' && python3 - rollback" < .github/scripts/publish.py
  exit 1
fi
remote "cd '$release' && python3 - finish" < .github/scripts/publish.py
echo "Verified $revision on $origin."
