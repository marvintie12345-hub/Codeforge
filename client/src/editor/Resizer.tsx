import { useCallback, useEffect, useRef } from "react";

interface ResizerProps {
  orientation: "vertical" | "horizontal";
  onDelta: (delta: number) => void;
  className?: string;
}

/** VS-Code style 1px splitter that is easy to grab (4px hit area). */
export function Resizer({ orientation, onDelta, className }: ResizerProps) {
  const dragging = useRef(false);
  const last = useRef(0);

  const onMove = useCallback(
    (event: MouseEvent) => {
      if (!dragging.current) return;
      const pos = orientation === "vertical" ? event.clientX : event.clientY;
      const delta = pos - last.current;
      last.current = pos;
      onDelta(delta);
    },
    [orientation, onDelta]
  );

  const onUp = useCallback(() => {
    if (!dragging.current) return;
    dragging.current = false;
    document.body.classList.remove(orientation === "vertical" ? "cf-resizing-x" : "cf-resizing-y");
  }, [orientation]);

  useEffect(() => {
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [onMove, onUp]);

  return (
    <div
      className={`cf-resizer cf-resizer-${orientation}${className ? ` ${className}` : ""}`}
      role="separator"
      aria-orientation={orientation}
      onMouseDown={event => {
        event.preventDefault();
        dragging.current = true;
        last.current = orientation === "vertical" ? event.clientX : event.clientY;
        document.body.classList.add(orientation === "vertical" ? "cf-resizing-x" : "cf-resizing-y");
      }}
    />
  );
}
