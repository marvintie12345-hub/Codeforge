import { describe, expect, it } from "vitest";
import { aiRequestSchema, buildSystemPrompt, parseSseDataLine } from "./ai";

describe("ai server helpers", () => {
  it("parses SSE data lines", () => {
    expect(parseSseDataLine('data: {"choices":[{"delta":{"content":"Hallo"}}]}')).toEqual({
      done: false,
      text: "Hallo",
      error: null,
    });
    expect(parseSseDataLine("data: [DONE]")).toEqual({ done: true, text: "", error: null });
    expect(parseSseDataLine("event: ping")).toBeNull();
    expect(parseSseDataLine("data: not-json")).toBeNull();
    expect(parseSseDataLine('data: {"error":{"message":"boom"}}')?.error).toBe("boom");
  });

  it("builds a German system prompt with project context and action instructions", () => {
    const prompt = buildSystemPrompt({
      action: "fix",
      messages: [],
      files: [{ path: "app.js", content: "let x = ;" }],
      activePath: "app.js",
      selection: "let x = ;",
    });
    expect(prompt).toContain("Deutsch");
    expect(prompt).toContain("### Datei: app.js");
    expect(prompt).toContain("let x = ;");
    expect(prompt).toContain("Suche Bugs");
    expect(prompt).toContain("<auswahl>");
  });

  it("validates request payloads", () => {
    expect(aiRequestSchema.safeParse({ question: "Hi" }).success).toBe(true);
    expect(aiRequestSchema.safeParse({ action: "hack", question: "Hi" }).success).toBe(false);
    expect(aiRequestSchema.safeParse({ question: "x".repeat(10_000) }).success).toBe(false);
    expect(
      aiRequestSchema.safeParse({ files: [{ path: "a", content: "x".repeat(70_000) }] }).success
    ).toBe(false);
  });
});
