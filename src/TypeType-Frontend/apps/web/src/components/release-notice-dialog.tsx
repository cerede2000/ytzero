import { X } from "lucide-react";
import { type MouseEvent, useCallback, useLayoutEffect, useRef, useState } from "react";
import { RELEASE_NOTICE } from "../lib/release-notice";
import { playClosing, playOpening } from "../lib/release-notice-motion";
import { releaseNews } from "../lib/release-notice-news";
import { m } from "../paraglide/messages.js";
import { useReleaseNoticeStore } from "../stores/release-notice-store";
import { ReleaseNoticeDiscord, ReleaseNoticeFooter } from "./release-notice-community";
import { ReleaseNoticeFilm } from "./release-notice-film";
import { ReleaseNoticePoints } from "./release-notice-points";
import { ReleaseNoticeTabs } from "./release-notice-tabs";

const TITLE_ID = "release-notice-title";
const APP_PANEL_ID = "release-notice-app";
const SUBJECT_PANEL_ID = "release-notice-subject";

export function ReleaseNoticeDialog() {
  const [news] = useState(releaseNews);
  const [appIndex, setAppIndex] = useState(0);
  const [subjectIndex, setSubjectIndex] = useState(0);
  const { dialogRef, close, closed } = useNoticeDialog();
  const app = news[appIndex] ?? news[0];
  const subject = app.subjects[subjectIndex] ?? app.subjects[0];

  function closeFromBackdrop(event: MouseEvent) {
    if (event.target === event.currentTarget) close();
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a modal dialog by itself
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      aria-labelledby={TITLE_ID}
      onClose={closed}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={closeFromBackdrop}
      className="release-notice"
    >
      <div className="flex max-h-[inherit] flex-col">
        <header className="flex shrink-0 items-center justify-between pt-3 pr-3 pb-1 pl-5 max-sm:pl-3.5">
          <h2 id={TITLE_ID} className="font-semibold text-lg">
            {m.release_notice_title({ version: RELEASE_NOTICE })}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label={m.admin_users_close()}
            className="rounded-lg p-2 text-fg-muted transition-colors hover:bg-surface-strong hover:text-fg"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        <ReleaseNoticeTabs
          label={m.release_notice_apps()}
          tabs={news.map(({ id, icon, name }) => ({ id, icon, label: name }))}
          selected={appIndex}
          panelId={APP_PANEL_ID}
          onSelect={(index) => {
            setAppIndex(index);
            setSubjectIndex(0);
          }}
        />
        <div
          id={APP_PANEL_ID}
          role="tabpanel"
          aria-labelledby={`${APP_PANEL_ID}-${app.id}`}
          className="flex min-h-0 flex-col overflow-y-auto overscroll-contain"
        >
          <ReleaseNoticeFilm src={subject.media} />
          <div className="shrink-0 border-border border-b">
            <ReleaseNoticeTabs
              key={app.id}
              label={m.release_notice_subjects()}
              tabs={app.subjects.map(({ id, icon, name }) => ({ id, icon, label: name }))}
              selected={subjectIndex}
              panelId={SUBJECT_PANEL_ID}
              onSelect={setSubjectIndex}
            />
          </div>
          <div
            id={SUBJECT_PANEL_ID}
            role="tabpanel"
            aria-labelledby={`${SUBJECT_PANEL_ID}-${subject.id}`}
            className="shrink-0"
          >
            <ReleaseNoticePoints news={news} shown={subject} />
          </div>
        </div>
        <ReleaseNoticeDiscord />
        <ReleaseNoticeFooter onClose={close} />
      </div>
    </dialog>
  );
}

function useNoticeDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    // Not on a button: the notice may open while the viewer types.
    dialog.focus();
    playOpening(dialog);
    return () => {
      document.body.style.overflow = overflow;
      dialog.close();
    };
  }, []);

  const close = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || closing.current) return;
    closing.current = true;
    void playClosing(dialog).finally(useReleaseNoticeStore.getState().close);
  }, []);

  // A second Escape closes a dialog without asking.
  const closed = useCallback(() => {
    if (!dialogRef.current?.open) useReleaseNoticeStore.getState().close();
  }, []);

  return { dialogRef, close, closed };
}
