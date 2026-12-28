export interface LanguageTemplate {
  id: string;
  name: string;
  extension: string;
  category: string;
  description: string;
  starter: string;
  installUrl?: string;
}

export const LANGUAGE_BRANDS: Record<string, { glyph: string; color: string }> = {
  python: { glyph: "Py", color: "#3776ab" }, javascript: { glyph: "JS", color: "#f0db4f" },
  typescript: { glyph: "TS", color: "#3178c6" }, html: { glyph: "5", color: "#e34f26" },
  css: { glyph: "3", color: "#1572b6" }, java: { glyph: "☕", color: "#ed8b00" },
  c: { glyph: "C", color: "#555555" }, cpp: { glyph: "C++", color: "#00599c" },
  csharp: { glyph: "C#", color: "#68217a" }, go: { glyph: "Go", color: "#00add8" },
  rust: { glyph: "Rs", color: "#ce422b" }, php: { glyph: "PHP", color: "#777bb4" },
  ruby: { glyph: "◆", color: "#cc342d" }, sql: { glyph: "DB", color: "#e38c00" },
  bash: { glyph: "$", color: "#4eaa25" }, markdown: { glyph: "M↓", color: "#519aba" },
};

export const LANGUAGE_TEMPLATES: LanguageTemplate[] = [
  { id: "python", name: "Python", extension: "py", category: "Allgemein", description: "Skript und Automatisierung", starter: '# Hallo aus CodeForge\nprint("Hallo, Welt!")\n', installUrl: "https://www.python.org/downloads/" },
  { id: "javascript", name: "JavaScript", extension: "js", category: "Web", description: "Interaktive Web-Anwendungen", starter: '// Hallo aus CodeForge\nconsole.log("Hallo, Welt!");\n' },
  { id: "typescript", name: "TypeScript", extension: "ts", category: "Web", description: "JavaScript mit statischen Typen", starter: 'const begruessung: string = "Hallo, Welt!";\nconsole.log(begruessung);\n' },
  { id: "html", name: "HTML", extension: "html", category: "Web", description: "Struktur für Webseiten", starter: '<!doctype html>\n<html lang="de">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Meine Seite</title></head>\n<body>\n  <h1>Hallo, Welt!</h1>\n</body>\n</html>\n' },
  { id: "css", name: "CSS", extension: "css", category: "Web", description: "Stile für Webseiten", starter: '/* Deine Stile */\nbody { font-family: sans-serif; }\n' },
  { id: "java", name: "Java", extension: "java", category: "Allgemein", description: "Klassenbasierte Anwendungen", starter: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hallo, Welt!");\n  }\n}\n', installUrl: "https://www.oracle.com/java/technologies/downloads/" },
  { id: "c", name: "C", extension: "c", category: "Systeme", description: "Kompakte Systemprogrammierung", starter: '#include <stdio.h>\n\nint main(void) {\n  printf("Hallo, Welt!\\n");\n  return 0;\n}\n', installUrl: "https://gcc.gnu.org/" },
  { id: "cpp", name: "C++", extension: "cpp", category: "Systeme", description: "Leistungsstarke System- und Anwendungsentwicklung", starter: '#include <iostream>\n\nint main() {\n  std::cout << "Hallo, Welt!\\n";\n  return 0;\n}\n', installUrl: "https://gcc.gnu.org/" },
  { id: "csharp", name: "C#", extension: "cs", category: "Allgemein", description: ".NET-Anwendungen", starter: 'using System;\n\nConsole.WriteLine("Hallo, Welt!");\n', installUrl: "https://dotnet.microsoft.com/download" },
  { id: "go", name: "Go", extension: "go", category: "Systeme", description: "Kompilierte Netzwerkdienste", starter: 'package main\n\nimport "fmt"\n\nfunc main() {\n  fmt.Println("Hallo, Welt!")\n}\n', installUrl: "https://go.dev/dl/" },
  { id: "rust", name: "Rust", extension: "rs", category: "Systeme", description: "Sichere Systemprogrammierung", starter: 'fn main() {\n    println!("Hallo, Welt!");\n}\n', installUrl: "https://www.rust-lang.org/tools/install" },
  { id: "php", name: "PHP", extension: "php", category: "Web", description: "Serverseitige Webentwicklung", starter: '<?php\necho "Hallo, Welt!";\n', installUrl: "https://www.php.net/downloads.php" },
  { id: "ruby", name: "Ruby", extension: "rb", category: "Allgemein", description: "Ausdrucksstarke Skriptsprache", starter: 'puts "Hallo, Welt!"\n', installUrl: "https://www.ruby-lang.org/de/downloads/" },
  { id: "sql", name: "SQL", extension: "sql", category: "Daten", description: "Abfragen und Datenbankschemas", starter: '-- Beispielabfrage\nSELECT "Hallo, Welt!" AS begruessung;\n' },
  { id: "bash", name: "Bash", extension: "sh", category: "Systeme", description: "Shell-Skripte", starter: '#!/usr/bin/env bash\necho "Hallo, Welt!"\n' },
  { id: "markdown", name: "Markdown", extension: "md", category: "Dokumentation", description: "Formatierte Projektdokumentation", starter: '# Mein Projekt\n\nSchreibe hier deine Notizen.\n' },
];

export interface WritableDirectory {
  name: string;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<WritableDirectory>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<WritableFile>;
  entries(): AsyncIterableIterator<[string, WritableDirectory | WritableFile]>;
  queryPermission?(descriptor: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission?(descriptor: { mode: "readwrite" }): Promise<PermissionState>;
}

export interface WritableFile {
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
}

export async function readDirectoryTree(directory: WritableDirectory, makeId: () => string, depth = 0): Promise<any[]> {
  if (depth > 12) return [];
  const nodes: any[] = [];
  for await (const [name, handle] of directory.entries()) {
    if (name === "node_modules" || name === ".git" || name === "dist" || name === ".next") continue;
    if ("getDirectoryHandle" in handle) {
      nodes.push({ id: makeId(), kind: "folder", name, expanded: true, children: await readDirectoryTree(handle, makeId, depth + 1) });
    } else if (/\.(html?|css|[cm]?js|tsx?|jsx|json|md|py|sh|ya?ml|xml|svg|java|c|h|cc|cpp|hpp|cs|go|rs|php|rb|sql|txt)$/i.test(name)) {
      try {
        const file = await handle.getFile();
        if (file.size <= 2 * 1024 * 1024) nodes.push({ id: makeId(), kind: "file", name, content: await file.text() });
      } catch { /* Ignore unreadable files; remaining project files are still useful. */ }
    }
  }
  return nodes.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, "de") : a.kind === "folder" ? -1 : 1));
}

export async function writeProjectToDirectory(root: { name: string; children: any[] }, directory: WritableDirectory): Promise<number> {
  let written = 0;
  const writeNodes = async (nodes: any[], target: WritableDirectory): Promise<void> => {
    for (const node of nodes) {
      if (node.kind === "folder") {
        const childDirectory = await target.getDirectoryHandle(node.name, { create: true });
        await writeNodes(node.children, childDirectory);
      } else {
        const fileHandle = await target.getFileHandle(node.name, { create: true });
        const writer = await fileHandle.createWritable();
        await writer.write(node.content);
        await writer.close();
        written++;
      }
    }
  };
  await writeNodes(root.children, directory);
  return written;
}
