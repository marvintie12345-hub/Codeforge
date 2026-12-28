import { createContext, useContext, type ComponentType, type Dispatch, type MutableRefObject } from "react";
import type { WorkspaceAction } from "./store";
import type { FileEntry } from "./tree";
import type { FileNode, WorkspaceState } from "./types";

export interface EditorApi {
  insertAtCursor(text: string): void;
  replaceAll(text: string): void;
  getSelection(): string;
  getContent(): string;
  focusEditor(): void;
  undo(): void;
  redo(): void;
  openFind(): void;
  toggleComment(): void;
}

export interface Command {
  id: string;
  title: string;
  category: string;
  keybinding?: string;
  icon?: ComponentType<{ className?: string; size?: number }>;
  run: () => void;
}

export type PaletteMode = "commands" | "files" | "goto";

export type AiQuickAction = "chat" | "explain" | "fix" | "improve" | "document" | "test" | "generate";

export interface AiRequest {
  action: AiQuickAction;
  question?: string;
  token: number;
}

export interface OutputEntry {
  id: number;
  time: number;
  text: string;
}

export interface CreateRequest {
  parentId: string;
  kind: "file" | "folder";
  token: number;
}

export interface RenameRequest {
  id: string;
  token: number;
}

export interface WorkspaceContextValue {
  state: WorkspaceState;
  dispatch: Dispatch<WorkspaceAction>;
  editorApi: MutableRefObject<EditorApi | null>;
  commands: Command[];
  activeFile: FileNode | null;
  files: FileEntry[];
  logOutput: (text: string) => void;
  requestClose: (id: string) => void;
  openPalette: (mode: PaletteMode) => void;
  requestAi: (action: AiQuickAction, question?: string) => void;
  aiRequest: AiRequest | null;
  newFileIn: (parentId: string, name?: string, content?: string) => string;
  notify: (message: string) => void;
  requestCreate: (parentId: string, kind: "file" | "folder") => void;
  createRequest: CreateRequest | null;
  requestRename: (id: string) => void;
  renameRequest: RenameRequest | null;
  requestDelete: (id: string) => void;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceContext.Provider");
  return ctx;
}
