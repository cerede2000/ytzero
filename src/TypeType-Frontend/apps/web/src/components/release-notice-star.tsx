import { Star } from "lucide-react";
import { RELEASE_NOTICE } from "../lib/release-notice";
import { NOTICE_STAR_ID } from "../lib/release-notice-motion";
import { m } from "../paraglide/messages.js";
import { useReleaseNoticeStore } from "../stores/release-notice-store";

export function ReleaseNoticeStar() {
  const starred = useReleaseNoticeStore((state) => state.starred);
  const show = useReleaseNoticeStore((state) => state.show);
  if (!starred) return null;
  const label = m.release_notice_reopen({ version: RELEASE_NOTICE });
  return (
    <button
      id={NOTICE_STAR_ID}
      type="button"
      onClick={show}
      aria-haspopup="dialog"
      aria-label={label}
      title={label}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-strong hover:text-fg focus-visible:outline-2 focus-visible:outline-fg"
    >
      <Star className="size-5" aria-hidden="true" />
    </button>
  );
}
