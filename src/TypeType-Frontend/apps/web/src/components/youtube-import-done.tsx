import { Link } from "@tanstack/react-router";
import type {
  YoutubeTakeoutImportJob,
  YoutubeTakeoutPreview,
  YoutubeTakeoutReport,
} from "../lib/api-youtube-import";
import { m } from "../paraglide/messages.js";
import { YoutubeImportJobSummary } from "../settings/youtube-import-job-summary";
import { ImportMascotLoop } from "./import-mascot-loop";

type Props = {
  job: YoutubeTakeoutImportJob | null;
  preview: YoutubeTakeoutPreview | null;
  report: YoutubeTakeoutReport | null;
};

export function YoutubeImportDone({ job, preview, report }: Props) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-700/35 bg-gradient-to-br from-surface via-surface to-emerald-950/45 p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
          <ImportMascotLoop
            primarySrc="/reactions/import-dudu-cooking.webp"
            secondarySrc="/reactions/import-cooking-chef.webp"
            className="h-32 w-full object-contain sm:h-28"
            intervalMs={2500}
          />
          <div>
            <p className="text-base font-medium text-fg">{m.groups_preview_import_complete()}</p>
            <p className="mt-1 text-sm text-fg-muted/80">
              {m.ui_your_data_has_been_plated_check_your_subscriptions_and_playlists()}
            </p>
            <Link
              to="/subscriptions"
              className="mt-3 inline-flex h-8 items-center rounded-md bg-emerald-600 px-3 text-xs text-white hover:bg-emerald-500"
            >
              {m.groups_preview_view_subscriptions()}
            </Link>
          </div>
        </div>
      </div>
      <YoutubeImportJobSummary job={job} preview={preview} report={report} />
    </div>
  );
}
