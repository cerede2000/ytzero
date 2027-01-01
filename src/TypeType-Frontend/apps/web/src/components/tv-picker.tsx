import { Tv, X } from "lucide-react";
import { type MouseEvent, useLayoutEffect, useRef } from "react";
import type { RemoteTv } from "../lib/api-remote";
import { m } from "../paraglide/messages.js";

type Props = {
  tvs: RemoteTv[];
  onChoose: (tv: RemoteTv) => void;
  onClose: () => void;
};

export function TvPicker({ tvs, onChoose, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // The top layer: also over a player that covers the screen.
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-tv]")?.focus();
    return () => {
      document.body.style.overflow = overflow;
      dialog.close();
    };
  }, []);

  function closeFromBackdrop(event: MouseEvent) {
    if (event.target === event.currentTarget) onClose();
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a modal dialog by itself
    <dialog
      ref={dialogRef}
      aria-labelledby="tv-picker-title"
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      onClick={closeFromBackdrop}
      className="m-auto w-96 max-w-[calc(100vw-2rem)] rounded-2xl border border-border-strong bg-surface text-fg shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[80dvh] flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <p id="tv-picker-title" className="font-semibold text-base text-fg">
            {m.tv_choose()}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label={m.admin_users_close()}
            className="rounded-full p-1.5 text-fg-muted transition-colors hover:bg-surface-strong hover:text-fg"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="-mx-2 flex flex-col overflow-y-auto">
          {tvs.map((tv) => (
            <button
              key={tv.deviceId}
              data-tv
              type="button"
              onClick={() => onChoose(tv)}
              className="flex w-full items-center gap-3.5 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-surface-strong focus-visible:bg-surface-strong focus-visible:outline-none"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-strong text-fg">
                <Tv size={20} aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-fg text-sm">{tv.name || m.tv_unnamed()}</span>
                <span className="truncate text-fg-muted text-xs">{tvState(tv)}</span>
              </span>
            </button>
          ))}
          {tvs.length === 0 && <p className="px-2 py-2.5 text-fg-muted text-sm">{m.tv_none()}</p>}
        </div>
        <p className="border-border border-t pt-3 text-fg-soft text-xs leading-relaxed">
          {m.tv_help()}
        </p>
      </div>
    </dialog>
  );
}

function tvState(tv: RemoteTv): string {
  if (tv.screen === "standby") return m.tv_state_closed();
  if (tv.video?.title) return m.tv_state_playing({ title: tv.video.title });
  return m.tv_state_open();
}
