import { useEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  width?: number;
  icon?: ReactNode;
}

export function Modal({ title, children, footer, onClose, width = 420, icon }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="cf-modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div
        className="cf-modal"
        style={{ width }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
      >
        <div className="cf-modal-title">
          {icon}
          <span>{title}</span>
        </div>
        <div className="cf-modal-body">{children}</div>
        {footer && <div className="cf-modal-footer">{footer}</div>}
      </div>
    </div>
  );
}
