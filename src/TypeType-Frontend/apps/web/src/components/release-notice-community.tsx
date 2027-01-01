import { Star } from "lucide-react";
import { type SimpleIcon, siDiscord, siKofi, siLiberapay } from "simple-icons";
import { useMobile } from "../hooks/use-mobile";
import { DISCORD_INVITE_URL } from "../lib/discord";
import { RELEASE_NOTES_URL } from "../lib/release-notice";
import { KOFI_URL, LIBERAPAY_URL } from "../lib/support-links";
import { m } from "../paraglide/messages.js";
import { useReleaseNoticeStore } from "../stores/release-notice-store";
import { NoticeIcon } from "./release-notice-icon";
import { ToggleSwitch } from "./toggle-switch";

const DISCORD = `#${siDiscord.hex}`;
const LINK =
  "inline-flex items-center gap-1.5 whitespace-nowrap underline underline-offset-4 transition-colors hover:text-fg";

export function ReleaseNoticeDiscord() {
  return (
    <section
      className="flex shrink-0 items-center gap-4 border-border border-t px-5 py-3 max-sm:gap-2.5 max-sm:px-3.5"
      style={{ backgroundColor: `color-mix(in srgb, ${DISCORD} 13%, transparent)` }}
    >
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-sm">{m.release_notice_discord_lead()}</p>
        <p className="text-fg-muted text-xs">{m.release_notice_discord()}</p>
      </div>
      <a
        href={DISCORD_INVITE_URL}
        target="_blank"
        rel="noreferrer"
        aria-label={m.release_notice_new_tab({ name: m.release_notice_discord_action() })}
        className="flex shrink-0 items-center gap-2 rounded-lg px-4 py-2.5 font-semibold text-sm text-white transition-[filter] hover:brightness-110 max-sm:px-3"
        style={{ backgroundColor: DISCORD }}
      >
        <NoticeIcon icon={{ ...siDiscord, hex: "ffffff" }} />
        {m.release_notice_discord_action()}
      </a>
    </section>
  );
}

export function ReleaseNoticeFooter({ onClose }: { onClose: () => void }) {
  return (
    <footer className="flex shrink-0 items-center gap-4 border-border border-t px-5 py-2.5 text-fg-muted text-[0.8125rem] max-sm:flex-wrap max-sm:justify-center max-sm:gap-y-2.5 max-sm:px-3.5">
      <NoticeLink name="Ko-fi" href={KOFI_URL} icon={siKofi} />
      <NoticeLink name="Liberapay" href={LIBERAPAY_URL} icon={siLiberapay} />
      <NoticeLink name={m.release_notice_notes()} href={RELEASE_NOTES_URL} />
      <KeepStar />
      <button
        type="button"
        onClick={onClose}
        className="ml-auto rounded-lg bg-accent px-6 py-2.5 font-semibold text-on-accent text-sm transition-colors hover:bg-accent-strong max-sm:order-first max-sm:basis-full"
      >
        {m.release_notice_confirm()}
      </button>
    </footer>
  );
}

function NoticeLink({ name, href, icon }: { name: string; href: string; icon?: SimpleIcon }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={m.release_notice_new_tab({ name })}
      className={LINK}
    >
      {icon && <NoticeIcon icon={icon} />}
      {name}
    </a>
  );
}

/** The top bar of a phone has no room for the star, so there is nothing to keep there. */
function KeepStar() {
  const starred = useReleaseNoticeStore((state) => state.starred);
  const setStarred = useReleaseNoticeStore((state) => state.setStarred);
  if (useMobile()) return null;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <Star className="size-4" aria-hidden="true" />
      {m.release_notice_keep()}
      <ToggleSwitch
        checked={starred}
        onClick={() => setStarred(!starred)}
        ariaLabel={m.release_notice_star()}
      />
    </span>
  );
}
