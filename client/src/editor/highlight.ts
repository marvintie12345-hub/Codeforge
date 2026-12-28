import { LanguageId, languageId } from "./languages";

export type TokenType =
  | "plain"
  | "comment"
  | "string"
  | "number"
  | "keyword"
  | "control"
  | "literal"
  | "function"
  | "type"
  | "tag"
  | "attr"
  | "property"
  | "operator"
  | "punctuation"
  | "regex"
  | "meta"
  | "selector"
  | "heading"
  | "link"
  | "emphasis"
  | "decorator"
  | "variable";

export interface Token {
  type: TokenType;
  value: string;
}

interface Rule {
  type: TokenType;
  re: RegExp;
}

const JS_RULES: Rule[] = [
  { type: "comment", re: /\/\/[^\n]*|\/\*[\s\S]*?\*\// },
  { type: "string", re: /`(?:\\[\s\S]|[^\\`])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/ },
  {
    type: "regex",
    re: /(?<=[(,=:[!&|?{};]\s*)\/(?![*\/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\n])+\/[gimsuy]*/,
  },
  { type: "tag", re: /<\/?[A-Za-z][\w.:-]*/ },
  {
    type: "keyword",
    re: /\b(?:const|let|var|function|class|extends|super|new|import|export|from|default|async|typeof|instanceof|delete|void|this|static|interface|type|enum|implements|private|public|protected|readonly|as|satisfies|declare|namespace|abstract|in|of)\b/,
  },
  {
    type: "control",
    re: /\b(?:if|else|for|while|do|switch|case|break|continue|return|throw|try|catch|finally|yield|await)\b/,
  },
  { type: "literal", re: /\b(?:true|false|null|undefined|NaN|Infinity)\b/ },
  { type: "number", re: /\b(?:0[xX][\da-fA-F]+|0[bB][01]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)n?\b/ },
  { type: "property", re: /\.[A-Za-z_$][\w$]*/ },
  { type: "property", re: /[A-Za-z_$][\w$]*(?=\s*:)/ },
  { type: "function", re: /[A-Za-z_$][\w$]*(?=\s*\()/ },
  { type: "type", re: /\b[A-Z][A-Za-z0-9_$]*\b/ },
  { type: "operator", re: /=>|[+\-*/%=<>!&|^~?]+/ },
  { type: "punctuation", re: /[{}[\]();,.]/ },
];

const HTML_RULES: Rule[] = [
  { type: "comment", re: /<!--[\s\S]*?-->/ },
  { type: "meta", re: /<!doctype[^>]*>/i },
  { type: "tag", re: /<\/?[A-Za-z][\w:-]*/ },
  { type: "string", re: /"[^"]*"|'[^']*'/ },
  { type: "attr", re: /[A-Za-z_:@][\w:.-]*(?=\s*=)/ },
  { type: "punctuation", re: /\/?>|[<>=]/ },
];

const CSS_RULES: Rule[] = [
  { type: "comment", re: /\/\*[\s\S]*?\*\// },
  { type: "string", re: /"[^"\n]*"|'[^'\n]*'/ },
  { type: "meta", re: /@[\w-]+/ },
  { type: "keyword", re: /!\s*important\b/ },
  { type: "number", re: /#[\da-fA-F]{3,8}\b|\b\d*\.?\d+(?:%|[a-zA-Z]{2,4})?\b/ },
  { type: "type", re: /[.#][A-Za-z_-][\w-]*/ },
  { type: "selector", re: /::?[A-Za-z-]+/ },
  { type: "attr", re: /[-a-zA-Z_][\w-]*(?=\s*:)/ },
  { type: "function", re: /[-a-zA-Z_][\w-]*(?=\()/ },
  { type: "variable", re: /--[\w-]+/ },
  { type: "punctuation", re: /[{}();:,]/ },
];

const MD_RULES: Rule[] = [
  { type: "meta", re: /^```[^\n]*/m },
  { type: "heading", re: /^#{1,6}[^\n]*/m },
  { type: "keyword", re: /^\s*(?:[-*+]|\d+\.)\s/m },
  { type: "comment", re: /^>[^\n]*/m },
  { type: "keyword", re: /^\s*(?:-{3,}|={3,})\s*$/m },
  { type: "string", re: /`[^`\n]+`/ },
  { type: "link", re: /!?\[[^\]]*\]\([^)\n]*\)/ },
  { type: "type", re: /\*\*[^*\n]+\*\*|__[^_\n]+__/ },
  { type: "emphasis", re: /\*[^*\n]+\*|_[^_\n]+_/ },
];

const JSON_RULES: Rule[] = [
  { type: "property", re: /"[^"\n]*"(?=\s*:)/ },
  { type: "string", re: /"[^"\n]*"/ },
  { type: "number", re: /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/ },
  { type: "literal", re: /\b(?:true|false|null)\b/ },
  { type: "punctuation", re: /[{}\[\],:]/ },
];

const PY_RULES: Rule[] = [
  { type: "comment", re: /#[^\n]*/ },
  { type: "string", re: /"""[\s\S]*?"""|'''[\s\S]*?'''|[fFrRbBuU]?"(?:\\.|[^"\\\n])*"|[fFrRbBuU]?'(?:\\.|[^'\\\n])*'/ },
  { type: "decorator", re: /@[\w.]+/ },
  {
    type: "keyword",
    re: /\b(?:def|class|import|from|as|lambda|global|nonlocal|with|pass|raise|del|assert|async|in|is|not|and|or|self)\b/,
  },
  {
    type: "control",
    re: /\b(?:if|elif|else|for|while|try|except|finally|return|break|continue|yield|await)\b/,
  },
  { type: "literal", re: /\b(?:True|False|None)\b/ },
  { type: "number", re: /\b\d+(?:\.\d+)?\b/ },
  { type: "function", re: /\b[a-z_]\w*(?=\s*\()/ },
  { type: "type", re: /\b[A-Z]\w*\b/ },
  { type: "operator", re: /[+\-*/%=<>!&|^~]+/ },
  { type: "punctuation", re: /[{}[\]();,.:]/ },
];

const SH_RULES: Rule[] = [
  { type: "comment", re: /#[^\n]*/ },
  { type: "string", re: /"(?:\\.|[^"\\])*"|'[^']*'/ },
  {
    type: "control",
    re: /\b(?:if|then|else|elif|fi|for|while|until|do|done|case|esac|in|return|break|continue)\b/,
  },
  { type: "keyword", re: /\b(?:function|local|export|source|set|unset|shift|exit|echo|cd|read)\b/ },
  { type: "variable", re: /\$\{?[\w@#?*!-]+\}?/ },
  { type: "number", re: /\b\d+\b/ },
  { type: "operator", re: /[=|&<>!-]+/ },
];

const YAML_RULES: Rule[] = [
  { type: "comment", re: /#[^\n]*/ },
  { type: "property", re: /^[ \t]*(?:-[ \t]+)?[\w.$/-]+(?=\s*:)/m },
  { type: "string", re: /"[^"\n]*"|'[^'\n]*'/ },
  { type: "literal", re: /\b(?:true|false|null|yes|no|on|off)\b/ },
  { type: "number", re: /\b\d+(?:\.\d+)?\b/ },
  { type: "punctuation", re: /[-:[\]{},|>&*]+/ },
];

const RULES: Record<LanguageId, Rule[]> = {
  javascript: JS_RULES,
  typescript: JS_RULES,
  json: JSON_RULES,
  css: CSS_RULES,
  html: HTML_RULES,
  markdown: MD_RULES,
  python: PY_RULES,
  shell: SH_RULES,
  yaml: YAML_RULES,
  plaintext: [],
};

/** Compile rules once with a sticky flag so they only match at the cursor. */
const compiled = new Map<LanguageId, Rule[]>();
function rulesFor(lang: LanguageId): Rule[] {
  let rules = compiled.get(lang);
  if (!rules) {
    rules = RULES[lang].map(rule => ({ type: rule.type, re: new RegExp(rule.re.source, rule.re.flags.replace(/[gy]/g, "") + "y") }));
    compiled.set(lang, rules);
  }
  return rules;
}

const MAX_HIGHLIGHT_CHARS = 400_000;

export function tokenize(code: string, lang: LanguageId): Token[] {
  const rules = rulesFor(lang);
  if (rules.length === 0 || code.length > MAX_HIGHLIGHT_CHARS) {
    return [{ type: "plain", value: code }];
  }
  const tokens: Token[] = [];
  let buffer = "";
  let pos = 0;
  const length = code.length;

  while (pos < length) {
    let matched = false;
    for (const rule of rules) {
      rule.re.lastIndex = pos;
      const m = rule.re.exec(code);
      if (m && m.index === pos && m[0].length > 0) {
        if (buffer) {
          tokens.push({ type: "plain", value: buffer });
          buffer = "";
        }
        tokens.push({ type: rule.type, value: m[0] });
        pos += m[0].length;
        matched = true;
        break;
      }
    }
    if (!matched) {
      buffer += code[pos];
      pos++;
    }
  }
  if (buffer) tokens.push({ type: "plain", value: buffer });
  return tokens;
}

/** Splits tokens into one array per source line. */
export function tokensByLine(code: string, lang: LanguageId): Token[][] {
  const lines: Token[][] = [[]];
  for (const token of tokenize(code, lang)) {
    const parts = token.value.split("\n");
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) lines.push([]);
      if (parts[i]) lines[lines.length - 1].push({ type: token.type, value: parts[i] });
    }
  }
  const expected = code.split("\n").length;
  while (lines.length < expected) lines.push([]);
  return lines;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function tokenToHtml(type: TokenType, value: string): string {
  const escaped = escapeHtml(value);
  if (type === "plain") return escaped;
  return `<span class="tk-${type}">${escaped}</span>`;
}

export interface FindMatch {
  start: number;
  end: number;
}

/**
 * Renders one line of tokens to HTML, optionally wrapping character ranges
 * (absolute offsets into the document) in highlight marks.
 */
export function renderLine(
  tokens: Token[],
  lineStart: number,
  matches?: FindMatch[],
  activeMatch?: FindMatch | null
): string {
  if (!matches || matches.length === 0) {
    return tokens.map(t => tokenToHtml(t.type, t.value)).join("");
  }
  let html = "";
  let offset = lineStart;
  for (const token of tokens) {
    const tokenStart = offset;
    const tokenEnd = offset + token.value.length;
    let cursor = 0;
    for (const match of matches) {
      const s = Math.max(match.start, tokenStart);
      const e = Math.min(match.end, tokenEnd);
      if (s >= e) continue;
      const localS = s - tokenStart;
      const localE = e - tokenStart;
      if (localS > cursor) html += tokenToHtml(token.type, token.value.slice(cursor, localS));
      const cls =
        activeMatch && match.start === activeMatch.start
          ? "cf-find-hit cf-find-hit-active"
          : "cf-find-hit";
      html += `<mark class="${cls}">${tokenToHtml(token.type, token.value.slice(localS, localE))}</mark>`;
      cursor = localE;
    }
    if (cursor < token.value.length) html += tokenToHtml(token.type, token.value.slice(cursor));
    offset = tokenEnd;
  }
  return html;
}

export function highlightLines(code: string, fileNameOrLang: string): string[] {
  const lang: LanguageId =
    fileNameOrLang in RULES ? (fileNameOrLang as LanguageId) : languageId(fileNameOrLang);
  const lines = tokensByLine(code, lang);
  const result: string[] = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    result[i] = lines[i].map(t => tokenToHtml(t.type, t.value)).join("");
  }
  return result;
}

export function findMatches(text: string, query: string, caseSensitive = false, wholeWord = false): FindMatch[] {
  if (!query) return [];
  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const matches: FindMatch[] = [];
  let from = 0;
  const wordRe = /[\w$]/;
  while (from <= haystack.length) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) break;
    const end = idx + needle.length;
    const boundaryOk =
      !wholeWord ||
      ((idx === 0 || !wordRe.test(haystack[idx - 1])) &&
        (end >= haystack.length || !wordRe.test(haystack[end])));
    if (boundaryOk) {
      matches.push({ start: idx, end });
      from = end;
    } else {
      from = idx + 1;
    }
  }
  return matches;
}
