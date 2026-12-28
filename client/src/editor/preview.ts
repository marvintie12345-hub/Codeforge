import { FileEntry } from "./tree";

const CONSOLE_BRIDGE = `<script>
(function(){
  function fmt(v){
    if (typeof v === "string") return v;
    if (v instanceof Error) return v.message;
    if (typeof v === "function") return "ƒ " + (v.name || "anonymous") + "()";
    if (v && typeof v === "object") { try { return JSON.stringify(v); } catch (e) { return String(v); } }
    return String(v);
  }
  function send(type, args){ try { parent.postMessage({ source: "codeforge-preview", type: type, args: args, time: Date.now() }, "*"); } catch (e) {} }
  ["log","info","warn","error","debug"].forEach(function(level){
    var original = console[level] ? console[level].bind(console) : function(){};
    console[level] = function(){ var a = Array.prototype.slice.call(arguments); send(level, a.map(fmt)); original.apply(null, arguments); };
  });
  window.addEventListener("error", function(e){
    send("error", [e.message + (e.lineno ? "  (" + e.lineno + ":" + e.colno + ")" : "")]);
  });
  window.addEventListener("unhandledrejection", function(e){
    send("error", ["Unbehandelter Fehler: " + fmt(e.reason && e.reason.message ? e.reason.message : e.reason)]);
  });
  window.addEventListener("load", function(){ send("info", ["Vorschau neu geladen"]); });
})();
</script>`;

export function normalizePath(path: string): string {
  const parts: string[] = [];
  for (const segment of path.replace(/\\/g, "/").split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") parts.pop();
    else parts.push(segment);
  }
  return parts.join("/");
}

export function dirname(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx === -1 ? "" : path.slice(0, idx);
}

export function resolveRelative(fromPath: string, reference: string): string {
  if (/^([a-z]+:|\/\/|#|data:)/i.test(reference)) return reference;
  if (reference.startsWith("/")) return normalizePath(reference);
  const base = dirname(fromPath);
  return normalizePath(base ? `${base}/${reference}` : reference);
}

export function pickDefaultEntry(files: FileEntry[]): string | null {
  const html = files.filter(f => /\.html?$/i.test(f.path));
  if (html.length === 0) return null;
  return (html.find(f => f.path.toLowerCase() === "index.html") ?? html[0]).path;
}

function stripQuery(reference: string): string {
  return reference.split(/[?#]/)[0];
}

export interface PreviewBuildResult {
  html: string;
  missing: string[];
}

export function buildPreview(files: FileEntry[], entryPath: string | null): PreviewBuildResult {
  const byPath = new Map(files.map(f => [f.path, f]));
  let entry = entryPath ? byPath.get(entryPath) : undefined;
  if (!entry || !/\.html?$/i.test(entry.path)) {
    const fallback = pickDefaultEntry(files);
    entry = fallback ? byPath.get(fallback) : undefined;
  }
  if (!entry) {
    return {
      missing: [],
      html: `<!doctype html><html><head><meta charset="utf-8">${CONSOLE_BRIDGE}<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;color:#888;background:#fff;text-align:center}code{background:#f1f1f1;padding:2px 6px;border-radius:4px}</style></head><body><div><h2>Keine HTML-Datei gefunden</h2><p>Lege eine <code>index.html</code> im Projekt an, um die Vorschau zu sehen.</p></div></body></html>`,
    };
  }

  const missing: string[] = [];
  let html = entry.content;

  // Inline local stylesheets
  html = html.replace(/<link\b[^>]*>/gi, tag => {
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href) return tag;
    const isStylesheet = /rel\s*=\s*["']stylesheet["']/i.test(tag) || /\.css$/i.test(stripQuery(href));
    if (!isStylesheet) return tag;
    const target = resolveRelative(entry.path, stripQuery(href));
    const file = byPath.get(target);
    if (!file) {
      if (!/^([a-z]+:|\/\/)/i.test(href)) missing.push(target);
      return tag;
    }
    return `<style data-src="${escapeAttr(target)}">\n${file.content}\n</style>`;
  });

  // Inline local scripts
  html = html.replace(
    /<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
    (tag, _a, src, _b) => {
      if (/^([a-z]+:|\/\/)/i.test(src)) return tag;
      const target = resolveRelative(entry.path, stripQuery(src));
      const file = byPath.get(target);
      if (!file) {
        missing.push(target);
        return tag;
      }
      return `<script data-src="${escapeAttr(target)}">\n${file.content.replace(/<\/script/gi, "<\\/script")}\n</script>`;
    }
  );

  // Inject console bridge as early as possible
  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, m => `${m}\n${CONSOLE_BRIDGE}`);
  } else if (/<html[^>]*>/i.test(html)) {
    html = html.replace(/<html[^>]*>/i, m => `${m}\n<head>${CONSOLE_BRIDGE}</head>`);
  } else {
    html = `${CONSOLE_BRIDGE}\n${html}`;
  }

  return { html, missing };
}

function escapeAttr(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

export interface PreviewMessage {
  type: "log" | "info" | "warn" | "error" | "debug";
  args: string[];
  time: number;
}
