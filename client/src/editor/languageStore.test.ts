import { describe, expect, it } from "vitest";
import { LANGUAGE_TEMPLATES, writeProjectToDirectory, type WritableDirectory } from "./languageStore";

describe("Sprach-Store", () => {
  it("liefert eindeutige Starterdateien für gängige Sprachen", () => {
    const ids = LANGUAGE_TEMPLATES.map(template => template.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("python");
    expect(ids).toContain("javascript");
    expect(LANGUAGE_TEMPLATES.find(template => template.id === "python")?.starter).toContain("print(");
  });

  it("schreibt Projektdateien in verschachtelte Ordner, ohne andere Dateien zu entfernen", async () => {
    const files = new Map<string, string>();
    const folders: Record<string, FakeDirectory> = {};
    class FakeDirectory {
      name: string;
      constructor(name: string) { this.name = name; }
      async getDirectoryHandle(name: string) {
        return (folders[name] ??= new FakeDirectory(name));
      }
      async getFileHandle(name: string) {
        return {
          async createWritable() {
            return {
              async write(content: string) { files.set(name, content); },
              async close() {},
            };
          },
        };
      }
      async *entries() {}
    }
    const directory = new FakeDirectory("workspace") as unknown as WritableDirectory;
    const count = await writeProjectToDirectory({
      name: "workspace",
      children: [
        { kind: "file", name: "main.py", content: 'print("hi")' },
        { kind: "folder", name: "src", children: [{ kind: "file", name: "app.js", content: "console.log(1)" }] },
      ],
    }, directory);
    expect(count).toBe(2);
    expect(files.get("main.py")).toBe('print("hi")');
    expect(folders.src).toBeDefined();
  });
});
