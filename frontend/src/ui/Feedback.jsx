import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "./Icons";

// Gives every page two helpers:
//   toast.ok("Saved") / toast.error("Failed")   small message that fades after a few seconds
//   await confirm({ title, body, confirmLabel, danger })  returns true or false
// This replaces the browser's alert() and window.confirm().
const FeedbackContext = createContext(null);

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error("useFeedback must be used inside <FeedbackProvider>");
  return ctx;
}

let nextId = 1;

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (kind, text) => {
      const id = nextId++;
      setToasts((list) => [...list.slice(-3), { id, kind, text }]);
      setTimeout(() => dismiss(id), kind === "out" ? 6000 : 3500);
    },
    [dismiss]
  );

  const toast = useMemo(
    () => ({
      ok: (text) => push("ok", text),
      error: (text) => push("out", text),
      info: (text) => push("info", text),
    }),
    [push]
  );

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        setDialog({ ...options, resolve });
      }),
    []
  );

  const answer = (value) => {
    dialog?.resolve(value);
    setDialog(null);
  };

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="toasts" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.kind}`} role={t.kind === "out" ? "alert" : "status"}>
              <div className="toast-text">{t.text}</div>
              <button className="icon-btn" aria-label="Dismiss message" onClick={() => dismiss(t.id)}>
                <IconClose size={16} />
              </button>
            </div>
          ))}
        </div>,
        document.body
      )}
      {dialog && <ConfirmDialog dialog={dialog} onAnswer={answer} />}
    </FeedbackContext.Provider>
  );
}

function ConfirmDialog({ dialog, onAnswer }) {
  const ref = useRef(null);
  const { title, body, confirmLabel = "Confirm", cancelLabel = "Cancel", danger = false } = dialog;

  useEffect(() => {
    const previous = document.activeElement;
    const buttons = ref.current.querySelectorAll("button");
    // Focus the safe choice first so Enter never deletes by accident.
    (danger ? buttons[0] : buttons[buttons.length - 1])?.focus();

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onAnswer(false);
      }
      if (e.key === "Tab") {
        const items = [...ref.current.querySelectorAll("button")];
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <>
      <div className="scrim" style={{ zIndex: 50 }} onClick={() => onAnswer(false)} />
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" ref={ref}>
        <h2 className="modal-title" id="confirm-title">
          {title}
        </h2>
        {body && <p className="modal-body">{body}</p>}
        <div className="modal-foot">
          <button className="btn" onClick={() => onAnswer(false)}>
            {cancelLabel}
          </button>
          <button className={`btn ${danger ? "btn-danger-solid" : "btn-primary"}`} onClick={() => onAnswer(true)}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </>,
    document.body
  );
}
