import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CursorInfo } from "./StatusBar";
import { useWorkspace } from "./context";
import { findMatches, renderLine, tokensByLine, type FindMatch, type Token } from "./highlight";
import { getLanguage, languageId, type LanguageId } from "./languages";

const PAD_TOP = 6;
const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}", "'": "'", '"': '"', "`": "`" };
const CLOSERS = new Set([")", "]", "}", "'", '"', "`"]);
const OPENERS_OF: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
const COMPLETIONS: Record<string, Array<{ label: string; insert: string; detail: string }>> = {
  python: [
    { label: "print", insert: 'print("")', detail: "Text ausgeben" },
    { label: "def", insert: "def name():\n    pass", detail: "Funktion definieren" },
    { label: "for", insert: "for item in items:\n    pass", detail: "Schleife" },
    { label: "if", insert: "if bedingung:\n    pass", detail: "Bedingung" },
    { label: "class", insert: "class Name:\n    pass", detail: "Klasse definieren" },
    { label: "import", insert: "import ", detail: "Modul importieren" },
  ],
  javascript: [
    { label: "console.log", insert: "console.log()", detail: "Wert in der Konsole ausgeben" },
    { label: "function", insert: "function name() {\n  \n}", detail: "Funktion definieren" },
    { label: "const", insert: "const name = ", detail: "Konstante deklarieren" },
    { label: "if", insert: "if () {\n  \n}", detail: "Bedingung" },
    { label: "for", insert: "for (const item of items) {\n  \n}", detail: "Schleife" },
    { label: "fetch", insert: "fetch(\"\")\n  .then(response => response.json())\n  .then(data => {\n    \n  });", detail: "HTTP-Anfrage" },
  ],
  typescript: [
    { label: "console.log", insert: "console.log()", detail: "Wert ausgeben" },
    { label: "interface", insert: "interface Name {\n  \n}", detail: "Typ-Schnittstelle" },
    { label: "function", insert: "function name(): void {\n  \n}", detail: "Funktion definieren" },
    { label: "const", insert: "const name: string = \"\";", detail: "Typisierte Konstante" },
  ],
  html: [
    { label: "div", insert: "<div></div>", detail: "Container-Element" },
    { label: "button", insert: "<button type=\"button\"></button>", detail: "Schaltfläche" },
    { label: "input", insert: "<input type=\"text\" />", detail: "Eingabefeld" },
    { label: "h1", insert: "<h1></h1>", detail: "Hauptüberschrift" },
  ],
  css: [
    { label: "display", insert: "display: flex;", detail: "Flexbox-Layout" },
    { label: "color", insert: "color: #;", detail: "Textfarbe" },
    { label: "margin", insert: "margin: 0;", detail: "Außenabstand" },
  ],
};

