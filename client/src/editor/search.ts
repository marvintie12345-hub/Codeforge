import { findMatches } from "./highlight";
import { FileEntry } from "./tree";

export interface SearchOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
}

export interface SearchLineHit {
  line: number;
  column: number;
  length: number;
  text: string;
  matchStart: number;
  matchEnd: number;
}

export interface SearchFileHit {
  id: string;
  name: string;
  path: string;
  lines: SearchLineHit[];
}

export interface SearchResult {
  query: string;
  files: SearchFileHit[];
  total: number;
}

export function searchProject(files: FileEntry[], query: string, options: SearchOptions): SearchResult {
  if (!query) return { query, files: [], total: 0 };
  const result: SearchFileHit[] = [];
  let total = 0;
  for (const file of files) {
    if (file.content.length > 1_500_000) continue;
    const matches = findMatches(file.content, query, options.caseSensitive, options.wholeWord);
    if (matches.length === 0) continue;
    const lines: SearchLineHit[] = [];
    const textLines = file.content.split("\n");
    let lineStart = 0;
    let li = 0;
    for (const match of matches.slice(0, 200)) {
      while (li < textLines.length - 1 && lineStart + textLines[li].length < match.start) {
        lineStart += textLines[li].length + 1;
        li++;
      }
      const text = textLines[li] ?? "";
      const relative = Math.max(0, match.start - lineStart);
      const matchEndInLine = Math.min(text.length, relative + (match.end - match.start));
      lines.push({
        line: li + 1,
        column: relative + 1,
        length: Math.max(1, matchEndInLine - relative),
        text: text.length > 240 ? `${text.slice(0, 240)} …` : text,
        matchStart: relative,
        matchEnd: matchEndInLine,
      });
    }
    total += matches.length;
    result.push({ id: file.id, name: file.name, path: file.path, lines });
  }
  return { query, files: result, total };
}

export function replaceInText(
  text: string,
  query: string,
  replacement: string,
  options: SearchOptions
): { text: string; count: number } {
  const matches = findMatches(text, query, options.caseSensitive, options.wholeWord);
  if (matches.length === 0) return { text, count: 0 };
  let out = "";
  let last = 0;
  for (const m of matches) {
    out += text.slice(last, m.start) + replacement;
    last = m.end;
  }
  out += text.slice(last);
  return { text: out, count: matches.length };
}
