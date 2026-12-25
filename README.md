# Games · Kleine Lernspiele

Zwei Lernspiele für Kinder, als installierbare Web-Apps für Android gebaut.
Beide verwenden dieselben ruhigen Farben, große Bedienelemente und einen eigenen Offlinecache.
Der Code wird in diesem Repository gepflegt.

| Spiel | Übung | Ausrichtung | Spieladresse über ChatGPT Sites |
| --- | --- | --- | --- |
| **Silbengenerator** | Silbenketten lesen | Querformat | https://silbengenerator-simonbl778.simon-bl778.chatgpt.site |
| **Rechnen Rico 1** | Mengen erkennen und Rechnen bis 10 üben | Hochformat | https://blitzblickzahlen-simonbl778.simon-bl778.chatgpt.site/blitzblickzahlen/ |

Die gemeinsame Startseite unter https://blitzblickzahlen-simonbl778.simon-bl778.chatgpt.site/ bietet die Auswahl beider Spiele. Der Zugriff erfolgt wie beim bisherigen Silbengenerator über das eigene ChatGPT-Konto. Für diese Spieladressen muss GitHub Pages nicht aktiviert werden.

## Silbengenerator

Eine große Silbenkette lesen, antippen und weiterlesen.

**Neu in 1.15.3** – Mit **Fertig → Nicht speichern** kannst du eine Proberunde beenden, ohne den Lesestand zu verändern. Die bisherigen Runden und deine Einstellungen bleiben erhalten. Ein Update des Raspberry Pi ist dafür nicht nötig.

![Silbengenerator im Handy-Querformat](screenshots/silbengenerator-20261028.jpg)

## Spielen

