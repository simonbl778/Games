# Silbenserver auf dem Raspberry Pi

Dieser kleine Server teilt abgeschlossene Silbengenerator-Übungen von **Luis** und
**Viola** zwischen Android-Handys im selben privaten WLAN. Er benutzt Python 3
(ab 3.9), SQLite und HTTPS. Es gibt keine Cloud, keinen HTTP-Port, keine
Audio-Dateien und keine gespeicherten Erkennungstexte. Jede Übung wird in der App
einzeln zum Hochladen freigegeben. Kalender, Tagessterne und Tempo-Schätzungen
berechnet die App aus den gemeinsamen unveränderlichen Sitzungen.

## Installation direkt auf dem Pi

Voraussetzung ist Raspberry Pi OS mit `python3`, `openssl` (ab 1.1.1) und systemd.
Das ZIP in einen Arbeitsordner entpacken, die Dateien prüfen und dort starten:

```bash
sudo bash install.sh
```

Der Standardname ist `https://raspberrypi.local:8765`. Wenn der Pi anders heißt
oder seine feste WLAN-Adresse verwendet werden soll, beim **ersten** Aufruf die
passende Adresse angeben. Beispielsweise:

```bash
sudo bash install.sh --endpoint https://192.168.1.50:8765 --bind 192.168.1.50
```

Alternativer Port: `--port 9876 --endpoint https://raspberrypi.local:9876`.
Die Bind-Adresse muss eine lokale IPv4-Adresse sein; ohne `--bind` ist es
`0.0.0.0`. Unabhängig davon nimmt der Server ausschließlich Verbindungen von
privaten IPv4-Netzen oder vom Pi selbst an. Handys brauchen eine direkte
WLAN-Verbindung zum Pi; WLAN-Gastnetze mit Geräte-Isolation funktionieren nicht.

Das Skript legt einen eigenen Dienstbenutzer an, kopiert das Programm nach
`/opt/silbenserver` und startet `silbenserver.service`. Ein erneuter Aufruf
aktualisiert nur Programm und Dienstdatei. Vorhandene Identität, Token,
Zertifikat und Datenbank bleiben erhalten. Abweichende Konfigurationswünsche
oder eine unvollständige vorhandene Identität führen zum Abbruch statt zu
einem heimlichen Neustart mit leerer Statistik.

## Handys verbinden

Der private Zustand liegt ausschließlich in `/var/lib/silbenserver` (Modus
`0700`), die Dateien darin in `0600`. Den Verbindungscode **lokal auf dem Pi**
öffnen:

```bash
sudo less /var/lib/silbenserver/connection-code.txt
```

Den vollständigen Code in der Android-App einfügen, auf jedem weiteren Handy
denselben Code verwenden. Er enthält die Serveradresse, eine feste Server-ID,
den SHA-256-Fingerabdruck des selbst signierten TLS-Zertifikats und einen
geheimen Zugangstoken. Die App prüft dieses Zertifikat, bevor Sitzungsdaten
gesendet werden. Den Code nicht in Git, öffentliche Downloads oder Nachrichten
übernehmen. Das Installationsskript und der Dienst drucken ihn nicht aus.

Zertifikat und Schlüssel werden einmalig mit dem installierten OpenSSL erzeugt.
Das Zertifikat gilt zehn Jahre; es wird bei Updates niemals automatisch ersetzt.
Für einen späteren bewussten Zertifikatswechsel müssen alle Handys neu gekoppelt
werden. Ein Backup umfasst den **gesamten privaten Zustandsordner**, nicht nur
die Datenbank. Vor einem dateibasierten Backup den Dienst stoppen, anschließend
wieder starten. Datenbank, Token und Schlüssel gehören nicht ins Setup-ZIP.

Status ohne Sitzungsinhalte prüfen:

```bash
sudo systemctl status silbenserver.service
sudo systemctl restart silbenserver.service
```

Es gibt keine Router-Freigabe und keinen öffentlichen Dienst. Die neue
Statistik-Synchronisierung benötigt keine Erweiterung der Mikrofon-Funktion.

## Ohne systemd ausprobieren

Zum lokalen Betrieb als normaler Benutzer (Zustand außerhalb des Quellordners):

```bash
python3 server.py --state-dir "$HOME/.local/state/silbenserver" setup
python3 server.py --state-dir "$HOME/.local/state/silbenserver" serve
```

