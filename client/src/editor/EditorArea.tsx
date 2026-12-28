import { Bot, FilePlus2, FolderOpen, Keyboard, Search, Sparkles } from "lucide-react";
import { Breadcrumbs } from "./Breadcrumbs";
import { CodeEditor } from "./CodeEditor";
import { useWorkspace } from "./context";
import type { CursorInfo } from "./StatusBar";
import { TabsBar } from "./TabsBar";
import { FileGlyph } from "./TabsBar";

const SHORTCUTS: Array<[string, string]> = [
  ["Befehlspalette", "Strg+Shift+P"],
  ["Schnell öffnen", "Strg+P"],
  ["Speichern", "Strg+S"],
  ["Neue Datei", "Strg+N"],
  ["In Datei suchen", "Strg+F"],
  ["Projekt durchsuchen", "Strg+Shift+F"],
  ["Tab schließen", "Strg+W"],
  ["Seitenleiste", "Strg+B"],
  ["Panel", "Strg+J"],
  ["Zeile kommentieren", "Strg+/"],
  ["KI-Assistent", "Strg+Shift+A"],
];

function Welcome() {
  const { state, dispatch, openPalette, requestAi, files, requestCreate } = useWorkspace();
  const recent = state.openTabs
    .map(id => files.find(f => f.id === id))
    .filter((f): f is NonNullable<typeof f> => !!f)
    .slice(0, 6);
  const hasRootFiles = files.length > 0;

  return (
    <div className="cf-welcome">
      <div className="cf-welcome-inner">
        <div className="cf-welcome-title">
          <span className="cf-welcome-glyph">{"</>"}</span>
          <div>
            <h1>CodeForge</h1>
            <p>Editing evolved – direkt im Browser.</p>
          </div>
        </div>
        <div className="cf-welcome-columns">
          <section>
            <h2>Start</h2>
            <button type="button" className="cf-welcome-link" onClick={() => requestCreate(state.root.id, "file")}>
              <FilePlus2 size={16} /> Neue Datei
              <kbd>Strg+N</kbd>
            </button>
            <button type="button" className="cf-welcome-link" onClick={() => openPalette("files")}>
              <FolderOpen size={16} /> Datei öffnen
              <kbd>Strg+P</kbd>
            </button>
            <button type="button" className="cf-welcome-link" onClick={() => requestAi("generate", "Erzeuge eine kleine, schöne Landingpage als index.html.")}>
              <Sparkles size={16} /> KI um Code bitten
            </button>
            <button type="button" className="cf-welcome-link" onClick={() => requestAi("chat", "Was kann ich mit CodeForge alles machen?")}>
              <Bot size={16} /> Den Assistenten fragen
              <kbd>Strg+Shift+A</kbd>
            </button>
            <button type="button" className="cf-welcome-link" onClick={() => openPalette("commands")}>
              <Search size={16} /> Alle Befehle
              <kbd>Strg+Shift+P</kbd>
            </button>
          </section>
          <section>
            <h2>Zuletzt geöffnet</h2>
            {recent.length === 0 && <p className="cf-welcome-empty">Noch keine Dateien geöffnet.</p>}
            {recent.map(file => (
              <button
                key={file.id}
                type="button"
                className="cf-welcome-link"
                onClick={() => dispatch({ type: "open-file", id: file.id })}
              >
                <FileGlyph name={file.name} /> {file.path}
              </button>
            ))}
            {!hasRootFiles && <p className="cf-welcome-empty">Das Projekt ist leer.</p>}
          </section>
          <section>
            <h2>
              <Keyboard size={15} /> Tastenkürzel
            </h2>
            {SHORTCUTS.map(([label, keys]) => (
              <div key={label} className="cf-welcome-shortcut">
                <span>{label}</span>
                <kbd>{keys}</kbd>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}

interface EditorAreaProps {
  onCursorChange: (cursor: CursorInfo) => void;
}

export function EditorArea({ onCursorChange }: EditorAreaProps) {
  const { activeFile } = useWorkspace();
  return (
    <div className="cf-editor-area">
      <TabsBar />
      <Breadcrumbs />
      <div className="cf-editor-host">
        {activeFile ? <CodeEditor onCursorChange={onCursorChange} /> : <Welcome />}
      </div>
    </div>
  );
}
