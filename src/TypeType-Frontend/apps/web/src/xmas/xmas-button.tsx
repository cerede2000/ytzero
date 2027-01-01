import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { isXmasSeason } from "../lib/xmas-season";
import { m } from "../paraglide/messages.js";

const XmasExperience = lazy(() =>
  import("./xmas-experience").then((module) => ({ default: module.XmasExperience })),
);

const COARSE_POINTER_QUERY = "(pointer: coarse)";

export function XmasButton() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (wasOpen.current && !open) buttonRef.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  if (!isXmasSeason() || window.matchMedia(COARSE_POINTER_QUERY).matches) return null;
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        disabled={open}
        aria-label={m.xmas_button_title()}
        title={m.xmas_button_title()}
        className="group inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-surface-strong hover:text-fg focus-visible:outline-2 focus-visible:outline-fg disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className="block size-5 shrink-0 bg-[url('/xmas/button.png')] bg-size-[40px_20px] bg-position-[0_0] bg-no-repeat group-hover:bg-position-[-20px_0] group-focus-visible:bg-position-[-20px_0]"
          style={{ imageRendering: "pixelated" }}
        />
        <span>{m.xmas_button()}</span>
      </button>
      {open && (
        <Suspense fallback={null}>
          <XmasExperience onClose={close} />
        </Suspense>
      )}
    </>
  );
}