**Eigenständige Silbengenerator-App ohne ChatGPT-Anmeldung:**
[APK direkt über die Spielseite herunterladen](https://silbengenerator-simonbl778.simon-bl778.chatgpt.site/downloads/silbengenerator-1.15.4.apk) ·
[GitHub-Download](https://github.com/simonbl778/Games/raw/refs/heads/main/docs/downloads/silbengenerator-1.15.4.apk).
Diese Datei lässt sich auch auf OneDrive ablegen und per Link weitergeben.
Die App funktioniert ab Android 8 und von Anfang an vollständig offline.
Version 1.15.4 lässt sich mit derselben Signatur über bestehende APKs ab 1.1.x installieren. Die Auto-Bewertung akzeptiert exakt erkannte ganze Wörter auch ohne optionale Android-Zusatzwerte; eine aufklappbare Rückmeldung zeigt, was das Handy tatsächlich erkannt hat. Bereits enthalten sind die Silbenfarben in der Wortliste, ein höherer Wortanteil ab der T-Stufe 8, eine Gewichtung der jeweils neuen Lerninhalte und eine Prüfung auf noch unbekannte Lautverbindungen über Silbengrenzen hinweg. Ab Kapitel 7 sind passende Wort- und Endsilben sichtbar auswählbar und im vollständigen Standard enthalten. Die Wortübersicht im Startmenü bleibt erhalten: Die Anzahl passender Wörter aus dem Spielwortschatz und eine aufklappbare Liste von A bis Z berücksichtigen Lernstufe, gewählte Silben und Höchstzahl. Namen und Spitznamen zählen mit. Auf der Startseite steht **Version 1.15.4**.

Neu in 1.12.1: Bei 67, 100, 167, 200, 267, 300 … bestätigten Silben in einer Übung erscheint der bereitgestellte 6–7-Videoclip (rund fünf Sekunden). Anschließend geht die Übung automatisch weiter. Während des Videos und beim Wechsel in den Hintergrund pausieren Übungszeit und Tempomessung. Der sichtbare Zähler zählt weiterhin Silben. Das Video ist standardmäßig eingeschaltet und im Startmenü abwählbar. Die Tonoption gilt auch für das Video; ohne Ton bleibt es stumm. Clip und Wiedergabe funktionieren in der APK und nach vollständiger Offline-Speicherung der Web-App ohne Internet. Bei einem Wiedergabefehler geht die Übung weiter; „Weiterlesen“ überspringt den Clip jederzeit. Wird eine Schwelle innerhalb einer Aufgabe überschritten, erscheint der Clip nach dem Bestätigen dieser Aufgabe. Pro Schwelle erscheint er genau einmal. Der Silbenzähler beginnt mit jeder neuen Übung bei null.

Beim Wechsel von einer alten Silbengenerator-APK (1.0.x) muss die alte App einmal deinstalliert werden: Version 1.1.0 hat einen neuen Signierschlüssel, weil der frühere private Schlüssel nach dem Neustart der Build-Umgebung nicht mehr vorlag. Dabei geht nur die letzte Silben-Auswahl verloren; es gibt keine gespeicherten Lernstände. Den neuen privaten Schlüssel für künftige Updates getrennt vom öffentlichen Repository aufbewahren.
[Installation und Weitergabe](downloads/README.md) · [Android-Quellcode und Build](android/README.md)

**Silbengenerator öffnen:** https://silbengenerator-simonbl778.simon-bl778.chatgpt.site

**Rechnen Rico 1 öffnen:** https://blitzblickzahlen-simonbl778.simon-bl778.chatgpt.site/blitzblickzahlen/

Beide Spiele bieten auf ihrer Auswahlseite **Aufs Handy** zum Installieren. Nach dem vollständigen Laden zeigt **Offline bereit** an, dass das jeweilige Spiel ohne Internet genutzt werden kann. GitHub Pages bleibt eine optionale weitere Bereitstellung.

## Auf einem Android-Handy starten

1. Die veröffentlichte Spieladresse in **Google Chrome** öffnen.
2. Eine Höchstzahl von **1 bis 5** wählen und **Lesen starten** antippen.
3. Das Handy quer halten. Die App fordert beim Start Vollbild und Querformat an, soweit der Browser es erlaubt.
4. Die große Silbenkette antippen: Die nächste Kette erscheint. **Ändern** führt zur Auswahl zurück.

Für diese Browser-Installation werden keine APK, kein Android Studio, keine Entwickleroptionen und kein Play-Store-Eintrag benötigt. Rechnen Rico 1 gibt es zusätzlich als eigenständige APK zum Herunterladen und Teilen.

### Wie eine App installieren

In Chrome das Dreipunkt-Menü **⋮** öffnen und **Installieren und Verknüpfung erstellen → Installieren** auswählen. Je nach Chrome-Version heißt der Eintrag **Zum Startbildschirm hinzufügen → Installieren**. Das Spiel hat dafür auch die Schaltfläche **Aufs Handy**.

Nach der Installation über das eigene App-Symbol starten. Sobald auf der Auswahlseite **Offline bereit** angezeigt wird, sind alle notwendigen Spieldateien zwischengespeichert. Von diesem Gerät aus funktioniert das Spiel dann auch ohne Internet. Der Browser kann diese Daten entfernen, etwa wenn Website-Daten gelöscht werden. In diesem Fall einmal mit Internet neu öffnen.

Die Browseransicht in einer anderen App kann Installieren, Vollbild oder Drehen einschränken. In diesem Fall den Spiel-Link direkt in Chrome öffnen. Falls sich der Bildschirm nicht automatisch dreht, Androids automatische Drehung einschalten und das Handy drehen.

## Spielregeln

- Verfügbare Bausteine: **Mo, Mi, Mu, i, o, u, a**.
- Die gewählte Zahl ist eine **Höchstzahl**, keine feste Kettenlänge. Auch bei `5` haben kurze echte Wörter Vorrang. Zufallsketten bestehen anfänglich aus höchstens zwei und ab der T-Stufe aus höchstens drei Bausteinen; die gewählte kleinere Obergrenze gilt weiterhin.
- Jeder einzelne Vokal zählt als eine Silbe. `iou` besteht damit aus drei Bausteinen.
- Jeder Baustein kann innerhalb derselben Kette mehrfach vorkommen.
- Vor dem Start lassen sich **Druckschrift**, **Lateinische Ausgangsschrift (LA)** oder **Vereinfachte Ausgangsschrift (VA)** wählen. Druckschrift ist vorausgewählt. Beide Schulschriften sind lokal und offline eingebunden; Anstriche, Großbuchstaben und Anschlüsse folgen dem jeweiligen Modell. Auch Anfangsgroßbuchstaben sind verbunden. Quellen und modellabhängige Besonderheiten stehen in [der Schriftdokumentation](docs/silbengenerator/fonts/README.md).
- Gleiche Vokale direkt an einer Silbengrenze, etwa `oo`, `ii`, `uu`, `Moo` oder `Muu`, erscheinen nur als sehr seltene Ausnahme. 99 von 100 vorgeschlagenen gleichen Vokalgrenzen werden durch einen passenden anderen Baustein ersetzt.
- **Silben dezent einfärben** ist standardmäßig eingeschaltet und lässt sich abwählen. Die erste, dritte und fünfte Silbe erscheinen dunkelgrün, die zweite und vierte in gedämpftem, gut lesbarem Rot. Die tatsächlichen Silbengrenzen bleiben ohne zusätzliche Abstände erkennbar, auch bei verbundenen Schreibschriften. Beim erneuten Öffnen gelten wieder Druckschrift und eingeschaltete Farbhilfe; innerhalb einer Partie bleiben Änderungen erhalten.
- Nur bei **Zufallsketten** wird der erste Buchstabe zufällig groß- oder kleingeschrieben. Echte Wörter behalten ihre richtige Schreibweise: `Mama`, `Omi`, `Wassermelone`, aber `lila` und `malen`.
- Direkte Wiederholungen werden vermieden, sofern die Auswahl mehrere passende Anzeigen ermöglicht.
- Die App zeigt beim erneuten Öffnen zuerst die Auswahl. Die zuletzt verwendete Höchstzahl ist lediglich vorausgewählt.
- Die Schriftgröße passt sich an die Kettenlänge und den verfügbaren Platz an. Die Kette bleibt in einer Zeile.

Im Silbengenerator gibt es keinen Zeitdruck, keine Punkte, keine Werbung und keine Spielerkonten. Ein leiser, abschaltbarer Klang begleitet bestätigte Ketten. Die Web-App speichert die letzte Auswahl, die Lernstufe und gespeicherte Leserunden lokal. Die Android-App kann freigegebene Runden mit dem eigenen Raspberry Pi abgleichen. Das Hosting hat seine üblichen technischen Zugriffs- und ggf. Anmeldedaten.

### Echte Wörter passend zur Lernstufe

Seit Version 1.8.0 zeigt das Startmenü unter der Silben-Höchstzahl die **Anzahl passender Wörter im Spielwortschatz**. Unter **Wörter von A bis Z ansehen** lässt sich die vollständige alphabetische Liste dieser passenden Einträge aufklappen. Die Liste verwendet die deutsche alphabetische Sortierung und erhält die korrekte Groß- und Kleinschreibung. Namen und Spitznamen wie **Mimi, Omi und Mami** zählen mit, wenn ihre tatsächlichen Silben ausgewählt sind und die eingestellte Höchstzahl ausreicht.

Zahl und Liste aktualisieren sich unmittelbar bei Änderungen an Lernstufe, Silbenauswahl und Höchstzahl. Grundlage ist derselbe feste Wortschatz und dieselbe Freigabeprüfung wie bei den Wortaufgaben des Spiels. Jede Wort- und Endsilbe muss sichtbar ausgewählt sein; die Wortprüfung ergänzt nie heimlich Bausteine. Der Ausschluss von mm bleibt bestehen. Leere Auswahlen zeigen null Wörter und eine verständliche Erklärung. Auf dem Handy ist die komplette Liste in einem begrenzten Bereich scrollbar. Die Übersicht funktioniert auch in der vollständig offline gebauten APK.

Version 1.9.0 behebt die unvollständige Standardauswahl: Geschlossene Silben wie **mit**, **wir** und **Ball** sowie tatsächliche Wortendsilben fehlten bisher. Sie werden ab Kapitel 7 passend zu den gelernten Lautverbindungen ausdrücklich zur Auswahl angeboten. Vollständige historische Standardauswahlen werden einmalig ergänzt; individuelle Abwahlen bleiben erhalten. Der redaktionelle Wortschatz wurde erweitert und die früheste Freigabe anhand der eingeführten Lautverbindungen überprüft. Bei vollständiger Auswahl und höchstens fünf Silben wächst der Bestand in Teil A aktuell auf **1.145 Wörter**, statt bisher 70 erreichbarer Einträge. Wiederholungskapitel können unverändert bleiben. Es handelt sich weiter um Übungswörter mit Namen und Wortformen, keine vollständige Zählung des deutschen Wortschatzes.

[Prüfbericht mit allen 19 alphabetischen Kapitel-Wortlisten](docs/downloads/Silbengenerator-Wortlisten-Teil-A.html) · [Kapitelzahlen als CSV](docs/downloads/Silbengenerator-Wortpruefung-Teil-A.csv). `npm run audit:words` erzeugt beide Dateien und den maschinenlesbaren Prüfbericht in `reports/` aus derselben Wortfreigabe wie die App.

Didaktische Empfehlung für dieses Spiel: Ab Kapitel 13 überwiegend echte Wörter und kurze Sätze, gegen Ende von Teil A sinnvolle Wörter und Texte als Schwerpunkt. Pseudowörter bleiben eine gezielte Ergänzung bei unsicherem Dekodieren. Dies ist keine verbindliche BW-Kapitelgrenze. Das [ZSL BW](https://zsl-bw.de/,Lde/Startseite/lernen-ueberall/lernbruecke-grundschule) bietet für Klassen 1 und 2 Silben-, Wort- und Textmaterial; [BiSS zum DiLe-D](https://www.biss-sprachbildung.de/btools/differenzierter-lesetest-dekodieren-dile-d/) beschreibt die getrennte Rolle von Worterkennung und Pseudowortdekodierung. Seit Version 1.11.0 gelten die unten beschriebenen Wortanteile.

Version 1.11.0 führt die gespeicherte Übungsart **Passend zur Lernstufe**, **Nur echte Wörter** oder **Wörter und Silbenketten** ein. Kurze echte Wörter werden unabhängig von der Höchstzahl bevorzugt. Neue Kapitelinhalte bleiben auch bei reinen Wortübungen häufiger vertreten. Zufallstreffer werden gegen den ganzen redaktionellen Wortschatz geprüft; weitere ungeprüfte wortartige Treffer werden anhand einer lokal enthaltenen Korpusliste neu gezogen. Die tatsächliche Schreibweise und Silbentrennung stammen weiterhin aus dem redaktionellen Wortschatz. Die Korpusdaten (FrequencyWords / Hermit Dave, OPUS OpenSubtitles 2018) stehen separat unter CC BY-SA 4.0; Quelle, Änderungen und Lizenz liegen unter `docs/silbengenerator/lexicon/`. Diese Liste ist kein vollständiges deutsches Wörterbuch und wird nicht zur Wortzahl addiert.

[**Lernkonzept mit Forschung und Kapitel-Steigerung**](docs/downloads/Silbengenerator-Lernkonzept-und-Forschung.html). Die konkreten Kapitelgrenzen und Häufigkeiten sind praktische Voreinstellungen dieser App, keine wissenschaftlichen Normen. Im manuellen Modus wird die Richtigkeit nicht geprüft. Die optionale Spracherkennung ab Version 1.14.0 ist eine vorsichtige Lesehilfe; aus Klicktempo wird weiterhin kein Lernfortschritt abgeleitet. Die recherchierten Originalarbeiten umfassen deutsche Studien von 2024 sowie eine 2025 online / 2026 im Heft erschienene Untersuchung; ergänzend wurden Metaanalyse und Längenstudie von 2024 ausgewertet. Kurze Sätze und Texte aus dem Heft bleiben eine sinnvolle Ergänzung.

Version 1.10.0 färbt auch die alphabetische Wortliste mit denselben echten Silbengrenzen dunkelgrün und rot. Die Farbhilfe wirkt dort wie im Spiel und bleibt abschaltbar. Die jeweils neuen Buchstaben und Lautverbindungen werden innerhalb der gewählten Auswahl häufiger gezogen – sowohl bei Zufallssilben als auch bei echten Wörtern. Auf der T-Stufe gilt das z. B. für **ta, te, ti, to, tu** und passende geschlossene Silben mit t.

Die Prüfung gilt für die gesamte Kette. Dadurch entstehen **ei** erst ab Kapitel 16 und **ie** erst ab Kapitel 21, auch wenn einzeln ausgewählte Silben versehentlich diese Folge bilden würden. Noch nicht ausgewählte Lautverbindungen bleiben ebenfalls gesperrt. **Ferien** wird wegen der sichtbaren Folge ie nun erst ab Stufe 21 angeboten; der aktuelle Bestand am Ende von Teil A sinkt dadurch um genau diesen einen Eintrag. Neue Schwerpunkt-Silben werden niemals gegen eine bewusste Abwahl ergänzt.

Seit Version 1.7.1 ist jede wirkliche Silbe eines Wortes an die ausdrücklich gewählte Silbenauswahl gebunden, auch bei vollständig gewählten Lernstufen. Es werden keine Konsonanten an ausgewählte Bausteine angehängt. Aus **mu** wird kein **Mumm**, aus **ma** kein **mal**. Wörter mit **mm** werden übersprungen, ihre Schreibweise wird nicht verändert. Zufallsketten vermeiden **mm** auch an Silbengrenzen wie **am + ma**. Gibt es in der gewünschten Länge nur ein langes Wort, sorgen noch nicht verwendete kürzere Wörter aus der erlaubten Auswahl für Abwechslung.

Ab Version 1.6.0 mischt die App einen eigenen, begrenzten Kinderwortschatz mit vertrauten Namen und familiären Bezeichnungen unter die Zufallsketten. Frühere Kapitel sind enthalten; noch nicht eingeführte Lautverbindungen bleiben ausgeschlossen. Der Wortschatz und die echten Silbengrenzen stehen in `docs/silbengenerator/words.js`.

- Erste Kapitel und Stufen **4–7**: kurze Silben und, soweit passende Wörter vorhanden sind, mindestens jede **zweite** Aufgabe ein echtes Wort. Stufe 1 bleibt eine Silbenübung.
- Ab der **T-Stufe 8 bis Stufe 12**: mindestens **zwei von je drei** Aufgaben echte Wörter.
- Stufen **13–19**: mindestens **vier von je fünf** Aufgaben echte Wörter.
- Arbeitsheft **B, Stufen 20–40**: in der Automatik **nur echte Wörter**. Der optionale Silbenmix enthält weiter mindestens **vier von je fünf** echte Wörter.
- Diese Garantie gilt auch bei maximal fünf Silben und in jeder laufenden Vierergruppe. Zufällige Treffer werden ebenfalls erkannt und richtig geschrieben.
- Echte Wörter haben Vorrang vor der Mindestlänge: Gibt es noch kein Wort mit vier oder fünf Silben, kommt bei dieser Wortaufgabe ein kürzeres Wort aus der Stufe vor. Die gewählte Höchstzahl wird eingehalten. Wiederholte Wörter werden nicht zu erfundenen langen Wörtern zusammengesetzt.
- Bei eigener Silbenauswahl werden abgewählte Silben und Lautverbindungen berücksichtigt. Ohne passendes echtes Wort erklärt das Startmenü den reinen Silbenbetrieb in der Mischung. Die Übungsart „Nur echte Wörter“ benötigt mindestens ein passendes Wort.
- Die Farbhilfe verwendet bei echten Wörtern deren wirkliche Silben. Nomen und Namen bleiben groß, andere Wortarten behalten die im Wortschatz hinterlegte Kleinschreibung. Wortquote und zuletzt gelesene Aufgaben beginnen bei jeder neuen Übung von vorn.

Der Wortschatz ist ein Übungsangebot, keine Aussage darüber, dass ein Kind bereits alle enthaltenen Wörter flüssig versteht. Kurze Sätze sind in dieser Version noch kein eigener Übungsmodus.

## Rechnen Rico 1

Zwei Modi für Erstklässler: Mengen im Blitzblick erkennen und Zahlenzerlegung, Plus und Minus bis 10 üben.

![Blitzblick-Modus im Handy-Hochformat](screenshots/blitzblickzahlen-spiel.png)

1. Die Spieladresse in Chrome öffnen, **Blitzblick** und eine der zehn Stufen wählen.
2. **Los geht’s** antippen und das Handy hoch halten. Die App fordert Vollbild und Hochformat an, soweit der Browser es erlaubt.
3. Nur vor dem ersten Rätsel einer Partie zählt das Spiel **3–2–1** herunter. Danach erscheint das Zahlbild. Das Feld wird zeilenweise von oben links nach unten rechts gefüllt: erst beide Punkte der obersten Reihe, dann die nächste Reihe. Bei ungeraden Zahlen steht der letzte Punkt links. Die Zahl selbst wird nicht verraten.
4. Die Anzahl auf den Telefontasten **1–9** oder auf der mittigen Taste **10** wählen: bereits während der Punkteanzeige oder danach. Eine frühe Antwort blendet das Feld sofort aus und beendet die Frage. Ohne Antwort verschwindet es nach der gewählten Zeit; die Tasten bleiben danach frei. Zum Antworten gibt es keine Zeitbegrenzung.
5. Richtig: **+1 Punkt**, weicher, glockenartiger „Bling“-Ton und lächelndes Gesicht. Falsch: **−5 Punkte** (höchstens bis null), kurzer absteigender „Zonk“-Ton, Daumen nach unten und die richtige Anzahl. Ein Fehler bei 15 Punkten führt zu 10 Punkten. Nach der kurzen Rückmeldung geht es direkt mit dem nächsten Zahlbild weiter. **Ton aus** schaltet alle Rückmeldetöne stumm. Bei der nächsten Aufgabe sehen alle Zahlentasten wieder gleich aus.
6. Bei **40 Punkten** gibt es einen Pokal, Konfetti und eine fröhliche Siegermelodie mit aufsteigenden Glöckchen und einem Dur-Akkord. Danach erneut spielen oder die Stufe wechseln.

| Stufe | Sichtbare Dauer |
| --- | --- |
| 1 · ganz leicht | 5 s |
| 2 | 4 s |
| 3 | 3 s |
| 4 | 2,5 s |
| 5 | 2 s |
| 6 | 1,5 s |
| 7 | 1 s |
| 8 | 0,7 s |
| 9 | 0,5 s |
| 10 · ganz schwer | 0,3 s |

Jede Zahl ist anfangs gleich wahrscheinlich. Die unmittelbar vorherige Zahl bleibt bei der nächsten Aufgabe immer ausgeschlossen: Zwischen zwei gleichen Karten liegt mindestens eine andere, auch nach einem Fehler. Falsche Antworten erhöhen weiterhin die Gewichtung der **gesuchten** Zahl. Richtige Antworten senken diesen Fehlerzuschlag allmählich wieder.

Zusätzlich misst das Spiel im Hintergrund die aktive Zeit vom ersten sichtbaren Punktebild bis zur Antwort, auch wenn die Punkte inzwischen verdeckt sind. Countdown, Rückmeldungen und Pausen zählen nicht mit. Pro Zahl werden die letzten fünf Antwortzeiten mit den Durchschnittszeiten der anderen bereits geübten Zahlen verglichen. Überdurchschnittlich langsame Karten kommen häufiger vor; schnellere Antworten senken den Zeitzuschlag wieder. Die kombinierte Gewichtung aus Fehlern und Zeit ist auf das Fünffache begrenzt, alle anderen Zahlen bleiben möglich. Extreme Zeitwerte werden für diese Gewichtung begrenzt; beim Antworten gibt es weiterhin kein Zeitlimit.

Diese Auswertung, die Fehler und die Punkte gelten nur für die aktuelle Partie und bleiben im Arbeitsspeicher. Es werden keine Lösungszeiten übertragen oder dauerhaft gespeichert. **Spiel beenden** führt jederzeit zur Schwierigkeitsauswahl zurück und stoppt die Partie samt Ton. **Noch einmal spielen** oder ein Neuladen beginnen ebenfalls eine neue Session. Nur die letzte Stufe und die Toneinstellung bleiben lokal gespeichert.

Beim App-Wechsel wird das Spiel angehalten. Nach **Weiter geht’s** wird ein unterbrochenes Zahlbild erneut für die volle Dauer gezeigt. Eine bereits offene Antwort bleibt offen. Versteckte Zeit zählt nicht als Fehler. **Ton an/aus** schaltet die Melodien um. Am Computer entsprechen die Tasten `1`–`9` den Zahlen, `0` steht für `10`.

Installation und Offlinebetrieb funktionieren wie beim Silbengenerator über **Aufs Handy**. Jedes Spiel hat ein eigenes Symbol und einen eigenen Service-Worker-Bereich; die Offlinecaches beeinflussen sich nicht. Töne werden direkt im Browser erzeugt und funktionieren ebenfalls offline. Es gibt keine Werbung, Konten oder Übertragung von Lerndaten. Die tatsächliche Installation, Ausrichtungssperre und Tonwiedergabe bitte zusätzlich auf dem Android-Zielgerät prüfen.

Die Dateien stehen in [`docs/blitzblickzahlen/`](docs/blitzblickzahlen/): `game.js` enthält Zeitstufen, Zahlbilder, Fehlergewichtung und Spielende; `app.js` steuert Auswahl, Blitzblick und Handyfunktionen; `audio.js` erzeugt die Melodien. `maths.js` erzeugt die Rechenaufgaben und wertet die Übungsrunde aus; `maths-ui.js` stellt Aufgaben, Hilfen und Korrekturversuche dar. Die Tests prüfen sämtliche erzeugten Gleichungen, beide Zahlenräume, Pausen, Moduswechsel und die vollständigen Offline-Abhängigkeiten.

### APK herunterladen und teilen

Web-App und APK **1.4.0 „Rechnen Rico 1“** enthalten die neue Startauswahl **Blitzblick / Rechnen üben**. Im Rechenbereich gibt es Zahlenhäuser (wahlweise eine feste Dachzahl), verliebte Zahlen, Plus, Tauschaufgaben, Ergänzen, Rechenmauern, Minus, Umkehraufgaben, Aufgabenfamilien und eine gemischte Runde. Die Auswahl nutzt bebilderte Kacheln mit kurzen Namen; alle Modi nutzen direkt den Zahlenraum bis 10. Auch eine gespeicherte Auswahl bis 5 wird auf 10 migriert. Verliebte Zahlen ergeben immer 10. Aufgabe, Punktehilfe und Rückmeldung nutzen einen festen Bereich; die Zahlentasten behalten ihre Position. Gewöhnliche Ansichten passen in den sichtbaren Viewport; nur Hinweisdialoge sind bei Bedarf scrollbar. Die Null gehört dazu. Pro Runde werden zehn Aufgaben ohne Zeitlimit gelöst. Nach Fehlern sieht das Kind die richtige Beziehung und probiert dieselbe Aufgabe mit Punktehilfe erneut; es gibt hier keinen Punktabzug. Am Ende folgen Sterne, Konfetti und die bekannte Melodie. Blitzblick behält seine Regeln mit 40 Punkten und −5 bei Fehlern.

Die Aufgaben orientieren sich an den Themen des vom Benutzer fotografierten Inhaltsverzeichnisses von „Rechnen mit Rico Schnabel 1“ und werden eigenständig erzeugt. Die App übernimmt keine Buchseiten oder Figuren. Rechendreiecke, Rechenräder und Tabellen sind noch nicht umgesetzt; dafür können Beispielseiten die nächste Erweiterung präzisieren. Die Punktehilfen füllen weiterhin je zwei Plätze pro Zeile von oben links nach unten rechts. Fehler und im Vergleich zur gleichen Aufgabenart längere Lösungszeiten erhöhen innerhalb einer Runde die Auswahlhäufigkeit. Eine neue Aufgabe wiederholt nicht unmittelbar die vorige; ein Korrekturversuch gehört noch zur offenen Aufgabe. Pause, Rückmeldung und genutzte Hilfe verfälschen die Zeitgewichtung nicht. Nur die Übungsauswahl wird gespeichert, keine Lernzeiten.

**Rechnen Rico 1 1.4.0 wird separat neben der alten Blitzblickzahlen-App installiert.** Der neue Paketname `de.simonbl778.rechnenrico1` und die eigene Teilen-Authority verhindern einen Konflikt mit einer alten Blitzblick-Installation. Die alte App muss nicht deinstalliert werden. Einstellungen aus der alten Android-App werden nicht übernommen. Das ist kein darüber installierbares Blitzblick-Update; folgende Rechnen-Rico-1-Versionen verwenden wieder denselben Paketnamen und Schlüssel. Der unveränderte private Signaturschlüssel ist in Google Drive gesichert und über `android/blitzblickzahlen/signing-backup.json` wiederauffindbar. Die allgemeine Fehlermeldung auf dem Benutzergerät bestätigt keine konkrete Ursache; ein Handytest der neuen Installation steht noch aus.

Im Spiel **APK herunterladen** wählen oder die [APK direkt von GitHub](https://github.com/simonbl778/Games/raw/refs/heads/main/docs/downloads/rechnen-rico-1-1.4.0.apk) herunterladen. Wie beim Silbengenerator gibt es auch eine [ZIP-Datei mit APK und Installationsanleitung](https://raw.githubusercontent.com/simonbl778/Games/refs/heads/main/docs/downloads/Rechnen-Rico-1-Android-1.4.0.zip). ZIP auf dem Handy entpacken und die enthaltene APK öffnen und installieren. Die Dateien liegen unter [`docs/downloads/`](docs/downloads/). Die App bringt alle Spieldateien mit und braucht weder Internet noch eine ChatGPT-Anmeldung. Über **App teilen** in der installierten App lässt sich genau diese APK an andere Handys weitergeben. Voraussetzung ist Android 8.0 oder neuer mit aktuellem Android System WebView.

Quellcode, Build-Befehl und Hinweise für zukünftige signierte Updates stehen in [`android/blitzblickzahlen/README.md`](android/blitzblickzahlen/README.md). Die APK wird zusammen mit einer SHA-256-Prüfsumme unter `docs/downloads/` ausgeliefert und enthält die Spiellogik ihres jeweiligen Versionsstands. Eine installierte APK wird ausschließlich durch eine neue APK aktualisiert.

## GitHub Pages optional einschalten

1. Im Repository **Games** zu **Settings → Pages** gehen.
2. Unter **Build and deployment → Source** die Option **Deploy from a branch** wählen.
3. Als Branch **main** und als Ordner **/docs** auswählen.
4. **Save** anklicken und die Veröffentlichung abwarten. GitHub nennt dafür bis zu etwa zehn Minuten.
5. Danach https://simonbl778.github.io/Games/silbengenerator/ öffnen.

Diese Veröffentlichung macht das Spiel öffentlich erreichbar. Das Repository ist bereits öffentlich. Es werden nur die statischen Dateien aus `docs/` veröffentlicht. `.nojekyll` schaltet die unnötige Jekyll-Verarbeitung aus. Für dieses Projekt sind kein eigener Build-Workflow und keine zusätzlichen Geheimnisse erforderlich.

## Silben ändern und weiterentwickeln

Die Bausteine stehen an genau einer Stelle: [`docs/silbengenerator/config.js`](docs/silbengenerator/config.js).

```js
export const SYLLABLES = Object.freeze(['Mo', 'Mi', 'Mu', 'i', 'o', 'u', 'a']);
```

Neue Bausteine dort ergänzen. Die Logik normalisiert alle Bausteine zunächst auf Kleinschreibung und behandelt jeden Listeneintrag als eine Silbe. Die erwartete Bausteinliste im entsprechenden Test bei einer absichtlichen Änderung mit anpassen.

Die auswählbare Höchstzahl bleibt 1–5. `DEFAULT_MAX_SYLLABLES` in derselben Datei bestimmt die Vorauswahl auf einem neuen Gerät.

### Dateien

| Datei | Aufgabe |
| --- | --- |
| `docs/silbengenerator/index.html` | Auswahl, Lesefläche und Installationshilfe |
| `docs/silbengenerator/styles.css` | Schriftgröße, Farben und Handyansichten |
| `docs/silbengenerator/app.js` | Bedienung, Größenanpassung, Querformat und Installation |
| `docs/silbengenerator/config.js` | Verfügbare Bausteine und Standardauswahl |
| `docs/silbengenerator/generator.js` | Zufällige Ketten und Groß-/Kleinschreibung |
| `docs/silbengenerator/typography.js` | Schriftwahl und sicheres Laden der eingebetteten Schulschrift |
| `docs/silbengenerator/fonts/` | Lokale Schulschreibschrift und vollständige Schriftlizenz |
| `docs/silbengenerator/manifest.webmanifest` | Android-Installation, Symbol und Ausrichtung |
| `docs/silbengenerator/service-worker.js` | Offlinebetrieb und Aktualisierung |
| `tests/generator.test.mjs` | Zehn Tests der Spielregeln |

### Lokal starten

Python 3 reicht für einen lokalen Webserver:

```sh
python3 -m http.server 8000 --directory docs
```

Danach `http://localhost:8000/` öffnen und ein Spiel wählen. Die HTML-Datei nicht nur per Doppelklick als `file://` öffnen: ES-Module und Service Worker benötigen einen Webserver. Für PWA-Funktionen im Internet wird HTTPS benötigt; `localhost` eignet sich zum Entwickeln. Die eigentliche Android-Drehung und Installation bitte auf einem Android-Gerät prüfen.

### Prüfen

Mit Node.js 20 oder neuer, ohne `npm install` und ohne zusätzliche Pakete:

```sh
npm test
npm run check
```

### Eine Änderung veröffentlichen

1. Gewünschte Dateien ändern und die Tests ausführen.
2. **Bei jeder Änderung an einer ausgelieferten Spieldatei** `VERSION` in der `service-worker.js` des jeweiligen Spiels erhöhen, zum Beispiel von `1.0.0` auf `1.0.1`. Sonst bleibt auf bereits installierten Geräten möglicherweise die alte Offline-Version aktiv.
3. Änderungen auf GitHub in `main` übernehmen. Die Sites-Veröffentlichung ist ein eigener Schritt; ein GitHub-Push aktualisiert sie nicht automatisch.
4. Für die gemeinsame Sites-Bereitstellung `npm run build:sites` ausführen. Das kopiert den aktuellen Inhalt aus `docs/` nach `dist/`. `.openai/hosting.json` enthält die feste Site-ID und das Ausgabeverzeichnis. Den identischen Commit mit dem Sites-Werkzeug in das zugehörige Quellen-Repository synchronisieren und als neue Site-Version samt `dist/` veröffentlichen. **Games bleibt die Quelle für Änderungen**, die Site-ID und die bestehenden Zugriffsrechte bleiben erhalten.
5. Die bisherige eigenständige Silbengenerator-Site ist eine getrennte Veröffentlichung; bei Silbenänderungen gegebenenfalls ebenfalls aktualisieren. Wenn GitHub Pages aktiviert ist, wird diese zusätzliche Bereitstellung automatisch aus `main` aktualisiert.
6. Das Spiel mit Internet erneut öffnen. Wenn **Eine neue Version ist bereit** erscheint, **Jetzt laden** antippen. Dabei wird wieder die Startauswahl angezeigt.

## Offizielle Hinweise

- [Google Chrome: Web-Apps auf Android verwenden](https://support.google.com/chrome/answer/9658361?hl=de&co=GENIE.Platform%3DAndroid)
- [GitHub: Eine Pages-Website erstellen](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
- [MDN: Grenzen der Orientierungssperre](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock)

Games 1.1.0 · Silbengenerator 1.15.4 · Rechnen Rico 1 (1.4.0) · 23. Dezember 2026

## Lernstufen und Motivation ab Version 1.5.0

Die Kapitel aus der bereitgestellten Inhaltsübersicht stehen in Arbeitsheft Teil A
und Teil B zur Auswahl. Jede Stufe enthält die bisher eingeführten Laute und
Silben. Einzelne Silben lassen sich vor dem Start abwählen; für die Fotoauswahl
beispielsweise in „Mama“ nur **ma** und **a** aktiviert lassen. Neue Kombinationen
werden aus bekannten Lauten gebildet, keine Buchaufgaben oder Kapiteltexte kopiert.
„Bisherige Auswahl“ erhält die vertrauten Bausteine der älteren Version.

Stufe und eigene Auswahl werden sofort auf dem Gerät gespeichert. Links steht
die Zahl bereits bestätigter Silben, rechts die aktive Übungszeit. Die erste
angezeigte Aufgabe zählt erst beim Weiterklicken als gelesen. Einstellungen und
Hintergrundzeit werden nicht mitgezählt; „Lesen starten“ beginnt eine neue Runde.
Der kurze Klang wird ohne Netzabruf erzeugt und lässt sich vor dem Start abschalten.

## Geschlossene m-Silben, Silbenzähler und Übungstempo ab Version 1.7.0

In Stufe 4 sind zusätzlich **am, im, um und om** vorausgewählt. Sie verwenden ausschließlich die bereits bekannten Buchstaben m, a, i, o und u. Die bekannten ma, mi, mo, mu und einzelnen Vokale bleiben enthalten. **em** kommt erst in Stufe 5 mit dem e dazu. Die Ergänzungen werden in spätere Stufen übernommen. Eine gespeicherte vollständige Standardauswahl aus der älteren Version erhält die neuen Bausteine einmalig; individuelle Auswahlen und spätere bewusste Abwahlen bleiben erhalten.

Der Zähler oben links addiert beim Weiterklicken die **tatsächlichen Silben der gerade gelesenen Aufgabe**. Eine Kette mit drei Silben zählt drei, ein echtes fünfsilbiges Wort fünf. Das gilt auch für die kürzeren echten Wortaufgaben. Die neu angezeigte Aufgabe zählt noch nicht mit.

Unten in der Mitte steht dezent **ca. … Silben/min**. Berechnet wird die Summe der Silben aus den letzten bis zu fünf bestätigten Aufgaben, geteilt durch deren gemeinsame aktive Lesezeit in Minuten. Einzelne Geschwindigkeiten werden nicht ungewichtet gemittelt. Die Anzeige aktualisiert sich beim Weiterklicken; vor der ersten Bestätigung steht ein Strich. Hintergrundzeit und die Vorbereitung einer Anzeige werden ausgeschlossen. Eine neue Übung setzt Zähler und Tempo zurück.

Dieser Wert beschreibt das bestätigte Übungstempo. Im Auto-Modus kommen erkannte Wörter hinzu; Erkennungs- und Wartezeiten sind enthalten, daher ist es auch dort kein standardisierter Leseflüssigkeitstest. Vergleichbar ist er am ehesten bei gleicher Lernstufe und ähnlichen Aufgaben. Er wird nicht mit schulischen Normwerten bewertet. Die BW-Diagnostik beschreibt beim Lautlesen korrekt gelesene **Wörter pro Minute** ([WSD/ZSL](https://www.wsd-bw.de/doku.php?id=wsd:didaktisierung:lesefluessigkeit)). Der standardisierte Test **Lernstand 2** erfasst die Worterkennung dagegen über Wort-Bild-Zuordnungen in drei Minuten und besitzt eigene Vergleichswerte ([IBBW, Erläuterungen](https://ibbw-bw.de/site/pbs-bw-rebrush2024/get/documents_E436792772/KULTUS.Dachmandant/KULTUS/Dienststellen/ibbw/Kompetenzmessung/dokumente/lst2docs/l2_d_l_erlaeuterungen_testbereiche_stufenmodell.pdf)). Diese Werte lassen sich nicht in einen Sollwert für die Silbenketten der App umrechnen.

Die erweiterten LA-/VA-Schriften enthalten auch die späteren Buchstaben, Umlaute,
ß und Lautverbindungen. Die Originalformen kommen weiterhin aus `schulschriften`.
Die schon bestätigten Zehn-Buchstaben-Ketten behalten ihre bisherigen Konturen.

Zusätzliche Integrationsprüfung (DOM, kein Browser-/Gerätetest):

    npm install --prefix /tmp/silben-dom-qa jsdom@26.1.0
    node scripts/check-practice-dom.mjs /tmp/silben-dom-qa/node_modules/jsdom/lib/api.js
    python3 scripts/check-native-fonts.py

## Schul-Druckschrift ab Version 1.5.1

Die Fotovorlagen zeigen ein rundes, einstöckiges kleines a. Nach Vergleich von
Fibel Nord, Fibel Süd, ABeeZee und Andika wird die unveränderte **Fibel Nord Regular**
von Peter Wiegel verwendet. Auch m, M, u und die übrigen Lesezeichen kommen aus dieser
Schrift. Die Druckschrift-Auswahl zeigt Ma als Probe. Ein größerer maximaler Schriftgrad
berücksichtigt die Proportionen dieser Schrift; die Anzeige passt sich weiterhin an.

Font und SIL-OFL-Lizenz liegen in `docs/silbengenerator/fonts/` und werden in Website,
Offlinecache und APK mitgeliefert. Vor dem Lesen wird auf die gewählte Schrift gewartet,
damit keine andere a-Form aus einer Geräteschrift erscheint. Timer, gespeicherte
Lernstufen und die beiden Schreibschriftmodelle bleiben erhalten.

Quelle: [Fibel-Schriften von Peter Wiegel](https://www.peter-wiegel.de/Fibel.html).
Prüfung: `python3 scripts/check-print-font.py`; ergänzend prüft die CSS-Integration,
dass das echte Druckschrift-Lesefeld Fibel Nord ohne künstliche Fettung verwendet.


## Videostart, Vorwarnung und Zurück ab Version 1.13.0

Die Android-APK spielt den mitgelieferten Clip automatisch mit dem nativen Android-Videoplayer aus einer privaten lokalen Cachedatei. Dadurch hängt die Belohnung nicht vom WebView-Videostart ab. Der Videoplayer benötigt keine zusätzlichen Berechtigungen oder Internetverbindung. Die optionale Auto-Bewertung ab Version 1.14.0 verwendet nach ausdrücklichem Einschalten die Mikrofonfreigabe. Im Browser wird der lokale Clip während der Startauswahl vorbereitet; abgebrochene Play-Aufrufe werden begrenzt automatisch wiederholt. Native Fehler versuchen den lokalen Web-Player als Rückfall.

Bei der Aufgabe unmittelbar vor der nächsten Belohnung erscheint rechts oben ein Standbild des Jungen. Seit Version 1.13.1 ist es mit 72 statt 48 Pixeln deutlich größer. Die Textfläche reserviert dafür Platz. Es bleibt bei 67, 100, 167, 200 … bestätigten Silben, auch wenn eine mehrsilbige Aufgabe die Schwelle überschreitet.

Ein kleiner Pfeil ganz links nimmt die letzte Bestätigung zurück, zeigt genau die vorherige Aufgabe und zieht deren Silben vom Zähler ab. Erneutes Weiterlesen zeigt anschließend wieder dieselbe Folgeaufgabe. Das Tempo wird aus den verbliebenen bestätigten Aufgaben neu berechnet; die Übungszeit läuft weiter. Bereits gezeigte Belohnungen wiederholen sich durch Zurück und Weiterlesen nicht. Jede neue Übung setzt Verlauf und Belohnungen zurück.


## Optionale Auto-Bewertung ab Version 1.14.0

Im Spiel steht ein abschaltbares Häkchen „Auto-Bewertung“. Es ist nur bei ausdrücklich gewähltem Modus **Nur echte Wörter** verfügbar, nie im Silbenmix oder in „Passend zur Lernstufe“, auch wenn eine spätere Automatikstufe ausschließlich Wörter liefert. Jede neue Übung startet mit ausgeschaltetem Mikrofon. Die manuelle Bestätigung und Zurück bleiben nutzbar.

Die Android-App nutzt ausschließlich die geräteeigene Offline-Spracherkennung ab Android 12. Der Dienst und deutsche Offline-Sprachdaten müssen auf dem Handy verfügbar sein; ansonsten erklärt das Spiel die fehlende Voraussetzung und bleibt manuell nutzbar. Es gibt keinen Rückfall auf eine Online-Erkennung. Die Mikrofonfreigabe wird erst nach dem bewussten Einschalten angefragt. Die Spracherkennung bleibt offline; ab 1.15.0 besitzt die App für den optionalen Raspberry-Abgleich eine Netzwerkberechtigung, jedoch keine Speicherberechtigung. Sie legt keine Sprachaufnahmen ab und protokolliert keine erkannten Äußerungen. Android 8 bis 11 unterstützen weiterhin das manuelle Spiel.

Nur vollständige Endergebnisse werden bewertet; passende Wortteile oder Nebenhypothesen allein schalten nicht weiter. Bei einem vollständigen Endtreffer des ganzen Worts geht es automatisch weiter. Verlässliche Hinweise auf lange innere Sprechpausen führen zu einem erneuten Versuch. Fehlende Messdaten werden nicht als Lesefehler ausgegeben. Einfache, klar zuordenbare Abweichungen können die betroffene Silbe kurz bewegen, auch ohne Farbhilfe und in beiden Schreibschriften. Uneindeutige Fälle erhalten eine neutrale Wiederholungsaufforderung. Es handelt sich um den Vergleich erkannter Sprache mit dem Zielwort, nicht um eine validierte Lautdiagnostik oder verlässliche Fehlererkennung für alle Kinderstimmen, Dialekte, Namen oder Homophone.

Das Mikrofon stoppt bei Ausschalten, manueller Bestätigung, Zurück, Einstellungen, Hintergrundwechsel und Videobelohnung. Es startet erst nach dem Belohnungston wieder. Veraltete Ergebnisse oder eine später gewährte Berechtigung dürfen kein anderes Wort bestätigen. Wiederholungen zählen nicht; erst die Bestätigung erhöht den Silbenzähler. Vor einem verlässlichen Einsatz mit Kindern ist eine Erprobung auf dem konkreten Handy nötig.


## Erkennungsrückmeldung ab Version 1.14.1

Ein exakt passendes ganzes Wort im vollständigen ersten Erkennungsergebnis wird nicht mehr wegen fehlender oder niedriger optionaler Vertrauenswerte oder fehlender RMS-Messungen abgewiesen. Diese Werte liefert Android nicht auf allen Geräten; sie sind keine kalibrierte Aussprachebewertung. Teiltreffer, zusätzliche Wörter oder ein nur in Nebenhypothesen passendes Zielwort reichen weiterhin nicht. Verlässliche Hinweise auf lange innere Pausen und die vorsichtige Einzel-Silben-Rückmeldung bleiben erhalten.

Das Zielwort erscheint bei aktiver Automatik erst, sobald die Aufnahme bereit ist. Der grüne Punkt erlischt beim Aufnahmeende, während das vollständige Ergebnis noch ausgewertet wird. Bereits bestätigte deutsche Offline-Sprachdaten werden nicht vor jedem einzelnen Wort neu abgefragt; ausdrückliche Prüfungen und Sprach-/Dienstfehler erneuern die Prüfung.

Unter „Erkennung ansehen“ lässt sich auf dem Handy die letzte Kombination aus Zielwort, tatsächlich erkanntem Text und Rückmeldung aufklappen. Die Anzeige bleibt im Arbeitsspeicher, wird nicht protokolliert oder übertragen und beim Ausschalten, neuen Üben und Verlassen der Übung geleert. Sie dient der Unterscheidung zwischen einem falschen Transkript des Handys und einer abweichenden Bewertung in der App. Die akustische Erkennungsqualität selbst ist damit nicht nachgewiesen; ein Gerätetest bleibt erforderlich.


## Persönlicher Lesegarten und Raspberry-Abgleich ab 1.15.0

Vor dem Lesen wird Luis oder Viola ausgewählt. Lernstufe und Silbenauswahl bleiben je Kind erhalten. Nach **Fertig** oder **Ändern** kannst du den Namen für diese Runde korrigieren und wählen, was mit ihr geschieht.

- **Speichern** sichert die Runde im Lesegarten auf diesem Gerät und merkt sie automatisch für den Raspberry-Abgleich vor. Ohne Heim-WLAN oder erreichbaren Pi wartet sie hier auf den späteren Abgleich.
- **Nicht speichern** verwirft ab 1.15.3 nur die aktuelle Runde. Sie zählt weder für die Lesesterne noch für die Tempoauswertung oder die Übungsauswahl. Sie wird auch später nicht übertragen. Die Auswahl im Namensfeld dieser Runde wird verworfen.

Escape lässt die Entscheidung offen. Unbestätigte oder mit „Zurück“ zurückgenommene Aufgaben zählen nicht. Nach spätestens 2.000 Aufgaben erscheint die gleiche Auswahl.

Der Kalender zeigt die Lesetage und pro 100 **am selben Tag** bestätigten Silben einen Stern, auch mehrere pro Tag. Dafür werden die abgeschlossenen Runden aller gekoppelten Handys zusammengezählt. Nicht volle Hunderter gehen nicht auf den nächsten Tag über. Der lokale Abschlusstag wird gespeichert und beim Abgleich nicht durch eine andere Zeitzone umgerechnet. „Meine Silben im Einzelnen“ zeigt Anzahl, geschätzte Zeit und Übungsstand pro Silbe. Die Zeit einer ganzen Aufgabe wird gleichmäßig auf ihre Silben verteilt: Sie ist ein Hinweis für die Übungsauswahl, kein Nachweis richtiger Aussprache oder individueller Silbenbeherrschung. Aufgaben über zehn Sekunden, sehr schnelle Klicks unter 200 Millisekunden und unterbrochene Aufgaben werden aus den Zeitschätzungen ausgeschlossen; bestätigte Silben zählen weiterhin zu den Sternen.

Bisher selten geübte oder langsamere Silben erhalten eine begrenzte höhere Auswahlwahrscheinlichkeit. Gut vertraute Silben bleiben dabei. Die zuletzt eingeführten Kapitelinhalte behalten ihre bisherige Schwerpunktgewichtung; Silbenauswahl, unbekannte Lautverbindungen, Wortquoten und der reine Wortmodus werden weiterhin eingehalten. Gewichtungen werden beim Lesestart aus dem gemeinsamen Stand übernommen. Trifft ein Abgleich erst danach ein, gelten sie für die folgenden Aufgaben, ohne die gerade gezeigte Aufgabe zu verändern.

[Installierbarer Raspberry-Server mit Anleitung](docs/downloads/Silbengenerator-Raspberry-1.15.0.zip) · [Serverdokumentation](raspberry/silbenserver/README.md). Auf dem Pi läuft ein kleiner HTTPS-/SQLite-Dienst ohne Cloud. Der dort erzeugte private Verbindungscode wird einmal je Handy unter „Raspberry Pi verbinden“ eingetragen. Android prüft das fest gekoppelte Zertifikat und bindet die Verbindung ausschließlich an ein WLAN und private Netzwerkadressen; es gibt keinen Mobilfunk- oder Online-Ersatz. Der WebView bleibt für fremde Netzwerkzugriffe gesperrt. Browser speichern den Lesegarten lokal, der Raspberry-Abgleich ist nur in der Android-APK verfügbar.

Beim Start, nach Rückkehr in die Auswahl und während geöffneter Auswahl wird der erreichbare gekoppelte Pi abgeglichen. Nur ausdrücklich freigegebene neue Runden werden hochgeladen; bereits geteilte Runden werden heruntergeladen. Unveränderliche Übungs-IDs verhindern doppelte Zählung bei Wiederholungen und mehreren Handys. Widersprüchliche Daten, voller Speicher und unpassende Serverantworten werden nicht als erfolgreicher Abgleich ausgegeben. Es werden ausschließlich Leserkennung, Tages-/Rundenzeiten, Stufe und bestätigte Silben mit grober Aufgabendauer gespeichert, keine Audioaufnahmen oder erkannten Sprachtexte. Der private Verbindungscode, Datenbank und Server-Schlüssel gehören nicht ins öffentliche Repository oder Setup-ZIP.


## „ist“ ab der L-Stufe, Version 1.15.1

In Kapitel 7 „Lama“ ist zusätzlich zu den bereits enthaltenen „im“ und „am“ der zusammenhängende Lesebaustein **ist** standardmäßig auswählbar. Das echte Wort erscheint kleingeschrieben und zählt als genau eine Silbe; eine bewusste Abwahl bleibt verbindlich. Gespeicherte vollständige Standardauswahlen bekommen den neuen Baustein einmalig, eigene eingeschränkte Auswahlen bleiben erhalten. Die Sonderfreigabe gilt genau diesem ganzen Wort und zieht keine weiteren S-/T-Silben oder späteren Lautverbindungen vor.


## Sichtbare Raspberry-Rückmeldung ab Version 1.15.2

Direkt bei den Raspberry-Schaltflächen steht eine deutlich hervorgehobene Rückmeldung. Ein gespeicherter Verbindungscode ist noch kein erfolgreicher Abgleich. Erst ein vollständig bestätigter und lokal übernommener Abgleich erhält die grüne Erfolgsmeldung mit Datum/Uhrzeit; fehlgeschlagene Versuche zeigen eine rote Erklärung und behalten freigegebene Übungen zum späteren Senden. Der letzte erfolgreiche Zeitpunkt bleibt als historische Angabe sichtbar und wird nach einer neuen Kopplung zurückgesetzt. Automatische Abgleiche verschieben die Ansicht nicht; manuell angeforderte Ergebnisse werden sichtbar gemacht.

Den vollständigen Verbindungscode einschließlich **SILBEN1:** aus der Pi-Anzeige übernehmen. Auch der bisher unterstützte reine Code ohne Vorspann bleibt gültig. Gewöhnliche Leerzeichen und Zeilenumbrüche beim Kopieren werden toleriert; Inhalt, privates Serverzertifikat und Freigabeprüfung bleiben verbindlich. Im Browser wird direkt bei den Schaltflächen erklärt, dass der Pi-Abgleich die installierte Android-App benötigt. Die tatsächliche Verbindung zum Heim-Pi wird erst durch einen erfolgreichen Abgleich auf diesem Handy bestätigt.


## Einmal speichern, später automatisch abgleichen ab 1.15.4

Neue Leserunden haben am Ende nur noch einen Speicherknopf. Der Leser wird weiterhin bestätigt; die Übung wird auf dem Handy gespeichert und automatisch für den Raspberry-Abgleich vorgemerkt. Ohne Heim-WLAN oder erreichbaren Pi bleibt sie erhalten. Beim späteren Öffnen der App beziehungsweise im geöffneten Auswahlmenü wird mit dem gekoppelten Pi abgeglichen. Die App muss dazu geöffnet sein; ein System-Hintergrunddienst wird nicht eingerichtet. Sterne zählen sofort auf diesem Handy und nach dem Abgleich auch auf den anderen Geräten. Wiederholte Übertragungen erzeugen keine doppelten Silben oder Sterne, und der ursprüngliche Lesetag bleibt erhalten.

Die früheren Speicheroptionen „Nur hier speichern“ und „Für Raspberry freigeben“ entfallen für neue Runden. Früher ausdrücklich nur lokal gespeicherte Runden werden nicht nachträglich automatisch freigegeben. Bereits vorgemerkte Übungen bleiben vorgemerkt. Bei einem Speicherfehler bleibt die Abschlussmaske zum erneuten Versuch geöffnet. Manuelle Verbindungsprüfungen zeigen weiterhin klare Fehler; der automatische Versuch nach dem Speichern verschiebt die Ansicht nicht. Der Pi-Abgleich benötigt weiterhin die installierte Android-App und das WLAN mit dem gekoppelten Raspberry Pi.
