import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const isTypingTarget = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  const tag = el?.tagName?.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    Boolean(el?.isContentEditable)
  );
};

/** Chord shortcuts documented in the ? dialog: G then P/T/A/S. */
export function useGoShortcuts() {
  const navigate = useNavigate();

  useEffect(() => {
    let pendingG = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const clearPending = () => {
      pendingG = false;
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;

      const k = e.key.toLowerCase();
      if (pendingG) {
        e.preventDefault();
        if (k === "p") navigate("/projects");
        else if (k === "t") navigate("/templates");
        else if (k === "a") navigate("/audit");
        else if (k === "s") navigate("/settings");
        clearPending();
        return;
      }

      if (k === "g") {
        e.preventDefault();
        pendingG = true;
        timer = setTimeout(clearPending, 800);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearPending();
    };
  }, [navigate]);
}
