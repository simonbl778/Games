# Rechnen Rico 1 als APK

Die App enthält dieselben Spieldateien wie `docs/blitzblickzahlen/`. Sie startet ab Android 8.0 (API 26) mit aktuellem Android System WebView im Hochformat und funktioniert ab der Installation vollständig offline, ohne Browserinstallation oder ChatGPT-Anmeldung.

Die signierte Datei liegt unter [`docs/downloads/rechnen-rico-1-1.4.0.apk`](../../docs/downloads/rechnen-rico-1-1.4.0.apk). Sie enthält die Startauswahl Blitzblick / Rechnen üben. Blitzblick hat 40 Punkte als Ziel; der neue Rechenbereich bietet neun Aufgabenarten bis 10 sowie gemischte Runden, Punktehilfen und jeweils zehn gelöste Aufgaben ohne Zeitdruck. Bildkacheln erklären die Auswahl; der Aufgabenbereich teilt sich den festen Bildschirm mit den Zahlentasten, ohne beim Einblenden der Hilfe zu wachsen. Auf dem Handy öffnen und bei der Android-Nachfrage die Installation aus der verwendeten Download- oder Dateien-App zulassen. Danach über das eigene App-Symbol starten. In der Auswahl und am Spielende lässt sich die installierte APK mit **App teilen** an andere Handys weitergeben. Das Android-Menü öffnet sich dafür mit der APK-Datei als Anhang.

Als Download-Alternative gibt es `Rechnen-Rico-1-Android-1.4.0.zip` mit APK, Prüfsumme und `INSTALLATION.txt`. Dieses ZIP lässt sich wie beim Silbengenerator auf OneDrive ablegen und teilen. Auf dem Empfängerhandy entpacken und die enthaltene APK öffnen.

**Version 1.4.0 ist eine eigenständige App namens Rechnen Rico 1.** Ihr Paketname und die Teilen-Authority sind `de.simonbl778.rechnenrico1` und `de.simonbl778.rechnenrico1.apk`. Sie ersetzt die alte App mit Paketnamen `de.simonbl778.blitzblickzahlen` nicht, sondern lässt sich daneben installieren. Alte Android-Auswahleinstellungen werden nicht übernommen. Die Browser-App behält ihre bestehende Route und ihren Speicherbereich.

Die vorherige Fehlermeldung auf dem Benutzergerät enthält keinen Installationsfehlercode. Die alte APK hat gültige v2/v3-Signaturen, eine ausgerichtete unkomprimierte Ressourcentabelle und passende SDK-/Versionswerte. Ein Konflikt mit einer älteren Installation ist deshalb eine mögliche, nicht bestätigte Ursache. Der getrennte Paketname schließt diesen Konflikt mit der alten App aus. Es wurde kein privater Schlüssel ersetzt: Der gesicherte Schlüssel ab Blitzblickzahlen 1.2.1 wird weiterverwendet. Künftige Updates ab Rechnen Rico 1 1.4.0 behalten Paket und Signatur.

## Bauen

Benötigt werden Python 3, Java mit `keytool`, Android SDK Platform 35 und Build Tools 35.0.0 sowie `javac` (Java 8 oder neuer). Alternativ wird der Eclipse-Java-Compiler als Jar unterstützt; gebaut wurde mit ECJ 3.41.0 und Java 21.

```sh
npm run build:apk -- --sdk /pfad/zum/android-sdk
```

Ohne `javac`:

```sh
npm run build:apk -- --sdk /pfad/zum/android-sdk --ecj /pfad/zu/ecj-3.41.0.jar
```

`app.json` legt Paketname, Anzeigename, Download-Dateinamen, Android-Versionen und APK-Versionsnummer fest. Bei einem neuen App-Release `versionCode` erhöhen und `versionName` sowie den APK-Link in der HTML-Datei gemeinsam aktualisieren. Der Build kompiliert Java und DEX, bündelt die aktuellen HTML/JS/CSS-Dateien, richtet die APK aus und signiert und prüft sie mit `apksigner`. Er schreibt zusätzlich die SHA-256-Prüfsumme und `release.json` mit Zertifikat und Dateihashes. Die SDK-Werkzeuge und der Compiler werden nicht mit der App ausgeliefert.

