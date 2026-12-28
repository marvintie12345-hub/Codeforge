import { FolderNode, createFile, createFolder } from "./types";

const INDEX_HTML = `<!doctype html>
<html lang="de">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Focus Board – Aufgaben leicht gemacht</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <header class="hero">
      <span class="badge">CodeForge Demo-Projekt</span>
      <h1>Focus <span class="accent">Board</span></h1>
      <p>Deine Aufgaben. Klar, sortiert und immer im Blick.</p>
    </header>

    <main class="board">
      <form id="todo-form" class="todo-form">
        <input
          id="todo-input"
          type="text"
          placeholder="Was steht als Nächstes an?"
          autocomplete="off"
        />
        <button type="submit">Hinzufügen</button>
      </form>

      <ul id="todo-list" class="todo-list"></ul>
      <p id="empty-state" class="empty">Noch keine Aufgaben – leg los!</p>

      <footer class="stats">
        <span><strong id="open-count">0</strong> offen</span>
        <span><strong id="done-count">0</strong> erledigt</span>
        <button id="clear-done" class="link" type="button">Erledigte entfernen</button>
      </footer>
    </main>

    <script src="script.js"></script>
  </body>
</html>
`;

const STYLES_CSS = `:root {
  --bg: #0f1222;
  --card: #181c33;
  --accent: #ffb547;
  --accent-2: #7c6cff;
  --text: #eef0ff;
  --muted: #9aa0c3;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  min-height: 100vh;
  font-family: "Inter", system-ui, sans-serif;
  background:
    radial-gradient(1200px 600px at 80% -10%, rgba(124, 108, 255, 0.35), transparent),
    radial-gradient(900px 500px at -10% 110%, rgba(255, 181, 71, 0.18), transparent),
    var(--bg);
  color: var(--text);
  display: grid;
  gap: 2rem;
  padding: 3rem 1.25rem;
  justify-items: center;
}

.hero { text-align: center; max-width: 560px; }
.hero h1 { font-size: clamp(2.4rem, 6vw, 3.6rem); margin: 0.75rem 0; letter-spacing: -0.02em; }
.accent { color: var(--accent); }
.badge {
  display: inline-block;
  padding: 0.25rem 0.75rem;
  border-radius: 999px;
  background: rgba(124, 108, 255, 0.2);
  color: #c8c0ff;
  font-size: 0.8rem;
  font-weight: 600;
}
.hero p { color: var(--muted); font-size: 1.1rem; margin: 0; }

.board {
  width: 100%;
  max-width: 560px;
  background: var(--card);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 20px;
  padding: 1.25rem;
  box-shadow: 0 30px 60px rgba(0, 0, 0, 0.35);
}

.todo-form { display: flex; gap: 0.5rem; }
.todo-form input {
  flex: 1;
  padding: 0.8rem 1rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #0f1222;
  color: var(--text);
  font: inherit;
}
.todo-form input:focus { outline: 2px solid var(--accent-2); border-color: transparent; }
.todo-form button {
  border: 0;
  border-radius: 12px;
  padding: 0 1.1rem;
  background: var(--accent);
  color: #1b1300;
  font-weight: 700;
  cursor: pointer;
}

.todo-list { list-style: none; padding: 0; margin: 1rem 0 0; display: grid; gap: 0.5rem; }
.todo-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.7rem 0.85rem;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.03);
  animation: pop 0.18s ease-out;
}
.todo-item input { accent-color: var(--accent-2); width: 18px; height: 18px; }
.todo-item span { flex: 1; }
.todo-item.done span { text-decoration: line-through; color: var(--muted); }
.todo-item .remove { background: none; border: 0; color: var(--muted); cursor: pointer; font-size: 1rem; }

.empty { color: var(--muted); text-align: center; margin: 1.25rem 0; }
.stats {
  display: flex;
  gap: 1rem;
  align-items: center;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  padding-top: 0.9rem;
  margin-top: 1rem;
  color: var(--muted);
  font-size: 0.9rem;
}
.link { margin-left: auto; background: none; border: 0; color: var(--accent-2); cursor: pointer; }

@keyframes pop {
  from { transform: scale(0.97); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
`;

