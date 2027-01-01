import {
  downloaderFailureDetail,
  downloaderProgressValue,
  downloaderStageIndex,
  downloaderStatusLabel,
  downloaderStatusMessage,
  downloaderSteps,
  isCancelledDownloaderJob,
  isFailedDownloaderJob,
  shouldShowDownloaderProgress,
} from "../lib/downloader-display";
import { DOWNLOADER_INSUFFICIENT_STORAGE_CODE } from "../lib/downloader-errors";
import {
  estimateTransferRate,
  formatEta,
  formatTransferBytes,
} from "../lib/downloader-transfer-display";
import { m } from "../paraglide/messages.js";
import type {
  DownloaderJobStage,
  DownloaderJobStatus,
  DownloaderResolvedSelection,
} from "../types/downloader";
import { DownloaderStorageError } from "./downloader-storage-error";
import { ReactionGif } from "./reaction-gif";

type Props = {
  status: DownloaderJobStatus | null;
  stage: DownloaderJobStage | null;
  progressPercent: number | null;
  downloadedBytes: number | null;
  totalBytes: number | null;
  etaSeconds: number | null;
  resolved: DownloaderResolvedSelection | null;
  selectedLabel?: string | null;
  errorCode: string | null;
  errorText: string | null;
  immersive?: boolean;
  forceWaiting?: boolean;
  canCancel?: boolean;
  cancelPending?: boolean;
  onCancel?: () => void;
  canClear?: boolean;
  clearPending?: boolean;
  onClear?: () => void;
  onRetry?: () => void;
};

function formatResolved(resolved: DownloaderResolvedSelection | null): string | null {
  if (!resolved) return null;
  const quality =
    typeof resolved.height === "number"
      ? `${resolved.height}p`
      : typeof resolved.bitrate === "number"
        ? `${Math.round(resolved.bitrate)} kbps`
        : null;
  const container =
    typeof resolved.container === "string" && resolved.container.length > 0
      ? resolved.container.toUpperCase()
      : null;
  if (!quality && !container) return null;
  return [quality, container].filter((item) => item !== null).join(" ");
}

function exactUnavailableMessage(resolved: DownloaderResolvedSelection | null): string {
  if (typeof resolved?.height === "number") {
    return m.ui_requested_quality_unavailable({ height: resolved.height });
  }
  return m.ui_selected_format_unavailable();
}

export function DownloaderJobFeedback({
  status,
  stage,
  progressPercent,
  downloadedBytes,
  totalBytes,
  etaSeconds,
  resolved,
  selectedLabel = null,
  errorCode,
  errorText,
  immersive = false,
  forceWaiting = false,
  canCancel = false,
  cancelPending = false,
  onCancel,
  canClear = false,
  clearPending = false,
  onClear,
  onRetry,
}: Props) {
  const container = resolved?.container ? resolved.container.toUpperCase() : null;
  const resolvedLabel = selectedLabel
    ? [selectedLabel, container].filter(Boolean).join(" ")
    : formatResolved(resolved);
  const visibleError =
    errorCode === "exact_selection_unavailable"
      ? exactUnavailableMessage(resolved)
      : (errorText ?? null);
  const cancelled = isCancelledDownloaderJob(status, stage, errorCode);
  const failed = isFailedDownloaderJob(status, stage, errorCode);
  const label = downloaderStatusLabel(status, stage, errorCode, forceWaiting);
  const message = downloaderStatusMessage(status, stage, errorCode, visibleError, forceWaiting);
  const failureDetail = downloaderFailureDetail(status, stage, errorCode, visibleError);
  const insufficientStorage = errorCode === DOWNLOADER_INSUFFICIENT_STORAGE_CODE;
  const progress = downloaderProgressValue(status, stage, progressPercent, forceWaiting);
  const activeStep = downloaderStageIndex(status, stage);
  const showCancel = canCancel && !cancelled && !failed && typeof onCancel === "function";
  const showClear = canClear && typeof onClear === "function";
  const showProgress = shouldShowDownloaderProgress(status, forceWaiting) && !failed && !cancelled;
  const showPercent = typeof progressPercent === "number" && status === "running";
  const rate = estimateTransferRate(downloadedBytes, totalBytes, etaSeconds);
  const transferDetails = [
    downloadedBytes === null
      ? null
      : totalBytes === null
        ? formatTransferBytes(downloadedBytes)
        : m.ui_downloaded_of({
            downloaded: formatTransferBytes(downloadedBytes),
            total: formatTransferBytes(totalBytes),
          }),
    rate === null ? null : `${formatTransferBytes(rate)}/s`,
    etaSeconds === null ? null : formatEta(etaSeconds),
  ].filter((value): value is string => value !== null);

  if (!status && !forceWaiting && !visibleError) return null;

  return (
    <section
      className={`mt-3 rounded-2xl border p-3 ${immersive ? "bg-surface/80" : "bg-surface/60"} ${failed ? "border-danger/50" : "border-border-strong"}`}
      role={failed ? "alert" : "status"}
      aria-live="polite"
    >
      {(immersive || failed) && (
        <div className="mb-2 flex justify-center">
          <ReactionGif kind={failed ? "videoError" : "loading"} size={112} />
        </div>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-fg">{label}</p>
          <p className={`mt-1 text-xs ${failed ? "text-danger-strong" : "text-fg-muted"}`}>
            {message}
          </p>
          {failureDetail && (
            <p className="mt-1 break-words font-mono text-[11px] text-fg-soft">{failureDetail}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {showPercent && (
            <span className="text-sm font-semibold text-fg">{Math.round(progress)}%</span>
          )}
          {showCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={cancelPending}
              className="rounded-md border border-border px-2 py-1 text-[11px] font-medium text-fg-muted hover:border-border-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-60"
            >
              {cancelPending ? m.ui_cancelling() : m.ui_cancel()}
            </button>
          )}
          {failed && typeof onRetry === "function" && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-md bg-fg px-2 py-1 text-[11px] font-medium text-app hover:bg-fg-strong"
            >
              {m.ui_retry()}
            </button>
          )}
          {showClear && (
            <button
              type="button"
              onClick={onClear}
              disabled={clearPending}
              className="rounded-md border border-border px-2 py-1 text-[11px] font-medium text-fg-muted hover:border-border-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-60"
            >
              {clearPending ? m.ui_clearing() : m.ui_clear()}
            </button>
          )}
        </div>
      </div>
      {insufficientStorage && <DownloaderStorageError />}
      {showProgress && (
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-app">
          <div
            className="h-full rounded-full bg-fg transition-[width] duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
      {status === "running" && transferDetails.length > 0 && (
        <p className="mt-2 font-mono text-[11px] text-fg-soft">{transferDetails.join(" · ")}</p>
      )}
      {status === "running" && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {downloaderSteps().map((step, index) => (
            <div key={step} className="flex items-center gap-2 text-[11px] text-fg-muted">
              <span
                className={`h-2 w-2 rounded-full ${index <= activeStep ? "bg-fg" : "bg-surface-soft"}`}
              />
              <span>{step}</span>
            </div>
          ))}
        </div>
      )}
      {resolvedLabel && !failed && (
        <p className="mt-3 truncate text-xs text-fg-soft">
          {m.ui_selected_3()} {resolvedLabel}
        </p>
      )}
    </section>
  );
}
