import { Bell, Check, GitBranch, Monitor, Moon, Sun, TriangleAlert, XCircle, Zap } from "lucide-react";
import { useWorkspace } from "./context";
import { getLanguage } from "./languages";

export interface CursorInfo {
  line: number;
  column: number;
  selected: number;
}

interface StatusBarProps {
  cursor: CursorInfo;
  errorCount: number;
  warningCount: number;
}

export function StatusBar({ cursor, errorCount, warningCount }: StatusBarProps) {
  const { state, dispatch, activeFile, openPalette } = useWorkspace();
  const language = activeFile ? getLanguage(activeFile.name) : null;
  const dark = state.theme === "dark";

  return (
    <div className="cf-statusbar">
      <div className="cf-statusbar-group">
        <button
          type="button"
          className="cf-status-item cf-status-brand"
          onClick={() => openPalette("commands")}
          title="Befehlspalette öffnen"
        >
          <Zap size={13} />
          <span>CodeForge</span>
        </button>
        <span className="cf-status-item" title="Fiktiver Zweig – alles wird lokal im Browser gespeichert">
          <GitBranch size={13} />
          <span>main</span>
          <Check size={12} />
        </span>
        <button
          type="button"
          className="cf-status-item"
          title="Konsole anzeigen"
          onClick={() => dispatch({ type: "set-panel", visible: true, tab: "console" })}
        >
          <XCircle size={13} />
          <span>{errorCount}</span>
          <TriangleAlert size={13} />
          <span>{warningCount}</span>
        </button>
        <button
          type="button"
          className="cf-status-item"
          title="Live-Vorschau umschalten"
          onClick={() => dispatch({ type: "set-preview", visible: !state.previewVisible })}
        >
          <Monitor size={13} />
          <span>Vorschau</span>
        </button>
      </div>
      <div className="cf-statusbar-group">
        {cursor.selected > 0 && (
          <span className="cf-status-item">
            {cursor.selected} {cursor.selected === 1 ? "Zeichen" : "Zeichen"} markiert
          </span>
        )}
        <button type="button" className="cf-status-item" onClick={() => openPalette("goto")} title="Gehe zu Zeile (Strg+G)">
          Zeile {cursor.line}, Spalte {cursor.column}
        </button>
        <button
          type="button"
          className="cf-status-item"
          title="Einrückung ändern"
          onClick={() =>
            dispatch({ type: "set-tab-size", size: state.tabSize === 2 ? 4 : state.tabSize === 4 ? 8 : 2 })
          }
        >
          Leerzeichen: {state.tabSize}
        </button>
        <span className="cf-status-item">UTF-8</span>
        <span className="cf-status-item">LF</span>
        <button type="button" className="cf-status-item" title="Sprache ändern" onClick={() => openPalette("commands")}>
          {language ? language.label : "Nur Text"}
        </button>
        <button
          type="button"
          className="cf-status-item cf-status-icon"
          onClick={() => dispatch({ type: "toggle-theme" })}
          title="Design wechseln"
        >
          {dark ? <Sun size={13} /> : <Moon size={13} />}
        </button>
        <span className="cf-status-item cf-status-icon" title="Benachrichtigungen">
          <Bell size={13} />
        </span>
      </div>
    </div>
  );
}
