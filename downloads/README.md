# Silbengenerator als Android-App

Für das zweite Spiel: [Blitzblickzahlen als APK oder ZIP](../android/blitzblickzahlen/README.md).

**Direkter Download über die Spielseite:**
[APK herunterladen](https://silbengenerator-simonbl778.simon-bl778.chatgpt.site/downloads/silbengenerator-1.11.0.apk) ·
[ZIP zum Weitergeben](https://silbengenerator-simonbl778.simon-bl778.chatgpt.site/downloads/Silbengenerator-Android-1.11.0.zip).
Die gleichen Dateien liegen wie bei Blitzblickzahlen unter `docs/downloads/` und werden mit den Spielseiten veröffentlicht. Zum Spielen nach der Installation ist keine Anmeldung nötig.

[**Installationsdatei herunterladen**](https://github.com/simonbl778/Games/raw/refs/heads/main/docs/downloads/silbengenerator-1.11.0.apk)

**Alternative bei Downloadproblemen:** [ZIP-Datei mit APK und Anleitung herunterladen](https://raw.githubusercontent.com/simonbl778/Games/refs/heads/main/docs/downloads/Silbengenerator-Android-1.11.0.zip).
Die ZIP-Datei auf dem Handy entpacken und dann die enthaltene APK öffnen.
Falls ein Download im eingebauten Chat-Browser nicht startet, den Link über
**Im Browser öffnen** in Chrome öffnen und dort herunterladen.

Die APK kann auf OneDrive abgelegt und ihr Downloadlink per WhatsApp oder Mail
weitergegeben werden. Empfänger benötigen kein ChatGPT-Konto.

## Auf einem Handy installieren

1. Falls die alte Silbengenerator-APK (1.0.x) installiert ist, diese einmal deinstallieren. Die letzte Silben-Auswahl geht verloren; Lernstände werden nicht gespeichert.
2. Die APK auf das Android-Handy herunterladen und öffnen.
3. Falls Android nachfragt, der verwendeten App (z. B. Chrome oder OneDrive)
   erlauben, Apps aus dieser Quelle zu installieren.
4. **Installieren** antippen und danach das Symbol **Silbengenerator** öffnen.

Voraussetzung: **Android 8 oder neuer** und eine aktuelle Android-System-WebView.
Die App läuft von Anfang an offline, ohne Anmeldung, Werbung, Konten oder
zusätzliche Berechtigungen. Alle Spieldateien sind in der APK enthalten.

Die gewählte Zahl ist eine Höchstzahl. Auch bei fünf bleiben echte Wörter meist kurz. Zufallsketten haben anfänglich höchstens zwei, ab der T-Stufe höchstens drei Bausteine. In der Automatik ist bis Stufe 7 mindestens jede zweite Aufgabe ein Wort, sobald passende Wörter vorhanden sind. Ab der T-Stufe 8 sind mindestens zwei von drei Aufgaben echte Wörter, ab Stufe 13 vier von fünf, in Teil B ausschließlich echte Wörter. Die neue Übungsart lässt reine Wortübungen schon früher und den Silbenmix weiterhin in Teil B zu. Ohne Wörter bleibt die Mischung mit einer Erklärung nutzbar; der reine Wortmodus benötigt ein passendes Wort. Die jeweils neuen Lerninhalte bleiben bevorzugt.

[Didaktisches Konzept und Forschung](../docs/downloads/Silbengenerator-Lernkonzept-und-Forschung.html).

Vor dem Start **Druckschrift**, **Lateinische Ausgangsschrift (LA)** oder
**Vereinfachte Ausgangsschrift (VA)** wählen. Standard ist Druckschrift.
Beide Schreibschriften und ihre Lizenz sind lokal enthalten; Anfangsgroßbuchstaben
bleiben mit der Kette verbunden. Die LA hat die Anstriche am Wortanfang,
die VA folgt der verlinkten VA-Vorlage.

Gleiche Vokale an Silbengrenzen kommen nur als sehr seltene Ausnahme vor.
Die Farbhilfe ist standardmäßig eingeschaltet: Die zweite und vierte Silbe
erscheinen dezent rot, die übrigen dunkelgrün. Sie lässt sich vor dem Start abwählen.

## Aktualisieren

**Version 1.11.0 lässt sich direkt über bestehende APKs ab 1.1.x installieren.** Der Signierschlüssel ist unverändert. Neu sind die Silbenfarben in der Wortliste, mehr echte Wörter ab der T-Stufe und häufigere Aufgaben mit den aktuellen Lerninhalten. Noch nicht eingeführte Lautverbindungen werden auch an Silbengrenzen vermieden. Der Wortschatz für alle 19 Kapitel von Teil A wurde geprüft und erweitert. Fehlende Wort- und Endsilben sind ab Kapitel 7 sichtbar auswählbar und im vollständigen Standard enthalten; eigene Abwahlen bleiben erhalten. Das Startmenü zeigt die Anzahl passender Wörter im Spielwortschatz und eine aufklappbare alphabetische Liste. Namen und Spitznamen zählen mit. Die Übersicht aktualisiert sich bei Lernstufe, Silbenauswahl und Höchstzahl. Es gelten dieselben Regeln wie im Spiel, einschließlich des Ausschlusses von mm. Alles funktioniert offline. Auf der Startseite steht **Version 1.11.0**.

Die Ausgabe 1.1.0 ist neu signiert. Der frühere lokale Schlüssel wurde beim
Neustart der Arbeitsumgebung nicht übernommen. Beim Wechsel von 1.0.x ist
deshalb die oben beschriebene einmalige Neuinstallation erforderlich.

Für spätere Updates eine neue APK installieren, die mit demselben privaten Schlüssel signiert ist
und eine höhere Android-Versionsnummer hat. Die App dafür nicht deinstallieren,
wenn die letzte Auswahl erhalten bleiben soll. Die APK aktualisiert sich nicht
über die Web-App und nicht automatisch über den Play Store.

Die Datei mit der Endung `.sha256` enthält die Prüfsumme der APK.
Signatur, Paketinhalt, vollständige eingebettete Spieldateien und Spielregeln
wurden geprüft. Ein Lauf auf einem echten Android-Gerät steht noch aus.
