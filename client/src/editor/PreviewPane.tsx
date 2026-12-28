import { ChevronDown, ExternalLink, RefreshCw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWorkspace } from "./context";
import { useDebouncedValue } from "./hooks";
import { buildPreview, pickDefaultEntry, type PreviewMessage } from "./preview";
import { isHtmlFile } from "./languages";

interface PreviewPaneProps {
  onLog: (message: PreviewMessage) => void;
}

export function PreviewPane({ onLog }: PreviewPaneProps) {
  const { state, dispatch, files, notify, logOutput } = useWorkspace();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const htmlFiles = useMemo(() => files.filter(f => isHtmlFile(f.path)), [files]);
  const entry =
    state.previewEntry && files.some(f => f.path === state.previewEntry && isHtmlFile(f.path))
      ? state.previewEntry
      : pickDefaultEntry(files);

  const build = useMemo(() => {
    const result = buildPreview(files, entry);
    return { html: result.html, missing: result.missing.join(",") };
  }, [files, entry]);
  const debounced = useDebouncedValue(build, 400);
  const previewVersion = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < debounced.html.length; i++) {
      hash = Math.imul(hash ^ debounced.html.charCodeAt(i), 16777619);
    }
    return (hash >>> 0).toString(36);
  }, [debounced.html]);

  const reportedMissing = useRef("");
  useEffect(() => {
    if (debounced.missing && debounced.missing !== reportedMissing.current) {
      reportedMissing.current = debounced.missing;
      logOutput(`Vorschau: Datei nicht gefunden – ${debounced.missing.split(",").join(", ")}`);
    }
  }, [debounced.missing, logOutput]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { source?: string; type?: PreviewMessage["type"]; args?: unknown[]; time?: number };
      if (!data || data.source !== "codeforge-preview") return;
      onLog({
        type: data.type ?? "log",
        args: Array.isArray(data.args) ? data.args.map(String) : [],
        time: data.time ?? Date.now(),
      });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onLog]);

  const popOut = () => {
    try {
      const blob = new Blob([debounced.html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, "_blank", "noopener");
      if (!win) notify("Pop-out wurde vom Browser blockiert.");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      notify("Pop-out ist hier nicht möglich.");
    }
  };

  return (
    <div className="cf-preview">
      <div className="cf-preview-header">
        <span className="cf-preview-title">Live-Vorschau</span>
        <div className="cf-preview-path">
          <span className="cf-preview-url">codeforge://preview/</span>
          <span className="cf-preview-file">{entry ?? "–"}</span>
        </div>
        <div className="cf-preview-actions">
          {htmlFiles.length > 0 && (
            <div className="cf-select-wrap">
              <select
                className="cf-select"
                value={entry ?? ""}
                onChange={e => dispatch({ type: "set-preview-entry", path: e.target.value })}
                title="Einstiegsdatei wählen"
              >
                {htmlFiles.map(f => (
                  <option key={f.id} value={f.path}>
                    {f.path}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} className="cf-select-chevron" />
            </div>
          )}
          <button type="button" className="cf-iconbutton" title="Neu laden" onClick={() => setReloadKey(k => k + 1)}>
            <RefreshCw size={14} />
          </button>
          <button type="button" className="cf-iconbutton" title="In neuem Tab öffnen" onClick={popOut}>
            <ExternalLink size={14} />
          </button>
          <button
            type="button"
            className="cf-iconbutton"
            title="Vorschau schließen (Strg+Shift+V)"
            onClick={() => dispatch({ type: "set-preview", visible: false })}
          >
            <X size={15} />
          </button>
        </div>
      </div>
      <div className="cf-preview-body">
        <iframe
          key={`${reloadKey}-${previewVersion}`}
          ref={iframeRef}
          title="Projekt-Vorschau"
          sandbox="allow-scripts allow-modals allow-forms allow-popups"
          srcDoc={debounced.html}
          onLoad={() => logOutput(`Vorschau aktualisiert: ${entry ?? "keine HTML-Datei"}`)}
        />
      </div>
    </div>
  );
}
