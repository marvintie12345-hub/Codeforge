import { afterEach, describe, expect, it } from "vitest";
import { ACTIVE_PROJECT_KEY, createCodeProject, PROJECTS_KEY, readProjects, storeProjects } from "./projectLibrary";

const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
    clear: () => values.clear(),
  } as Storage;
}

describe("Projektbibliothek", () => {
  afterEach(() => {
    if (originalStorage) Object.defineProperty(globalThis, "localStorage", originalStorage);
    else delete (globalThis as { localStorage?: Storage }).localStorage;
  });

  it("erstellt leere Projekte mit einer Datei in der gewählten Sprache", () => {
    const python = createCodeProject("Werkzeug", "python", "py");
    expect(python.project.root.children).toHaveLength(1);
    expect(python.project.root.children[0]).toMatchObject({ name: "main.py", kind: "file", content: "" });
    expect(python.language).toBe("python");
    const rust = createCodeProject("Spiel", "rust", "rs");
    expect(rust.project.root.children[0].name).toBe("main.rs");
  });

  it("speichert und liest mehrere Projekte sowie das aktive Projekt", () => {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: memoryStorage() });
    const a = createCodeProject("Python-App", "python", "py");
    const b = createCodeProject("Web-App", "javascript", "js");
    storeProjects([a, b], b.id);
    expect(readProjects().map(project => project.name)).toEqual(["Python-App", "Web-App"]);
    expect(localStorage.getItem(ACTIVE_PROJECT_KEY)).toBe(b.id);
    expect(localStorage.getItem(PROJECTS_KEY)).toContain("Python-App");
  });
});
