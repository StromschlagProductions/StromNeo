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

Die erste Ausgabe ist für Windows x64. `StromNeo-Setup-2.0.9.exe` installiert die Anwendung. `StromNeo-2.0.9-portable.exe` läuft ohne Installation. Die Dateien sind nicht digital signiert, deshalb kann Windows eine Herausgeberwarnung anzeigen.

## Entwicklung

Node.js 24, `npm ci`, anschließend `npm start`. `npm test` führt die Tests aus. `npm run package:win` erstellt die Windows-Pakete. GitHub Actions baut und veröffentlicht sie bei einem zur Paketversion passenden `v*`-Tag.

Die originale Projektdokumentation steht in [UPSTREAM-README.md](UPSTREAM-README.md). NEO-Code und Copyright-Hinweise bleiben unter der MIT-Lizenz erhalten. Das StromSkript-Markenzeichen wird für StromNeo übernommen und ist kein Bestandteil der ursprünglichen NEO-Gestaltung.
