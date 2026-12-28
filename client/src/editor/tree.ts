import { FileNode, FolderNode, TreeNode, isFile, isFolder } from "./types";

export interface FileEntry {
  id: string;
  name: string;
  path: string;
  content: string;
}

export function findNode(root: FolderNode, id: string): TreeNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    if (child.id === id) return child;
    if (isFolder(child)) {
      const found = findNode(child, id);
      if (found) return found;
    }
  }
  return null;
}

export function findParent(root: FolderNode, id: string): FolderNode | null {
  for (const child of root.children) {
    if (child.id === id) return root;
    if (isFolder(child)) {
      const found = findParent(child, id);
      if (found) return found;
    }
  }
  return null;
}

export function getNodePath(root: FolderNode, id: string): string | null {
  if (root.id === id) return "";
  const walk = (folder: FolderNode, prefix: string): string | null => {
    for (const child of folder.children) {
      const path = prefix ? `${prefix}/${child.name}` : child.name;
      if (child.id === id) return path;
      if (isFolder(child)) {
        const found = walk(child, path);
        if (found !== null) return found;
      }
    }
    return null;
  };
  return walk(root, "");
}

export function getPathSegments(root: FolderNode, id: string): string[] {
  const path = getNodePath(root, id);
  if (path === null || path === "") return [];
  return path.split("/");
}

/** Maps a tree into a new tree by applying `fn` to every node (bottom-up). */
export function mapTree(folder: FolderNode, fn: (node: TreeNode) => TreeNode): FolderNode {
  const children = folder.children.map(child => {
    if (isFolder(child)) {
      return fn(mapTree(child, fn));
    }
    return fn(child);
  });
  return fn({ ...folder, children }) as FolderNode;
}

export function updateNode(root: FolderNode, id: string, fn: (node: TreeNode) => TreeNode): FolderNode {
  return mapTree(root, node => (node.id === id ? fn(node) : node));
}

export function insertNode(root: FolderNode, parentId: string, node: TreeNode, index?: number): FolderNode {
  if (root.id === parentId) {
    const children = [...root.children];
    if (index === undefined || index >= children.length) children.push(node);
    else children.splice(Math.max(0, index), 0, node);
    return { ...root, children, expanded: true };
  }
  return {
    ...root,
    children: root.children.map(child =>
      isFolder(child) ? insertNode(child, parentId, node, index) : child
    ),
  };
}

export function removeNode(root: FolderNode, id: string): { root: FolderNode; removed: TreeNode | null } {
  let removed: TreeNode | null = null;
  const walk = (folder: FolderNode): FolderNode => {
    const children: TreeNode[] = [];
    for (const child of folder.children) {
      if (child.id === id) {
        removed = child;
        continue;
      }
      children.push(isFolder(child) ? walk(child) : child);
    }
    return children.length === folder.children.length ? folder : { ...folder, children };
  };
  return { root: walk(root), removed };
}

export function isDescendant(root: FolderNode, ancestorId: string, candidateId: string): boolean {
  const ancestor = findNode(root, ancestorId);
  if (!isFolder(ancestor)) return false;
  return findNode(ancestor, candidateId) !== null;
}

/** Moves a node into another folder (or reorders within the same folder). */
export function moveNode(root: FolderNode, id: string, targetFolderId: string, index?: number): FolderNode {
  if (id === targetFolderId) return root;
  if (isDescendant(root, id, targetFolderId)) return root; // cannot move into itself
  const { root: without, removed } = removeNode(root, id);
  if (!removed) return root;
  return insertNode(without, targetFolderId, removed, index);
}

export function cloneTreeWithNewIds(node: TreeNode): TreeNode {
  const newId = () => Math.random().toString(36).slice(2, 12);
  if (isFile(node)) {
    return { ...node, id: newId() } as FileNode;
  }
  return { ...node, id: newId(), children: node.children.map(cloneTreeWithNewIds) } as FolderNode;
}

export function collectFiles(folder: FolderNode, prefix = ""): FileEntry[] {
  const out: FileEntry[] = [];
  for (const child of folder.children) {
    const path = prefix ? `${prefix}/${child.name}` : child.name;
    if (isFile(child)) {
      out.push({ id: child.id, name: child.name, path, content: child.content });
    } else {
      out.push(...collectFiles(child, path));
    }
  }
  return out;
}

export function collectIds(node: TreeNode): string[] {
  if (isFile(node)) return [node.id];
  return [node.id, ...node.children.flatMap(collectIds)];
}

export interface VisibleRow {
  node: TreeNode;
  depth: number;
  parentId: string;
}

export function visibleRows(root: FolderNode): VisibleRow[] {
  const rows: VisibleRow[] = [];
  const walk = (folder: FolderNode, depth: number) => {
    for (const child of folder.children) {
      rows.push({ node: child, depth, parentId: folder.id });
      if (isFolder(child) && child.expanded) walk(child, depth + 1);
    }
  };
  walk(root, 0);
  return rows;
}

export function splitFileName(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return { base: name, ext: "" };
  return { base: name.slice(0, dot), ext: name.slice(dot) };
}

export function isValidFileName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed === "." || trimmed === "..") return false;
  return !/[\\/<>:"|?*\u0000-\u001f]/.test(trimmed) && trimmed.length <= 120;
}

export function hasSiblingNamed(root: FolderNode, parentId: string, name: string, exceptId?: string): boolean {
  const parent = findNode(root, parentId);
  if (!isFolder(parent)) return false;
  const lower = name.trim().toLowerCase();
  return parent.children.some(child => child.id !== exceptId && child.name.toLowerCase() === lower);
}

export function uniqueChildName(root: FolderNode, parentId: string, desired: string): string {
  if (!hasSiblingNamed(root, parentId, desired)) return desired;
  const { base, ext } = splitFileName(desired);
  for (let i = 1; i < 1000; i++) {
    const candidate = `${base}-${i}${ext}`;
    if (!hasSiblingNamed(root, parentId, candidate)) return candidate;
  }
  return `${base}-${Date.now()}${ext}`;
}

export function sortChildren(folder: FolderNode): FolderNode {
  const sorted = [...folder.children].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name, "de");
  });
  return {
    ...folder,
    children: sorted.map(child => (isFolder(child) ? sortChildren(child) : child)),
  };
}

export function setAllExpanded(folder: FolderNode, expanded: boolean): FolderNode {
  return {
    ...folder,
    expanded,
    children: folder.children.map(child => (isFolder(child) ? setAllExpanded(child, expanded) : child)),
  };
}
