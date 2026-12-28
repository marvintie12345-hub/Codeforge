import {
  ChevronDown,
  ChevronRight,
  BriefcaseBusiness,
  Copy,
  Download,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDriveDownload,
  ListCollapse,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { useWorkspace } from "./context";
import {
  findNode,
  findParent,
  hasSiblingNamed,
  isValidFileName,
  splitFileName,
  uniqueChildName,
  visibleRows,
} from "./tree";
import { FileGlyph } from "./TabsBar";
import { createFile, createFolder, isFile, isFolder, type TreeNode } from "./types";

type EditingState =
  | { mode: "create-file" | "create-folder"; parentId: string; parentDepth: number }
  | { mode: "rename"; id: string; depth: number; original: string }
  | null;

interface MenuState {
  x: number;
  y: number;
  id: string;
}

interface ExplorerProps {
  onExport: () => void;
  onImport: () => void;
  onReset: () => void;
  onImportFiles: () => void;
  onConnectFolder: () => void;
  onOpenLanguageStore: () => void;
  connectedFolderName: string | null;
  onManageProjects: () => void;
}

export function Explorer({ onExport, onImport, onReset, onImportFiles, onConnectFolder, onOpenLanguageStore, connectedFolderName, onManageProjects }: ExplorerProps) {
  const { state, dispatch, createRequest, renameRequest, requestDelete, notify } = useWorkspace();
  const [editing, setEditing] = useState<EditingState>(null);
  const [inputValue, setInputValue] = useState("");
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [moreMenu, setMoreMenu] = useState<{ x: number; y: number } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(state.activeTab);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const createToken = useRef(0);

  const rows = useMemo(() => visibleRows(state.root), [state.root]);
  const activeTab = state.activeTab;

  useEffect(() => {
    if (activeTab) setSelectedId(activeTab);
  }, [activeTab]);

  const startCreate = useCallback(
    (parentId: string, kind: "file" | "folder") => {
      if (!connectedFolderName) {
        notify("Wähle zuerst deinen Projektordner aus. Danach kannst du hier Dateien anlegen.");
        onConnectFolder();
        return;
      }
      const parent = findNode(state.root, parentId);
      if (!isFolder(parent)) return;
      if (!parent.expanded) dispatch({ type: "toggle-folder", id: parentId });
      const depth = rows.find(r => r.node.id === parentId)?.depth ?? -1;
      const sample = kind === "file" ? "untitled.js" : "neuer-ordner";
      setInputValue(uniqueChildName(state.root, parentId, sample));
      setEditing({ mode: kind === "file" ? "create-file" : "create-folder", parentId, parentDepth: depth + 1 });
      setTimeout(() => inputRef.current?.select(), 0);
    },
    [connectedFolderName, dispatch, notify, onConnectFolder, rows, state.root]
  );

  const startRename = useCallback(
    (id: string) => {
      const node = findNode(state.root, id);
      if (!node) return;
      const row = rows.find(r => r.node.id === id);
      setInputValue(node.name);
      setEditing({ mode: "rename", id, depth: row?.depth ?? 0, original: node.name });
      setTimeout(() => {
        const input = inputRef.current;
        if (!input) return;
        input.focus();
        const { base } = splitFileName(node.name);
        const dotIndex = base.length;
        input.setSelectionRange(0, dotIndex);
      }, 0);
    },
    [rows, state.root]
  );

  useEffect(() => {
    if (createRequest && createRequest.token !== createToken.current) {
      createToken.current = createRequest.token;
      startCreate(createRequest.parentId, createRequest.kind);
    }
  }, [createRequest, startCreate]);

  const renameToken = useRef(0);
  useEffect(() => {
    if (renameRequest && renameRequest.token !== renameToken.current) {
      renameToken.current = renameRequest.token;
      startRename(renameRequest.id);
    }
  }, [renameRequest, startRename]);

  const commit = () => {
    if (!editing) return;
    const name = inputValue.trim();
    if (editing.mode === "rename") {
      if (name === editing.original) {
        setEditing(null);
        return;
      }
      if (!isValidFileName(name)) {
        notify("Ungültiger Dateiname.");
        inputRef.current?.focus();
        return;
      }
      const parent = findParent(state.root, editing.id);
      if (parent && hasSiblingNamed(state.root, parent.id, name, editing.id)) {
        notify(`„${name}“ existiert bereits.`);
        inputRef.current?.focus();
        return;
      }
      dispatch({ type: "rename", id: editing.id, name });
      setEditing(null);
      return;
    }
    if (!isValidFileName(name)) {
      notify("Ungültiger Dateiname.");
      inputRef.current?.focus();
      return;
    }
    const unique = uniqueChildName(state.root, editing.parentId, name);
    if (unique !== name) {
      notify(`„${name}“ existiert bereits – angelegt als „${unique}“.`);
    }
    const node = editing.mode === "create-file" ? createFile(unique) : createFolder(unique);
    dispatch({ type: "create", parentId: editing.parentId, node, open: node.kind === "file" });
    setEditing(null);
    setSelectedId(node.id);
  };

  const defaultParentFor = (): string => {
    if (selectedId) {
      const selected = findNode(state.root, selectedId);
      if (isFolder(selected)) return selected.id;
      const parent = findParent(state.root, selectedId);
      if (parent) return parent.id;
    }
    if (activeTab) {
      const parent = findParent(state.root, activeTab);
      if (parent) return parent.id;
    }
    return state.root.id;
  };

  const menuItemsFor = (node: TreeNode): MenuItem[] => {
    const items: MenuItem[] = [];
    if (isFile(node)) {
      items.push({
        label: "Öffnen",
        onSelect: () => dispatch({ type: "open-file", id: node.id }),
      });
    } else {
      items.push({
        label: node.expanded ? "Zuklappen" : "Aufklappen",
        onSelect: () => dispatch({ type: "toggle-folder", id: node.id }),
      });
      items.push({
        label: "Neue Datei",
        icon: FilePlus,
        onSelect: () => startCreate(node.id, "file"),
      });
      items.push({
        label: "Neuer Ordner",
        icon: FolderPlus,
        onSelect: () => startCreate(node.id, "folder"),
      });
    }
    items.push({
      label: "Umbenennen",
      shortcut: "F2",
      icon: Pencil,
      separatorBefore: true,
      onSelect: () => startRename(node.id),
    });
    items.push({
      label: "Duplizieren",
      icon: Copy,
      onSelect: () => dispatch({ type: "duplicate", id: node.id }),
    });
    items.push({
      label: "Exportieren",
      icon: Download,
      separatorBefore: true,
      disabled: node.kind !== "file",
      onSelect: () => exportFile(node),
    });
    items.push({
      label: node.kind === "file" ? "Datei löschen" : "Ordner löschen",
      icon: Trash2,
      danger: true,
      separatorBefore: true,
      onSelect: () => requestDelete(node.id),
    });
    return items;
  };

  const exportFile = (node: TreeNode) => {
    if (!isFile(node)) return;
    const blob = new Blob([node.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = node.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  // F2 / Delete on selected row when explorer is the focus target
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, [contenteditable]")) return;
      if (!target.closest(".cf-explorer")) return;
      if (!selectedId) return;
      if (e.key === "F2") {
        e.preventDefault();
        startRename(selectedId);
      } else if (e.key === "Delete") {
        e.preventDefault();
        requestDelete(selectedId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestDelete, selectedId, startRename]);

  const openMenu = (e: React.MouseEvent, node: TreeNode) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(node.id);
    setMenu({ x: e.clientX, y: e.clientY, id: node.id });
  };

  const onDrop = (e: DragEvent, targetFolderId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
    const id = e.dataTransfer.getData("application/x-codeforge-node") || dragId;
    setDragId(null);
    if (id && id !== targetFolderId) {
      dispatch({ type: "move", id, targetFolderId });
    }
  };

  const renderInlineInput = (depth: number, icon: "file" | "folder") => (
    <div className="cf-tree-row cf-tree-row-editing" style={{ paddingLeft: 8 + depth * 12 }}>
      <span className="cf-tree-spacer" />
      {icon === "file" ? <FileGlyph name={inputValue} /> : <Folder size={15} className="cf-folder-icon" />}
      <input
        ref={inputRef}
        className="cf-inline-input"
        value={inputValue}
        autoFocus
        spellCheck={false}
        onChange={e => setInputValue(e.target.value)}
        onBlur={() => setEditing(null)}
        onKeyDown={e => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setEditing(null);
          }
        }}
      />
    </div>
  );

  const menuNode = menu ? findNode(state.root, menu.id) : null;

  return (
    <div className="cf-explorer" onClick={() => setSelectedId(null)}>
      <div className="cf-view-title">
        <span>Explorer</span>
      </div>
      <div className="cf-folder-connection">
        <button type="button" className="cf-button cf-folder-connect" onClick={onConnectFolder}>
          <FolderOpen size={14} /> {connectedFolderName ? `Ordner: ${connectedFolderName}` : "Projektordner auswählen …"}
        </button>
        <button type="button" className="cf-button cf-language-store" onClick={onOpenLanguageStore}>
          <HardDriveDownload size={14} /> Sprach-Store
        </button>
        <button type="button" className="cf-button cf-language-store" onClick={onManageProjects}>
          <BriefcaseBusiness size={14} /> Projekte verwalten
        </button>
        <small>{connectedFolderName ? "Neue und geänderte Dateien werden dort gespeichert." : "Zum Speichern auf deinem Gerät zuerst einen Ordner verbinden."}</small>
      </div>
      <div className="cf-section-header" onClick={e => e.stopPropagation()}>
        <span className="cf-section-title" title={state.projectName}>
          {state.projectName}
        </span>
        <div className="cf-section-actions">
          <button type="button" className="cf-iconbutton" title="Neue Datei" onClick={() => startCreate(defaultParentFor(), "file")}>
            <FilePlus size={16} />
          </button>
          <button type="button" className="cf-iconbutton" title="Neuer Ordner" onClick={() => startCreate(defaultParentFor(), "folder")}>
            <FolderPlus size={16} />
          </button>
          <button
            type="button"
            className="cf-iconbutton"
            title="Alle zuklappen"
            onClick={() => dispatch({ type: "expand-all", expanded: false })}
          >
            <ListCollapse size={16} />
          </button>
          <button
            type="button"
            className="cf-iconbutton"
            title="Weitere Aktionen"
            onClick={e => {
              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
              setMoreMenu({ x: rect.right - 200, y: rect.bottom + 2 });
            }}
          >
            <MoreHorizontal size={16} />
          </button>
        </div>
      </div>

      <div
        className="cf-tree"
        role="tree"
        onDragOver={e => {
          if (e.dataTransfer.types.includes("application/x-codeforge-node") || dragId) e.preventDefault();
        }}
        onDrop={e => onDrop(e, state.root.id)}
      >
        {editing && editing.mode !== "rename" && editing.parentId === state.root.id &&
          renderInlineInput(0, editing.mode === "create-file" ? "file" : "folder")}

        {rows.map(row => {
          const { node, depth } = row;
          const file = isFile(node);
          const expanded = isFolder(node) && node.expanded;
          const selected = selectedId === node.id && !file;
          const focused = file && activeTab === node.id;
          const dirty = file && !!state.dirty[node.id];
          const isDropTarget = dropTarget === node.id;

          return (
            <div key={node.id}>
              {editing && editing.mode === "rename" && editing.id === node.id ? (
                renderInlineInput(depth, file ? "file" : "folder")
              ) : (
                <div
                  className={`cf-tree-row${focused ? " is-active" : ""}${selected ? " is-selected" : ""}${
                    isDropTarget ? " is-drop-target" : ""
                  }`}
                  style={{ paddingLeft: 8 + depth * 12 }}
                  role="treeitem"
                  aria-expanded={file ? undefined : expanded}
                  aria-selected={focused || selected}
                  draggable
                  title={node.name}
                  onClick={e => {
                    e.stopPropagation();
                    setSelectedId(node.id);
                    if (file) dispatch({ type: "open-file", id: node.id });
                    else dispatch({ type: "toggle-folder", id: node.id });
                  }}
                  onDoubleClick={() => !file && startCreate(node.id, "file")}
                  onContextMenu={e => openMenu(e, node)}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      if (file) dispatch({ type: "open-file", id: node.id });
                      else dispatch({ type: "toggle-folder", id: node.id });
                    }
                  }}
                  onDragStart={e => {
                    e.dataTransfer.setData("application/x-codeforge-node", node.id);
                    e.dataTransfer.effectAllowed = "move";
                    setDragId(node.id);
                  }}
                  onDragEnd={() => {
                    setDragId(null);
                    setDropTarget(null);
                  }}
                  onDragOver={e => {
                    if (!file) {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = "move";
                      if (dropTarget !== node.id) setDropTarget(node.id);
                    }
                  }}
                  onDragLeave={() => isDropTarget && setDropTarget(null)}
                  onDrop={e => !file && onDrop(e, node.id)}
                >
                  <span className="cf-tree-chevron">
                    {file ? null : expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </span>
                  {file ? (
                    <FileGlyph name={node.name} />
                  ) : expanded ? (
                    <FolderOpen size={15} className="cf-folder-icon" />
                  ) : (
                    <Folder size={15} className="cf-folder-icon" />
                  )}
                  <span className={`cf-tree-label${dirty ? " is-dirty" : ""}`}>
                    {node.name}
                    {dirty && <span className="cf-tree-dirty">M</span>}
                  </span>
                  <span className="cf-tree-actions">
                    <button
                      type="button"
                      className="cf-iconbutton"
                      title="Umbenennen"
                      onClick={e => {
                        e.stopPropagation();
                        startRename(node.id);
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      className="cf-iconbutton"
                      title="Löschen"
                      onClick={e => {
                        e.stopPropagation();
                        requestDelete(node.id);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </span>
                </div>
              )}
              {!file && expanded && editing && editing.mode !== "rename" && editing.parentId === node.id &&
                renderInlineInput(depth + 1, editing.mode === "create-file" ? "file" : "folder")}
            </div>
          );
        })}

        {rows.length === 0 && !editing && (
          <div className="cf-empty-hint" onClick={e => e.stopPropagation()}>
            <FileText size={28} />
            <p>Das Projekt ist leer.</p>
            <button type="button" className="cf-button" onClick={() => startCreate(state.root.id, "file")}>
              Neue Datei anlegen
            </button>
          </div>
        )}
      </div>

      {menu && menuNode && <ContextMenu x={menu.x} y={menu.y} items={menuItemsFor(menuNode)} onClose={() => setMenu(null)} />}
      {moreMenu && (
        <ContextMenu
          x={moreMenu.x}
          y={moreMenu.y}
          onClose={() => setMoreMenu(null)}
          items={[
            { label: "Projekt exportieren", icon: Download, onSelect: onExport },
            { label: "Projekt importieren …", icon: Upload, onSelect: onImport },
            { label: "Dateien hinzufügen …", icon: FilePlus, onSelect: onImportFiles },
            { label: "Projekt zurücksetzen", icon: RotateCcw, danger: true, separatorBefore: true, onSelect: onReset },
          ]}
        />
      )}
    </div>
  );
}

export type { EditingState };
