import { Columns2, X } from "lucide-react";
import { useRef } from "react";
import { useWorkspace } from "./context";
import { getFileIcon } from "./languages";
import { findNode } from "./tree";
import { isFile } from "./types";

export function FileGlyph({ name, size = 16 }: { name: string; size?: number }) {
  const icon = getFileIcon(name);
  return (
    <span className="cf-fileglyph" style={{ color: icon.color, width: size, height: size, fontSize: size * 0.62 }}>
      {icon.glyph}
    </span>
  );
}

export function TabsBar() {
  const { state, dispatch, requestClose } = useWorkspace();
  const scroller = useRef<HTMLDivElement>(null);

  return (
    <div className="cf-tabsbar">
      <div className="cf-tabs" ref={scroller}>
        {state.openTabs.map(id => {
          const node = findNode(state.root, id);
          if (!isFile(node)) return null;
          const active = state.activeTab === id;
          const dirty = !!state.dirty[id];
          return (
            <div
              key={id}
              className={`cf-tab${active ? " is-active" : ""}${dirty ? " is-dirty" : ""}`}
              role="tab"
              aria-selected={active}
              title={node.name}
              onMouseDown={e => {
                if (e.button === 1) {
                  e.preventDefault();
                  requestClose(id);
                } else if (e.button === 0) {
                  dispatch({ type: "set-active-tab", id });
                }
              }}
              onAuxClick={e => e.button === 1 && requestClose(id)}
            >
              <FileGlyph name={node.name} />
              <span className="cf-tab-label">{node.name}</span>
              <button
                type="button"
                className="cf-tab-close"
                aria-label={`${node.name} schließen`}
                onMouseDown={e => e.stopPropagation()}
                onClick={e => {
                  e.stopPropagation();
                  requestClose(id);
                }}
              >
                {dirty ? <span className="cf-tab-dirty-dot" /> : <X size={15} />}
              </button>
            </div>
          );
        })}
      </div>
      <div className="cf-tabsbar-actions">
        <button
          type="button"
          className="cf-iconbutton"
          title={state.previewVisible ? "Vorschau schließen (Strg+Shift+V)" : "Vorschau öffnen (Strg+Shift+V)"}
          onClick={() => dispatch({ type: "set-preview", visible: !state.previewVisible })}
        >
          <Columns2 size={16} />
        </button>
      </div>
    </div>
  );
}