const SCRIPT_JS = `// Focus Board – Logik für die Demo-Aufgabenliste
const STORAGE_KEY = "focus-board-tasks";

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const list = document.getElementById("todo-list");
const emptyState = document.getElementById("empty-state");
const openCount = document.getElementById("open-count");
const doneCount = document.getElementById("done-count");

let tasks = loadTasks();

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [{ id: 1, text: "CodeForge ausprobieren", done: false }];
  } catch (error) {
    console.warn("Speicher nicht verfügbar:", error.message);
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    // Sandboxed Vorschauen dürfen keinen Speicher nutzen
  }
}

function render() {
  list.innerHTML = "";

  for (const task of tasks) {
    const item = document.createElement("li");
    item.className = "todo-item" + (task.done ? " done" : "");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.done;
    checkbox.addEventListener("change", () => toggleTask(task.id));

    const label = document.createElement("span");
    label.textContent = task.text;

    const remove = document.createElement("button");
    remove.className = "remove";
    remove.textContent = "✕";
    remove.title = "Löschen";
    remove.addEventListener("click", () => removeTask(task.id));

    item.append(checkbox, label, remove);
    list.appendChild(item);
  }

  const done = tasks.filter((t) => t.done).length;
  openCount.textContent = String(tasks.length - done);
  doneCount.textContent = String(done);
  emptyState.hidden = tasks.length > 0;
  saveTasks();
}

function addTask(text) {
  const clean = text.trim();
  if (!clean) return;
  tasks.push({ id: Date.now(), text: clean, done: false });
  console.log("Neue Aufgabe:", clean);
}

function toggleTask(id) {
  tasks = tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
}

function removeTask(id) {
  tasks = tasks.filter((task) => task.id !== id);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  addTask(input.value);
  input.value = "";
  input.focus();
  render();
});

document.getElementById("clear-done").addEventListener("click", () => {
  tasks = tasks.filter((task) => !task.done);
  render();
});

render();
console.log("Focus Board gestartet –", tasks.length, "Aufgaben geladen");
`;

const TASKS_JS = `// Hilfsfunktionen für spätere Erweiterungen
export function filterTasks(tasks, filter = "alle") {
  if (filter === "offen") return tasks.filter((t) => !t.done);
  if (filter === "erledigt") return tasks.filter((t) => t.done);
  return tasks;
}

export function formatDate(date = new Date()) {
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(date);
}

export class Task {
  constructor(text) {
    this.id = crypto.randomUUID();
    this.text = text;
    this.done = false;
    this.createdAt = new Date();
  }
}
`;

const README_MD = `# Focus Board

Ein kleines Demo-Projekt, das beim Start in **CodeForge** geladen wird.

## Ausprobieren

1. Klicke auf **script.js** und ändere z. B. die Begrüßung in der Konsole.
2. Die Vorschau rechts aktualisiert sich automatisch – ohne Speichern.
3. Öffne die **Befehlspalette** mit \`Strg+Shift+P\`.
4. Frag den **KI-Assistenten** (Strg+Shift+A): *"Mach die Liste per Drag-and-drop sortierbar."*

## Projektstruktur

- \`index.html\` – Markup der Seite
- \`styles.css\` – Dark-Theme im Glas-Optik-Stil
- \`script.js\` – Aufgabenlogik mit \`localStorage\`
- \`src/tasks.js\` – Hilfsfunktionen (nicht eingebunden)
`;

const PACKAGE_JSON = `{
  "name": "focus-board",
  "version": "1.0.0",
  "private": true,
  "description": "Aufgabenliste im Browser",
  "scripts": {
    "start": "npx serve ."
  }
}
`;

const NOTES_MD = `# Notizen

- [x] Grundgerüst
- [ ] Drag-and-drop für Aufgaben
- [ ] Filter "Offen / Erledigt" einbauen
- [ ] Dunkel/Hell umschalten
`;

export function createSampleProject(): { root: FolderNode; firstFileId: string } {
  const index = createFile("index.html", INDEX_HTML);
  const root = createFolder(
    "focus-board",
    [
      index,
      createFile("styles.css", STYLES_CSS),
      createFile("script.js", SCRIPT_JS),
      createFile("README.md", README_MD),
      createFile("package.json", PACKAGE_JSON),
      createFolder("src", [createFile("tasks.js", TASKS_JS)]),
      createFolder("docs", [createFile("notizen.md", NOTES_MD)]),
    ],
    true
  );
  return { root, firstFileId: index.id };
}
