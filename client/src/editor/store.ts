import { createSampleProject } from "./sampleProject";
import {
  collectIds,
  findNode,
  insertNode,
  moveNode,
  removeNode,
  sortChildren,
  cloneTreeWithNewIds,
  splitFileName,
  uniqueChildName,
  updateNode,
  setAllExpanded,
} from "./tree";
import {
  FolderNode,
  PanelTab,
  SerializedProject,
  SidebarView,
  Theme,
  TreeNode,
  WorkspaceState,
  isFile,
  isFolder,
} from "./types";

export const STORAGE_KEY = "codeforge.workspace.v1";

export type WorkspaceAction =
  | { type: "open-file"; id: string; reveal?: { line: number; column: number; length: number } }
  | { type: "close-tab"; id: string }
  | { type: "close-other-tabs"; id: string }
  | { type: "set-active-tab"; id: string }
  | { type: "update-content"; id: string; content: string }
  | { type: "save"; id?: string }
  | { type: "save-all" }
  | { type: "create"; parentId: string; node: TreeNode; open?: boolean; selectId?: string }
  | { type: "rename"; id: string; name: string }
  | { type: "delete"; id: string }
  | { type: "duplicate"; id: string }
  | { type: "toggle-folder"; id: string }
  | { type: "expand-all"; expanded: boolean }
  | { type: "move"; id: string; targetFolderId: string }
  | { type: "set-theme"; theme: Theme }
  | { type: "toggle-theme" }
  | { type: "set-sidebar-view"; view: SidebarView }
  | { type: "toggle-sidebar" }
  | { type: "set-panel"; visible?: boolean; tab?: PanelTab }
  | { type: "set-preview"; visible: boolean }
  | { type: "set-preview-entry"; path: string | null }
  | { type: "set-font-size"; size: number }
  | { type: "set-tab-size"; size: number }
  | { type: "toggle-word-wrap" }
  | { type: "set-project-name"; name: string }
  | { type: "import-project"; project: SerializedProject }
  | { type: "reset-project" }
  | { type: "clear-reveal" };

const FONT_MIN = 10;
const FONT_MAX = 28;

export function createInitialState(): WorkspaceState {
  const { root, firstFileId } = createSampleProject();
  return {
    projectName: "focus-board",
    root,
    openTabs: [firstFileId],
    activeTab: firstFileId,
    dirty: {},
    theme: "dark",
    sidebarView: "explorer",
    sidebarVisible: true,
    panelVisible: false,
    panelTab: "console",
    previewVisible: true,
    previewEntry: "index.html",
    tabSize: 2,
    fontSize: 14,
    wordWrap: false,
    reveal: null,
    revision: 0,
  };
}

function openInTabs(state: WorkspaceState, id: string): Pick<WorkspaceState, "openTabs" | "activeTab"> {
  const openTabs = state.openTabs.includes(id) ? state.openTabs : [...state.openTabs, id];
  return { openTabs, activeTab: id };
}

