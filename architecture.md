# CodeForge – Architektur & Design

## Architektur

- **Frontend** (React 19 + Vite + Tailwind v4, statisch): `client/src/pages/Home.tsx` rendert `<Workspace/>`.
  - `client/src/editor/` enthält das gesamte Editor-System mit eigenem CSS (`editor.css`, Klassen mit `cf-`-Präfix, Theme über `data-theme="dark|light"` und CSS-Variablen).
  - `types.ts` – Dateibaum, Workspace-Zustand, Aktionen.
  - `tree.ts` – reine Baumfunktionen (suchen, Pfad, einfügen, entfernen, verschieben, duplizieren, eindeutige Namen).
  - `languages.ts` – Sprach-/Symbolerkennung nach Dateiendung.
  - `highlight.ts` – eigener Regex-Scanner (sticky Regex je Token-Art) → Tokens → Zeilen-HTML mit `tk-*`-Klassen.
  - `preview.ts` – baut das Vorschau-HTML (lokale CSS/JS-Dateien inline, Konsolen-Bridge per postMessage).
  - `search.ts` – Projektsuche und Ersetzen.
  - `languageStore.ts` – Sprachvorlagen, Markenfarben/-glyphs und read/write Hilfsfunktionen für die File System Access API.
  - `CodeEditor.tsx` – lokale, sprachabhängige Vervollständigungsvorschläge, die bei Auswahl den aktuellen Wortpräfix ersetzen.
  - `projectLibrary.ts` – lokales Verzeichnis unabhängiger Projekte mit je eigener Sprache, Dateibaum und Aktiv-Auswahl.
  - `store.ts` – Reducer + Persistenz (localStorage, debounced).
  - Komponenten: `Workspace`, `MenuBar`, `ActivityBar`, `Sidebar`/`Explorer`/`SearchPanel`/`AiAssistant`, `TabsBar`, `Breadcrumbs`, `CodeEditor` (Textarea über Highlight-`<pre>`, Gutter, Canvas-Minimap, Find-Widget), `BottomPanel`, `PreviewPane`, `StatusBar`, `CommandPalette`, `Resizer`, `Markdown` (Mini-Renderer für KI-Antworten).
  - Zustand fließt über `WorkspaceContext` (State + Dispatch + Command-Registry + Editor-API-Ref).
- **Backend** (Express, Server-Funktion aktiv): `server/ai.ts` registriert `POST /api/ai/chat` – validiert mit zod, baut Systemprompt (Aktion + Projektkontext), ruft die Plattform-LLM (`MANUS_API_URL/v1/chat/completions`, `stream: true`) in einem einzigen Versuch auf, reicht SSE-Textchunks als `text/plain`-Stream weiter, bricht Upstream ab, wenn die Response schließt, Rate-Limit pro IP (in-memory).
- **Persistenz**: Browser-`localStorage` (`codeforge.workspace.v2`). Neue Installationen starten in einem leeren Arbeitsbereich ohne vorgefertigte Dateien. Keine Datenbank. Optional bindet die Web File System Access API in Chromium einen vom Nutzer ausgewählten Ordner ein: Textdateien werden eingelesen; Projektdateien werden beim Bearbeiten/Anlegen in den Ordner gespiegelt, vorhandene nicht-projektbezogene Dateien werden nicht gelöscht. Der Handle lebt nur in der aktuellen Sitzung.
- Projektbibliothek verwendet einen separaten lokalen Speicher (`codeforge.projects.v1`), der je Projekt die Sprache und den serialisierten Dateibaum speichert.
- **Publishing**: statische Ausgabe `dist/public` + Container mit `/api/health` und `/api/ai/chat` (Server aktiv ⇒ Dockerfile/`pnpm build`).
- **Tests** (Vitest): `client/src/editor/*.test.ts` (Baum-Operationen, Reducer, Tokenizer, Vorschau-Bau, Suche).

## Design

Gewählte Richtung: **VS-Code „Dark+“ / „Light+“ nachempfundene Entwickler-Werkbank** (vom Nutzer explizit gewünscht).

- **Design Movement**: Microsoft-Fluent-nahe Werkzeug-Ästhetik (VS Code Dark+/Light+), funktional, dicht, ruhig.
- **Core Principles**: Dichte statt Leere; Farbe nur zur Bedeutung (Syntax, Aktivität, Zustand); flache Ebenen statt Schatten; Tastatur zuerst.
- **Color Philosophy**: Dunkel: Chrome `#181818/#1f1f1f`, Editor `#1e1e1e`, Status-Akzent „Forge Blue“ `#2f8cff` als Signatur. Hell: `#f3f3f3` Chrome, `#ffffff` Editor. Syntaxfarben exakt nach VS Code Dark+/Light+.
- **Layout Paradigm**: klassisches IDE-Raster aus schmaler Menüleiste, Aktivitätsleiste, Seitenleiste, Editor-Spalte, Vorschau-Spalte, Statusleiste; Splitter ziehbar.
- **Signature Elements**: Forge-Blau-Akzent (Statusleiste, aktiver Tab, Fokusrahmen); Block-Cursor; Minimap.
- **Interaction Philosophy**: alles über Befehle erreichbar (Palette, Menüs, Kürzel, Kontextmenü); Hover zeigt Aktionen dezent.
- **Animation**: minimal – 80–120 ms Ein-/Ausblendungen für Dropdowns und Palette, keine Layout-Animationen.
- **Typography System**: UI „Inter“ (Fallback Segoe UI/system-ui), 13 px; Editor „JetBrains Mono“ 14 px, Zeilenhöhe 20 px.
- **Brand Essence**: CodeForge – ein VS-Code-feeling Editor, der direkt im Browser läuft; fokussiert, handwerklich, unaufdringlich.
- **Brand Voice**: knapp, sachlich, deutsch. z. B. „Palette öffnen mit Strg+Shift+P“, „Noch keine Treffer – gib oben einen Suchbegriff ein.“
- **Wordmark & Logo**: Wortmarke „CodeForge“ in Inter SemiBold mit forgesymbolisiertem „</>“-Glyph in Forge-Blau; Icon: abgerundetes Quadrat in Forge-Blau mit weißem `</>`.
- **Signature Brand Color**: Forge Blue `#2f8cff`.
