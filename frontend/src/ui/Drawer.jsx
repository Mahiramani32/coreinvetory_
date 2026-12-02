import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "./Icons";

// Side panel for add/edit forms. Mount it only while open (`{open && <Drawer .../>}`).
// Esc closes it, Tab stays inside it, and focus returns to the button that opened it.
export default function Drawer({ title, onClose, children, footer }) {
  const ref = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    const focusable = () =>
      [...ref.current.querySelectorAll('input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])')].filter(
        (el) => !el.disabled
      );

    // Skip the close button so typing can start straight away.
    const first = ref.current.querySelector(".drawer-body input, .drawer-body select, .drawer-body textarea");
    (first || focusable()[0])?.focus();

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
      if (e.key === "Tab") {
        const items = focusable();
        if (!items.length) return;
        const a = items[0];
        const z = items[items.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="drawer-head">
          <h2 className="drawer-title">{title}</h2>
          <button className="icon-btn" aria-label="Close panel" onClick={onClose}>
            <IconClose />
          </button>
        </div>
        {children}
        {footer && <div className="drawer-foot">{footer}</div>}
      </aside>
    </>,
    document.body
  );
}