function applyEdit(
  ta: HTMLTextAreaElement,
  start: number,
  end: number,
  text: string,
  selStart?: number,
  selEnd?: number
) {
  ta.focus();
  ta.setSelectionRange(start, end);
  let ok = false;
  try {
    ok = document.execCommand("insertText", false, text);
  } catch {
    ok = false;
  }
  if (!ok) {
    ta.setRangeText(text, start, end, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (selStart !== undefined) ta.setSelectionRange(selStart, selEnd ?? selStart);
}

function lineStartAt(value: string, pos: number): number {
  return value.lastIndexOf("\n", pos - 1) + 1;
}

function handleTab(ta: HTMLTextAreaElement, shift: boolean, tabSize: number) {
  const value = ta.value;
  const s = ta.selectionStart;
  const e = ta.selectionEnd;
  const indent = " ".repeat(tabSize);
  if (!shift && s === e) {
    const lineStart = lineStartAt(value, s);
    const col = s - lineStart;
    const n = tabSize - (col % tabSize);
    applyEdit(ta, s, e, " ".repeat(n || tabSize));
    return;
  }
  const lineStart = lineStartAt(value, s);
  let lineEnd = e;
  if (e > s && value[e - 1] === "\n") lineEnd = e - 1;
  const block = value.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const newBlock = shift
    ? lines
        .map(line => {
          if (line.startsWith(indent)) return line.slice(indent.length);
          const m = /^[ \t]{1,}/.exec(line);
          return m ? line.slice(Math.min(m[0].length, tabSize)) : line;
        })
        .join("\n")
    : lines.map(line => indent + line).join("\n");
  applyEdit(ta, lineStart, lineEnd, newBlock, lineStart, lineStart + newBlock.length);
}

function handleEnter(ta: HTMLTextAreaElement, tabSize: number) {
  const value = ta.value;
  const s = ta.selectionStart;
  if (s !== ta.selectionEnd) return false;
  const lineStart = lineStartAt(value, s);
  const currentLine = value.slice(lineStart, s);
  const indent = /^[ \t]*/.exec(currentLine)![0];
  let newIndent = indent;
  const trimmed = currentLine.trimEnd();
  if (/[{[(:]$/.test(trimmed) && !trimmed.endsWith("::")) {
    newIndent += " ".repeat(tabSize);
  } else if (/<[a-zA-Z][^>]*>$/.test(trimmed)) {
    newIndent += " ".repeat(tabSize);
  }
  const before = value[s - 1];
  const after = value[s];
  if (before && after && PAIRS[before] === after) {
    const text = `\n${newIndent}\n${indent}`;
    applyEdit(ta, s, s, text, s + 1 + newIndent.length);
  } else {
    applyEdit(ta, s, s, `\n${newIndent}`);
  }
  return true;
}

function handlePairKey(ta: HTMLTextAreaElement, key: string): boolean {
  const value = ta.value;
  const s = ta.selectionStart;
  const e = ta.selectionEnd;
  if (key in PAIRS) {
    const close = PAIRS[key];
    const isQuote = key === "'" || key === '"' || key === "`";
    if (s === e && isQuote) {
      if (value[s] === key) {
        ta.setSelectionRange(s + 1, s + 1);
        return true;
      }
      const prev = value[s - 1] ?? "";
      const next = value[s] ?? "";
      if (/[\w]/.test(prev) || /[\w]/.test(next)) return false;
    }
    if (s !== e) {
      const selected = value.slice(s, e);
      applyEdit(ta, s, e, key + selected + close, s + 1, s + 1 + selected.length);
      return true;
    }
    applyEdit(ta, s, e, key + close, s + 1);
    return true;
  }
  if (CLOSERS.has(key) && s === e && value[s] === key && s > 0) {
    const prev = value[s - 1];
    if (OPENERS_OF[key] === prev || prev === key) {
      ta.setSelectionRange(s + 1, s + 1);
      return true;
    }
  }
  return false;
}

function handleBackspacePair(ta: HTMLTextAreaElement): boolean {
  const value = ta.value;
  const s = ta.selectionStart;
  if (s !== ta.selectionEnd || s === 0) return false;
  const before = value[s - 1];
  const after = value[s];
  if (before && after && PAIRS[before] === after && before !== after) {
    applyEdit(ta, s - 1, s + 1, "");
    return true;
  }
  if ((before === '"' || before === "'" || before === "`") && after === before) {
    applyEdit(ta, s - 1, s + 1, "");
    return true;
  }
  return false;
}

function toggleComment(ta: HTMLTextAreaElement, lang: LanguageId, fileName: string): boolean {
  const info = getLanguage(fileName);
  const value = ta.value;
  const s = ta.selectionStart;
  const e = ta.selectionEnd;
  const lineStart = lineStartAt(value, s);
  let endIndex = e > s && value[e - 1] === "\n" ? e - 1 : e;
  let lineEnd = value.indexOf("\n", endIndex);
  if (lineEnd === -1) lineEnd = value.length;
  const block = value.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const nonEmpty = lines.filter(l => l.trim().length > 0);
  if (nonEmpty.length === 0) return false;

  const minIndent = Math.min(...nonEmpty.map(l => /^[ \t]*/.exec(l)![0].length));
  let newBlock: string;

  if (info.lineComment) {
    const marker = info.lineComment;
    const allCommented = nonEmpty.every(l => l.slice(minIndent).startsWith(marker));
    newBlock = lines
      .map(line => {
        if (!line.trim()) return line;
        if (allCommented) {
          const rest = line.slice(minIndent);
          return line.slice(0, minIndent) + (rest.startsWith(marker + " ") ? rest.slice(marker.length + 1) : rest.slice(marker.length));
        }
        return line.slice(0, minIndent) + marker + " " + line.slice(minIndent);
      })
      .join("\n");
  } else if (info.blockComment) {
    const [open, close] = info.blockComment;
    const allWrapped = nonEmpty.every(l => {
      const t = l.trim();
      return t.startsWith(open) && t.endsWith(close);
    });
    newBlock = lines
      .map(line => {
        if (!line.trim()) return line;
        if (allWrapped) {
          const inner = line.trim().slice(open.length, line.length - close.length - (line.length - line.trimEnd().length));
          const trailing = line.slice(line.trimEnd().length);
          return /^[ \t]*/.exec(line)![0] + inner.replace(/^ /, "").replace(/ $/, "") + trailing;
        }
        const lead = /^[ \t]*/.exec(line)![0];
        return `${lead}${open} ${line.trim()} ${close}`;
      })
      .join("\n");
  } else {
    return false;
  }
  void lang;
  applyEdit(ta, lineStart, lineEnd, newBlock, lineStart, lineStart + newBlock.length);
  return true;
}

function moveLines(ta: HTMLTextAreaElement, dir: -1 | 1) {
  const value = ta.value;
  const s = ta.selectionStart;
  const e = ta.selectionEnd;
  const lineStart = lineStartAt(value, s);
  let lineEnd = value.indexOf("\n", e);
  if (e > 0 && value[e - 1] === "\n" && e !== s) lineEnd = value.indexOf("\n", e);
  if (lineEnd === -1) lineEnd = value.length;
  const block = value.slice(lineStart, lineEnd);
  if (dir === -1) {
    if (lineStart === 0) return;
    const prevStart = lineStartAt(value, lineStart - 1);
    const prevBlock = value.slice(prevStart, lineStart - 1);
    applyEdit(ta, prevStart, lineEnd, `${block}\n${prevBlock}`, s - block.length - 1, e - block.length - 1);
  } else {
    if (lineEnd >= value.length) return;
    const nextEndRaw = value.indexOf("\n", lineEnd + 1);
    const nextEnd = nextEndRaw === -1 ? value.length : nextEndRaw;
    const nextBlock = value.slice(lineEnd + 1, nextEnd);
    applyEdit(ta, lineStart, nextEnd, `${nextBlock}\n${block}`, s + nextBlock.length + 1, e + nextBlock.length + 1);
  }
}

interface CodeEditorProps {
  onCursorChange: (cursor: CursorInfo) => void;
}

export function CodeEditor({ onCursorChange }: CodeEditorProps) {
  const { state, dispatch, editorApi, activeFile } = useWorkspace();
  const taRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const currentLineRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);

  const [cursor, setCursor] = useState<CursorInfo>({ line: 1, column: 1, selected: 0 });
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [activeMatch, setActiveMatch] = useState(-1);
  const [completion, setCompletion] = useState<{ start: number; end: number; items: typeof COMPLETIONS[string] } | null>(null);
  const scrollMemory = useRef<Map<string, number>>(new Map());
  const fileIdRef = useRef<string | null>(null);
  const handledReveal = useRef<number>(-1);

  const fileId = activeFile?.id ?? "";
  const value = activeFile?.content ?? "";
  const lang = activeFile ? languageId(activeFile.name) : "plaintext";
  const fontSize = state.fontSize;
  const lineHeight = Math.round(fontSize * 1.45);
  const tabSize = state.tabSize;

  const tokens: Token[][] = useMemo(() => tokensByLine(value, lang), [value, lang]);
  const lineStarts = useMemo(() => {
    const starts: number[] = new Array(tokens.length);
    let offset = 0;
    for (let i = 0; i < tokens.length; i++) {
      starts[i] = offset;
      offset += tokens[i].reduce((sum, t) => sum + t.value.length, 0) + 1;
    }
    return starts;
  }, [tokens]);

  const matches: FindMatch[] = useMemo(() => {
    if (!findOpen || !findQuery) return [];
    return findMatches(value, findQuery, false, false).filter(m => !value.slice(m.start, m.end).includes("\n"));
  }, [findOpen, findQuery, value]);

  const matchesByLine = useMemo(() => {
    const map: FindMatch[][] = tokens.map(() => []);
    if (matches.length === 0) return map;
    let li = 0;
    for (const m of matches) {
      while (li < lineStarts.length - 1 && lineStarts[li + 1] <= m.start) li++;
      map[li].push(m);
    }
    return map;
  }, [matches, tokens, lineStarts]);

  const html = useMemo(() => {
    const active = matches[activeMatch] ?? null;
    return tokens
      .map((line, i) => `<div class="cf-line">${renderLine(line, lineStarts[i], matchesByLine[i], active)}</div>`)
      .join("");
  }, [tokens, lineStarts, matchesByLine, matches, activeMatch]);

  const lineCount = tokens.length;

  const computeCursor = useCallback(() => {
    const ta = taRef.current;
    if (!ta) return;
    const pos = ta.selectionStart;
    const before = ta.value.slice(0, pos);
    const line = (before.match(/\n/g)?.length ?? 0) + 1;
    const column = pos - (before.lastIndexOf("\n") + 1) + 1;
    const selected = ta.selectionEnd - ta.selectionStart;
    const next = { line, column, selected };
    setCursor(prev =>
      prev.line === next.line && prev.column === next.column && prev.selected === next.selected ? prev : next
    );
    onCursorChange(next);
  }, [onCursorChange]);

  const syncScroll = useCallback(() => {
    const ta = taRef.current;
    const pre = preRef.current;
    if (!ta || !pre) return;
    pre.scrollTop = ta.scrollTop;
    pre.scrollLeft = ta.scrollLeft;
    if (gutterRef.current) gutterRef.current.style.transform = `translateY(${-ta.scrollTop}px)`;
    if (currentLineRef.current) {
      currentLineRef.current.style.top = `${PAD_TOP + (cursor.line - 1) * lineHeight - ta.scrollTop}px`;
    }
    if (thumbRef.current) {
      const ratio = ta.clientHeight / Math.max(1, ta.scrollHeight);
      thumbRef.current.style.height = `${Math.max(24, ta.clientHeight * ratio)}px`;
      thumbRef.current.style.transform = `translateY(${(ta.scrollTop / Math.max(1, ta.scrollHeight)) * ta.clientHeight}px)`;
      thumbRef.current.style.opacity = ratio < 0.99 ? "1" : "0";
    }
    if (viewportRef.current && canvasRef.current) {
      const h = canvasRef.current.clientHeight;
      const vh = Math.max(10, (ta.clientHeight / Math.max(1, ta.scrollHeight)) * h);
      viewportRef.current.style.height = `${vh}px`;
      viewportRef.current.style.transform = `translateY(${(ta.scrollTop / Math.max(1, ta.scrollHeight)) * h}px)`;
    }
  }, [cursor.line, lineHeight]);

  const scrollToPosition = useCallback(
    (pos: number, center = true) => {
      const ta = taRef.current;
      if (!ta) return;
      const before = ta.value.slice(0, pos);
      const line = (before.match(/\n/g)?.length ?? 0) + 1;
      const top = PAD_TOP + (line - 1) * lineHeight;
      if (center) {
        ta.scrollTop = Math.max(0, top - ta.clientHeight / 2 + lineHeight / 2);
      } else if (top < ta.scrollTop + PAD_TOP) {
        ta.scrollTop = Math.max(0, top - PAD_TOP - lineHeight);
      } else if (top + lineHeight > ta.scrollTop + ta.clientHeight - PAD_TOP) {
        ta.scrollTop = top + lineHeight * 2 - ta.clientHeight;
      }
      syncScroll();
    },
    [lineHeight, syncScroll]
  );

  const selectMatch = useCallback(
    (index: number) => {
      const ta = taRef.current;
      if (!ta || matches.length === 0) return;
      const wrapped = ((index % matches.length) + matches.length) % matches.length;
      const m = matches[wrapped];
      ta.focus();
      ta.setSelectionRange(m.start, m.end);
      scrollToPosition(m.start);
      setActiveMatch(wrapped);
      computeCursor();
    },
    [matches, scrollToPosition, computeCursor]
  );

  // File switch: remember and restore scroll positions
  useLayoutEffect(() => {
    const ta = taRef.current;
    const previous = fileIdRef.current;
    if (previous && previous !== fileId && ta) {
      scrollMemory.current.set(previous, ta.scrollTop);
    }
    fileIdRef.current = fileId;
    setCursor({ line: 1, column: 1, selected: 0 });
    setActiveMatch(-1);
    requestAnimationFrame(() => {
      if (!taRef.current) return;
      taRef.current.scrollTop = scrollMemory.current.get(fileId) ?? 0;
      syncScroll();
      computeCursor();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId]);

  useLayoutEffect(() => {
    syncScroll();
  }, [html, syncScroll, fontSize]);

  // Reveal requests from search / goto
  useEffect(() => {
    const reveal = state.reveal;
    if (!reveal || reveal.id !== fileId || reveal.token === handledReveal.current) return;
    handledReveal.current = reveal.token;
    requestAnimationFrame(() => {
      const ta = taRef.current;
      if (!ta) return;
      const lines = ta.value.split("\n");
      let pos = 0;
      for (let i = 0; i < reveal.line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
      pos += Math.min(reveal.column - 1, (lines[reveal.line - 1] ?? "").length);
      ta.focus();
      ta.setSelectionRange(pos, pos + reveal.length);
      scrollToPosition(pos);
      computeCursor();
    });
    dispatch({ type: "clear-reveal" });
  }, [state.reveal, fileId, scrollToPosition, computeCursor, dispatch]);

  // Reset active match when the query changes
  useEffect(() => {
    setActiveMatch(-1);
    if (matches.length > 0) {
      selectMatch(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findQuery, findOpen]);

  const drawMinimap = useCallback(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    const styles = getComputedStyle(root);
    const colorCache = new Map<string, string>();
    const colorFor = (type: string) => {
      let c = colorCache.get(type);
      if (c === undefined) {
        c =
          type === "plain"
            ? styles.getPropertyValue("--cf-mm-fg").trim() || "#777"
            : styles.getPropertyValue(`--tk-${type}`).trim() || styles.getPropertyValue("--tk-plain").trim() || "#777";
        colorCache.set(type, c);
      }
      return c;
    };
    const lineH = 3;
    const total = lineCount * lineH;
    const scale = total > height ? height / total : 1;
    const step = Math.max(1, Math.ceil(lineCount / 3000));
    for (let i = 0; i < lineCount; i += step) {
      const y = i * lineH * scale;
      let x = 0;
      for (const token of tokens[i]) {
        const w = Math.min(token.value.length * 1.15, width - 6);
        ctx.fillStyle = colorFor(token.type);
        ctx.fillRect(x, y, Math.max(w, 0.5), Math.max(scale, 1));
        x += w + 0.6;
        if (x > width - 4) break;
      }
    }
    if (viewportRef.current) {
      const vh = Math.max(10, (taRef.current!.clientHeight / Math.max(1, taRef.current!.scrollHeight)) * height);
      viewportRef.current.style.height = `${vh}px`;
    }
  }, [tokens, lineCount]);

  useEffect(() => {
    drawMinimap();
    const onResize = () => drawMinimap();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [drawMinimap, state.theme]);

  const openFind = useCallback(() => {
    const ta = taRef.current;
    let seed = findQuery;
    if (ta && ta.selectionStart !== ta.selectionEnd) {
      const selected = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (selected.length < 200 && !selected.includes("\n")) seed = selected;
    }
    setFindQuery(seed);
    setFindOpen(true);
    setTimeout(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    }, 0);
  }, [findQuery]);

  // Editor API for the AI assistant and commands
  useEffect(() => {
    editorApi.current = {
      insertAtCursor(text: string) {
        const ta = taRef.current;
        if (!ta) return;
        applyEdit(ta, ta.selectionStart, ta.selectionEnd, text);
        computeCursor();
      },
      replaceAll(text: string) {
        const ta = taRef.current;
        if (!ta) return;
        applyEdit(ta, 0, ta.value.length, text);
        ta.scrollTop = 0;
        syncScroll();
        computeCursor();
      },
      getSelection() {
        const ta = taRef.current;
        if (!ta || ta.selectionStart === ta.selectionEnd) return "";
        return ta.value.slice(ta.selectionStart, ta.selectionEnd);
      },
      getContent() {
        return taRef.current?.value ?? "";
      },
      focusEditor() {
        taRef.current?.focus();
      },
      undo() {
        const ta = taRef.current;
        if (!ta) return;
        ta.focus();
        document.execCommand("undo");
        computeCursor();
      },
      redo() {
        const ta = taRef.current;
        if (!ta) return;
        ta.focus();
        document.execCommand("redo");
        computeCursor();
      },
      openFind() {
        openFind();
      },
      toggleComment() {
        const ta = taRef.current;
        if (!ta || !activeFile) return;
        ta.focus();
        toggleComment(ta, lang, activeFile.name);
      },
    };
    return () => {
      editorApi.current = null;
    };
  }, [editorApi, computeCursor, syncScroll, openFind, activeFile, lang]);

  if (!activeFile) return null;

  const closeFind = () => {
    setFindOpen(false);
    taRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    const mod = e.ctrlKey || e.metaKey;
    if (completion && (e.key === "Escape" || e.key === "ArrowDown" || e.key === "ArrowUp")) {
      if (e.key === "Escape") setCompletion(null);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        document.querySelector<HTMLButtonElement>(".cf-completion-item")?.focus();
      }
    }
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      e.stopPropagation();
      openFind();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      handleTab(ta, e.shiftKey, tabSize);
      return;
    }
    if (mod && e.key === "/") {
      e.preventDefault();
      toggleComment(ta, lang, activeFile.name);
      return;
    }
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      moveLines(ta, e.key === "ArrowUp" ? -1 : 1);
      return;
    }
    if (e.key === "Enter") {
      if (handleEnter(ta, tabSize)) e.preventDefault();
      return;
    }
    if (e.key === "Backspace") {
      if (handleBackspacePair(ta)) e.preventDefault();
      return;
    }
    if (!mod && !e.altKey && e.key.length === 1) {
      if (handlePairKey(ta, e.key)) e.preventDefault();
    }
  };

  const onMinimapDown = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    const ta = taRef.current;
    if (!canvas || !ta) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / rect.height;
    ta.scrollTop = ratio * ta.scrollHeight - ta.clientHeight / 2;
    syncScroll();
    const onMove = (ev: MouseEvent) => {
      const r = (ev.clientY - rect.top) / rect.height;
      ta.scrollTop = r * ta.scrollHeight - ta.clientHeight / 2;
      syncScroll();
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const gutterWidth = `calc(${Math.max(2, String(lineCount).length)}ch + 28px)`;

  return (
    <div
      className={`cf-editor${state.wordWrap ? " is-wrap" : ""}`}
      ref={rootRef}
      style={
        {
          "--cf-fs": `${fontSize}px`,
          "--cf-lh": `${lineHeight}px`,
          "--cf-tab": tabSize,
          "--cf-gutter-w": gutterWidth,
        } as React.CSSProperties
      }
      onClick={() => taRef.current?.focus()}
    >
      {findOpen && (
        <div className="cf-find" onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
          <div className="cf-find-input-wrap">
            <input
              ref={findInputRef}
              className="cf-find-input"
              value={findQuery}
              placeholder="In Datei suchen"
              spellCheck={false}
              onChange={e => setFindQuery(e.target.value)}
              onKeyDown={e => {
                e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  closeFind();
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (matches.length) selectMatch(activeMatch + (e.shiftKey ? -1 : 1));
                }
              }}
            />
            <span className="cf-find-count">
              {findQuery ? (matches.length ? `${activeMatch + 1} von ${matches.length}` : "Keine Treffer") : ""}
            </span>
            <button type="button" className="cf-iconbutton" title="Vorheriger Treffer" onClick={() => selectMatch(activeMatch - 1)} disabled={!matches.length}>
              <ChevronUp size={16} />
            </button>
            <button type="button" className="cf-iconbutton" title="Nächster Treffer" onClick={() => selectMatch(activeMatch + 1)} disabled={!matches.length}>
              <ChevronDown size={16} />
            </button>
            <button type="button" className="cf-iconbutton" title="Schließen (Esc)" onClick={closeFind}>
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {completion && (
        <div className="cf-completion-list" role="listbox" aria-label="Codevorschläge">
          {completion.items.map(item => (
            <button
              type="button"
              className="cf-completion-item"
              key={item.label}
              onMouseDown={event => event.preventDefault()}
              onClick={() => {
                const ta = taRef.current;
                if (!ta || !activeFile) return;
                applyEdit(ta, completion.start, completion.end, item.insert);
                setCompletion(null);
                computeCursor();
              }}
            ><strong>{item.label}</strong><span>{item.detail}</span></button>
          ))}
        </div>
      )}

      <div className="cf-editor-body">
        <div className="cf-gutter" aria-hidden="true">
          <div className="cf-gutter-inner" ref={gutterRef}>
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i} className={`cf-line-number${cursor.line === i + 1 ? " is-current" : ""}`}>
                {i + 1}
              </div>
            ))}
          </div>
        </div>

        <div className="cf-code-area">
          <div className="cf-current-line" ref={currentLineRef} />
          <pre className="cf-code-pre" ref={preRef} aria-hidden="true">
            <code dangerouslySetInnerHTML={{ __html: html }} />
          </pre>
          <textarea
            key={fileId}
            ref={taRef}
            className="cf-code-input"
            value={value}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap={state.wordWrap ? "soft" : "off"}
            autoFocus
            aria-label={`Editor: ${activeFile.name}`}
            onChange={e => {
              const text = e.target.value;
              dispatch({ type: "update-content", id: activeFile.id, content: text });
              const end = e.target.selectionStart;
              const match = /[\w$-]+$/.exec(text.slice(0, end));
              const candidates = COMPLETIONS[lang] ?? [];
              const filtered = match ? candidates.filter(item => item.label.toLowerCase().startsWith(match[0].toLowerCase()) && item.label.toLowerCase() !== match[0].toLowerCase()) : [];
              setCompletion(filtered.length ? { start: end - match![0].length, end, items: filtered.slice(0, 5) } : null);
            }}
            onKeyDown={onKeyDown}
            onKeyUp={computeCursor}
            onClick={computeCursor}
            onSelect={computeCursor}
            onScroll={syncScroll}
          />
          <div className="cf-scroll-thumb" ref={thumbRef} />
        </div>

        <div className="cf-minimap" onMouseDown={onMinimapDown} title="Minimap">
          <canvas ref={canvasRef} />
          <div className="cf-minimap-viewport" ref={viewportRef} />
        </div>
      </div>
    </div>
  );
}
