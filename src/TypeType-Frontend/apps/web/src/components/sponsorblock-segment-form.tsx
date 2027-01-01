import { useEffect, useId, useState } from "react";
import type { SponsorBlockDraft } from "../lib/sponsorblock-direct";
import { readSponsorBlockDraft, SUBMITTED_CATEGORIES } from "../lib/sponsorblock-draft";
import { getSponsorBlockCategoryLabel } from "../lib/sponsorblock-settings";
import { m } from "../paraglide/messages.js";
import { usePagePlayerStore } from "../stores/page-player-store";
import { useSponsorBlockEditorStore } from "../stores/sponsorblock-editor-store";
import { SponsorBlockTimeField } from "./sponsorblock-time-field";

const PREVIEW_LEAD_SECONDS = 2;

type Props = {
  videoUrl: string;
  duration: number;
  sending: boolean;
  sent: boolean;
  error: string | null;
  onSubmit: (draft: SponsorBlockDraft, done: () => void) => void;
  onEdit: () => void;
};

export function SponsorBlockSegmentForm(props: Props) {
  const { videoUrl, duration, sending, sent, error, onSubmit, onEdit } = props;
  const categoryId = useId();
  const player = usePagePlayerStore((state) => state.player);
  const setDraft = useSponsorBlockEditorStore((state) => state.setDraft);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [category, setCategory] = useState("");
  const highlight = category === "poi_highlight";
  const draft = readSponsorBlockDraft(start, end, category, duration);
  const typed = start !== "" && (highlight || end !== "");
  const { startMs, endMs } = draft ?? {};

  useEffect(() => {
    const ready = startMs !== undefined && endMs !== undefined;
    setDraft(videoUrl, ready ? { startMs, endMs, category } : null);
    return () => setDraft(videoUrl, null);
  }, [videoUrl, startMs, endMs, category, setDraft]);

  const edit = (change: (value: string) => void) => (value: string) => {
    onEdit();
    change(value);
  };

  return (
    <form
      className="flex flex-col gap-3 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!draft || category === "") return;
        onSubmit(draft, () => {
          setStart("");
          setEnd("");
          setCategory("");
        });
      }}
    >
      <h3 className="text-sm font-semibold text-fg">{m.sponsorblock_edit_add()}</h3>
      <div className="flex flex-wrap items-end gap-3">
        <SponsorBlockTimeField
          label={m.sponsorblock_edit_start()}
          value={start}
          onChange={edit(setStart)}
        />
        {!highlight && (
          <SponsorBlockTimeField
            label={m.sponsorblock_edit_end()}
            value={end}
            onChange={edit(setEnd)}
          />
        )}
        <div className="flex min-w-48 flex-1 flex-col gap-1.5">
          <label htmlFor={categoryId} className="text-xs text-fg-muted">
            {m.ui_category()}
          </label>
          <select
            id={categoryId}
            value={category}
            onChange={(event) => edit(setCategory)(event.currentTarget.value)}
            className="w-full rounded-lg border border-border-strong bg-surface-strong px-3 py-1.5 text-sm text-fg focus:outline-none focus:ring-1 focus:ring-accent"
          >
            <option value="">{m.sponsorblock_edit_pick()}</option>
            {SUBMITTED_CATEGORIES.map((id) => (
              <option key={id} value={id}>
                {getSponsorBlockCategoryLabel(id)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {typed && !draft && (
        <p className="text-xs text-danger-strong">{m.sponsorblock_edit_invalid()}</p>
      )}
      {error && (
        <p role="alert" className="text-xs whitespace-pre-line text-danger-strong">
          {error}
        </p>
      )}
      {sent && <output className="text-xs text-fg-muted">{m.sponsorblock_edit_sent()}</output>}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          disabled={!draft}
          onClick={() =>
            draft && player?.seek(Math.max(0, draft.startMs / 1000 - PREVIEW_LEAD_SECONDS))
          }
          className="rounded-lg bg-surface-strong px-3.5 py-1.5 text-sm text-fg-muted transition-colors hover:bg-surface-soft hover:text-fg disabled:opacity-50"
        >
          {m.sponsorblock_edit_preview()}
        </button>
        <button
          type="submit"
          disabled={!draft || category === "" || sending}
          className="rounded-lg bg-fg px-3.5 py-1.5 text-sm text-app transition-colors hover:bg-fg-strong disabled:opacity-50"
        >
          {sending ? m.ui_sending() : m.ui_submit()}
        </button>
      </div>
    </form>
  );
}
