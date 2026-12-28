import { describe, expect, it } from "vitest";
import { fuzzyFilter, fuzzyScore } from "./fuzzy";
import { parseMarkdown } from "./markdown";
import { buildPreview, pickDefaultEntry, resolveRelative } from "./preview";
import { replaceInText, searchProject } from "./search";

const files = [
  {
    id: "1",
    name: "index.html",
    path: "index.html",
    content: `<html><head><link rel="stylesheet" href="styles.css" /></head><body><script src="js/app.js"></script></body></html>`,
  },
  { id: "2", name: "styles.css", path: "styles.css", content: "body { color: red; }" },
  { id: "3", name: "app.js", path: "js/app.js", content: "console.log('hi');" },
];

describe("preview builder", () => {
  it("resolves relative paths", () => {
    expect(resolveRelative("index.html", "styles.css")).toBe("styles.css");
    expect(resolveRelative("pages/about.html", "../styles.css")).toBe("styles.css");
    expect(resolveRelative("index.html", "./js/app.js")).toBe("js/app.js");
    expect(resolveRelative("index.html", "https://cdn.example/x.css")).toBe("https://cdn.example/x.css");
  });

  it("picks index.html as default entry", () => {
    expect(pickDefaultEntry([...files].reverse())).toBe("index.html");
    expect(pickDefaultEntry([{ ...files[0], path: "about.html" }])).toBe("about.html");
    expect(pickDefaultEntry([files[1]])).toBeNull();
  });

  it("inlines local CSS and JS files and injects the console bridge", () => {
    const { html, missing } = buildPreview(files, "index.html");
    expect(html).toContain("body { color: red; }");
    expect(html).toContain("console.log('hi');");
    expect(html).not.toContain('href="styles.css"');
    expect(html).toContain("codeforge-preview");
    expect(missing).toEqual([]);
  });

  it("reports missing files and handles missing HTML", () => {
    const { missing } = buildPreview([{ ...files[0], content: '<link rel="stylesheet" href="missing.css">' }], null);
    expect(missing).toContain("missing.css");
    const empty = buildPreview([files[1]], null);
    expect(empty.html).toContain("Keine HTML-Datei");
  });
});

describe("project search", () => {
  it("finds matches with line and column", () => {
    const result = searchProject(files, "color", { caseSensitive: false, wholeWord: false });
    expect(result.total).toBe(1);
    expect(result.files[0].path).toBe("styles.css");
    expect(result.files[0].lines[0].line).toBe(1);
    expect(result.files[0].lines[0].column).toBe(8);
  });

  it("replaces all matches in a text", () => {
    const { text, count } = replaceInText("a b a A", "a", "x", { caseSensitive: false, wholeWord: true });
    expect(count).toBe(3);
    expect(text).toBe("x b x x");
  });
});

describe("markdown parser", () => {
  it("parses code fences, headings, lists and paragraphs", () => {
    const blocks = parseMarkdown("# Titel\n\nText **fett**\n\n- eins\n- zwei\n\n```js\nconst a = 1;\n```\n> zitat");
    expect(blocks[0]).toMatchObject({ kind: "heading", level: 1, text: "Titel" });
    expect(blocks[1]).toMatchObject({ kind: "paragraph", text: "Text **fett**" });
    expect(blocks[2]).toMatchObject({ kind: "list", ordered: false, items: ["eins", "zwei"] });
    expect(blocks[3]).toMatchObject({ kind: "code", lang: "js", code: "const a = 1;", closed: true });
    expect(blocks[4]).toMatchObject({ kind: "quote", text: "zitat" });
  });

  it("handles streaming output with an unclosed fence", () => {
    const blocks = parseMarkdown("Hier:\n```html\n<div>");
    expect(blocks[1]).toMatchObject({ kind: "code", lang: "html", code: "<div>", closed: false });
  });
});

describe("fuzzy search", () => {
  it("matches subsequences and rejects non-matches", () => {
    expect(fuzzyScore("sp", "Speichern")).not.toBeNull();
    expect(fuzzyScore("xyz", "Speichern")).toBeNull();
    expect(fuzzyScore("", "anything")).toBe(0);
  });

  it("ranks better matches first", () => {
    const items = ["Neuer Ordner", "Neue Datei", "Alles speichern"];
    const filtered = fuzzyFilter("neue", items, s => s);
    expect(filtered).toContain("Neue Datei");
    expect(filtered).toContain("Neuer Ordner");
    expect(fuzzyScore("spei", "Alles speichern")!).toBeLessThan(fuzzyScore("speichern", "Alles speichern")!);
    expect(filtered).not.toContain("Alles speichern");
  });
});
