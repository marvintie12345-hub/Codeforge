import { ArrowUp, Bot, FileCode2, FlaskConical, FolderTree, MessageSquareText, Sparkles, Square, Wand2, Wrench } from "lucide-react";
import { nanoid } from "nanoid";
import { useCallback, useEffect, useRef, useState } from "react";
import { useWorkspace } from "./context";
import { Markdown } from "./Markdown";
import type { AiQuickAction } from "./context";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  error?: boolean;
}

type ContextMode = "project" | "file";

const QUICK_ACTIONS: Array<{ action: AiQuickAction; label: string; icon: typeof Wand2 }> = [
  { action: "explain", label: "Erklären", icon: MessageSquareText },
  { action: "fix", label: "Fehler finden", icon: Wrench },
  { action: "improve", label: "Verbessern", icon: Sparkles },
  { action: "document", label: "Kommentieren", icon: FileCode2 },
  { action: "test", label: "Tests schreiben", icon: FlaskConical },
];

const SUGGESTIONS = [
  "Füge einen Hell/Dunkel-Schalter in die Seite ein.",
  "Erkläre mir, was script.js macht.",
  "Mach das Design für Handys besser bedienbar.",
  "Finde Fehler in meinem Code.",
];

function questionFor(action: AiQuickAction, fileName: string | null, hasSelection: boolean, custom?: string): string {
  const target = hasSelection ? "den markierten Code" : fileName ? `die Datei ${fileName}` : "das gesamte Projekt";
  switch (action) {
    case "explain":
      return `Bitte erkläre ${target} ausführlich.`;
    case "fix":
      return `Finde und behebe Fehler in ${target}.`;
    case "improve":
      return `Verbessere ${target}: Lesbarkeit, Struktur und Best Practices.`;
    case "document":
      return `Kommentiere ${target} sinnvoll und dokumentiere es.`;
    case "test":
      return `Schreibe automatische Tests für ${target}.`;
    case "generate":
      return custom ?? "Erzeuge passenden Code.";
    default:
      return custom ?? "";
  }
}

