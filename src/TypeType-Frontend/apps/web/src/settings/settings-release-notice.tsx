import { useMobile } from "../hooks/use-mobile";
import { RELEASE_NOTICE } from "../lib/release-notice";
import { m } from "../paraglide/messages.js";
import { useReleaseNoticeStore } from "../stores/release-notice-store";
import { ROW, ToggleSwitch } from "./settings-toggle-switch";

export function SettingsReleaseNotice() {
  const isMobile = useMobile();
  const { starred, setStarred, show } = useReleaseNoticeStore();
  return (
    <div className="mb-3 divide-y divide-border border-border border-y">
      <div className={`${ROW} px-4`}>
        <span className="text-fg text-sm">
          {m.release_notice_reopen({ version: RELEASE_NOTICE })}
        </span>
        <button
          type="button"
          onClick={show}
          className="rounded-lg bg-surface-strong px-3.5 py-1.5 text-fg text-sm transition-colors hover:bg-surface-soft"
        >
          {m.release_notice_see()}
        </button>
      </div>
      {!isMobile && (
        <div className={`${ROW} px-4`}>
          <div className="typetype-adaptive-label flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-fg text-sm">{m.release_notice_star()}</span>
            <span className="text-fg-soft text-xs">{m.release_notice_star_description()}</span>
          </div>
          <ToggleSwitch
            checked={starred}
            onClick={() => setStarred(!starred)}
            ariaLabel={m.release_notice_star()}
          />
        </div>
      )}
    </div>
  );
}
