#!/bin/bash
# Reviewable local installer; it never downloads or prints pairing secrets.
set -euo pipefail
umask 077
if [[ $(id -u) != 0 ]]; then
  printf '%s\n' 'Bitte lokal auf dem Pi mit sudo bash install.sh starten.' >&2
  exit 1
fi
for dependency in python3 openssl systemctl useradd getent install; do
  command -v "$dependency" >/dev/null || { printf 'Fehlt: %s\n' "$dependency" >&2; exit 1; }
done
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if ! getent passwd silbenserver >/dev/null; then
  useradd --system --user-group --home-dir /var/lib/silbenserver --no-create-home --shell /usr/sbin/nologin silbenserver
fi
# setup refuses differing existing configuration or partial identity state.
# No certificate, token, identity or session database is replaced on reruns.
python3 "$source_dir/server.py" --state-dir /var/lib/silbenserver setup "$@"
chown -R silbenserver:silbenserver /var/lib/silbenserver
chmod 0700 /var/lib/silbenserver
install -d -m 0755 /opt/silbenserver
install -m 0644 "$source_dir/server.py" /opt/silbenserver/server.py
install -m 0644 "$source_dir/silbenserver.service" /etc/systemd/system/silbenserver.service
systemctl daemon-reload
systemctl enable silbenserver.service
systemctl restart silbenserver.service
printf '%s\n' 'Installiert. Verbindungscode nur lokal aus /var/lib/silbenserver/connection-code.txt ablesen.'