export function AiAssistant() {
  const { state, activeFile, files, editorApi, logOutput, aiRequest } = useWorkspace();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [contextMode, setContextMode] = useState<ContextMode>("project");
  const [busy, setBusy] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const lastRequestToken = useRef(0);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = useCallback(
    async (question: string, action: AiQuickAction = "chat") => {
      if (busy || !question.trim()) return;
      const selection = editorApi.current?.getSelection() ?? "";
      const activePath = activeFile?.name ?? null;
      const contextFiles =
        contextMode === "project" ? files.map(f => ({ path: f.path, content: f.content })) : activeFile ? [{ path: activeFile.name, content: activeFile.content }] : [];

      const history = messages
        .filter(m => !m.error)
        .map(m => ({ role: m.role, content: m.content.slice(0, 20_000) }));
      const userMessage: ChatMessage = { id: nanoid(6), role: "user", content: question };
      const assistantId = nanoid(6);
      setMessages(prev => [...prev, userMessage, { id: assistantId, role: "assistant", content: "" }]);
      setInput("");
      setBusy(true);
      logOutput(`KI-Anfrage (${action})${activePath ? ` · ${activePath}` : ""}`);

      const controller = new AbortController();
      controllerRef.current = controller;

      try {
        const response = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            action,
            messages: history,
            question,
            activePath,
            selection: selection || null,
            files: contextFiles,
          }),
        });
        if (!response.ok) {
          let message = "Die KI ist gerade nicht erreichbar.";
          try {
            const data = (await response.json()) as { error?: string };
            if (data.error) message = data.error;
          } catch {
            /* ignore */
          }
          setMessages(prev => prev.map(m => (m.id === assistantId ? { ...m, content: message, error: true } : m)));
          return;
        }
        const reader = response.body?.getReader();
        if (!reader) throw new Error("no body");
        const decoder = new TextDecoder();
        let acc = "";
        let frame = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          frame++;
          if (frame % 4 === 0) {
            const snapshot = acc;
            setMessages(prev => prev.map(m => (m.id === assistantId ? { ...m, content: snapshot } : m)));
          }
        }
        acc += decoder.decode();
        const final = acc;
        setMessages(prev => prev.map(m => (m.id === assistantId ? { ...m, content: final } : m)));
        logOutput("KI-Antwort empfangen");
      } catch (error) {
        if ((error as Error).name === "AbortError") {
          setMessages(prev =>
            prev.map(m => (m.id === assistantId ? { ...m, content: (m.content || "") + "\n\n> Gestoppt." } : m))
          );
        } else {
          setMessages(prev =>
            prev.map(m => (m.id === assistantId ? { ...m, content: "Verbindung zur KI fehlgeschlagen.", error: true } : m))
          );
        }
      } finally {
        setBusy(false);
        controllerRef.current = null;
      }
    },
    [activeFile, busy, contextMode, editorApi, files, logOutput, messages]
  );

  useEffect(() => {
    if (!aiRequest || aiRequest.token === lastRequestToken.current) return;
    lastRequestToken.current = aiRequest.token;
    const selection = editorApi.current?.getSelection() ?? "";
    const question =
      aiRequest.question ?? questionFor(aiRequest.action, activeFile?.name ?? null, !!selection);
    void send(question, aiRequest.action);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiRequest]);

  const stop = () => controllerRef.current?.abort();

  return (
    <div className="cf-ai">
      <div className="cf-view-title">
        <span>KI-Assistent</span>
        <span className="cf-view-badge">Beta</span>
      </div>

      <div className="cf-ai-context">
        <span className="cf-ai-context-label">Kontext</span>
        <div className="cf-segmented">
          <button
            type="button"
            className={contextMode === "project" ? "is-active" : ""}
            onClick={() => setContextMode("project")}
            title="Alle Projektdateien mitsenden"
          >
            <FolderTree size={13} />
            {state.projectName}
          </button>
          <button
            type="button"
            className={contextMode === "file" ? "is-active" : ""}
            onClick={() => setContextMode("file")}
            disabled={!activeFile}
            title="Nur die aktive Datei mitsenden"
          >
            <FileCode2 size={13} />
            {activeFile ? activeFile.name : "Keine Datei"}
          </button>
        </div>
      </div>

      <div className="cf-ai-messages" ref={listRef}>
        {messages.length === 0 && (
          <div className="cf-ai-welcome">
            <div className="cf-ai-avatar">
              <Bot size={22} />
            </div>
            <h3>Wie kann ich beim Coden helfen?</h3>
            <p>
              Ich kenne alle Dateien deines Projekts. Frag mich etwas oder wähle eine Schnellaktion unten. Markierter Code
              wird automatisch berücksichtigt.
            </p>
            <div className="cf-ai-suggestions">
              {SUGGESTIONS.map(s => (
                <button key={s} type="button" onClick={() => void send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div key={message.id} className={`cf-ai-message is-${message.role}${message.error ? " is-error" : ""}`}>
            <div className="cf-ai-message-head">
              {message.role === "assistant" ? (
                <>
                  <Bot size={14} /> CodeForge KI
                </>
              ) : (
                "Du"
              )}
            </div>
            <div className="cf-ai-message-body">
              {message.role === "assistant" ? (
                message.content ? (
                  <Markdown
                    content={message.content}
                    streaming={busy && index === messages.length - 1}
                  />
                ) : (
                  <div className="cf-ai-thinking">
                    <span />
                    <span />
                    <span />
                    Denkt nach …
                  </div>
                )
              ) : (
                message.content
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="cf-ai-quick">
        {QUICK_ACTIONS.map(({ action, label, icon: Icon }) => (
          <button
            key={action}
            type="button"
            disabled={busy}
            title={`${label} – ${activeFile?.name ?? "Projekt"}`}
            onClick={() => {
              const selection = editorApi.current?.getSelection() ?? "";
              void send(questionFor(action, activeFile?.name ?? null, !!selection), action);
            }}
          >
            <Icon size={13} />
            {label}
          </button>
        ))}
      </div>

      <form
        className="cf-ai-input"
        onSubmit={e => {
          e.preventDefault();
          void send(input);
        }}
      >
        <textarea
          value={input}
          placeholder="Frage die KI … (Enter senden, Shift+Enter neue Zeile)"
          rows={3}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
        />
        {busy ? (
          <button type="submit" className="cf-ai-send is-stop" onClick={e => { e.preventDefault(); stop(); }} title="Antwort stoppen">
            <Square size={14} />
          </button>
        ) : (
          <button type="submit" className="cf-ai-send" disabled={!input.trim()} title="Senden (Enter)">
            <ArrowUp size={16} />
          </button>
        )}
      </form>
      <p className="cf-ai-disclaimer">KI-Antworten können Fehler enthalten. Prüfe den Code, bevor du ihn verwendest.</p>
    </div>
  );
}
