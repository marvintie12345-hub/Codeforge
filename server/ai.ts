import type { Express, Request, Response } from "express";
import { z } from "zod";
import { ENV } from "./_core/env";

const ACTIONS = ["chat", "explain", "fix", "improve", "document", "test", "generate"] as const;
export type AiAction = (typeof ACTIONS)[number];

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().max(20_000),
});

const fileSchema = z.object({
  path: z.string().max(400),
  content: z.string().max(60_000),
});

export const aiRequestSchema = z.object({
  action: z.enum(ACTIONS).default("chat"),
  messages: z.array(messageSchema).max(30).default([]),
  question: z.string().max(8_000).optional(),
  activePath: z.string().max(400).nullable().optional(),
  selection: z.string().max(20_000).nullable().optional(),
  files: z.array(fileSchema).max(80).default([]),
});

export type AiRequestBody = z.infer<typeof aiRequestSchema>;

const MAX_CONTEXT_CHARS = 200_000;

const ACTION_INSTRUCTIONS: Record<AiAction, string> = {
  chat: "",
  explain:
    "Erkläre den ausgewählten Code (bzw. die aktive Datei) Schritt für Schritt: Zweck, Ablauf, wichtige Konzepte. Nutze kurze Absätze und Listen.",
  fix: "Suche Bugs, Fehler und unlogische Stellen im ausgewählten Code (bzw. der aktiven Datei), erkläre kurz, was falsch ist, und gib den korrigierten vollständigen Code in einem Markdown-Codeblock mit korrekter Sprache zurück.",
  improve:
    "Verbessere den ausgewählten Code (bzw. die aktive Datei): Lesbarkeit, Struktur, Performance, Best Practices. Gib den verbesserten vollständigen Code in einem Markdown-Codeblock zurück und liste die wichtigsten Änderungen kurz auf.",
  document:
    "Füge sinnvolle Kommentare und Dokumentationen (z. B. JSDoc) zum ausgewählten Code (bzw. der aktiven Datei) hinzu, ohne das Verhalten zu ändern. Gib den vollständigen kommentierten Code in einem Markdown-Codeblock zurück.",
  test:
    "Schreibe passende automatische Tests für den ausgewählten Code (bzw. die aktive Datei). Gib sie in einem Markdown-Codeblock zurück und erläutere kurz, wie man sie ausführt.",
  generate:
    "Erzeuge den gewünschten Code. Gib ihn vollständig in einem Markdown-Codeblock mit passender Sprachangabe zurück.",
};

export function buildSystemPrompt(body: AiRequestBody): string {
  const parts: string[] = [
    "Du bist der KI-Coding-Assistent von CodeForge, einem Code-Editor im Browser im Stil von Visual Studio Code.",
    "Antworte immer auf Deutsch, präzise und freundlich. Verwende Markdown. Code immer in Codeblöcken mit Sprachangabe (z. B. ```html).",
    "Der Nutzer sieht eine Live-Vorschau: index.html bindet lokale CSS- und JavaScript-Dateien über relative Pfade ein. Diese werden inline geladen – ES-Module (import/export) funktionieren in der Vorschau nicht.",
    "Wenn du Dateien änderst, nenne den Dateipfad vor dem Codeblock und gib immer den vollständigen Dateiinhalt zurück.",
  ];
  if (ACTION_INSTRUCTIONS[body.action]) parts.push(ACTION_INSTRUCTIONS[body.action]);

  if (body.files.length > 0) {
    let budget = MAX_CONTEXT_CHARS;
    const blocks: string[] = [];
    for (const file of body.files) {
      if (budget <= 0) break;
      const content = file.content.slice(0, budget);
      budget -= content.length;
      const ext = file.path.split(".").pop() ?? "";
      blocks.push(`### Datei: ${file.path}\n\`\`\`${ext}\n${content}\n\`\`\``);
    }
    parts.push(`<projekt>\nAktueller Stand aller Projektdateien:\n\n${blocks.join("\n\n")}\n</projekt>`);
  }

  if (body.activePath) {
    parts.push(`<aktive_datei>${body.activePath}</aktive_datei>`);
  }
  if (body.selection && body.selection.trim()) {
    parts.push(`<auswahl>Der Nutzer hat folgenden Code markiert:\n\`\`\`\n${body.selection}\n\`\`\`\n</auswahl>`);
  }
  return parts.join("\n\n");
}

