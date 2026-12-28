import { ArrowRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWorkspace, type Command, type PaletteMode } from "./context";
import { fuzzyFilter } from "./fuzzy";
import type { FileEntry } from "./tree";
import { FileGlyph } from "./TabsBar";

interface CommandPaletteProps {
  initialMode: PaletteMode;
  onClose: () => void;
}

type Entry =
  | { kind: "command"; command: Command }
  | { kind: "file"; file: FileEntry };

export function CommandPalette({ initialMode, onClose }: CommandPaletteProps) {
  const { commands, files, state, dispatch, editorApi, notify } = useWorkspace();
  const [value, setValue] = useState(initialMode === "commands" ? ">" : initialMode === "goto" ? ":" : "");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const mode: PaletteMode = value.startsWith(">") ? "commands" : value.startsWith(":") ? "goto" : "files";
  const query = value.slice(1).trim();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const entries: Entry[] = useMemo(() => {
    if (mode === "commands") {
      const filtered = query ? fuzzyFilter(query, commands, c => `${c.title} ${c.category}`) : commands;
      return filtered.slice(0, 100).map(command => ({ kind: "command", command }) as Entry);
    }
    if (mode === "files") {
      const tabOrder = new Map(state.openTabs.map((id, i) => [id, i]));
      const sorted = [...files].sort((a, b) => {
        const ra = tabOrder.has(a.id) ? tabOrder.get(a.id)! : 1e6;
        const rb = tabOrder.has(b.id) ? tabOrder.get(b.id)! : 1e6;
        return ra - rb || a.path.localeCompare(b.path, "de");
      });
      const filtered = query ? fuzzyFilter(query, sorted, f => f.path) : sorted;
      return filtered.slice(0, 100).map(file => ({ kind: "file", file }) as Entry);
    }
    return [];
  }, [mode, query, commands, files, state.openTabs]);

  const gotoLine = useMemo(() => {
    if (mode !== "goto") return null;
    const n = Number.parseInt(query, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [mode, query]);

  useEffect(() => setSelected(0), [value]);

  useEffect(() => {
    const el = listRef.current?.querySelector(".is-selected") as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const runEntry = (entry: Entry) => {
    onClose();
    if (entry.kind === "command") {
      setTimeout(() => entry.command.run(), 0);
    } else if (entry.kind === "file") {
      dispatch({ type: "open-file", id: entry.file.id });
    }
  };

  const submitGoto = () => {
    if (gotoLine === null) {
      notify("Bitte eine gültige Zeilennummer eingeben.");
      return;
    }
    if (!state.activeTab) {
      notify("Öffne zuerst eine Datei.");
      onClose();
      return;
    }
    dispatch({ type: "open-file", id: state.activeTab, reveal: { line: gotoLine, column: 1, length: 0 } });
    editorApi.current?.focusEditor();
    onClose();
  };

  const total = mode === "goto" ? (gotoLine ? 1 : 0) : entries.length;

  return (
    <div className="cf-palette-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="cf-palette" role="dialog" aria-label="Befehlspalette">
        <input
          ref={inputRef}
          className="cf-palette-input"
          value={value}
          spellCheck={false}
          placeholder={mode === "commands" ? "Befehle eingeben" : mode === "goto" ? "Zeilennummer eingeben" : "Dateinamen eingeben, um zu springen (tippe > für Befehle)"}
          onChange={e => setValue(e.target.value)}
          onKeyDown={e => {
            e.stopPropagation();
            if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              if (total > 0) setSelected(s => (s + 1) % total);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (total > 0) setSelected(s => (s - 1 + total) % total);
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (mode === "goto") submitGoto();
              else if (entries[selected]) runEntry(entries[selected]);
            }
          }}
        />
        <div className="cf-palette-list" ref={listRef}>
          {mode !== "goto" &&
            entries.map((entry, index) => (
              <button
                key={entry.kind === "command" ? entry.command.id : entry.file.id}
                type="button"
                className={`cf-palette-item${index === selected ? " is-selected" : ""}`}
                onMouseMove={() => setSelected(index)}
                onMouseDown={e => e.preventDefault()}
                onClick={() => runEntry(entry)}
              >
                {entry.kind === "command" ? (
                  <>
                    <span className="cf-palette-icon">{entry.command.icon ? <entry.command.icon size={15} /> : <ArrowRight size={15} />}</span>
                    <span className="cf-palette-label">{entry.command.title}</span>
                    {entry.command.keybinding && <span className="cf-palette-key">{entry.command.keybinding}</span>}
                    <span className="cf-palette-category">{entry.command.category}</span>
                  </>
                ) : (
                  <>
                    <span className="cf-palette-icon">
                      <FileGlyph name={entry.file.name} size={15} />
                    </span>
                    <span className="cf-palette-label">{entry.file.name}</span>
                    <span className="cf-palette-category cf-palette-path">
                      {entry.file.path.split("/").slice(0, -1).join("/")}
                    </span>
                  </>
                )}
              </button>
            ))}
          {mode === "goto" && (
            <button type="button" className="cf-palette-item is-selected" onMouseDown={e => e.preventDefault()} onClick={submitGoto}>
              <span className="cf-palette-icon">
                <ArrowRight size={15} />
              </span>
              <span className="cf-palette-label">{gotoLine ? `Zu Zeile ${gotoLine} in ${state.openTabs.length ? "der aktiven Datei" : "– keine Datei geöffnet"}` : "Zeilennummer eingeben"}</span>
            </button>
          )}
          {mode !== "goto" && entries.length === 0 && (
            <div className="cf-palette-empty">{query ? `Keine Treffer für „${query}“` : "Keine Einträge"}</div>
          )}
        </div>
        <div className="cf-palette-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> navigieren
          </span>
          <span>
            <kbd>↵</kbd> auswählen
          </span>
          <span>
            <kbd>Esc</kbd> schließen
          </span>
          <span className="cf-palette-hint">{mode === "commands" ? "Befehle" : mode === "goto" ? "Zeile" : "Dateien – tippe > für Befehle, : für Zeile"}</span>
        </div>
      </div>
    </div>
  );
}
