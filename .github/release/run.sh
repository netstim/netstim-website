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
"${ssh_site[@]}" "cd '$dev' && cd .. && (python3 --version || true) && (tar --version | head -1 || true) && du -sk . 2>/dev/null | cut -f1 | sed 's/^/Site KiB /'"
