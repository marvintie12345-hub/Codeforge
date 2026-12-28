import { describe, expect, it } from "vitest";
import { findMatches, renderLine, tokenize, tokensByLine } from "./highlight";

function typesOf(code: string, lang: Parameters<typeof tokenize>[1], value: string) {
  return tokenize(code, lang)
    .filter(t => t.value === value)
    .map(t => t.type);
}

describe("tokenizer", () => {
  it("highlights JavaScript keywords, strings, numbers and comments", () => {
    const code = `// hallo\nconst x = "text"; if (x) return 42;`;
    expect(typesOf(code, "javascript", "const")).toEqual(["keyword"]);
    expect(typesOf(code, "javascript", '"text"')).toEqual(["string"]);
    expect(typesOf(code, "javascript", "42")).toEqual(["number"]);
    expect(typesOf(code, "javascript", "// hallo")).toEqual(["comment"]);
    expect(typesOf(code, "javascript", "if")).toEqual(["control"]);
    expect(typesOf(code, "javascript", "return")).toEqual(["control"]);
  });

  it("recognizes function calls and template literals", () => {
    const code = "function greet(name) { console.log(`hi ${name}`); }";
    expect(typesOf(code, "javascript", "greet")).toContain("function");
    expect(tokenize(code, "javascript").some(t => t.type === "string" && t.value.startsWith("`"))).toBe(true);
  });

  it("highlights HTML tags and attributes", () => {
    const code = `<div class="box">hi</div>`;
    expect(typesOf(code, "html", "<div")).toEqual(["tag"]);
    expect(typesOf(code, "html", "</div")).toEqual(["tag"]);
    expect(typesOf(code, "html", "class")).toEqual(["attr"]);
  });

  it("highlights CSS selectors, properties and colors", () => {
    const code = `.card { color: #ff0000; margin: 10px; }`;
    expect(typesOf(code, "css", ".card")).toEqual(["type"]);
    expect(typesOf(code, "css", "color")).toEqual(["attr"]);
    expect(typesOf(code, "css", "#ff0000")).toEqual(["number"]);
  });

  it("highlights JSON keys differently from string values", () => {
    const code = `{ "name": "Focus", "done": false }`;
    expect(typesOf(code, "json", '"name"')).toEqual(["property"]);
    expect(typesOf(code, "json", '"Focus"')).toEqual(["string"]);
    expect(typesOf(code, "json", "false")).toEqual(["literal"]);
  });

  it("splits tokens into lines and keeps line count", () => {
    const lines = tokensByLine("/* a\nb */\nx", "javascript");
    expect(lines).toHaveLength(3);
    expect(lines[0][0].type).toBe("comment");
    expect(lines[1][0].type).toBe("comment");
  });

  it("escapes HTML when rendering", () => {
    const html = renderLine(tokenize("<b>", "html"), 0);
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;");
  });

  it("wraps search matches in mark elements", () => {
    const tokens = tokenize("const value = value;", "javascript");
    const html = renderLine(tokens, 0, [{ start: 6, end: 11 }], { start: 6, end: 11 });
    expect(html).toContain('class="cf-find-hit cf-find-hit-active"');
    expect(html).toContain("<mark");
  });
});

describe("findMatches", () => {
  it("supports case sensitivity and whole words", () => {
    const text = "Value value valuer VALUE";
    expect(findMatches(text, "value")).toHaveLength(4);
    expect(findMatches(text, "value", true)).toHaveLength(2);
    expect(findMatches(text, "value", true, true)).toHaveLength(1);
    expect(findMatches(text, "value", false, true)).toHaveLength(3);
    expect(findMatches(text, "valu", false, true)).toHaveLength(0);
  });
});
