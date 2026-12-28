# CodeForge – Anforderungen

CodeForge ist ein Browser-Code-Editor im Stil von Visual Studio Code. Alles läuft lokal im Browser; Projekte werden im `localStorage` gespeichert. Einziger Server-Baustein ist der KI-Assistent (LLM der Plattform, gestreamt über `/api/ai/chat`).

## Oberfläche (VS-Code-Look)

- Menüleiste (Datei, Bearbeiten, Auswahl, Anzeigen, Gehe zu, KI, Hilfe) mit Dropdown-Menüs; auf schmalen Bildschirmen nur der Titel.
- Aktivitätsleiste links: Explorer, Suchen, KI-Assistent; unten Theme-Umschalter und Einstellungen (öffnet Befehlspalette).
- Seitenleiste (umschaltbar, in der Breite ziehbar) mit Ansichten Explorer / Suchen / KI.
- Editorbereich mit Tab-Leiste, Breadcrumbs, Code-Editor und optionalem unteren Panel (Konsole, Ausgabe).
- Live-Vorschau als rechtes, ziehbares Pane (umschaltbar).
- Statusleiste: Zeile/Spalte, Auswahl, Einrückung (Leerzeichen, Tab-Größe), Kodierung, Sprache, Projekt.

## Funktionen

1. **Datei-Explorer** als Baumansicht: Dateien/Ordner anlegen, umbenennen, löschen, duplizieren, per Drag & Drop verschieben, Ordner auf-/zuklappen, Kontextmenü.
2. **Code-Editor**: Syntaxhervorhebung für HTML, CSS, JavaScript/TypeScript, JSON, Markdown, Python, Shell, YAML, XML/SVG, Plaintext; Zeilennummern, Minimap, aktuelle Zeile, automatisches Schließen von Klammern/Anführungszeichen, Auto-Einrückung, Tab/Shift+Tab, Zeilen kommentieren (Strg+/), Zeilen verschieben (Alt+↑/↓), Suchen im Editor (Strg+F).
3. **Tabs** mit Dateisymbol, Ungespeichert-Punkt, Schließen (Strg+W), Schließen per Mittelklick; Nachfrage bei ungespeicherten Änderungen.
4. **Live-Vorschau**: rendert die gewählte HTML-Datei, inlined lokale CSS- und JS-Dateien, aktualisiert bei Änderungen automatisch; Konsolenausgabe landet im Panel „Konsole“; Pop-out und Neuladen.
5. **Befehlspalette** (Strg+Shift+P) mit allen Befehlen; **Schnell öffnen** (Strg+P); **Gehe zu Zeile** (Strg+G).
6. **Projektweite Suche** mit Groß-/Kleinschreibung, ganzes Wort, Trefferliste, Sprung zur Fundstelle, Alle ersetzen.
7. **Theme** Dunkel (Dark+)/Hell (Light+) umschaltbar; Standard ist Dunkel.
8. **Persistenz und Projektordner**: automatische Speicherung im localStorage; Export/Import des Projekts als JSON; Import einzelner Dateien per Datei-Auswahl oder Drag & Drop. In unterstützten Chromium-Browsern kann ein lokaler Ordner ausgewählt werden; vorhandene Textdateien werden geladen, neue und geänderte Projektdateien dorthin geschrieben. Ohne verbundene Ordnerauswahl wird keine neue Datei angelegt.
9. **Statusleiste** mit Cursorposition, Auswahl, Tab-Größe, Sprache der aktiven Datei.
10. **KI-Assistent** (side panel, Strg+Shift+A): Chat mit Projektkontext (aktive Datei/Auswahl), Schnellaktionen (Erklären, Fehler finden, Verbessern, Dokumentieren, Tests schreiben); gestreamte Antworten; Codeblöcke einfügen/ersetzen/kopieren/als Datei anlegen. Schutz: Eingabelimits und Rate-Limit pro IP.
11. **Sprach-Store**: Startvorlagen für verbreitete Programmiersprachen; optionale Links zu offiziellen Laufzeit-Downloads. Sprachvorlagen ermöglichen das Bearbeiten im Browser, installieren aber keine Laufzeit. Die direkte Vorschau führt HTML/CSS/JavaScript aus; andere Sprachen benötigen lokal installierte Laufzeiten und werden nicht serverseitig ausgeführt.
12. **Projektbibliothek**: beliebig viele benannte Projekte lokal anlegen, zwischen ihnen wechseln und jedes separat im Browser speichern. Bei Neuanlage wird eine Sprache gewählt und eine leere Datei mit passender Endung erzeugt (z. B. `main.py`); Dateiendung/Sprachmodus steuern Syntaxfarben und passende lokale Codevorschläge. Die Sprachwahl ist ein Editor-Modus, keine Sperre gegen andere Zeichen oder Dateien.

## Tastenkürzel

Strg+N neu, Strg+S speichern, Strg+Shift+S alles speichern, Strg+W Tab schließen, Strg+B Seitenleiste, Strg+Shift+E Explorer, Strg+Shift+F Suche, Strg+Shift+A KI, Strg+J Panel, Strg+Shift+V Vorschau, Strg+P Schnell öffnen, Strg+Shift+P Palette, Strg+G Zeile, Strg+F suchen im Editor, Strg+=/- Schriftgröße, Strg+K Strg+Z Vorschau öffnen.

## Grenzen und nicht enthalten

Terminal-Ausführung beliebiger Sprachen, Git, Erweiterungen, Sprach-Server (IntelliSense). Die lokale Ordner-Anbindung nutzt die File System Access API (Chrome/Edge); andere Browser verwenden weiterhin Browser-Speicherung sowie Import/Export. Bilder können nicht im Projekt liegen (nur Textdateien).
