import { useEffect } from "react";
import { createPortal } from "react-dom";
import { overlayLayer } from "../lib/overlay-layers";
import { m } from "../paraglide/messages.js";

type Props = {
  title: string;
  description?: string;
  confirmLabel?: string;
  tone?: "danger" | "accent";
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmModal({
  title,
  description,
  confirmLabel = m.ui_delete(),
  tone = "danger",
  onConfirm,
  onCancel,
}: Props) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onCancel]);

  return createPortal(
    <>
      <div
        role="none"
        className={`fixed inset-0 ${overlayLayer.confirm} bg-black/60 backdrop-blur-sm`}
        onClick={onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className={`fixed ${overlayLayer.confirm} left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-80 bg-surface border border-border-strong rounded-xl shadow-2xl p-5 flex flex-col gap-4`}
      >
        <div className="flex flex-col gap-1">
          <p id="confirm-title" className="text-sm font-semibold text-fg">
            {title}
          </p>
          {description && <p className="text-xs text-fg-muted">{description}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 text-sm text-fg-muted hover:text-fg bg-surface-strong hover:bg-surface-soft rounded-lg transition-colors"
          >
            {m.portability_cancel()}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-3.5 py-1.5 text-sm text-white rounded-lg transition-colors ${
              tone === "accent"
                ? "bg-accent hover:bg-accent-strong"
                : "bg-danger hover:bg-danger-strong"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
