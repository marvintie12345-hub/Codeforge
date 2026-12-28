import { describe, expect, it } from "vitest";
import { createInitialState, serializeProject, validateProject, workspaceReducer } from "./store";
import { createFile } from "./types";
import { collectFiles, findNode } from "./tree";

describe("workspace reducer", () => {
  it("startet mit einem leeren Projekt ohne vorgefertigte Skripte", () => {
    const state = createInitialState();
    expect(state.projectName).toBe("projekt");
    expect(state.root.children).toEqual([]);
    expect(state.activeTab).toBeNull();
  });

  it("legt eine Datei an, öffnet sie und verfolgt Änderungen bis zum Speichern", () => {
    const state = createInitialState();
    const file = createFile("main.py", "print('Hallo')");
    const opened = workspaceReducer(state, { type: "create", parentId: state.root.id, node: file, open: true });
    expect(opened.activeTab).toBe(file.id);
    const edited = workspaceReducer(opened, { type: "update-content", id: file.id, content: "print('Hi')" });
    expect(edited.dirty[file.id]).toBe(true);
    expect((findNode(edited.root, file.id) as { content: string }).content).toBe("print('Hi')");
    const saved = workspaceReducer(edited, { type: "save", id: file.id });
    expect(saved.dirty[file.id]).toBeUndefined();
  });

  it("ignoriert Änderungen an nicht vorhandenen Dateien", () => {
    const state = createInitialState();
    expect(workspaceReducer(state, { type: "update-content", id: "missing", content: "x" })).toBe(state);
  });

  it("schließt Tabs und verwirft schmutzige Markierungen", () => {
    const state = createInitialState();
    const file = createFile("app.js", "");
    const opened = workspaceReducer(state, { type: "create", parentId: state.root.id, node: file, open: true });
    const changed = workspaceReducer(opened, { type: "update-content", id: file.id, content: "1" });
    const closed = workspaceReducer(changed, { type: "close-tab", id: file.id });
    expect(closed.activeTab).toBeNull();
    expect(closed.dirty[file.id]).toBeUndefined();
  });

  it("serialisiert und validiert ein leeres Projekt", () => {
    const state = createInitialState();
    const serialized = serializeProject(state);
    const roundtrip = validateProject(JSON.parse(JSON.stringify(serialized)));
    expect(roundtrip?.name).toBe("projekt");
    expect(collectFiles(roundtrip!.root)).toHaveLength(0);
    expect(validateProject({ format: "other" })).toBeNull();
  });

  it("importiert Projekte und setzt zurück auf einen leeren Start", () => {
    const state = createInitialState();
    const file = createFile("only.txt", "hello");
    const imported = workspaceReducer(state, {
      type: "import-project",
      project: { format: "codeforge-project", version: 1, name: "mini", root: { id: "r1", kind: "folder", name: "mini", expanded: true, children: [file] } },
    });
    expect(collectFiles(imported.root)).toHaveLength(1);
    const reset = workspaceReducer({ ...imported, theme: "light" }, { type: "reset-project" });
    expect(reset.projectName).toBe("projekt");
    expect(reset.theme).toBe("light");
    expect(reset.activeTab).toBeNull();
    expect(reset.root.children).toHaveLength(0);
  });
});
