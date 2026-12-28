import { Bot, Files, Moon, Search, Settings, Sun } from "lucide-react";
import { useWorkspace } from "./context";
import type { SidebarView } from "./types";

const VIEWS: Array<{ id: SidebarView; label: string; icon: typeof Files }> = [
  { id: "explorer", label: "Explorer (Strg+Shift+E)", icon: Files },
  { id: "search", label: "Suchen (Strg+Shift+F)", icon: Search },
  { id: "ai", label: "KI-Assistent (Strg+Shift+A)", icon: Bot },
];

export function ActivityBar() {
  const { state, dispatch, openPalette } = useWorkspace();
  const dark = state.theme === "dark";

  return (
    <div className="cf-activitybar">
      <div className="cf-activitybar-top">
        {VIEWS.map(view => {
          const active = state.sidebarVisible && state.sidebarView === view.id;
          const Icon = view.icon;
          return (
            <button
              key={view.id}
              type="button"
              title={view.label}
              aria-label={view.label}
              className={`cf-activity-item${active ? " is-active" : ""}`}
              onClick={() => dispatch({ type: "set-sidebar-view", view: view.id })}
            >
              <Icon size={24} strokeWidth={1.5} />
              {active && <span className="cf-activity-indicator" />}
            </button>
          );
        })}
      </div>
      <div className="cf-activitybar-bottom">
        <button
          type="button"
          title={dark ? "Zu hellem Design wechseln" : "Zu dunklem Design wechseln"}
          aria-label="Design wechseln"
          className="cf-activity-item"
          onClick={() => dispatch({ type: "toggle-theme" })}
        >
          {dark ? <Sun size={22} strokeWidth={1.5} /> : <Moon size={22} strokeWidth={1.5} />}
        </button>
        <button
          type="button"
          title="Alle Befehle (Strg+Shift+P)"
          aria-label="Alle Befehle"
          className="cf-activity-item"
          onClick={() => openPalette("commands")}
        >
          <Settings size={22} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