## API und Grenzen

Nur `POST /api/v1/sync` mit `Content-Type: application/json`, `Content-Length`
und `Authorization: Bearer <Token>`. Andere Routen/Methoden werden abgelehnt;
es gibt keine CORS-Freigabe und keine Weiterleitungen. HTTPS erfordert TLS 1.2
oder neuer. Jede Antwort enthält `Content-Length` und `Connection: close`.

Anfrage: `{"sessions": [...]}`. Eine leere Liste lädt nur den bisherigen Stand.
Antwort: `{"serverId": "…", "sessions": [...], "accepted": ["…"]}`.
Die Antwort enthält den vollständigen gemeinsamen Bestand; `accepted` bestätigt
auch bereits vorhandene identische IDs bei Wiederholungen.

Jede Sitzung hat ausschließlich `version` (Ganzzahl 1), `id` (kanonische kleine
UUIDv4), `reader` (`luis`/`viola`), `startedAt` und `finishedAt` (UTC-ISO-Zeit mit
`Z`, Ende nicht vor Anfang), `day` (gültiger lokaler Abschlusstag `YYYY-MM-DD`),
`levelId` (1–64 Zeichen), `practiceMode` (`auto`/`words`/`mixed`) und `tasks`.
Eine Sitzung enthält 1–2000 Aufgaben. Jede Aufgabe enthält ausschließlich
`syllables` (1–5 Einträge, jeweils 1–24 kleine deutsche Buchstaben `a-zäöüß`),
`elapsedMs` (Ganzzahl 0–86400000), `timed` (Boolean) und `source`
(`manual`/`auto`). Bei `timed: true` muss die Zeit zwischen 200 und 10000 ms
liegen. Diese Kennzeichnung bleibt eine Schätzung des Clients, keine serverseitig
gemessene Lesegeschwindigkeit. Der lokale Abschlusstag wird unverändert geteilt.

Eine Anfrage darf höchstens 200 Sitzungen und 2 MiB enthalten. Die vollständige
Antwort ist auf 8 MiB und der Bestand auf 20000 Sitzungen begrenzt. Der Server
kürzt niemals still: bei Überschreitung antwortet er mit `507 capacity-exceeded`
und verwirft alle neuen Änderungen dieser Anfrage. Identische IDs sind
idempotent; eine abweichende Sitzung mit bestehender ID liefert
`409 session-conflict` und rollt die gesamte Anfrage zurück. Vor einer Transaktion
wird die gesamte Anfrage geprüft; unbekannte Felder, falsche Leser und ungültige
Werte liefern `422 invalid-session`. Schlüsselreihenfolge und JSON-Whitespace
spielen für identische Wiederholungen keine Rolle, Aufgabenreihenfolge und
Feldinhalte bleiben dagegen unveränderlich.

Weitere Fehler: `400 invalid-json/invalid-request`, `401 unauthorized`,
`404 not-found`, `405 method-not-allowed`, `413 request-too-large`,
`415 unsupported-media-type`, `429 rate-limited`, `503 storage-unavailable`.
Pro Quelladresse sind im Mittel 60 Anfragen/Minute mit einem anfänglichen Puffer
von 20 zulässig; höchstens 24 Verbindungen werden gleichzeitig bearbeitet.
Request-Logs sind deaktiviert. Fehlermeldungen enthalten weder Nutzdaten noch
Zugangstoken. Es gibt keine Lösch- oder Überschreib-API.

## Tests und ein sauberes Download-ZIP vorbereiten

```bash
python3 -m unittest discover -s tests -v
python3 -m py_compile server.py
bash -n install.sh
```

Das portable ZIP ausschließlich aus dieser ausdrücklichen Dateiliste bauen,
beispielsweise vom Verzeichnis `raspberry/silbenserver` aus. Der Zielpfad darf
in den öffentlichen Download-Ordner zeigen; keine privaten Zustandsdateien
hinzufügen:

```bash
python3 -m zipfile -c /tmp/Silbengenerator-Raspberry-Pi-Setup.zip server.py install.sh silbenserver.service README.md tests/test_server.py
```

Das ZIP braucht keine vorkonfigurierten Token, Zertifikate oder Datenbanken.
Jeder Pi erzeugt seine eigene Identität erst bei der Installation.
