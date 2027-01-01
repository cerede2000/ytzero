import { X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useSheetDrag } from "../hooks/use-sheet-drag";
import { m } from "../paraglide/messages.js";
import { ShortsCommentsSkeleton } from "./shorts-comments-skeleton";

const ShortsCommentsList = lazy(() =>
  import("./shorts-comments-list").then((module) => ({ default: module.ShortsCommentsList })),
);

const SLIDE_MS = 320;
const BESIDE = "(min-width: 1024px)";

// No address while the list slides: the comments of a Short that is only passing by are never asked for.
type Props = { videoUrl: string | null; open: boolean; onClose: () => void };

// Beside the video on a wide screen, where it stays open from one Short to the next and leaves them the arrow keys;
// a sheet over the lower part of the video on a phone.
export function ShortsCommentsPanel({ videoUrl, open, onClose }: Props) {
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [shownUrl, setShownUrl] = useState<string | null>(null);
  const drag = useSheetDrag(() => panel.current, onClose);

  useEffect(() => {
    if (open) {
      setShownUrl(videoUrl);
      return;
    }
    const timer = setTimeout(() => setShownUrl(null), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [open, videoUrl]);

  useEffect(() => {
    if (!open) return;
    const opener = window.matchMedia(BESIDE).matches ? null : document.activeElement;
    if (opener) closeButton.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  return (
    <>
      <div
        className="shorts-backdrop"
        data-open={open || undefined}
        role="none"
        onClick={onClose}
      />
      <aside
        ref={panel}
        data-shorts-panel=""
        data-open={open || undefined}
        inert={!open}
        aria-label={m.watch_comments()}
        className="shorts-panel"
      >
        <div className="shorts-panel-body">
          <header
            className="relative flex shrink-0 touch-none items-center justify-between px-4 pt-4 pb-3 lg:touch-auto"
            {...drag}
          >
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-1.5 mx-auto h-1 w-9 rounded-full bg-fg/25 lg:hidden"
            />
            <h2 className="font-semibold text-base text-fg">{m.watch_comments()}</h2>
            <button
              ref={closeButton}
              type="button"
              onClick={onClose}
              aria-label={m.admin_users_close()}
              className="-my-1 flex size-9 items-center justify-center rounded-full text-fg transition-colors hover:bg-surface-strong"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </header>
          <div className="min-h-0 flex-1">
            {shownUrl && shownUrl === videoUrl ? (
              <Suspense fallback={<ShortsCommentsSkeleton />}>
                <ShortsCommentsList key={shownUrl} videoUrl={shownUrl} />
              </Suspense>
            ) : (
              open && <ShortsCommentsSkeleton />
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