export function workspaceReducer(state: WorkspaceState, action: WorkspaceAction): WorkspaceState {
  switch (action.type) {
    case "open-file": {
      const node = findNode(state.root, action.id);
      if (!isFile(node)) return state;
      return {
        ...state,
        ...openInTabs(state, action.id),
        reveal: action.reveal
          ? { id: action.id, ...action.reveal, token: (state.reveal?.token ?? 0) + 1 }
          : null,
      };
    }

    case "close-tab": {
      if (!state.openTabs.includes(action.id)) return state;
      const index = state.openTabs.indexOf(action.id);
      const openTabs = state.openTabs.filter(id => id !== action.id);
      let activeTab = state.activeTab;
      if (activeTab === action.id) {
        activeTab = openTabs[Math.min(index, openTabs.length - 1)] ?? null;
      }
      const dirty = { ...state.dirty };
      delete dirty[action.id];
      return { ...state, openTabs, activeTab, dirty, reveal: state.reveal?.id === action.id ? null : state.reveal };
    }

    case "close-other-tabs": {
      const dirty: Record<string, true> = {};
      for (const id of state.openTabs) if (id === action.id && state.dirty[id]) dirty[id] = true;
      return { ...state, openTabs: state.openTabs.includes(action.id) ? [action.id] : [], activeTab: action.id, dirty };
    }

    case "set-active-tab":
      return state.openTabs.includes(action.id) ? { ...state, activeTab: action.id } : state;

    case "update-content": {
      const node = findNode(state.root, action.id);
      if (!isFile(node) || node.content === action.content) return state;
      return {
        ...state,
        root: updateNode(state.root, action.id, n => (isFile(n) ? { ...n, content: action.content } : n)),
        dirty: { ...state.dirty, [action.id]: true },
      };
    }

    case "save": {
      const ids = action.id ? [action.id] : Object.keys(state.dirty);
      if (ids.length === 0) return state;
      const dirty = { ...state.dirty };
      for (const id of ids) delete dirty[id];
      return { ...state, dirty };
    }

    case "save-all":
      return Object.keys(state.dirty).length === 0 ? state : { ...state, dirty: {} };

    case "create": {
      const root = sortChildren(insertNode(state.root, action.parentId, action.node));
      const next: WorkspaceState = { ...state, root };
      return action.open && action.node.kind === "file"
        ? { ...next, ...openInTabs(next, action.node.id) }
        : next;
    }

    case "rename": {
      const name = action.name.trim();
      if (!name) return state;
      const root = sortChildren(updateNode(state.root, action.id, n => ({ ...n, name })));
      return { ...state, root };
    }

    case "delete": {
      const { root, removed } = removeNode(state.root, action.id);
      if (!removed) return state;
      const removedIds = new Set(collectIds(removed));
      const openTabs = state.openTabs.filter(id => !removedIds.has(id));
      const dirty = Object.fromEntries(Object.entries(state.dirty).filter(([id]) => !removedIds.has(id))) as Record<string, true>;
      let activeTab = state.activeTab;
      if (activeTab && removedIds.has(activeTab)) {
        const oldIndex = state.openTabs.indexOf(activeTab);
        const before = state.openTabs.slice(0, oldIndex).filter(id => !removedIds.has(id));
        const after = state.openTabs.slice(oldIndex + 1).filter(id => !removedIds.has(id));
        activeTab = after[0] ?? before[before.length - 1] ?? null;
      }
      const previewEntry = state.previewEntry && removedIds.has(findIdByPath(state.root, state.previewEntry) ?? "") ? null : state.previewEntry;
      return { ...state, root, openTabs, activeTab, dirty, previewEntry };
    }

    case "duplicate": {
      const node = findNode(state.root, action.id);
      if (!node) return state;
      const parent = findParentId(state.root, action.id);
      if (!parent) return state;
      const { base, ext } = splitFileName(node.name);
      const copyName = uniqueChildName(state.root, parent, `${base} kopie${ext}`);
      const copy = { ...cloneTreeWithNewIds(node), name: copyName } as TreeNode;
      return { ...state, root: sortChildren(insertNode(state.root, parent, copy)) };
    }

    case "toggle-folder":
      return {
        ...state,
        root: updateNode(state.root, action.id, n => (isFolder(n) ? { ...n, expanded: !n.expanded } : n)),
      };

    case "expand-all":
      return { ...state, root: setAllExpanded(state.root, action.expanded) };

    case "move": {
      const root = moveNode(state.root, action.id, action.targetFolderId);
      if (root === state.root) return state;
      return { ...state, root: sortChildren(root) };
    }

    case "set-theme":
      return { ...state, theme: action.theme };

    case "toggle-theme":
      return { ...state, theme: state.theme === "dark" ? "light" : "dark" };

    case "set-sidebar-view":
      return state.sidebarView === action.view && state.sidebarVisible
        ? { ...state, sidebarVisible: false }
        : { ...state, sidebarView: action.view, sidebarVisible: true };

    case "toggle-sidebar":
      return { ...state, sidebarVisible: !state.sidebarVisible };

    case "set-panel":
      return {
        ...state,
        panelVisible: action.visible ?? !state.panelVisible,
        panelTab: action.tab ?? state.panelTab,
      };

    case "set-preview":
      return { ...state, previewVisible: action.visible };

    case "set-preview-entry":
      return { ...state, previewEntry: action.path, previewVisible: true };

    case "set-font-size":
      return { ...state, fontSize: Math.min(FONT_MAX, Math.max(FONT_MIN, action.size)) };

    case "set-tab-size":
      return { ...state, tabSize: action.size === 8 ? 8 : action.size === 4 ? 4 : 2 };

    case "toggle-word-wrap":
      return { ...state, wordWrap: !state.wordWrap };

    case "set-project-name":
      return { ...state, projectName: action.name.trim() || state.projectName };

    case "import-project": {
      const root = action.project.root;
      return {
        ...state,
        projectName: action.project.name || "projekt",
        root,
        openTabs: [],
        activeTab: null,
        dirty: {},
        previewEntry: null,
        reveal: null,
        revision: state.revision + 1,
      };
    }

    case "reset-project": {
      const fresh = createInitialState();
      return { ...fresh, theme: state.theme, revision: state.revision + 1 };
    }

    case "clear-reveal":
      return state.reveal ? { ...state, reveal: null } : state;

    default:
      return state;
  }
}

