import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWorkspace } from "./context";
import type { MenuItem } from "./ContextMenu";

const MENUS: Array<{ label: string; items: Array<string | null> }> = [
  {
    label: "Datei",
    items: [
      "file.new",
      "file.newFolder",
      null,
      "file.save",
      "file.saveAll",
      null,
      "file.export",
      "file.import",
      null,
      "file.reset",
    ],
  },
  {
    label: "Bearbeiten",
    items: ["edit.undo", "edit.redo", null, "edit.find", "edit.findInFiles", null, "edit.comment", "edit.wordWrap"],
  },
  {
    label: "Anzeigen",
    items: [
      "view.sidebar",
      "view.explorer",
      "view.search",
      "view.ai",
      null,
      "view.panel",
      "view.preview",
      null,
      "view.palette",
      "view.quickOpen",
      "view.fontUp",
      "view.fontDown",
      null,
      "view.theme",
    ],
  },
  {
    label: "Gehe zu",
    items: ["goto.line", "goto.file", "goto.fileInFiles"],
  },
  {
    label: "KI",
    items: ["ai.open", null, "ai.explain", "ai.fix", "ai.improve", "ai.document", "ai.test", null, "ai.generate"],
  },
  {
    label: "Hilfe",
    items: ["help.shortcuts", "help.about"],
  },
];

export function MenuBar() {
  const { commands, state, openPalette } = useWorkspace();
  const [open, setOpen] = useState<number | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const commandMap = useMemo(() => new Map(commands.map(c => [c.id, c])), [commands]);

  useEffect(() => {
    if (open === null) return;
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="cf-menubar" ref={barRef}>
      <div className="cf-menubar-left">
        <div className="cf-wordmark" aria-label="CodeForge">
          <span className="cf-wordmark-glyph">{"</>"}</span>
          <span className="cf-wordmark-text">CodeForge</span>
        </div>
        {MENUS.map((menu, index) => (
          <div key={menu.label} className="cf-menu-root">
            <button
              type="button"
              className={`cf-menu-button${open === index ? " is-open" : ""}`}
              onClick={() => setOpen(open === index ? null : index)}
              onMouseEnter={() => open !== null && setOpen(index)}
            >
              {menu.label}
            </button>
            {open === index && (
              <div className="cf-dropdown" role="menu">
                {menu.items.map((id, itemIndex) => {
                  if (id === null) return <div key={`sep-${itemIndex}`} className="cf-menu-separator" />;
                  const cmd = commandMap.get(id);
                  if (!cmd) return null;
                  const Icon = cmd.icon;
                  return (
                    <MenuRow
                      key={id}
                      item={{
                        label: cmd.title,
                        shortcut: cmd.keybinding,
                        icon: Icon,
                        onSelect: () => {
                          setOpen(null);
                          cmd.run();
                        },
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        className="cf-command-center"
        onClick={() => openPalette("commands")}
        title="Befehlspalette öffnen (Strg+Shift+P)"
      >
        <Search size={13} />
        <span className="cf-command-center-project">{state.projectName}</span>
        <span className="cf-command-center-hint">Befehle, Dateien, Symbole suchen …</span>
      </button>

      <div className="cf-menubar-right">
        <span title="Alles wird lokal in deinem Browser gespeichert">v1.0 · lokal gespeichert</span>
      </div>
    </div>
  );
}

function MenuRow({ item }: { item: MenuItem }) {
  return (
    <button
      type="button"
      role="menuitem"
      className={`cf-menu-item${item.danger ? " cf-menu-item-danger" : ""}`}
      onClick={item.onSelect}
    >
      <span className="cf-menu-icon">{item.icon ? <item.icon size={15} /> : null}</span>
      <span className="cf-menu-label">{item.label}</span>
      {item.shortcut && <span className="cf-menu-shortcut">{item.shortcut}</span>}
    </button>
  );
}
