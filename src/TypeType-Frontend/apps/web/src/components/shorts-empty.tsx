import { Link } from "@tanstack/react-router";
import { m } from "../paraglide/messages.js";
import { ReactionGif } from "./reaction-gif";

export function ShortsEmpty({ onRetry }: { onRetry?: () => void }) {
  return (
    <section className="shorts-viewport">
      <div className="shorts-stage">
        <div className="shorts-slide-content">
          <div className="shorts-frame shorts-frame-empty">
            <div className="flex h-full flex-col justify-end p-6">
              <ReactionGif kind="loading" size={96} className="mb-auto size-24 self-center pt-16" />
              <h1 className="font-bold text-2xl text-fg leading-tight">{m.nav_shorts()}</h1>
              <p className="mt-3 text-fg-muted text-sm leading-6">
                {onRetry ? m.ui_shorts_not_loaded() : m.ui_no_shorts_available_right_now()}
              </p>
              <div className="mt-6 flex flex-col gap-2">
                {onRetry ? (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="h-11 rounded-full bg-fg px-5 font-semibold text-app text-sm transition-opacity hover:opacity-90"
                  >
                    {m.ui_retry()}
                  </button>
                ) : (
                  <>
                    <Link
                      to="/subscriptions/channels"
                      className="flex h-11 items-center justify-center rounded-full bg-fg px-5 font-semibold text-app text-sm transition-opacity hover:opacity-90"
                    >
                      {m.groups_preview_open_subscriptions()}
                    </Link>
                    <Link
                      to="/import"
                      className="flex h-11 items-center justify-center rounded-full bg-surface-strong px-5 font-semibold text-fg text-sm transition-colors hover:bg-surface-soft"
                    >
                      {m.ui_import_from_youtube()}
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
