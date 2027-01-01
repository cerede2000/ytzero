import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { useArtifactDownloadOnDone } from "../hooks/use-artifact-download-on-done";
import { useDownloaderJob } from "../hooks/use-downloader-job";
import { useOverlayLock } from "../hooks/use-overlay-lock";
import { useSmoothDismiss } from "../hooks/use-smooth-dismiss";
import { deleteDownloaderJob } from "../lib/api-downloader";
import { connectionSpeed } from "../lib/connection-speed";
import { overlayLayer } from "../lib/overlay-layers";
import { m } from "../paraglide/messages.js";
import type { VideoStream } from "../types/stream";
import { buildChoices } from "./download-choices";
import {
  buildDownloaderCreatePayload,
  buildDownloadOptions,
  type DownloadMode,
  formatSize,
} from "./download-options";
import { AUTO_CHOICE, DownloadSheetPicker, resolveChoice } from "./download-sheet-picker";
import { DownloaderJobFeedback } from "./downloader-job-feedback";

type Props = {
  stream: VideoStream;
  onClose: () => void;
  onDone: (message: string) => void;
};

export function DownloadSheet({ stream, onClose, onDone }: Props) {
  useOverlayLock(true);
  const { isClosing, dismiss } = useSmoothDismiss({ onClose });
  const downloader = useDownloaderJob();
  const {
    isDone,
    jobId,
    isQueued,
    isRunning,
    errorText,
    isFailed,
    openArtifact,
    reset,
    start,
    canUseIosShareFlow,
    cancelJob,
    isCancelling,
  } = downloader;
  const isBusy = isQueued || isRunning;
  const [artifactError, setArtifactError] = useState<string | null>(null);
  const [clearPending, setClearPending] = useState(false);
  const options = useMemo(() => buildDownloadOptions(stream), [stream]);
  const hasVideo = options.some((option) => option.mode === "video");
  const [mode, setMode] = useState<DownloadMode>(hasVideo ? "video" : "audio");
  const [selectedId, setSelectedId] = useState(() =>
    hasVideo ? AUTO_CHOICE : (buildChoices(options, "audio")[0]?.id ?? ""),
  );
  const speed = useMemo(() => connectionSpeed(), []);
  const selected = resolveChoice(options, mode, selectedId, speed);
  const selectedChoice = useMemo(
    () => buildChoices(options, mode).find((item) => item.option.id === selected?.id),
    [options, mode, selected],
  );
  const selectedBytes = selectedChoice
    ? formatSize(selectedChoice.bytes, selectedChoice.estimated)
    : null;

  const completion = useArtifactDownloadOnDone({
    isDone,
    jobId,
    selectedLabel: selected?.label ?? m.ui_file(),
    openArtifact,
    autoStart: !canUseIosShareFlow,
    preferShare: canUseIosShareFlow,
    onDone,
    onDismiss: dismiss,
    reset,
    onArtifactError: setArtifactError,
  });
  const requiresManualArtifactTap = isDone && canUseIosShareFlow;
  const showWorkingState = isBusy || completion.isCompleting;

  function selectMode(next: DownloadMode) {
    setMode(next);
    setSelectedId(next === "video" ? AUTO_CHOICE : (buildChoices(options, next)[0]?.id ?? ""));
  }

  function startDownload() {
    if (!selected) return;
    setArtifactError(null);
    start(buildDownloaderCreatePayload(stream.id, selected));
  }

  async function clearJob() {
    if (!jobId) return reset();
    setClearPending(true);
    try {
      await deleteDownloaderJob(jobId);
      reset();
      setArtifactError(null);
    } catch {
      setArtifactError(m.ui_failed_to_clear_download_job());
    }
    setClearPending(false);
  }

  return (
    <div className={`fixed inset-0 ${overlayLayer.sheet}`} role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label={m.ui_close_download()}
        onClick={dismiss}
        className={`absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${isClosing ? "opacity-0" : "opacity-100"}`}
      />
      <div className="absolute inset-0 z-10 flex items-end justify-center px-3 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-12 md:items-center md:px-4 md:pb-4">
        <div
          className={`w-[min(30rem,100%)] rounded-2xl border border-border-strong bg-app p-4 shadow-2xl ${isClosing ? "[animation:download-pop-out_0.34s_cubic-bezier(0.22,1,0.36,1)]" : "[animation:download-pop-in_0.22s_cubic-bezier(0.16,1,0.3,1)]"} md:p-5`}
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-base font-semibold text-fg">{m.watch_download()}</p>
              <p className="truncate text-xs text-fg-muted">{stream.title}</p>
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label={m.ui_close_download()}
              className="rounded-full p-1.5 text-fg-muted transition-colors hover:bg-surface-strong hover:text-fg"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          {!showWorkingState && !requiresManualArtifactTap && (
            <>
              <DownloadSheetPicker
                mode={mode}
                options={options}
                speed={speed}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onMode={selectMode}
              />
              <button
                type="button"
                onClick={startDownload}
                disabled={!selected}
                className="mt-3 w-full rounded-xl bg-fg px-3 py-2.5 text-sm font-semibold text-app transition-colors hover:bg-fg-strong disabled:cursor-not-allowed disabled:bg-surface-soft disabled:text-fg-muted"
              >
                {selectedBytes
                  ? m.ui_download_with_size({ size: selectedBytes })
                  : m.ui_start_download()}
              </button>
            </>
          )}
          {requiresManualArtifactTap && (
            <div className="mt-2 flex flex-col gap-3 rounded-lg border border-border bg-surface/60 p-3">
              <p className="text-xs text-fg-muted">
                {m.ui_file_is_ready_tap_below_to_open_it_in_ios_and_save_to_files()}
              </p>
              <button
                type="button"
                onClick={() => void completion.completeNow()}
                disabled={completion.isCompleting}
                className="w-full rounded-lg bg-fg px-3 py-2 text-sm font-medium text-app transition-colors hover:bg-fg-strong disabled:cursor-not-allowed disabled:bg-surface-soft disabled:text-fg-muted"
              >
                {completion.isCompleting ? m.ui_opening() : m.ui_open_file()}
              </button>
            </div>
          )}
          <DownloaderJobFeedback
            status={downloader.status}
            stage={downloader.stage}
            progressPercent={downloader.progressPercent}
            downloadedBytes={downloader.downloadedBytes}
            totalBytes={downloader.totalBytes}
            etaSeconds={downloader.etaSeconds}
            resolved={downloader.resolved}
            selectedLabel={selectedChoice?.title ?? null}
            errorCode={downloader.errorCode}
            errorText={artifactError ?? errorText}
            immersive={showWorkingState}
            forceWaiting={completion.isCompleting}
            canCancel={isBusy}
            cancelPending={isCancelling}
            onCancel={cancelJob}
            canClear={Boolean(jobId) && (isDone || isFailed)}
            clearPending={clearPending}
            onClear={() => void clearJob()}
            onRetry={selected ? startDownload : undefined}
          />
        </div>
      </div>
    </div>
  );
}
