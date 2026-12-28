import { CaseSensitive, ChevronDown, ChevronRight, ReplaceAll, WholeWord } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWorkspace } from "./context";
import { useDebouncedValue } from "./hooks";
import { searchProject } from "./search";
import { replaceInText } from "./search";
import { FileGlyph } from "./TabsBar";

export function SearchPanel() {
  const { state, dispatch, files, logOutput } = useWorkspace();
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [showReplace, setShowReplace] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 30);
  }, []);

  const debouncedQuery = useDebouncedValue(query, 220);
  const options = { caseSensitive, wholeWord };
  const result = useMemo(
    () => searchProject(files, debouncedQuery, options),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [files, debouncedQuery, caseSensitive, wholeWord]
  );

  const replaceAll = () => {
    if (!result.query || !replacement) return;
    let count = 0;
    for (const fileHit of result.files) {
      const file = files.find(f => f.id === fileHit.id);
      if (!file) continue;
      const { text, count: c } = replaceInText(file.content, result.query, replacement, options);
      if (c > 0) {
        dispatch({ type: "update-content", id: file.id, content: text });
        count += c;
      }
    }
    if (count > 0) {
      logOutput(`${count} Vorkommen von „${result.query}“ ersetzt`);
    }
  };

  const toggleCollapse = (id: string) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="cf-search">
      <div className="cf-view-title">
        <span>Suchen</span>
      </div>

      <div className="cf-search-form">
        <div className="cf-search-row">
          <div className="cf-search-input-wrap">
            <input
              ref={inputRef}
              className="cf-input"
              placeholder="Suchen"
              value={query}
              spellCheck={false}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && result.files[0]?.lines[0]) {
                  const hit = result.files[0];
                  dispatch({
                    type: "open-file",
                    id: hit.id,
                    reveal: { line: hit.lines[0].line, column: hit.lines[0].column, length: hit.lines[0].length },
                  });
                }
              }}
            />
            <div className="cf-search-toggles">
              <button
                type="button"
                className={`cf-iconbutton${caseSensitive ? " is-active" : ""}`}
                title="Groß-/Kleinschreibung beachten"
                onClick={() => setCaseSensitive(v => !v)}
              >
                <CaseSensitive size={15} />
              </button>
              <button
                type="button"
                className={`cf-iconbutton${wholeWord ? " is-active" : ""}`}
                title="Nur ganzes Wort"
                onClick={() => setWholeWord(v => !v)}
              >
                <WholeWord size={15} />
              </button>
            </div>
          </div>

          <button
            type="button"
            className="cf-search-expand"
            title={showReplace ? "Ersetzen ausblenden" : "Ersetzen einblenden"}
            onClick={() => setShowReplace(v => !v)}
          >
            {showReplace ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
        </div>

        {showReplace && (
          <div className="cf-search-row">
            <div className="cf-search-input-wrap cf-search-replace">
              <input
                className="cf-input"
                placeholder="Ersetzen"
                value={replacement}
                spellCheck={false}
                onChange={e => setReplacement(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") replaceAll();
                }}
              />
              <div className="cf-search-toggles">
                <button
                  type="button"
                  className="cf-iconbutton"
                  title="Alle ersetzen"
                  disabled={!result.total || !replacement}
                  onClick={replaceAll}
                >
                  <ReplaceAll size={16} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="cf-search-results">
        {result.query && (
          <div className="cf-search-summary">
            {result.total === 0
              ? "Keine Ergebnisse"
              : `${result.total} ${result.total === 1 ? "Ergebnis" : "Ergebnisse"} in ${result.files.length} ${
                  result.files.length === 1 ? "Datei" : "Dateien"
                }`}
          </div>
        )}
        {!result.query && (
          <div className="cf-empty-hint cf-empty-hint-small">
            <p>Gib einen Suchbegriff ein, um das ganze Projekt zu durchsuchen.</p>
          </div>
        )}
        {result.files.map(fileHit => {
          const isCollapsed = collapsed.has(fileHit.id);
          return (
            <div key={fileHit.id} className="cf-search-file">
              <button type="button" className="cf-search-file-header" onClick={() => toggleCollapse(fileHit.id)}>
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <FileGlyph name={fileHit.name} size={15} />
                <span className="cf-search-file-name">{fileHit.name}</span>
                <span className="cf-search-file-path">{fileHit.path.split("/").slice(0, -1).join("/")}</span>
                <span className="cf-search-count">{fileHit.lines.length}</span>
              </button>
              {!isCollapsed &&
                fileHit.lines.map((hit, i) => (
                  <button
                    key={i}
                    type="button"
                    className="cf-search-hit"
                    onClick={() =>
                      dispatch({
                        type: "open-file",
                        id: fileHit.id,
                        reveal: { line: hit.line, column: hit.column, length: hit.length },
                      })
                    }
                  >
                    <span className="cf-search-hit-text">
                      {hit.text.slice(0, hit.matchStart)}
                      <mark>{hit.text.slice(hit.matchStart, hit.matchEnd)}</mark>
                      {hit.text.slice(hit.matchEnd)}
                    </span>
                    <span className="cf-search-hit-line">{hit.line}</span>
                  </button>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
