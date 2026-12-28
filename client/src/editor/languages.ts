export type LanguageId =
  | "javascript"
  | "typescript"
  | "json"
  | "css"
  | "html"
  | "markdown"
  | "python"
  | "shell"
  | "yaml"
  | "plaintext";

interface LanguageInfo {
  id: LanguageId;
  label: string;
  extensions: string[];
  /** Line comment prefix for toggling comments; null when the language has none */
  lineComment: string | null;
  blockComment?: [string, string];
}

const LANGUAGES: LanguageInfo[] = [
  { id: "javascript", label: "JavaScript", extensions: ["js", "jsx", "mjs", "cjs"], lineComment: "//" },
  { id: "typescript", label: "TypeScript", extensions: ["ts", "tsx"], lineComment: "//" },
  { id: "json", label: "JSON", extensions: ["json", "jsonc"], lineComment: null },
  { id: "css", label: "CSS", extensions: ["css", "scss", "less"], lineComment: null, blockComment: ["/*", "*/"] },
  { id: "html", label: "HTML", extensions: ["html", "htm", "svg", "xml", "vue"], lineComment: null, blockComment: ["<!--", "-->"] },
  { id: "markdown", label: "Markdown", extensions: ["md", "markdown"], lineComment: null, blockComment: ["<!--", "-->"] },
  { id: "python", label: "Python", extensions: ["py"], lineComment: "#" },
  { id: "shell", label: "Shell-Skript", extensions: ["sh", "bash", "zsh"], lineComment: "#" },
  { id: "yaml", label: "YAML", extensions: ["yml", "yaml"], lineComment: "#" },
];

const PLAINTEXT: LanguageInfo = { id: "plaintext", label: "Nur Text", extensions: [], lineComment: null };

export function getLanguage(fileName: string): LanguageInfo {
  const ext = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase() : "";
  return LANGUAGES.find(lang => lang.extensions.includes(ext)) ?? PLAINTEXT;
}

export function languageId(fileName: string): LanguageId {
  return getLanguage(fileName).id;
}

export function isHtmlFile(name: string): boolean {
  return /\.html?$/i.test(name);
}

interface FileIconInfo {
  color: string;
  glyph: string;
}

const ICON_RULES: Array<{ test: RegExp; icon: FileIconInfo }> = [
  { test: /\.html?$/i, icon: { color: "#e44d26", glyph: "<>" } },
  { test: /\.css$/i, icon: { color: "#42a5f5", glyph: "#" } },
  { test: /\.(m|c)?jsx?$/i, icon: { color: "#f5d94e", glyph: "JS" } },
  { test: /\.(m|c)?tsx?$/i, icon: { color: "#4fc3f7", glyph: "TS" } },
  { test: /\.json$/i, icon: { color: "#fbc02d", glyph: "{}" } },
  { test: /\.md$/i, icon: { color: "#6ab0f3", glyph: "M" } },
  { test: /\.py$/i, icon: { color: "#6fa8dc", glyph: "Py" } },
  { test: /\.(sh|bash)$/i, icon: { color: "#89d185", glyph: "$" } },
  { test: /\.ya?ml$/i, icon: { color: "#e57373", glyph: "Y" } },
  { test: /\.svg$/i, icon: { color: "#ffb74d", glyph: "◆" } },
  { test: /\.txt$/i, icon: { color: "#b0bec5", glyph: "T" } },
];

export function getFileIcon(name: string): FileIconInfo {
  for (const rule of ICON_RULES) {
    if (rule.test.test(name)) return rule.icon;
  }
  return { color: "#b0bec5", glyph: "•" };
}

export function defaultFileNameFor(language: string, index: number): string {
  const ext = extensionFor(language);
  const base = ext === "txt" ? "untitled" : "untitled";
  return `${base}-${index}.${ext}`;
}

export function extensionFor(language: string): string {
  const lang = LANGUAGES.find(l => l.id === language);
  return lang?.extensions[0] ?? "txt";
}
