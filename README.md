# StromNeo

Persönliche Schreibanwendung für Romane und Prosa auf Grundlage von [NEO](https://github.com/hughhowey/neo) von Hugh Howey (MIT-Lizenz).

[Windows herunterladen](https://github.com/StromschlagProductions/StromNeo/releases/latest)

- Optionaler Schreibmaschinensound unter Datei → Optionen → Schreiben, mit Lautstärkeregler. Verwendet die zehn freigegebenen StromSkript-Klänge, einschließlich Leertaste, Enter und Backspace/Entf. Anfangs ausgeschaltet, lokal und offline nutzbar. Quellen unter `assets/audio/typewriter/SOURCE.txt`.
- Skalierbare Windows-Menüleiste mit dauerhaft sichtbarer Oberflächengröße (90–300 %). Die Schreibseite hat weiterhin ihren eigenen Zoom.
- Eigener Name und Blitz-Füllfeder-Symbol aus StromSkript, auch in der aufklappbaren Kapitelspalte.
- Charter ITC Std als bevorzugte Standardschrift. Die Schrift muss auf dem Computer installiert sein. Ohne sie wird eine Ersatzschrift verwendet. Es werden keine kommerziellen Schriftdateien mitgeliefert.
- Warmgrau mit weißem Papier als Voreinstellung, zusätzlich StromSkript Hell und StromSkript Dunkel im Menü Ansicht → Seite.
- Deutsche Chevrons »…« aus NEO, abhängig von Schreibsprache und bereits verwendeten Zeichen.
- Eigene Programmdaten und eigene Bibliothek unter `Dokumente/StromNeo Library`. Vorhandene NEO-Manuskripte werden nicht automatisch verschoben.
- Aktualisierungen werden ausschließlich aus diesem StromNeo-Repository bezogen.

Die erste Ausgabe ist für Windows x64. `StromNeo-Setup-2.0.11.exe` installiert die Anwendung. `StromNeo-2.0.11-portable.exe` läuft ohne Installation. Die Dateien sind nicht digital signiert, deshalb kann Windows eine Herausgeberwarnung anzeigen.

## Diktieren auf Deutsch

In der Windows-Menüleiste **Diktieren → Whisper laden** wählen. Wie bei StromSkript wird Whisper Large V3 Turbo von Hugging Face geladen (rund 560 MB, WebGPU erforderlich). Cursor ins Kapitel setzen und **Start** oder **Num 0** drücken. Erst bei „Mikrofon an“ sprechen. Am Cursor steht zuerst „Höre zu …“. Gelb hinterlegte Wörter sind die vorläufige Erkennung und können sich beim Sprechen ändern. Erst nach einer Sprechpause oder beim Pausieren wird der fertige Abschnitt ins Manuskript eingefügt. **Pause** oder **Num 0** gibt das Mikrofon frei und verarbeitet den Rest. **Entladen** beendet den Worker, das Modell bleibt im lokalen Cache, solange dieser verfügbar ist. Die App speichert keine Tonaufnahmen und sendet keine Sprache an einen Server.

Whisper setzt Satzzeichen automatisch. Optional erkennt StromNeo die Wörter Punkt, Komma, Fragezeichen, Ausrufezeichen, Doppelpunkt, Semikolon sowie neue Zeile, nächste Zeile und neuer Absatz. Das sind Heuristiken. Bei wörtlicher Verwendung den Haken bei Sprachbefehle entfernen. Bei Cursorwechsel können noch ausstehende Ergebnisse im Diktierfenster eingefügt werden. Vor dem Schließen der App die Erkennung abwarten.

## Entwicklung

Die Browser-Laufzeit wird beim Start und Paketbau mit npm und tar vorbereitet. Prüfsummen, Lizenzen und Worker basieren auf Stromscript, Stand c2e6718c46d79fddd83a5369939a582361b81d67.

Node.js 24, `npm ci`, anschließend `npm start`. `npm test` führt die Tests aus. `npm run package:win` erstellt die Windows-Pakete. GitHub Actions baut und veröffentlicht sie bei einem zur Paketversion passenden `v*`-Tag.

Die originale Projektdokumentation steht in [UPSTREAM-README.md](UPSTREAM-README.md). NEO-Code und Copyright-Hinweise bleiben unter der MIT-Lizenz erhalten. Das StromSkript-Markenzeichen wird für StromNeo übernommen und ist kein Bestandteil der ursprünglichen NEO-Gestaltung.
