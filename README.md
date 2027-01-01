# StromNeo

Persönliche Schreibanwendung für Romane und Prosa auf Grundlage von [NEO](https://github.com/hughhowey/neo) von Hugh Howey (MIT-Lizenz).

[StromNeo im Browser öffnen](https://larseickstaedt.de/StromNeo/) · [Windows herunterladen](https://github.com/StromschlagProductions/StromNeo/releases/latest)

## StromNeo Web

In Chrome die Seite öffnen und in der Adressleiste auf das Installationssymbol klicken. Das eigene Fenster verwendet dasselbe Bücherregal wie der Tab im selben Chrome-Profil. Der erste Start braucht eine Internetverbindung. Sobald die App geladen und für den Offline-Start gespeichert ist, kannst du auch ohne Netz schreiben. Neue Versionen werden im Hintergrund geladen und nach dem Schließen aller StromNeo-Fenster aktiviert.

**Bücher sind lokal im Website-Speicher dieses Browserprofils.** Das Löschen der Website-Daten oder des Profils kann die Bücher löschen. Vermeide den Inkognitomodus. Die Web-App lädt keine Manuskripte auf GitHub und synchronisiert sie nicht automatisch mit anderen Geräten oder der Windows-App.

- Im geöffneten Buch über **Datei → Buch sichern** regelmäßig eine eigene `.stromneo`-Datei außerhalb des Browsers speichern. Sie enthält auch Notizen und Momentaufnahmen. Nur eigene Sicherungen verwenden.
- Im Bücherregal über **Datei → Sicherung öffnen** die Datei als neues Buch einlesen. Vorhandene Bücher bleiben erhalten.
- Für den Wechsel aus der Desktop-App ein Buch als Word-Datei exportieren und im Browser über **Importieren** einlesen. Das überträgt den Manuskripttext. Separate Notizen und die Versionsgeschichte bleiben in der Desktop-Bibliothek.
- Diktieren erfordert ein Mikrofon, WebGPU und einen separaten Modelldownload. Der PDF-Export nutzt den Druckdialog des Browsers. Native Funktionen wie die Druckvorbereitung für Taschenbücher bleiben in der Desktop-App.

### Menüs und Funktionen

- **Format → Initialenstil** ändert den großen Buchstaben am Kapitelanfang. Zur Wahl stehen Literarisch, Fantasy, Science-Fiction und Aus. Die Einstellung gilt für die gesamte Bibliothek. In Drehbüchern hat der Text ein festes Format.
- **Datei → Optionen → Funktionen** schaltet unter anderem die Absatzausrichtung, weitere Schriften, Seitenansichten, den Fokusmodus und zusätzliche Exportformate frei. Wähle nur die Funktionen aus, die du verwenden möchtest.
- **Darstellung → Seite** enthält die sechs Farbvarianten. Unter **Datei → Exportieren** findest du die Ausgabeformate. **Hilfe → Über StromNeo** zeigt den Stand der Webversion an.

Web und Desktop verwenden dieselbe Vorlage in `menu-template.js`. Die Webversion hat eigene Befehle für Sicherungen. Bibliotheksordner, Mailversand, KI-Cover, die KDP-Druckvorbereitung und die Windows-Fenstersteuerung bleiben Desktopfunktionen. Im Browser kannst du eigene Coverbilder auswählen und einzelne Wörter lernen. Zusätzliche Wörterbuchdateien lassen sich dort nicht installieren. Chrome kann bestimmte Tastenkürzel selbst belegen.

Der Workflow [StromNeo Web](https://github.com/StromschlagProductions/StromNeo/actions/workflows/web.yml) testet und veröffentlicht Änderungen an `main` über GitHub Pages. Lokal im Git-Checkout mit Node 24 erst `npm ci --ignore-scripts`, dann `npm run build:web` und `python -m http.server 4186 --bind 127.0.0.1 --directory dist` ausführen. Die App liegt unter `http://127.0.0.1:4186/StromNeo/`. Für `python web/test.py` werden Playwright und Chromium oder Chrome benötigt.

## StromNeo für Windows

- Optionaler Schreibmaschinensound unter Datei → Optionen → Schreiben, mit Lautstärkeregler. Verwendet die zehn freigegebenen StromSkript-Klänge, einschließlich Leertaste, Enter und Backspace/Entf. Anfangs ausgeschaltet, lokal und offline nutzbar. Quellen unter `assets/audio/typewriter/SOURCE.txt`.
- Skalierbare Windows-Menüleiste mit dauerhaft sichtbarer Oberflächengröße (90–300 %). Die Schreibseite hat weiterhin ihren eigenen Zoom.
- Eigener Name und Blitz-Füllfeder-Symbol aus StromSkript, auch in der aufklappbaren Kapitelspalte.
- Charter ITC Std als bevorzugte Standardschrift. Die Schrift muss auf dem Computer installiert sein. Ohne sie wird eine Ersatzschrift verwendet. Es werden keine kommerziellen Schriftdateien mitgeliefert.
- Warmgrau mit weißem Papier als Voreinstellung, zusätzlich StromSkript Hell und StromSkript Dunkel im Menü Ansicht → Seite.
- Deutsche Chevrons »…« aus NEO, abhängig von Schreibsprache und bereits verwendeten Zeichen.
- Eigene Programmdaten und eigene Bibliothek unter `Dokumente/StromNeo Library`. Vorhandene NEO-Manuskripte werden nicht automatisch verschoben.
- Aktualisierungen werden ausschließlich aus diesem StromNeo-Repository bezogen.

Die erste Ausgabe ist für Windows x64. `StromNeo-Setup-2.0.12.exe` installiert die Anwendung. `StromNeo-2.0.12-portable.exe` läuft ohne Installation. Die Dateien sind nicht digital signiert, deshalb kann Windows eine Herausgeberwarnung anzeigen.

## Rechtschreibung und Synonyme

Unter **Datei → Optionen → Schreiben → Rechtschreibung beim Schreiben prüfen** lässt sich die standardmäßig aktive Prüfung abschalten. Die Sprache des Wörterbuchs steht unter **Sprache und Größe**. **Bearbeiten → Rechtschreibdurchgang** prüft bei aktivierter Automatik das Manuskript erneut. Bei ausgeschalteter Automatik startet und beendet der Befehl eine vorübergehende Prüfung.

Ein Rechtsklick auf ein rot unterstrichenes Wort bietet Korrekturen, **Einmal ignorieren** für diese Textstelle und die Aufnahme ins persönliche Wörterbuch. Die Wörter werden in der Bibliothek gespeichert und gelten für alle Bücher darin. Die Ignorierung endet beim Ändern der Textstelle oder beim erneuten Öffnen des Buchs.

**Rechtsklick → Synonyme …** öffnet auch bei abgeschalteter Prüfung den deutschen Offline-Thesaurus. Ein Klick auf einen Treffer ersetzt das ursprüngliche Wort. Bei gebeugten Wörtern wird auch nach der Grundform gesucht. Die Endung bitte selbst anpassen. Die Wortliste stammt aus StromSkript und basiert auf OpenThesaurus (Stand 2017, LGPL 2.1 oder später). [Quelle und Lizenzhinweise](thesaurus/LICENSES.txt).

## Diktieren auf Deutsch

In der Windows-Menüleiste **Diktieren → Whisper laden** wählen. Wie bei StromSkript wird Whisper Large V3 Turbo von Hugging Face geladen (rund 560 MB, WebGPU erforderlich). Cursor ins Kapitel setzen und **Start** oder **Num 0** drücken. Erst bei „Mikrofon an“ sprechen. Am Cursor steht zuerst „Höre zu …“. Gelb hinterlegte Wörter sind die vorläufige Erkennung und können sich beim Sprechen ändern. Erst nach einer Sprechpause oder beim Pausieren wird der fertige Abschnitt ins Manuskript eingefügt. **Pause** oder **Num 0** gibt das Mikrofon frei und verarbeitet den Rest. **Entladen** beendet den Worker, das Modell bleibt im lokalen Cache, solange dieser verfügbar ist. Die App speichert keine Tonaufnahmen und sendet keine Sprache an einen Server.

Whisper setzt Satzzeichen automatisch. Optional erkennt StromNeo die Wörter Punkt, Komma, Fragezeichen, Ausrufezeichen, Doppelpunkt, Semikolon sowie neue Zeile, nächste Zeile und neuer Absatz. Das sind Heuristiken. Bei wörtlicher Verwendung den Haken bei Sprachbefehle entfernen. Bei Cursorwechsel können noch ausstehende Ergebnisse im Diktierfenster eingefügt werden. Vor dem Schließen der App die Erkennung abwarten.

## Entwicklung

Die Browser-Laufzeit wird beim Start und Paketbau mit npm und tar vorbereitet. Prüfsummen, Lizenzen und Worker basieren auf Stromscript, Stand c2e6718c46d79fddd83a5369939a582361b81d67.

Node.js 24, `npm ci`, anschließend `npm start`. `npm test` führt die Tests aus. `npm run package:win` erstellt die Windows-Pakete. GitHub Actions baut und veröffentlicht sie bei einem zur Paketversion passenden `v*`-Tag.

Die originale Projektdokumentation steht in [UPSTREAM-README.md](UPSTREAM-README.md). NEO-Code und Copyright-Hinweise bleiben unter der MIT-Lizenz erhalten. Das StromSkript-Markenzeichen wird für StromNeo übernommen und ist kein Bestandteil der ursprünglichen NEO-Gestaltung.
