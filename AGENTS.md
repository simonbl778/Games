# Games: Hinweise für weitere Änderungen

## Silbengenerator: vorhandenes privates Schlüsselbackup

- Für Silbengenerator-APKs zuerst `android/signing-backup.json` lesen. Es verweist auf das bereits vorhandene private Google-Drive-Backup ab Version 1.1.0; Zertifikatsabdruck und Archiv-Prüfsumme sind öffentlich, der Inhalt ist geheim.
- Bei einem neuen Arbeitsbereich dieses Backup über den Drive-Connector wiederherstellen und seine Eigentümerfreigabe sowie die Signatur gegen `android/release.json` prüfen. ZIP-Suchtreffer sind in der allgemeinen Drive-Suche möglicherweise ausgefiltert; der gespeicherte Datei-Verweis ist maßgeblich.
- Die enthaltenen `silbengenerator-release.jks` und `signing.json` außerhalb des Repositorys ablegen und `android/build.py --signing-dir` auf dieses Verzeichnis verweisen lassen. Nie einen Ersatzschlüssel für ein normales Update erzeugen oder Schlüsseldateien veröffentlichen.

## Rechnen Rico 1 (früher Blitzblickzahlen): APK-Signatur dauerhaft wiederverwenden

- Die App heißt ab Version **1.4.0 Rechnen Rico 1**. Ihr dauerhafter Paketname ist `de.simonbl778.rechnenrico1`; der frühere Paketname `de.simonbl778.blitzblickzahlen` gehört zur alten, getrennt installierbaren App. Ab 1.4.0 nicht erneut wechseln.
- Für den einmaligen Wechsel auf den separaten Paketnamen wurde `--allow-new-application-id` verwendet. Bei normalen Updates nicht verwenden.
- Der Quellpfad `android/blitzblickzahlen/`, die Webroute und der Schlüsselalias `blitzblickzahlen` bleiben aus Kompatibilitätsgründen bestehen.
- Die aktuelle Signatur gilt ab APK-Version **1.2.1**. Die bisherigen Dateien unter `docs/downloads/` sind öffentlich; private Schlüssel gehören niemals dorthin.
- **Vor jedem APK-Build** `android/blitzblickzahlen/signing-backup.json` lesen. Die Datei enthält den privaten Google-Drive-Speicherort und den öffentlichen Zertifikat-Fingerabdruck, keine Schlüssel oder Passwörter.
- Fehlen die lokalen Signierdateien nach einem neuen Arbeitsbereich, das vorhandene private Drive-Backup wiederherstellen. Metadaten und Eigentümerfreigabe lesen, die ZIP über den Google-Drive-Connector als Datei herunterladen und mit `scripts/restore-apk-signing.py` nach außerhalb des Repositorys entpacken. Das Skript prüft Backup-Prüfsumme und Signaturidentität.
- Anschließend mit `--signing-dir` auf dieses Verzeichnis bauen. Ein normaler Versionswechsel braucht keinen neuen Schlüssel und keine erneute Deinstallation.
- `--allow-new-signing-key` nur bei ausdrücklich vom Benutzer gewünschtem Schlüsselwechsel verwenden. Die Zustimmung zum Wechsel auf Version 1.2.1 ist keine pauschale Zustimmung zu zukünftigen Wechseln.
- `release.p12`, `password.txt` und das private Backup niemals in Git, die Website, die APK oder das öffentliche Download-ZIP übernehmen. Keine privaten Schlüssel- oder Passwortwerte in Chat oder Toolausgaben ausgeben.
- Auch temporäre signierte Download-URLs (`download_url`) und komplette Datei-Referenzobjekte mit solchen URLs nicht ausgeben. Für den Download eine materialisierte Datei oder die Sediment-Datei-ID verwenden.
- Nach Änderungen an Spieldateien Service-Worker-Version erhöhen; für eine neue APK auch `versionCode`, `versionName` und Downloadlinks anpassen. `npm test`, `npm run check` und `npm run check:apk` prüfen.
