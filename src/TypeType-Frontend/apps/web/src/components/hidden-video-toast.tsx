import { Undo2 } from "lucide-react";
import { useEffect } from "react";
import { useHideVideo } from "../hooks/use-hide-video";
import { m } from "../paraglide/messages.js";
import { useHiddenVideoStore } from "../stores/hidden-video-store";

const UNDO_MS = 8_000;

export function HiddenVideoToast() {
  const last = useHiddenVideoStore((state) => state.last);
  const failed = useHiddenVideoStore((state) => state.failed);
  const clear = useHiddenVideoStore((state) => state.clear);
  const { undo } = useHideVideo();

  useEffect(() => {
    if (!last && !failed) return;
    const timer = window.setTimeout(clear, UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [last, failed, clear]);

  if (!last && !failed) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[9999] flex justify-center px-3">
      <div
        role="status"
        className="pointer-events-auto flex items-center gap-3 rounded-md border border-border-strong bg-surface-strong/95 py-2 pr-2 pl-4 text-xs text-fg shadow-lg backdrop-blur [animation:toast-fade-in_0.2s_ease-out]"
      >
        <span>
          {!last
            ? m.ui_hide_video_failed()
            : last.place === "continue"
              ? m.ui_hidden_from_continue()
              : m.ui_hidden_from_subscriptions()}
        </span>
        {last && (
          <button
            type="button"
            onClick={() => void undo(last)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-accent transition-colors hover:bg-surface"
          >
            <Undo2 className="size-3.5" aria-hidden="true" />
            {m.ui_danmaku_airdrop_undo()}
          </button>
        )}
      </div>
    </div>
  );
}
