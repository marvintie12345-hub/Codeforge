import { ChevronRight, FileCode2 } from "lucide-react";
import { useWorkspace } from "./context";
import { getPathSegments } from "./tree";
import { FileGlyph } from "./TabsBar";

export function Breadcrumbs() {
  const { state, activeFile } = useWorkspace();
  if (!activeFile) return <div className="cf-breadcrumbs" />;
  const segments = getPathSegments(state.root, activeFile.id);

  return (
    <div className="cf-breadcrumbs" aria-label="Pfad">
      {segments.map((segment, index) => {
        const isFile = index === segments.length - 1;
        return (
          <span key={`${segment}-${index}`} className="cf-breadcrumb-item">
            {index > 0 && <ChevronRight size={13} className="cf-breadcrumb-sep" />}
            {isFile ? <FileGlyph name={segment} size={15} /> : <FileCode2 size={14} className="cf-breadcrumb-folder" />}
            <span className={isFile ? "cf-breadcrumb-file" : "cf-breadcrumb-folder-name"}>{segment}</span>
          </span>
        );
      })}
      <span className="cf-breadcrumb-item cf-breadcrumb-symbol">
        <ChevronRight size={13} className="cf-breadcrumb-sep" />
        <span className="cf-symbol-dot">{"{}"}</span>
      </span>
    </div>
  );
}
