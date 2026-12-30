set -eu -o pipefail
umask 077
cd .github/release
connection=$(mktemp -d)
trap 'rm -rf -- "$connection"' EXIT
printf '%s\n' "${HETZNER_SSH_KEY:?}" > "$connection/key"
printf '%s\n' "${HETZNER_KNOWN_HOSTS:?}" > "$connection/hosts"
unset HETZNER_SSH_KEY HETZNER_KNOWN_HOSTS
dev="${HETZNER_DEV_PATH:-public_html/dev}"
dev="${dev%/}"
[[ $dev =~ ^[a-zA-Z0-9_./-]+/dev$ && $dev != *..* ]] || { echo 'Unexpected preview path. No changes.'; exit 1; }
ssh_site=(ssh -i "$connection/key" -p "${HETZNER_PORT:-222}" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$connection/hosts" -o ServerAliveInterval=20 -o ConnectTimeout=20 "${HETZNER_USER:?}@${HETZNER_HOST:?}")
"${ssh_site[@]}" "cd '$dev' && cd .. && php" < check.php
tag="20261230-867b12d-$GITHUB_RUN_ID"
remote="cd '$dev' && cd .. && python3 -u -"
python3 pack.py backup "$tag" | "${ssh_site[@]}" "$remote" | tee "$connection/verification"
grep -Fx "READY $tag" "$connection/verification"
checksum=$(awk '/^BACKUP Verified / {print $NF}' "$connection/verification")
[[ $checksum =~ ^[0-9a-f]{64}$ ]]
python3 pack.py install "$tag" "$checksum" | "${ssh_site[@]}" "$remote"
for path in / /story/ /jobs/ /privacy/; do
  curl -fsS --retry 2 -H 'Cache-Control: no-cache' "https://www.netstim.org$path" -o "$connection/page"
  cmp "$connection/page" "$RUNNER_TEMP/netstim-verified${path}index.html"
done
test "$(curl -sS -o /dev/null -w '%{http_code}' 'https://www.netstim.org/contact/jobs.php')" = 410
test "$(curl -sS -o /dev/null -w '%{http_code}' -d '' 'https://www.netstim.org/contact/jobs.php')" = 410
echo "CLOSED Public GET and empty POST both returned HTTP 410."
