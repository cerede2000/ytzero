import { ExternalLink } from "lucide-react";
import { useSponsorBlockEditor } from "../hooks/use-sponsorblock-editor";
import { SponsorBlockError } from "../lib/sponsorblock-direct";
import { m } from "../paraglide/messages.js";
import { useSponsorBlockNoticeStore } from "../stores/sponsorblock-editor-store";
import { SponsorBlockSegmentForm } from "./sponsorblock-segment-form";
import { SponsorBlockSegmentRow } from "./sponsorblock-segment-row";

const GUIDELINES = "https://wiki.sponsor.ajay.app/w/Guidelines";

function refusal(error: unknown): string {
  return (error instanceof SponsorBlockError && error.message) || m.sponsorblock_edit_refused();
}

type Props = { videoUrl: string; videoId: string; duration: number };

export function SponsorBlockPanel({ videoUrl, videoId, duration }: Props) {
  const { accepted, accept } = useSponsorBlockNoticeStore();
  const { segments, loading, votes, vote, submit } = useSponsorBlockEditor(
    videoUrl,
    videoId,
    duration,
  );
  const ordered = [...segments].sort((a, b) => a.startTime - b.startTime);

  return (
    <section
      aria-label={m.ui_sponsorblock()}
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-fg">{m.sponsorblock_edit_segments()}</h2>
        <a
          href={GUIDELINES}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg"
        >
          {m.sponsorblock_edit_guidelines()}
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </div>
      {loading ? (
        <p className="text-sm text-fg-soft">{m.ui_loading()}</p>
      ) : ordered.length === 0 ? (
        <p className="text-sm text-fg-soft">{m.sponsorblock_edit_none()}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {ordered.map((segment) => (
            <SponsorBlockSegmentRow
              key={segment.uuid ?? `${segment.category}-${segment.startTime}`}
              segment={segment}
              choice={votes[segment.uuid ?? ""] ?? "none"}
              onVote={
                accepted && segment.uuid
                  ? (choice) => vote.mutate({ uuid: segment.uuid ?? "", choice })
                  : undefined
              }
            />
          ))}
        </ul>
      )}
      {vote.isError && (
        <p role="alert" className="text-xs text-danger-strong">
          {refusal(vote.error)}
        </p>
      )}
      {accepted ? (
        <SponsorBlockSegmentForm
          videoUrl={videoUrl}
          duration={duration}
          sending={submit.isPending}
          sent={submit.isSuccess}
          error={submit.isError ? refusal(submit.error) : null}
          onSubmit={(draft, done) => submit.mutate(draft, { onSuccess: done })}
          onEdit={submit.reset}
        />
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-lg bg-surface-strong p-3">
          <p className="text-sm text-fg-muted">{m.sponsorblock_edit_notice()}</p>
          <button
            type="button"
            onClick={accept}
            className="rounded-lg bg-fg px-3.5 py-1.5 text-sm text-app transition-colors hover:bg-fg-strong"
          >
            {m.sponsorblock_edit_accept()}
          </button>
        </div>
      )}
    </section>
  );
}