## Signaturschlüssel für Updates

Der unveränderte Schlüssel ist **dauerhaft und nur für den Eigentümer in Google Drive gesichert**. [`signing-backup.json`](signing-backup.json) enthält Datei-ID, Speicherort, Backup-Prüfsumme und öffentlichen Zertifikat-Fingerabdruck. Die privaten Schlüssel- und Passwortdateien stehen nicht im Repository. `AGENTS.md` weist zukünftige Bearbeiter auf die Wiederherstellung hin.

In einer frischen Umgebung zuerst die Metadaten dieser Drive-Datei lesen und das dort referenzierte private ZIP mit dem Google-Drive-Connector als Datei herunterladen. Dann wiederherstellen:

```sh
python3 scripts/restore-apk-signing.py \
  --backup-file /privater/pfad/Blitzblickzahlen-Schluessel-PRIVAT-ab-1.2.1.zip \
  --signing-dir /privater/pfad/blitzblickzahlen-signing
npm run build:apk -- --sdk /pfad/zum/android-sdk --signing-dir /privater/pfad/blitzblickzahlen-signing
```

Das Wiederherstellungsskript prüft die ZIP-Prüfsumme und exportiert nur das öffentliche Zertifikat zum Identitätsvergleich, bevor es die Dateien übernimmt. Lokale Signierverzeichnisse müssen außerhalb des Git-Repositorys liegen. Der Build lehnt fehlende oder abweichende Signierschlüssel bei normalen Updates ab; er ersetzt sie nicht stillschweigend. `--allow-new-signing-key` ist ausschließlich für ausdrücklich genehmigte Schlüsselwechsel vorgesehen. `--allow-new-application-id` wurde nur für den separaten Paketnamen in Version 1.4.0 verwendet; normale Updates dürfen den Paketnamen nicht ändern.

Der erste genehmigte Build erzeugt `release.p12`, `password.txt` und ein separates privates Backup-ZIP. Dieses Backup darf niemals in die öffentlichen Downloads oder eine geteilte App-ZIP kopiert werden. Die Kopie in Drive übersteht die Erneuerung des Arbeitsbereichs. Für Version 1.2.1 wurde die Wiederherstellung aus Drive samt erneutem APK-Build mit identischem Zertifikat geprüft.

## Aufbau und Prüfung

- `MainActivity.java` lädt ausschließlich die eingebauten Dateien über einen lokalen HTTPS-Ursprung und stellt die native Teilen-Schaltfläche bereit. Die App fordert keine Android-Berechtigungen an; auch eine Internetberechtigung ist nicht enthalten.
- `ApkProvider.java` gibt empfangenden Apps über eine temporäre Leseberechtigung ausschließlich die eigene installierte APK frei.
- Androids Zurück-Taste führt aus einer Partie zur Aufgaben- bzw. Schwierigkeitsauswahl, danach zur Startauswahl und beendet die App von dort aus. Beim Wechsel in eine andere App wird die Partie pausiert.
- Die Website und ihre PWA bleiben separat nutzbar. Ein Website-Update ändert eine bereits installierte APK nicht; dafür eine neue APK-Version installieren.

`npm run check:apk` prüft zusätzlich die Konsistenz zwischen Paketname, App-Titel, Provider-Authority und vorhandenen DEX-Komponenten sowie die unkomprimierte ausgerichtete Ressourcentabelle. Mit verfügbarem SDK werden auch die Werte im kompilierten Android-Paket geprüft. Der Befehl prüft Prüfsumme und Inhalt der fertigen APK gegen die aktuellen Spieldateien. Der Build prüft Signatur und Ausrichtung zusätzlich mit `apksigner` und `zipalign`; die enthaltene Spiellogik und der echte UI-Controller werden mit Node getestet. In dieser Umgebung wurde kein Browser- oder Android-Gerätetest durchgeführt. Eine Installation und die native Teilen-Funktion sollten zusätzlich auf einem Android-Handy geprüft werden.
