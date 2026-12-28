import { describe, expect, it } from "vitest";
import { createInitialState, serializeProject, validateProject, workspaceReducer } from "./store";
import { createFile } from "./types";
import { collectFiles, findNode } from "./tree";

function findFileId(state: ReturnType<typeof createInitialState>, name: string): string {
  const file = collectFiles(state.root).find(f => f.path === name);
  if (!file) throw new Error(`missing ${name}`);
  return file.id;
}

describe("workspace reducer", () => {
  it("opens files in tabs and activates them", () => {
    const state = createInitialState();
    const css = findFileId(state, "styles.css");
    const next = workspaceReducer(state, { type: "open-file", id: css });
    expect(next.openTabs).toContain(css);
    expect(next.activeTab).toBe(css);
  });

  it("marks edits dirty and saves them", () => {
    const state = createInitialState();
    const id = state.activeTab!;
    const edited = workspaceReducer(state, { type: "update-content", id, content: "changed" });
    expect(edited.dirty[id]).toBe(true);
    expect((findNode(edited.root, id) as { content: string }).content).toBe("changed");
    const saved = workspaceReducer(edited, { type: "save", id });
    expect(saved.dirty[id]).toBeUndefined();
    expect((findNode(saved.root, id) as { content: string }).content).toBe("changed");
  });

  it("ignores updates with identical content", () => {
    const state = createInitialState();
    const id = state.activeTab!;
    const next = workspaceReducer(state, { type: "update-content", id, content: "" });
    expect(next.dirty[id]).toBe(true);
    const same = workspaceReducer(next, { type: "update-content", id, content: "" });
    expect(same).toBe(next);
  });

  it("activates a neighbour tab when the active tab is closed", () => {
    const state = createInitialState();
    const a = findFileId(state, "index.html");
    const b = findFileId(state, "styles.css");
    const c = findFileId(state, "script.js");
    let s = workspaceReducer(state, { type: "open-file", id: b });
    s = workspaceReducer(s, { type: "open-file", id: c });
    s = workspaceReducer(s, { type: "set-active-tab", id: b });
    const closed = workspaceReducer(s, { type: "close-tab", id: b });
    expect(closed.activeTab).toBe(c);
    const closedAll = [a, c].reduce((acc, id) => workspaceReducer(acc, { type: "close-tab", id }), closed);
    expect(closedAll.activeTab).toBeNull();
    expect(closedAll.openTabs).toEqual([]);
  });

  it("closes tabs inside a deleted folder and picks a new active tab", () => {
    const state = createInitialState();
    const tasks = findFileId(state, "src/tasks.js");
    const readme = findFileId(state, "README.md");
    let s = workspaceReducer(state, { type: "open-file", id: tasks });
    s = workspaceReducer(s, { type: "open-file", id: readme });
    s = workspaceReducer(s, { type: "set-active-tab", id: tasks });
    const src = s.root.children.find(c => c.name === "src")!;
    const next = workspaceReducer(s, { type: "delete", id: src.id });
    expect(next.openTabs).not.toContain(tasks);
    expect(next.activeTab).toBe(readme);
  });

  it("creates sorted nodes and can open them", () => {
    const state = createInitialState();
    const file = createFile("aaa.js", "//");
    const next = workspaceReducer(state, { type: "create", parentId: state.root.id, node: file, open: true });
    expect(next.root.children.map(c => c.name)).toEqual(["docs", "src", "aaa.js", "index.html", "package.json", "README.md", "script.js", "styles.css"]);
    expect(next.activeTab).toBe(file.id);
  });

  it("renames and duplicates files", () => {
    const state = createInitialState();
    const id = state.activeTab!;
    const renamed = workspaceReducer(state, { type: "rename", id, name: "start.html" });
    expect(findNode(renamed.root, id)?.name).toBe("start.html");
    const duplicated = workspaceReducer(renamed, { type: "duplicate", id });
    expect(collectFiles(duplicated.root).map(f => f.path)).toContain("start kopie.html");
  });

  it("clamps font size and cycles tab size", () => {
    const state = createInitialState();
    expect(workspaceReducer(state, { type: "set-font-size", size: 99 }).fontSize).toBe(28);
    expect(workspaceReducer(state, { type: "set-font-size", size: 2 }).fontSize).toBe(10);
    expect(workspaceReducer(state, { type: "set-tab-size", size: 4 }).tabSize).toBe(4);
  });

  it("toggles sidebar view visibility like VS Code", () => {
    const state = createInitialState();
    const off = workspaceReducer(state, { type: "set-sidebar-view", view: "explorer" });
    expect(off.sidebarVisible).toBe(false);
    const ai = workspaceReducer(off, { type: "set-sidebar-view", view: "ai" });
    expect(ai.sidebarVisible).toBe(true);
    expect(ai.sidebarView).toBe("ai");
  });

  it("serializes and validates projects", () => {
    const state = createInitialState();
    const serialized = serializeProject(state);
    const roundtrip = validateProject(JSON.parse(JSON.stringify(serialized)));
    expect(roundtrip?.name).toBe("focus-board");
    expect(collectFiles(roundtrip!.root).length).toBe(collectFiles(state.root).length);
    expect(validateProject({ format: "other" })).toBeNull();
    expect(validateProject(null)).toBeNull();
    expect(validateProject({ format: "codeforge-project", name: "x", root: { kind: "file" } })).toBeNull();
  });

  it("imports projects and resets to the sample", () => {
    const state = createInitialState();
    const file = createFile("only.txt", "hello");
    const imported = workspaceReducer(state, {
      type: "import-project",
      project: { format: "codeforge-project", version: 1, name: "mini", root: { id: "r1", kind: "folder", name: "mini", expanded: true, children: [file] } },
    });
    expect(imported.projectName).toBe("mini");
    expect(imported.activeTab).toBeNull();
    expect(collectFiles(imported.root)).toHaveLength(1);
    const reset = workspaceReducer({ ...imported, theme: "light" }, { type: "reset-project" });
    expect(reset.projectName).toBe("focus-board");
    expect(reset.theme).toBe("light");
    expect(reset.activeTab).not.toBeNull();
  });
});