/** Extracts the text delta from one SSE `data:` payload, or null. */
export function parseSseDataLine(line: string): { done: boolean; text: string; error: string | null } | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return null;
  const data = trimmed.slice(5).trim();
  if (!data) return null;
  if (data === "[DONE]") return { done: true, text: "", error: null };
  try {
    const parsed = JSON.parse(data) as {
      error?: { message?: string };
      choices?: Array<{ delta?: { content?: string | null }; message?: { content?: string | null } }>;
    };
    if (parsed.error) return { done: false, text: "", error: parsed.error.message ?? "Unbekannter Fehler" };
    const choice = parsed.choices?.[0];
    const text = choice?.delta?.content ?? choice?.message?.content ?? "";
    return { done: false, text: typeof text === "string" ? text : "", error: null };
  } catch {
    return null;
  }
}

function safeUpstreamError(status: number): string {
  if (status === 403) return "Der KI-Zugang ist für dieses Projekt nicht verfügbar.";
  if (status === 412) return "Das KI-Guthaben des Projekts ist aufgebraucht.";
  if (status === 429) return "Zu viele Anfragen an die KI – bitte warte einen Moment.";
  return "Der KI-Dienst ist gerade nicht erreichbar. Bitte versuche es später erneut.";
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 30;
const hits = new Map<string, number[]>();

function isRateLimited(ip: string, now = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter(t => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_REQUESTS;
}

async function handleChat(req: Request, res: Response) {
  const parsed = aiRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Ungültige Anfrage." });
    return;
  }
  const body = parsed.data;
  if (body.messages.length === 0 && !body.question) {
    res.status(400).json({ error: "Keine Nachricht übermittelt." });
    return;
  }

  const ip = (req.headers["x-forwarded-for"]?.toString().split(",")[0] ?? req.socket.remoteAddress ?? "unknown").trim();
  if (isRateLimited(ip)) {
    res.status(429).json({ error: "Zu viele KI-Anfragen. Bitte warte ein paar Minuten." });
    return;
  }

  if (!ENV.forgeApiUrl.trim() || !ENV.forgeApiKey) {
    res.status(503).json({ error: "Der KI-Dienst ist nicht konfiguriert." });
    return;
  }

  const messages: Array<{ role: string; content: string }> = [{ role: "system", content: buildSystemPrompt(body) }];
  for (const m of body.messages.slice(-20)) messages.push({ role: m.role, content: m.content });
  if (body.question) messages.push({ role: "user", content: body.question });

  const controller = new AbortController();
  let finished = false;
  res.on("close", () => {
    if (!finished) controller.abort();
  });

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(`${ENV.forgeApiUrl.replace(/\/$/, "")}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ENV.forgeApiKey}` },
      body: JSON.stringify({ messages, stream: true, max_tokens: 4000 }),
      signal: controller.signal,
    });
  } catch (error) {
    finished = true;
    if (!res.headersSent) res.status(502).json({ error: "Der KI-Dienst ist gerade nicht erreichbar." });
    console.warn("[ai] upstream fetch failed:", (error as Error).name);
    return;
  }

  if (!upstream.ok || !upstream.body) {
    finished = true;
    try {
      await upstream.body?.cancel();
    } catch {
      /* ignore */
    }
    console.warn(`[ai] upstream status ${upstream.status}`);
    res.status(upstream.status === 429 ? 429 : 502).json({ error: safeUpstreamError(upstream.status) });
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
    Connection: "keep-alive",
  });

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let wroteAny = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newlineIndex: number;
      while ((newlineIndex = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        const parsedLine = parseSseDataLine(line);
        if (!parsedLine) continue;
        if (parsedLine.done) {
          finished = true;
          res.end();
          return;
        }
        if (parsedLine.error) {
          if (!wroteAny) res.write(`\n\n> Fehler: ${parsedLine.error}`);
          finished = true;
          res.end();
          return;
        }
        if (parsedLine.text) {
          res.write(parsedLine.text);
          wroteAny = true;
        }
      }
    }
    if (!wroteAny) res.write("> Die KI hat keine Antwort geliefert. Bitte versuche es noch einmal.");
    finished = true;
    res.end();
  } catch (error) {
    finished = true;
    console.warn("[ai] stream interrupted:", (error as Error).name);
    if (!res.writableEnded) {
      if (!wroteAny) res.write("> Die Verbindung zur KI wurde unterbrochen.");
      res.end();
    }
  }
}

export function registerAiRoutes(app: Express) {
  app.post("/api/ai/chat", (req, res) => {
    handleChat(req, res).catch(error => {
      console.error("[ai] unexpected error:", (error as Error).message);
      if (!res.headersSent) res.status(500).json({ error: "Interner Fehler." });
      else res.end();
    });
  });
}