function findParentId(root: FolderNode, id: string): string | null {
  for (const child of root.children) {
    if (child.id === id) return root.id;
    if (isFolder(child)) {
      const found = findParentId(child, id);
      if (found) return found;
    }
  }
  return null;
}

function findIdByPath(root: FolderNode, path: string): string | null {
  const parts = path.split("/");
  let folder: FolderNode | null = root;
  for (let i = 0; i < parts.length; i++) {
    if (!folder) return null;
    const next: TreeNode | undefined = folder.children.find(c => c.name === parts[i]);
    if (!next) return null;
    if (i === parts.length - 1) return next.id;
    if (!isFolder(next)) return null;
    folder = next;
  }
  return null;
}

export function serializeProject(state: WorkspaceState): SerializedProject {
  return { format: "codeforge-project", version: 1, name: state.projectName, root: state.root };
}

export function validateProject(data: unknown): SerializedProject | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  if (obj.format !== "codeforge-project" || typeof obj.name !== "string") return null;
  const root = validateNode(obj.root);
  if (!root || root.kind !== "folder") return null;
  return { format: "codeforge-project", version: 1, name: obj.name.slice(0, 80) || "importiert", root };
}

function validateNode(data: unknown): TreeNode | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  if (typeof obj.id !== "string" || typeof obj.name !== "string" || !obj.name) return null;
  if (obj.kind === "file") {
    return { id: obj.id, kind: "file", name: obj.name, content: typeof obj.content === "string" ? obj.content : "" };
  }
  if (obj.kind === "folder" && Array.isArray(obj.children)) {
    const children: TreeNode[] = [];
    for (const child of obj.children) {
      const valid = validateNode(child);
      if (valid) children.push(valid);
    }
    return { id: obj.id, kind: "folder", name: obj.name, children, expanded: obj.expanded !== false };
  }
  return null;
}

const PERSIST_KEYS: Array<keyof WorkspaceState> = [
  "projectName",
  "root",
  "openTabs",
  "activeTab",
  "dirty",
  "theme",
  "sidebarView",
  "sidebarVisible",
  "panelVisible",
  "panelTab",
  "previewVisible",
  "previewEntry",
  "tabSize",
  "fontSize",
  "wordWrap",
];

export function loadPersistedState(): WorkspaceState {
  const base = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    const project = validateProject({
      format: "codeforge-project",
      name: parsed.projectName,
      root: parsed.root,
    });
    if (!project) return base;
    const loaded: WorkspaceState = { ...base, projectName: project.name, root: project.root };
    if (Array.isArray(parsed.openTabs)) {
      const existing = new Set<string>();
      const collect = (folder: FolderNode) => {
        for (const child of folder.children) {
          if (isFile(child)) existing.add(child.id);
          else collect(child);
        }
      };
      collect(loaded.root);
      loaded.openTabs = parsed.openTabs.filter(id => typeof id === "string" && existing.has(id));
      loaded.activeTab =
        typeof parsed.activeTab === "string" && loaded.openTabs.includes(parsed.activeTab)
          ? parsed.activeTab
          : loaded.openTabs[0] ?? null;
    }
    if (parsed.dirty && typeof parsed.dirty === "object") {
      loaded.dirty = Object.fromEntries(
        Object.entries(parsed.dirty).filter(([id, v]) => v === true && loaded.openTabs.includes(id))
      ) as Record<string, true>;
    }
    if (parsed.theme === "light" || parsed.theme === "dark") loaded.theme = parsed.theme;
    if (parsed.sidebarView === "explorer" || parsed.sidebarView === "search" || parsed.sidebarView === "ai") {
      loaded.sidebarView = parsed.sidebarView;
    }
    if (parsed.panelTab === "console" || parsed.panelTab === "output") loaded.panelTab = parsed.panelTab;
    if (typeof parsed.previewEntry === "string" || parsed.previewEntry === null) loaded.previewEntry = parsed.previewEntry;
    for (const key of ["sidebarVisible", "panelVisible", "previewVisible", "wordWrap"] as const) {
      if (typeof parsed[key] === "boolean") loaded[key] = parsed[key] as boolean;
    }
    if (typeof parsed.tabSize === "number" && [2, 4, 8].includes(parsed.tabSize)) loaded.tabSize = parsed.tabSize;
    if (typeof parsed.fontSize === "number") {
      loaded.fontSize = Math.min(FONT_MAX, Math.max(FONT_MIN, Math.round(parsed.fontSize)));
    }
    return loaded;
  } catch {
    return base;
  }
}

export function persistState(state: WorkspaceState): void {
  try {
    const data: Record<string, unknown> = {};
    for (const key of PERSIST_KEYS) data[key] = state[key];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or unavailable – keep working in memory
  }
}
