import { Check, ClipboardCopy, CornerDownRight, FilePlus2, Replace } from "lucide-react";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { useWorkspace } from "./context";
import { extensionFor } from "./languages";
import { highlightLines } from "./highlight";
import { languageFromAlias } from "./hooks";
import { parseMarkdown } from "./markdown";
import { findParent } from "./tree";

const INLINE_RE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\*[^*\n]+\*)|(\[[^\]]+\]\([^)\s]+\))/g;

export function renderInline(text: string, keyBase = "i"): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  INLINE_RE.lastIndex = 0;
  while ((match = INLINE_RE.exec(text))) {
    if (match.index > last) nodes.push(<Fragment key={`${keyBase}-t${key++}`}>{text.slice(last, match.index)}</Fragment>);
    const token = match[0];
    if (token.startsWith("`")) {
      nodes.push(<code key={`${keyBase}-c${key++}`}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(<strong key={`${keyBase}-b${key++}`}>{renderInline(token.slice(2, -2), `${keyBase}-b${key}`)}</strong>);
    } else if (token.startsWith("[")) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)!;
      nodes.push(
        <a key={`${keyBase}-l${key++}`} href={link[2]} target="_blank" rel="noreferrer">
          {link[1]}
        </a>
      );
    } else {
      nodes.push(<em key={`${keyBase}-e${key++}`}>{renderInline(token.slice(1, -1), `${keyBase}-e${key}`)}</em>);
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(<Fragment key={`${keyBase}-end`}>{text.slice(last)}</Fragment>);
  return nodes;
}

interface MarkdownProps {
  content: string;
  streaming?: boolean;
}

export function Markdown({ content, streaming }: MarkdownProps) {
  const blocks = useMemo(() => parseMarkdown(content), [content]);
  const lastIndex = blocks.length - 1;
  return (
    <div className="cf-md">
      {blocks.map((block, index) => {
        const key = `${block.kind}-${index}`;
        switch (block.kind) {
          case "code":
            return (
              <CodeBlock
                key={key}
                lang={block.lang}
                code={block.code}
                streaming={streaming && index === lastIndex}
              />
            );
          case "heading":
            return (
              <div key={key} className={`cf-md-heading cf-md-h${Math.min(block.level, 4)}`}>
                {renderInline(block.text, key)}
              </div>
            );
          case "list":
            return block.ordered ? (
              <ol key={key} className="cf-md-list">
                {block.items.map((item, i) => (
                  <li key={i}>{renderInline(item, `${key}-${i}`)}</li>
                ))}
              </ol>
            ) : (
              <ul key={key} className="cf-md-list">
                {block.items.map((item, i) => (
                  <li key={i}>{renderInline(item, `${key}-${i}`)}</li>
                ))}
              </ul>
            );
          case "quote":
            return (
              <div key={key} className="cf-md-quote">
                {renderInline(block.text, key)}
              </div>
            );
          case "hr":
            return <hr key={key} className="cf-md-hr" />;
          default:
            return (
              <p key={key} className="cf-md-paragraph">
                {renderInline(block.text, key)}
              </p>
            );
        }
      })}
      {streaming && <span className="cf-stream-cursor" aria-hidden="true" />}
    </div>
  );
}

function CodeBlock({ lang, code, streaming }: { lang: string; code: string; streaming?: boolean }) {
  const { editorApi, activeFile, newFileIn, notify, logOutput, state } = useWorkspace();
  const [copied, setCopied] = useState(false);
  const languageId = languageFromAlias(lang);
  const html = useMemo(() => highlightLines(code, languageId).join("\n"), [code, languageId]);
  const label = lang || languageId;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      notify("Kopieren nicht möglich.");
    }
  };

  const parentForNewFile = () => {
    if (activeFile) {
      const parent = findParent(state.root, activeFile.id);
      if (parent) return parent.id;
    }
    return state.root.id;
  };

  return (
    <div className="cf-codeblock">
      <div className="cf-codeblock-header">
        <span className="cf-codeblock-lang">{label}</span>
        <div className="cf-codeblock-actions">
          <button type="button" title="Kopieren" onClick={copy}>
            {copied ? <Check size={13} /> : <ClipboardCopy size={13} />}
            <span>{copied ? "Kopiert" : "Kopieren"}</span>
          </button>
          {activeFile && (
            <button
              type="button"
              title="An der Cursorposition einfügen"
              onClick={() => {
                editorApi.current?.insertAtCursor(code);
                logOutput(`Code eingefügt in ${activeFile.name}`);
                notify(`In ${activeFile.name} eingefügt`);
              }}
            >
              <CornerDownRight size={13} />
              <span>Einfügen</span>
            </button>
          )}
          {activeFile && (
            <button
              type="button"
              title="Gesamte Datei durch diesen Code ersetzen"
              onClick={() => {
                editorApi.current?.replaceAll(code);
                logOutput(`Gesamte Datei ersetzt: ${activeFile.name}`);
                notify(`${activeFile.name} ersetzt – noch nicht gespeichert`);
              }}
            >
              <Replace size={13} />
              <span>Ersetzen</span>
            </button>
          )}
          <button
            type="button"
            title="Als neue Datei anlegen"
            onClick={() => {
              const ext = extensionFor(languageId);
              const base = activeFile ? activeFile.name.replace(/\.[^.]+$/, "") : "datei";
              newFileIn(parentForNewFile(), `${base}-ki.${ext}`, code);
              logOutput(`Neue Datei aus KI-Antwort angelegt (${ext})`);
            }}
          >
            <FilePlus2 size={13} />
            <span>Neue Datei</span>
          </button>
        </div>
      </div>
      <pre className="cf-codeblock-pre">
        <code dangerouslySetInnerHTML={{ __html: html + (streaming ? "" : "\n") }} />
      </pre>
    </div>
  );
}
