import { useEffect, useState } from "react";
import type { LanguageId } from "./languages";

export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

const LANG_ALIASES: Record<string, LanguageId> = {
  js: "javascript",
  javascript: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  node: "javascript",
  ts: "typescript",
  typescript: "typescript",
  tsx: "typescript",
  json: "json",
  jsonc: "json",
  css: "css",
  scss: "css",
  less: "css",
  html: "html",
  htm: "html",
  xml: "html",
  svg: "html",
  vue: "html",
  md: "markdown",
  markdown: "markdown",
  py: "python",
  python: "python",
  sh: "shell",
  bash: "shell",
  shell: "shell",
  zsh: "shell",
  yml: "yaml",
  yaml: "yaml",
  txt: "plaintext",
  text: "plaintext",
};

export function languageFromAlias(alias: string): LanguageId {
  return LANG_ALIASES[alias.toLowerCase()] ?? "plaintext";
}
