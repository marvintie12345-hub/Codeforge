import { ChevronDown, TerminalSquare, Trash2, X } from "lucide-react";
import type { OutputEntry } from "./context";
import { useWorkspace } from "./context";
import type { PreviewMessage } from "./preview";

interface BottomPanelProps {
  consoleLogs: PreviewMessage[];
  outputLog: OutputEntry[];
  onClearConsole: () => void;
}

function formatTime(time: number) {
  const d = new Date(time);
  return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function BottomPanel({ consoleLogs, outputLog, onClearConsole }: BottomPanelProps) {
  const { state, dispatch } = useWorkspace();
  const tab = state.panelTab;
  const entries = tab === "console" ? consoleLogs : outputLog;

  return (
    <div className="cf-panel">
      <div className="cf-panel-header">
        <div className="cf-panel-tabs">
          <button
            type="button"
            className={`cf-panel-tab${tab === "console" ? " is-active" : ""}`}
            onClick={() => dispatch({ type: "set-panel", tab: "console" })}
          >
            KONSOLE
            {consoleLogs.length > 0 && <span className="cf-panel-count">{consoleLogs.length}</span>}
          </button>
          <button
            type="button"
            className={`cf-panel-tab${tab === "output" ? " is-active" : ""}`}
            onClick={() => dispatch({ type: "set-panel", tab: "output" })}
          >
            AUSGABE
            {outputLog.length > 0 && <span className="cf-panel-count">{outputLog.length}</span>}
          </button>
        </div>
        <div className="cf-panel-actions">
          <button type="button" className="cf-iconbutton" title="Leeren" onClick={onClearConsole}>
            <Trash2 size={14} />
          </button>
          <button
            type="button"
            className="cf-iconbutton"
            title="Panel minimieren (Strg+J)"
            onClick={() => dispatch({ type: "set-panel", visible: false })}
          >
            <ChevronDown size={16} />
          </button>
          <button
            type="button"
            className="cf-iconbutton"
            title="Panel schließen"
            onClick={() => dispatch({ type: "set-panel", visible: false })}
          >
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="cf-panel-body">
        {entries.length === 0 && (
          <div className="cf-panel-empty">
            <TerminalSquare size={16} />
            {tab === "console"
              ? "Noch keine Konsolenausgabe. console.log() in deiner Vorschau erscheint hier."
              : "Noch keine Ereignisse."}
          </div>
        )}
        {tab === "console"
          ? consoleLogs.map((entry, index) => (
              <div key={index} className={`cf-console-line is-${entry.type}`}>
                <span className="cf-console-arrow">›</span>
                <span className="cf-console-text">{entry.args.join(" ")}</span>
                <span className="cf-console-time">{formatTime(entry.time)}</span>
              </div>
            ))
          : outputLog.map(entry => (
              <div key={entry.id} className="cf-output-line">
                <span className="cf-output-time">{formatTime(entry.time)}</span>
                <span>{entry.text}</span>
              </div>
            ))}
      </div>
    </div>
  );
}
