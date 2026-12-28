import { nanoid } from "nanoid";

export interface FileNode {
  id: string;
  kind: "file";
  name: string;
  content: string;
}

export interface FolderNode {
  id: string;
  kind: "folder";
  name: string;
  children: TreeNode[];
  expanded: boolean;
}

export type TreeNode = FileNode | FolderNode;

export type Theme = "dark" | "light";
export type SidebarView = "explorer" | "search" | "ai";
export type PanelTab = "console" | "output";

export interface RevealRequest {
  id: string;
  line: number;
  column: number;
  length: number;
  /** Incrementing token so the editor reacts to repeated reveals */
  token: number;
}

export interface WorkspaceState {
  projectName: string;
  root: FolderNode;
  openTabs: string[];
  activeTab: string | null;
  dirty: Record<string, true>;
  theme: Theme;
  sidebarView: SidebarView;
  sidebarVisible: boolean;
  panelVisible: boolean;
  panelTab: PanelTab;
  previewVisible: boolean;
  previewEntry: string | null;
  tabSize: number;
  fontSize: number;
  wordWrap: boolean;
  reveal: RevealRequest | null;
  revision: number;
}

export interface SerializedProject {
  format: "codeforge-project";
  version: 1;
  name: string;
  root: FolderNode;
}

export function createFile(name: string, content = ""): FileNode {
  return { id: nanoid(10), kind: "file", name, content };
}

export function createFolder(name: string, children: TreeNode[] = [], expanded = true): FolderNode {
  return { id: nanoid(10), kind: "folder", name, children, expanded };
}

export function isFile(node: TreeNode | null | undefined): node is FileNode {
  return !!node && node.kind === "file";
}

export function isFolder(node: TreeNode | null | undefined): node is FolderNode {
  return !!node && node.kind === "folder";
}
