import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";

export interface MenuItem {
  label: string;
  shortcut?: string;
  icon?: ComponentType<{ className?: string; size?: number }>;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  onSelect: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({
      x: Math.min(x, window.innerWidth - rect.width - 6),
      y: Math.min(y, window.innerHeight - rect.height - 6),
    });
  }, [x, y]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="cf-contextmenu"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={e => e.preventDefault()}
      role="menu"
    >
      {items.map((item, index) => (
        <div key={index}>
          {item.separatorBefore && <div className="cf-menu-separator" />}
          <button
            type="button"
            role="menuitem"
            className={`cf-menu-item${item.danger ? " cf-menu-item-danger" : ""}`}
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
          >
            <span className="cf-menu-icon">{item.icon ? <item.icon size={15} /> : null}</span>
            <span className="cf-menu-label">{item.label}</span>
            {item.shortcut && <span className="cf-menu-shortcut">{item.shortcut}</span>}
          </button>
        </div>
      ))}
    </div>
  );
}
