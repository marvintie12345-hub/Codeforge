import {
  AlertTriangle,
  Bot,
  CaseSensitive,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FilePlus2,
  Files,
  FolderPlus,
  Info,
  Keyboard,
  Maximize2,
  MessageSquareText,
  Minus,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Redo2,
  Replace,
  RotateCcw,
  Save,
  SaveAll,
  Search,
  Settings2,
  Sparkles,
  Sun,
  TerminalSquare,
  TextCursorInput,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  WrapText,
  X,
} from "lucide-react";
import { nanoid } from "nanoid";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { LANGUAGE_BRANDS, LANGUAGE_TEMPLATES, readDirectoryTree, writeProjectToDirectory, type WritableDirectory } from "./languageStore";
import { ACTIVE_PROJECT_KEY, createCodeProject, readProjects, storeProjects, type CodeProject } from "./projectLibrary";
import { ActivityBar } from "./ActivityBar";
import { AiAssistant } from "./AiAssistant";
import { BottomPanel } from "./BottomPanel";
import { CommandPalette } from "./CommandPalette";
import {
  WorkspaceContext,
  type AiQuickAction,
  type AiRequest,
  type Command,
  type CreateRequest,
  type EditorApi,
  type OutputEntry,
  type PaletteMode,
  type RenameRequest,
  type WorkspaceContextValue,
} from "./context";
import { EditorArea } from "./EditorArea";
import { Explorer } from "./Explorer";
import { Modal } from "./Modal";
import { MenuBar } from "./MenuBar";
import type { PreviewMessage } from "./preview";
import { PreviewPane } from "./PreviewPane";
import { Resizer } from "./Resizer";
import { SearchPanel } from "./SearchPanel";
import { StatusBar, type CursorInfo } from "./StatusBar";
import {
  loadPersistedState,
  persistState,
  serializeProject,
  validateProject,
  workspaceReducer,
} from "./store";
import { collectFiles, findNode, findParent, uniqueChildName } from "./tree";
import { createFile, isFile, type FileNode, type SerializedProject } from "./types";
import "./editor.css";

type ConfirmState =
  | { kind: "close-dirty"; id: string; name: string }
  | { kind: "delete"; id: string; name: string; isFolder: boolean; dirty: boolean }
  | { kind: "reset" }
  | { kind: "import"; project: SerializedProject; fileName: string };

interface PromptState {
  title: string;
  label: string;
  initial: string;
  placeholder?: string;
  onSubmit: (value: string) => void;
}

interface Notification {
  id: string;
  text: string;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const SHORTCUT_GROUPS: Array<[string, Array<[string, string]>]> = [
  [
    "Allgemein",
    [
      ["Befehlspalette öffnen", "Strg+Shift+P"],
      ["Schnell öffnen (Datei)", "Strg+P"],
      ["Gehe zu Zeile", "Strg+G"],
      ["Projekt durchsuchen", "Strg+Shift+F"],
      ["Alles speichern", "Strg+Shift+S"],
      ["Datei speichern", "Strg+S"],
      ["Neue Datei", "Strg+N"],
      ["Tab schließen", "Strg+W"],
      ["Seitenleiste ein/aus", "Strg+B"],
      ["Panel ein/aus", "Strg+J"],
      ["Vorschau ein/aus", "Strg+Shift+V"],
      ["Vorschau öffnen", "Strg+K Strg+Z"],
    ],
  ],
  [
    "Editor",
    [
      ["Suchen in Datei", "Strg+F"],
      ["Zeile kommentieren", "Strg+/"],
      ["Zeile nach oben/unten", "Alt+↑ / Alt+↓"],
      ["Einrücken / Ausrücken", "Tab / Shift+Tab"],
      ["Rückgängig / Wiederholen", "Strg+Z / Strg+Y"],
      ["Zeilenvorschub ein/aus", "Alt+Z"],
      ["Schrift vergrößern/verkleinern", "Strg+= / Strg+-"],
    ],
  ],
  [
    "Explorer",
    [
      ["Explorer", "Strg+Shift+E"],
      ["KI-Assistent", "Strg+Shift+A"],
      ["Umbenennen", "F2"],
      ["Löschen", "Entf"],
    ],
  ],
];

export function Workspace() {
  const [projectLibrary, setProjectLibrary] = useState<CodeProject[]>(readProjects);
  const projectLibraryRef = useRef(projectLibrary);
  const [activeProjectId, setActiveProjectId] = useState(() => localStorage.getItem(ACTIVE_PROJECT_KEY) || "local-default");
  const [state, dispatch] = useReducer(workspaceReducer, undefined, loadPersistedState);
  const [cursor, setCursor] = useState<CursorInfo>({ line: 1, column: 1, selected: 0 });
  const [consoleLogs, setConsoleLogs] = useState<PreviewMessage[]>([]);
  const [outputLog, setOutputLog] = useState<OutputEntry[]>([]);
  const [palette, setPalette] = useState<PaletteMode | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [prompt, setPrompt] = useState<PromptState | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [languageStoreOpen, setLanguageStoreOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectLanguage, setNewProjectLanguage] = useState("python");
  const [connectedFolderName, setConnectedFolderName] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [aiRequest, setAiRequest] = useState<AiRequest | null>(null);
  const [createRequest, setCreateRequest] = useState<CreateRequest | null>(null);
  const [renameRequest, setRenameRequest] = useState<RenameRequest | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(300);
  const [previewWidth, setPreviewWidth] = useState(() => Math.round(Math.max(320, (typeof window !== "undefined" ? window.innerWidth : 1400) * 0.4)));
  const [panelHeight, setPanelHeight] = useState(220);

  const editorApi = useRef<EditorApi | null>(null);
  const tokenRef = useRef(0);
  const outputId = useRef(0);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const directoryRef = useRef<WritableDirectory | null>(null);
  const directoryWriteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingK = useRef(false);

  const activeFile: FileNode | null = useMemo(() => {
    const node = state.activeTab ? findNode(state.root, state.activeTab) : null;
    return isFile(node) ? node : null;
  }, [state.activeTab, state.root]);

  const files = useMemo(() => collectFiles(state.root), [state.root]);
  const hasPreviewCode = useMemo(
    () => files.some(file => /\.html?$/i.test(file.path) && file.content.trim().length > 0),
    [files]
  );

  // Persist project (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      persistState(state);
      const existing = projectLibraryRef.current;
      const current: CodeProject = {
        id: activeProjectId,
        name: state.projectName,
        language: existing.find(project => project.id === activeProjectId)?.language ?? "plaintext",
        project: serializeProject(state),
        updatedAt: Date.now(),
      };
      const next = [current, ...existing.filter(project => project.id !== activeProjectId)];
      projectLibraryRef.current = next;
      setProjectLibrary(next);
      storeProjects(next, activeProjectId);
    }, 300);
    return () => clearTimeout(timer);
  }, [state, activeProjectId]);

  useEffect(() => {
    const saved = projectLibraryRef.current.find(project => project.id === activeProjectId);
    if (!saved) return;
    dispatch({ type: "import-project", project: saved.project });
    const firstFile = collectFiles(saved.project.root)[0];
    if (firstFile) dispatch({ type: "open-file", id: firstFile.id });
  // Intentionally run once to restore the selected project on startup.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Document title with dirty marker
  useEffect(() => {
    const dirty = activeFile && state.dirty[activeFile.id];
    document.title = `${dirty ? "● " : ""}${activeFile ? activeFile.name : "Start"} – ${state.projectName} – CodeForge`;
  }, [activeFile, state.dirty, state.projectName]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (Object.keys(state.dirty).length > 0) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state.dirty]);

  const notify = useCallback((text: string) => {
    const id = nanoid(6);
    setNotifications(prev => [...prev.slice(-3), { id, text }]);
    setTimeout(() => setNotifications(prev => prev.filter(n => n.id !== id)), 4200);
  }, []);

  const logOutput = useCallback((text: string) => {
    setOutputLog(prev => [...prev.slice(-199), { id: ++outputId.current, time: Date.now(), text }]);
  }, []);

  const addConsole = useCallback((message: PreviewMessage) => {
    setConsoleLogs(prev => [...prev.slice(-499), message]);
  }, []);

  // Mirror text files into the chosen local folder; unrelated disk files are never deleted.
  useEffect(() => {
    if (!directoryRef.current) return;
    if (directoryWriteTimer.current) clearTimeout(directoryWriteTimer.current);
    directoryWriteTimer.current = setTimeout(() => {
      const directory = directoryRef.current;
      if (!directory) return;
      void writeProjectToDirectory(state.root, directory)
        .then(count => logOutput(`${count} Projektdateien im verbundenen Ordner synchronisiert`))
        .catch(() => notify("Ordnerzugriff abgelaufen. Bitte den Projektordner erneut auswählen."));
    }, 500);
    return () => {
      if (directoryWriteTimer.current) clearTimeout(directoryWriteTimer.current);
    };
  }, [state.root, logOutput, notify]);

  const openPalette = useCallback((mode: PaletteMode) => setPalette(mode), []);

  const requestAi = useCallback(
    (action: AiQuickAction, question?: string) => {
      tokenRef.current += 1;
      dispatch({ type: "set-sidebar-view", view: "ai" });
      if (!state.sidebarVisible) dispatch({ type: "toggle-sidebar" });
      setAiRequest({ action, question, token: tokenRef.current });
    },
    [state.sidebarVisible, dispatch]
  );

  const parentOfActive = useCallback((): string => {
    if (activeFile) {
      const parent = findParent(state.root, activeFile.id);
      if (parent) return parent.id;
    }
    return state.root.id;
  }, [activeFile, state.root]);

  const newFileIn = useCallback(
    (parentId: string, name = "untitled.js", content = "") => {
      const unique = uniqueChildName(state.root, parentId, name);
      const node = createFile(unique, content);
      dispatch({ type: "create", parentId, node, open: true });
      logOutput(`Neue Datei angelegt: ${unique}`);
      return node.id;
    },
    [dispatch, logOutput, state.root]
  );

  const requestCreate = useCallback(
    (parentId: string, kind: "file" | "folder") => {
      tokenRef.current += 1;
      dispatch({ type: "set-sidebar-view", view: "explorer" });
      if (!state.sidebarVisible) dispatch({ type: "toggle-sidebar" });
      setCreateRequest({ parentId, kind, token: tokenRef.current });
    },
    [dispatch, state.sidebarVisible]
  );

  const requestRename = useCallback(
    (id: string) => {
      tokenRef.current += 1;
      dispatch({ type: "set-sidebar-view", view: "explorer" });
      if (!state.sidebarVisible) dispatch({ type: "toggle-sidebar" });
      setRenameRequest({ id, token: tokenRef.current });
    },
    [dispatch, state.sidebarVisible]
  );

  const requestClose = useCallback(
    (id: string) => {
      const node = findNode(state.root, id);
      if (!node) return;
      if (state.dirty[id]) {
        setConfirm({ kind: "close-dirty", id, name: node.name });
      } else {
        dispatch({ type: "close-tab", id });
      }
    },
    [dispatch, state.dirty, state.root]
  );

  const requestDelete = useCallback(
    (id: string) => {
      const node = findNode(state.root, id);
      if (!node) return;
      setConfirm({
        kind: "delete",
        id,
        name: node.name,
        isFolder: node.kind === "folder",
        dirty: !!state.dirty[id],
      });
    },
    [state.dirty, state.root]
  );

  const exportProject = useCallback(() => {
    const data = JSON.stringify(serializeProject(state), null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.projectName.replace(/[^\w.-]+/g, "-")}.codeforge.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    logOutput("Projekt exportiert");
    notify("Projekt als JSON-Datei exportiert.");
  }, [logOutput, notify, state]);

  const importProjectFile = useCallback(
    async (file: File) => {
      if (file.size > 10 * 1024 * 1024) {
        notify("Die Projektdatei ist zu groß (max. 10 MB).");
        return;
      }
      try {
        const data: unknown = JSON.parse(await file.text());
        const project = validateProject(data);
        if (!project) {
          notify("Die Datei ist kein gültiges CodeForge-Projekt.");
          return;
        }
        setConfirm({ kind: "import", project, fileName: file.name });
      } catch {
        notify("Die Datei konnte nicht gelesen werden.");
      }
    },
    [notify]
  );

  const importTextFiles = useCallback(
    async (list: File[]) => {
      const parentId = parentOfActive();
      let added = 0;
      for (const file of list.slice(0, 50)) {
        if (file.size > 2 * 1024 * 1024) {
          notify(`„${file.name}“ ist zu groß (max. 2 MB) und wurde übersprungen.`);
          continue;
        }
        try {
          const content = await file.text();
          const name = uniqueChildName(state.root, parentId, file.name || `datei-${added + 1}.txt`);
          dispatch({ type: "create", parentId, node: createFile(name, content), open: added === 0 });
          added++;
        } catch {
          notify(`„${file.name}“ konnte nicht gelesen werden.`);
        }
      }
      if (added > 0) {
        logOutput(`${added} Datei(en) importiert`);
        notify(`${added} ${added === 1 ? "Datei" : "Dateien"} hinzugefügt.`);
      }
    },
    [dispatch, logOutput, notify, parentOfActive, state.root]
  );

  const connectProjectFolder = useCallback(async () => {
    const picker = (window as Window & { showDirectoryPicker?: (options?: { mode: "readwrite" }) => Promise<WritableDirectory> }).showDirectoryPicker;
    if (!picker) {
      notify("Die Ordnerverbindung braucht Chrome oder Edge. In anderen Browsern kannst du Dateien weiterhin importieren und exportieren.");
      return;
    }
    try {
      const directory = await picker({ mode: "readwrite" });
      const permission = await directory.requestPermission?.({ mode: "readwrite" });
      if (permission === "denied") {
        notify("Der Browser hat den Schreibzugriff verweigert. Erlaube den Ordnerzugriff und versuche es erneut.");
        return;
      }
      const children = await readDirectoryTree(directory, () => nanoid(10));
      directoryRef.current = directory;
      setConnectedFolderName(directory.name);
      if (children.length > 0) {
        const findFirstFile = (nodes: any[]): any => {
          for (const node of nodes) {
            if (node.kind === "file") return node;
            const nested = node.kind === "folder" ? findFirstFile(node.children) : null;
            if (nested) return nested;
          }
          return null;
        };
        const root = { id: nanoid(10), kind: "folder" as const, name: directory.name, expanded: true, children };
        dispatch({ type: "import-project", project: { format: "codeforge-project", version: 1, name: directory.name, root } });
        const firstFile = findFirstFile(children);
        if (firstFile) dispatch({ type: "open-file", id: firstFile.id });
        notify(`Projektordner „${directory.name}“ geladen.`);
      } else {
        const root = { id: nanoid(10), kind: "folder" as const, name: directory.name, expanded: true, children: [] };
        dispatch({ type: "import-project", project: { format: "codeforge-project", version: 1, name: directory.name, root } });
        notify(`„${directory.name}“ ist leer. Lege jetzt deine erste Datei an.`);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      notify("Der Projektordner konnte nicht geöffnet werden.");
    }
  }, [dispatch, notify]);

  const createFromLanguage = useCallback((template: (typeof LANGUAGE_TEMPLATES)[number]) => {
    if (!directoryRef.current) {
      notify("Wähle zuerst deinen Projektordner aus. Öffne danach den Sprach-Store erneut.");
      setLanguageStoreOpen(false);
      void connectProjectFolder();
      return;
    }
    const name = template.id === "html" && !files.some(file => file.name.toLowerCase() === "index.html")
      ? "index.html"
      : `main.${template.extension}`;
    newFileIn(state.root.id, name, template.starter);
    setLanguageStoreOpen(false);
    notify(`${name} wurde im Projekt angelegt.`);
  }, [connectProjectFolder, files, newFileIn, notify, state.root.id]);

  const updateProjectRecord = useCallback((id: string, sourceState: typeof state, language?: string) => {
    const old = projectLibraryRef.current.find(project => project.id === id);
    const record: CodeProject = {
      id,
      name: sourceState.projectName,
      language: language ?? old?.language ?? "plaintext",
      project: serializeProject(sourceState),
      updatedAt: Date.now(),
    };
    const next = [record, ...projectLibraryRef.current.filter(project => project.id !== id)];
    projectLibraryRef.current = next;
    setProjectLibrary(next);
    return next;
  }, []);

  const switchProject = useCallback((target: CodeProject) => {
    if (target.id === activeProjectId) {
      setProjectsOpen(false);
      return;
    }
    let next = updateProjectRecord(activeProjectId, state);
    next = [ ...next.filter(project => project.id !== target.id), target ];
    projectLibraryRef.current = next;
    setProjectLibrary(next);
    storeProjects(next, target.id);
    setActiveProjectId(target.id);
    directoryRef.current = null;
    setConnectedFolderName(null);
    dispatch({ type: "import-project", project: target.project });
    const firstFile = collectFiles(target.project.root)[0];
    if (firstFile) dispatch({ type: "open-file", id: firstFile.id });
    setProjectsOpen(false);
  }, [activeProjectId, dispatch, state, updateProjectRecord]);

  const createNewProject = useCallback(() => {
    const name = newProjectName.trim();
    const template = LANGUAGE_TEMPLATES.find(item => item.id === newProjectLanguage);
    if (!name || !template) return;
    updateProjectRecord(activeProjectId, state);
    const project = createCodeProject(name, template.id, template.extension);
    const next = [project, ...projectLibraryRef.current.filter(item => item.id !== project.id)];
    projectLibraryRef.current = next;
    setProjectLibrary(next);
    storeProjects(next, project.id);
    setActiveProjectId(project.id);
    directoryRef.current = null;
    setConnectedFolderName(null);
    dispatch({ type: "import-project", project: project.project });
    const firstFile = collectFiles(project.project.root)[0];
    if (firstFile) dispatch({ type: "open-file", id: firstFile.id });
    setNewProjectName("");
    setProjectsOpen(false);
    notify(`Projekt „${name}“ mit ${template.name} angelegt.`);
  }, [activeProjectId, dispatch, newProjectLanguage, newProjectName, notify, state, updateProjectRecord]);

  const save = useCallback(
    (id?: string) => {
      const target = id ?? state.activeTab;
      if (!target) return;
      dispatch({ type: "save", id: target });
      const node = findNode(state.root, target);
      if (node && isFile(node)) logOutput(`Gespeichert: ${node.name}`);
    },
    [dispatch, logOutput, state.activeTab, state.root]
  );

  // ---------- Commands ----------
  const commands: Command[] = useMemo(() => {
    const list: Command[] = [];
    const add = (
      id: string,
      title: string,
      category: string,
      run: () => void,
      icon?: Command["icon"],
      keybinding?: string
    ) => list.push({ id, title, category, run, icon, keybinding });
    const api = () => editorApi.current;

    add("file.new", "Neue Datei", "Datei", () => requestCreate(parentOfActive(), "file"), FilePlus2, "Strg+N");
    add("file.newFolder", "Neuer Ordner", "Datei", () => requestCreate(parentOfActive(), "folder"), FolderPlus);
    add("file.open", "Datei öffnen …", "Datei", () => openPalette("files"), FileCode2, "Strg+P");
    add("file.save", "Datei speichern", "Datei", () => save(), Save, "Strg+S");
    add(
      "file.saveAll",
      "Alles speichern",
      "Datei",
      () => {
        dispatch({ type: "save-all" });
        logOutput("Alle Dateien gespeichert");
      },
      SaveAll,
      "Strg+Shift+S"
    );
    add("file.close", "Tab schließen", "Datei", () => state.activeTab && requestClose(state.activeTab), X, "Strg+W");
    add(
      "file.closeOthers",
      "Andere Tabs schließen",
      "Datei",
      () => state.activeTab && dispatch({ type: "close-other-tabs", id: state.activeTab }),
      X
    );
    add(
      "file.rename",
      "Umbenennen",
      "Datei",
      () => state.activeTab && requestRename(state.activeTab),
      Pencil,
      "F2"
    );
    add(
      "file.duplicate",
      "Duplizieren",
      "Datei",
      () => state.activeTab && dispatch({ type: "duplicate", id: state.activeTab }),
      Copy
    );
    add(
      "file.delete",
      "Löschen",
      "Datei",
      () => state.activeTab && requestDelete(state.activeTab),
      Trash2,
      "Entf"
    );
    add("file.export", "Projekt exportieren", "Datei", exportProject, Download);
    add("file.import", "Projekt importieren …", "Datei", () => projectInputRef.current?.click(), Upload);
    add("file.importFiles", "Dateien hinzufügen …", "Datei", () => filesInputRef.current?.click(), FilePlus2);
    add(
      "file.reset",
      "Projekt zurücksetzen",
      "Datei",
      () => setConfirm({ kind: "reset" }),
      RotateCcw
    );
    add("project.rename", "Projekt umbenennen …", "Projekt", () =>
      setPrompt({
        title: "Projekt umbenennen",
        label: "Name des Projekts",
        initial: state.projectName,
        onSubmit: value => {
          if (value.trim()) {
            dispatch({ type: "set-project-name", name: value });
            logOutput(`Projekt umbenannt: ${value.trim()}`);
          }
        },
      })
    );

    add("edit.undo", "Rückgängig", "Bearbeiten", () => api()?.undo(), Undo2, "Strg+Z");
    add("edit.redo", "Wiederholen", "Bearbeiten", () => api()?.redo(), Redo2, "Strg+Y");
    add("edit.find", "Suchen in Datei", "Bearbeiten", () => api()?.openFind(), Search, "Strg+F");
    add(
      "edit.findInFiles",
      "Projekt durchsuchen",
      "Bearbeiten",
      () => dispatch({ type: "set-sidebar-view", view: "search" }),
      CaseSensitive,
      "Strg+Shift+F"
    );
    add(
      "edit.replaceInFiles",
      "Ersetzen im Projekt",
      "Bearbeiten",
      () => dispatch({ type: "set-sidebar-view", view: "search" }),
      Replace
    );
    add("edit.comment", "Zeile(n) kommentieren", "Bearbeiten", () => api()?.toggleComment(), MessageSquareText, "Strg+/");
    add(
      "edit.wordWrap",
      state.wordWrap ? "Zeilenvorschub ausschalten" : "Zeilenvorschub einschalten",
      "Bearbeiten",
      () => dispatch({ type: "toggle-word-wrap" }),
      WrapText,
      "Alt+Z"
    );

    add("view.sidebar", "Seitenleiste ein/aus", "Anzeigen", () => dispatch({ type: "toggle-sidebar" }), Columns2, "Strg+B");
    add(
      "view.explorer",
      "Explorer",
      "Anzeigen",
      () => dispatch({ type: "set-sidebar-view", view: "explorer" }),
      Files,
      "Strg+Shift+E"
    );
    add("view.search", "Suchen", "Anzeigen", () => dispatch({ type: "set-sidebar-view", view: "search" }), Search, "Strg+Shift+F");
    add("view.ai", "KI-Assistent", "Anzeigen", () => requestAi("chat"), Bot, "Strg+Shift+A");
    add(
      "view.preview",
      state.previewVisible ? "Vorschau schließen" : "Vorschau öffnen",
      "Anzeigen",
      () => dispatch({ type: "set-preview", visible: !state.previewVisible }),
      Monitor,
      "Strg+Shift+V"
    );
    add(
      "view.previewOpen",
      "Vorschau öffnen (Seite)",
      "Anzeigen",
      () => {
        dispatch({ type: "set-preview", visible: true });
        dispatch({ type: "set-panel", visible: true, tab: "console" });
      },
      Maximize2,
      "Strg+K Strg+Z"
    );
    add(
      "view.panel",
      state.panelVisible ? "Panel schließen" : "Panel anzeigen",
      "Anzeigen",
      () => dispatch({ type: "set-panel" }),
      TerminalSquare,
      "Strg+J"
    );
    add(
      "view.panelConsole",
      "Panel: Konsole",
      "Anzeigen",
      () => dispatch({ type: "set-panel", visible: true, tab: "console" }),
      TerminalSquare
    );
    add(
      "view.panelOutput",
      "Panel: Ausgabe",
      "Anzeigen",
      () => dispatch({ type: "set-panel", visible: true, tab: "output" }),
      Info
    );
    add("view.palette", "Befehlspalette", "Anzeigen", () => openPalette("commands"), Wand2, "Strg+Shift+P");
    add("view.quickOpen", "Schnell öffnen", "Anzeigen", () => openPalette("files"), Search, "Strg+P");
    add("view.fontUp", "Schrift vergrößern", "Anzeigen", () => dispatch({ type: "set-font-size", size: state.fontSize + 1 }), Plus, "Strg+=");
    add("view.fontDown", "Schrift verkleinern", "Anzeigen", () => dispatch({ type: "set-font-size", size: state.fontSize - 1 }), Minus, "Strg+-");
    add(
      "view.theme",
      state.theme === "dark" ? "Design: Hell" : "Design: Dunkel",
      "Anzeigen",
      () => dispatch({ type: "toggle-theme" }),
      state.theme === "dark" ? Sun : Moon
    );
    for (const size of [2, 4, 8]) {
      add(`view.tabSize${size}`, `Einrückung: ${size} Leerzeichen`, "Anzeigen", () => dispatch({ type: "set-tab-size", size }), Settings2);
    }
    add(
      "view.resetZoom",
      "Schriftgröße zurücksetzen",
      "Anzeigen",
      () => dispatch({ type: "set-font-size", size: 14 }),
      TextCursorInput
    );

    add("goto.line", "Gehe zu Zeile …", "Gehe zu", () => openPalette("goto"), TextCursorInput, "Strg+G");
    add("goto.file", "Gehe zu Datei …", "Gehe zu", () => openPalette("files"), FileCode2, "Strg+P");
    add("goto.fileInFiles", "Aktive Datei im Explorer anzeigen", "Gehe zu", () => {
      dispatch({ type: "set-sidebar-view", view: "explorer" });
      if (activeFile) {
        const parent = findParent(state.root, activeFile.id);
        if (parent) dispatch({ type: "expand-all", expanded: false });
        void parent;
      }
      notify(activeFile ? `${activeFile.name} im Explorer markiert` : "Keine Datei geöffnet");
    });

    add("ai.open", "KI-Assistent öffnen", "KI", () => requestAi("chat"), Bot, "Strg+Shift+A");
    add("ai.explain", "KI: Code erklären", "KI", () => requestAi("explain"), MessageSquareText);
    add("ai.fix", "KI: Fehler finden und beheben", "KI", () => requestAi("fix"), Sparkles);
    add("ai.improve", "KI: Code verbessern", "KI", () => requestAi("improve"), Wand2);
    add("ai.document", "KI: Code kommentieren", "KI", () => requestAi("document"), MessageSquareText);
    add("ai.test", "KI: Tests schreiben", "KI", () => requestAi("test"), Sparkles);
    add("ai.generate", "KI: Code generieren …", "KI", () =>
      setPrompt({
        title: "Code mit KI generieren",
        label: "Was soll die KI schreiben?",
        initial: "",
        placeholder: "z. B. Ein Kontaktformular mit Validierung",
        onSubmit: value => value.trim() && requestAi("generate", value.trim()),
      })
    );

    add("help.shortcuts", "Alle Tastenkürzel anzeigen", "Hilfe", () => setHelpOpen(true), Keyboard);
    add("help.about", "Über CodeForge", "Hilfe", () => setAboutOpen(true), Info);

    return list;
  }, [
    activeFile,
    dispatch,
    exportProject,
    logOutput,
    notify,
    openPalette,
    parentOfActive,
    requestAi,
    requestClose,
    requestCreate,
    requestDelete,
    requestRename,
    save,
    state.activeTab,
    state.fontSize,
    state.panelVisible,
    state.previewVisible,
    state.projectName,
    state.root,
    state.theme,
    state.wordWrap,
  ]);

  const commandsRef = useRef(commands);
  commandsRef.current = commands;
  const runCommand = useCallback((id: string) => {
    commandsRef.current.find(c => c.id === id)?.run();
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey && key === "k" && !e.shiftKey) {
        pendingK.current = true;
        setTimeout(() => (pendingK.current = false), 1500);
        e.preventDefault();
        return;
      }
      if (pendingK.current && key === "z") {
        pendingK.current = false;
        e.preventDefault();
        runCommand("view.previewOpen");
        return;
      }
      let command: string | null = null;
      if (key === "p") command = e.shiftKey ? "view.palette" : "view.quickOpen";
      else if (key === "s") command = e.shiftKey ? "file.saveAll" : "file.save";
      else if (key === "n" && !e.shiftKey) command = "file.new";
      else if (key === "w" && !e.shiftKey) command = "file.close";
      else if (key === "b" && !e.shiftKey) command = "view.sidebar";
      else if (key === "j" && !e.shiftKey) command = "view.panel";
      else if (key === "e" && e.shiftKey) command = "view.explorer";
      else if (key === "f" && e.shiftKey) command = "edit.findInFiles";
      else if (key === "a" && e.shiftKey) command = "ai.open";
      else if (key === "v" && e.shiftKey) command = "view.preview";
      else if (key === "g" && !e.shiftKey) command = "goto.line";
      else if ((key === "=" || key === "+") && !e.shiftKey) command = "view.fontUp";
      else if (key === "-" && !e.shiftKey) command = "view.fontDown";
      else if (key === "z" && !e.shiftKey) command = "edit.undo";
      else if (key === "z" && e.shiftKey) command = "edit.redo";
      else if (key === "y" && !e.shiftKey) command = "edit.redo";
      if (command) {
        e.preventDefault();
        runCommand(command);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [runCommand]);

  const handleConfirm = () => {
    if (!confirm) return;
    switch (confirm.kind) {
      case "close-dirty":
        dispatch({ type: "save", id: confirm.id });
        dispatch({ type: "close-tab", id: confirm.id });
        logOutput(`Gespeichert: ${confirm.name}`);
        break;
      case "delete":
        dispatch({ type: "delete", id: confirm.id });
        logOutput(`${confirm.isFolder ? "Ordner" : "Datei"} gelöscht: ${confirm.name}`);
        notify(`„${confirm.name}“ gelöscht.`);
        break;
      case "reset":
        dispatch({ type: "reset-project" });
        setConsoleLogs([]);
        logOutput("Leeres Projekt erstellt");
        notify("Projekt zurückgesetzt.");
        break;
      case "import":
        dispatch({ type: "import-project", project: confirm.project });
        logOutput(`Projekt importiert: ${confirm.fileName}`);
        notify(`Projekt „${confirm.project.name}“ importiert.`);
        break;
    }
    setConfirm(null);
  };

  const contextValue: WorkspaceContextValue = {
    state,
    dispatch,
    editorApi,
    commands,
    activeFile,
    files,
    logOutput,
    requestClose,
    openPalette,
    requestAi,
    aiRequest,
    newFileIn,
    notify,
    requestCreate,
    createRequest,
    requestRename,
    renameRequest,
    requestDelete,
  };

  const errorCount = consoleLogs.filter(l => l.type === "error").length;
  const warningCount = consoleLogs.filter(l => l.type === "warn").length;

  return (
    <WorkspaceContext.Provider value={contextValue}>
      <div
        className="cf-app"
        data-theme={state.theme}
        onDragOver={e => {
          if (e.dataTransfer.types.includes("Files")) e.preventDefault();
        }}
        onDrop={e => {
          if (e.dataTransfer.files.length > 0) {
            e.preventDefault();
            void importTextFiles(Array.from(e.dataTransfer.files));
          }
        }}
      >
        <MenuBar />
        <div className="cf-body">
          <ActivityBar />
          {state.sidebarVisible && (
            <>
              <div className="cf-sidebar-container" style={{ width: sidebarWidth }}>
                {state.sidebarView === "explorer" && (
                  <Explorer
                    onExport={exportProject}
                    onImport={() => projectInputRef.current?.click()}
                    onReset={() => setConfirm({ kind: "reset" })}
                    onImportFiles={() => filesInputRef.current?.click()}
                    onConnectFolder={() => void connectProjectFolder()}
                    onOpenLanguageStore={() => setLanguageStoreOpen(true)}
                    connectedFolderName={connectedFolderName}
                    onManageProjects={() => setProjectsOpen(true)}
                  />
                )}
                {state.sidebarView === "search" && <SearchPanel />}
                {state.sidebarView === "ai" && <AiAssistant />}
              </div>
              <Resizer orientation="vertical" onDelta={d => setSidebarWidth(w => clamp(w + d, 180, 560))} />
            </>
          )}

          <div className="cf-main-column">
            <div className="cf-main-row">
              <EditorArea onCursorChange={setCursor} />
              {state.previewVisible && hasPreviewCode && (
                <>
                  <Resizer
                    orientation="vertical"
                    className="cf-preview-resizer"
                    onDelta={d => setPreviewWidth(w => clamp(w - d, 260, Math.max(320, window.innerWidth - 420)))}
                  />
                  <div className="cf-preview-container" style={{ width: previewWidth }}>
                    <PreviewPane onLog={addConsole} />
                  </div>
                </>
              )}
            </div>
            {state.panelVisible && (
              <>
                <Resizer
                  orientation="horizontal"
                  onDelta={d => setPanelHeight(h => clamp(h - d, 110, Math.max(160, window.innerHeight - 320)))}
                />
                <div className="cf-panel-container" style={{ height: panelHeight }}>
                  <BottomPanel
                    consoleLogs={consoleLogs}
                    outputLog={outputLog}
                    onClearConsole={() => {
                      if (state.panelTab === "console") setConsoleLogs([]);
                      else setOutputLog([]);
                    }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
        <StatusBar cursor={cursor} errorCount={errorCount} warningCount={warningCount} />

        <input
          ref={projectInputRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={e => {
            const file = e.target.files?.[0];
            if (file) void importProjectFile(file);
            e.target.value = "";
          }}
        />
        <input
          ref={filesInputRef}
          type="file"
          multiple
          hidden
          onChange={e => {
            const list = Array.from(e.target.files ?? []);
            if (list.length) void importTextFiles(list);
            e.target.value = "";
          }}
        />

        <div className="cf-notifications">
          {notifications.map(n => (
            <div key={n.id} className="cf-notification">
              <Info size={15} />
              <span>{n.text}</span>
              <button type="button" onClick={() => setNotifications(prev => prev.filter(x => x.id !== n.id))} aria-label="Schließen">
                <X size={13} />
              </button>
            </div>
          ))}
        </div>

        {palette && <CommandPalette initialMode={palette} onClose={() => setPalette(null)} />}

        {prompt && <PromptDialog prompt={prompt} onClose={() => setPrompt(null)} />}

        {confirm && (
          <ConfirmDialog
            state={confirm}
            onCancel={() => setConfirm(null)}
            onConfirm={handleConfirm}
            onCloseInstead={() => {
              if (confirm.kind === "close-dirty") dispatch({ type: "close-tab", id: confirm.id });
              setConfirm(null);
            }}
          />
        )}

        {helpOpen && (
          <Modal title="Tastenkürzel" onClose={() => setHelpOpen(false)} width={640} icon={<Keyboard size={16} />}>
            <div className="cf-shortcut-groups">
              {SHORTCUT_GROUPS.map(([group, items]) => (
                <div key={group} className="cf-shortcut-group">
                  <h4>{group}</h4>
                  {items.map(([label, keys]) => (
                    <div key={label} className="cf-shortcut-row">
                      <span>{label}</span>
                      <kbd>{keys}</kbd>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Modal>
        )}

        {aboutOpen && (
          <Modal title="Über CodeForge" onClose={() => setAboutOpen(false)} width={460}>
            <div className="cf-about">
              <div className="cf-about-logo">{"</>"}</div>
              <h3>CodeForge</h3>
              <p className="cf-about-version">Version 1.0 – Editing evolved im Browser</p>
              <p>
                Ein schlanker Code-Editor im Stil von Visual Studio Code: Datei-Explorer, Syntaxhervorhebung, Tabs,
                Live-Vorschau, Projektsuche, Befehlspalette und ein KI-Assistent, der dein Projekt kennt.
              </p>
              <p className="cf-about-muted">Projekte werden ausschließlich lokal in deinem Browser gespeichert.</p>
            </div>
          </Modal>
        )}

        {languageStoreOpen && (
          <Modal title="Sprach-Store" onClose={() => setLanguageStoreOpen(false)} width={700} icon={<Files size={16} />}>
            <div className="cf-language-store-intro">
              Wähle eine Sprache, um eine passende Startdatei im Projekt anzulegen. Der Browser-Editor bietet Syntaxfarben;
              zum Ausführen von Python, Java, C++ und anderen Programmen brauchst du zusätzlich die jeweilige Laufzeit auf deinem Computer.
              HTML/CSS/JavaScript kannst du direkt in der CodeForge-Vorschau testen.
            </div>
            <div className="cf-language-store-list">
              {LANGUAGE_TEMPLATES.map(template => (
                <div className="cf-language-card" key={template.id}>
                  <div className="cf-language-card-main">
                    <span className="cf-language-glyph" style={{ color: LANGUAGE_BRANDS[template.id]?.color }}>{LANGUAGE_BRANDS[template.id]?.glyph ?? template.extension.toUpperCase()}</span>
                    <div><strong>{template.name}</strong><small>{template.category} · {template.description}</small></div>
                  </div>
                  <div className="cf-language-card-actions">
                    {template.installUrl && <a className="cf-iconbutton" href={template.installUrl} target="_blank" rel="noreferrer" title={`${template.name} herunterladen`} aria-label={`${template.name} herunterladen`}><ExternalLink size={15} /></a>}
                    <button type="button" className="cf-dialog-button cf-dialog-button-primary" onClick={() => createFromLanguage(template)}>Startdatei</button>
                  </div>
                </div>
              ))}
            </div>
          </Modal>
        )}

        {projectsOpen && (
          <Modal title="Projekte" onClose={() => setProjectsOpen(false)} width={620} icon={<Files size={16} />}>
            <div className="cf-project-create-form">
              <label className="cf-dialog-label" htmlFor="cf-project-name">Neues Projekt</label>
              <input id="cf-project-name" className="cf-input cf-dialog-input" value={newProjectName} onChange={event => setNewProjectName(event.target.value)} placeholder="Projektname" />
              <label className="cf-dialog-label" htmlFor="cf-project-language">Programmiersprache</label>
              <select id="cf-project-language" className="cf-select cf-project-language-select" value={newProjectLanguage} onChange={event => setNewProjectLanguage(event.target.value)}>
                {LANGUAGE_TEMPLATES.map(template => <option key={template.id} value={template.id}>{template.name} (.{template.extension})</option>)}
              </select>
              <button type="button" className="cf-dialog-button cf-dialog-button-primary" disabled={!newProjectName.trim()} onClick={createNewProject}>Projekt erstellen</button>
              <small>Es entsteht ein leerer Arbeitsbereich mit einer leeren Datei, zum Beispiel main.py. Die Dateiendung schaltet Syntaxfarben und passende Codevorschläge um.</small>
            </div>
            <div className="cf-project-list">
              {projectLibrary.map(project => (
                <button key={project.id} type="button" className={`cf-project-row${project.id === activeProjectId ? " is-active" : ""}`} onClick={() => switchProject(project)}>
                  <span className="cf-language-glyph" style={{ color: LANGUAGE_BRANDS[project.language]?.color }}>{LANGUAGE_BRANDS[project.language]?.glyph ?? "{}"}</span>
                  <span className="cf-project-row-name"><strong>{project.name}</strong><small>{LANGUAGE_TEMPLATES.find(template => template.id === project.language)?.name ?? "Projekt"}</small></span>
                  <span className="cf-project-open-label">{project.id === activeProjectId ? "Geöffnet" : "Öffnen"}</span>
                </button>
              ))}
            </div>
          </Modal>
        )}
      </div>
    </WorkspaceContext.Provider>
  );
}

function ConfirmDialog({
  state,
  onCancel,
  onConfirm,
  onCloseInstead,
}: {
  state: ConfirmState;
  onCancel: () => void;
  onConfirm: () => void;
  onCloseInstead: () => void;
}) {
  let title = "";
  let body: ReactNode = null;
  let confirmLabel = "OK";
  let danger = false;
  let icon: ReactNode = <AlertTriangle size={16} />;

  switch (state.kind) {
    case "close-dirty":
      title = "Nicht gespeicherte Änderungen";
      body = <p>Möchtest du die Änderungen in „{state.name}“ speichern?</p>;
      confirmLabel = "Speichern";
      icon = <Save size={16} />;
      break;
    case "delete":
      title = state.isFolder ? "Ordner löschen" : "Datei löschen";
      body = (
        <p>
          Möchtest du {state.isFolder ? "den Ordner" : "die Datei"} „{state.name}“ wirklich löschen?
          {state.dirty && " Ungespeicherte Änderungen gehen verloren."}
        </p>
      );
      confirmLabel = "Löschen";
      danger = true;
      icon = <Trash2 size={16} />;
      break;
    case "reset":
      title = "Projekt zurücksetzen";
      body = (
        <p>
          Alle Dateien des aktuellen Projekts werden aus dem Browser-Arbeitsbereich entfernt und ein leeres Projekt wird erstellt.
          Exportiere es vorher, wenn du den Inhalt behalten möchtest.
        </p>
      );
      confirmLabel = "Zurücksetzen";
      danger = true;
      icon = <RotateCcw size={16} />;
      break;
    case "import":
      title = "Projekt importieren";
      body = (
        <p>
          Die Datei „{state.fileName}“ enthält das Projekt „{state.project.name}“. Es ersetzt das aktuell geöffnete
          Projekt – nicht exportierte Änderungen am jetzigen Projekt gehen verloren.
        </p>
      );
      confirmLabel = "Importieren";
      danger = true;
      icon = <Upload size={16} />;
      break;
  }

  return (
    <Modal
      title={title}
      onClose={onCancel}
      icon={icon}
      footer={
        <>
          <button type="button" className="cf-dialog-button" onClick={onCancel}>
            Abbrechen
          </button>
          {state.kind === "close-dirty" && (
            <button type="button" className="cf-dialog-button" onClick={onCloseInstead}>
              Nicht speichern
            </button>
          )}
          <button
            type="button"
            autoFocus
            className={`cf-dialog-button cf-dialog-button-primary${danger ? " is-danger" : ""}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      {body}
    </Modal>
  );
}

function PromptDialog({ prompt, onClose }: { prompt: PromptState; onClose: () => void }) {
  const [value, setValue] = useState(prompt.initial);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 20);
  }, []);
  const submit = () => {
    prompt.onSubmit(value);
    onClose();
  };
  return (
    <Modal
      title={prompt.title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cf-dialog-button" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="cf-dialog-button cf-dialog-button-primary" onClick={submit} disabled={!value.trim()}>
            OK
          </button>
        </>
      }
    >
      <label className="cf-dialog-label">{prompt.label}</label>
      <input
        ref={inputRef}
        className="cf-input cf-dialog-input"
        value={value}
        placeholder={prompt.placeholder}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
      />
    </Modal>
  );
}
